import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { RouteCacheService } from './route-cache.service';
import {
  computeElevationProfile,
  decodePolyline6,
  ElevationProfile,
  haversineMeters,
  LatLonElev,
  RouteSanityResult,
  validateRouteSanity,
} from './topographic-router';

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface TruckProfileOptions {
  heightM?: number;
  widthM?: number;
  lengthM?: number;
  weightTons?: number;
  axleLoadTons?: number;
  axleCount?: number;
  hazmat?: boolean;
  excludeUnpaved?: boolean;
}

export interface TruckRouteRequest {
  origin: GeoPoint;
  destination: GeoPoint;
  waypoints?: GeoPoint[];
  costing?: 'truck' | 'auto';
  truckOptions?: TruckProfileOptions;
  excludePolygonsGeoJson?: Record<string, unknown>[];
  language?: 'fr-FR' | 'ar' | 'en-US';
  includeElevationProfile?: boolean;
}

export interface TruckRouteResult {
  routingSource: 'VALHALLA' | 'DEGRADED_FALLBACK';
  cached: boolean;
  distanceKm: number;
  durationMinutes: number;
  polylinePoints: GeoPoint[];
  elevationProfile: ElevationProfile;
  sanity: RouteSanityResult;
  maneuversCount: number;
  warnings: string[];
}

export interface RoadGradeResult {
  roadGradePercent: number;
  elevationM: number;
  source: 'VALHALLA' | 'DEGRADED_FALLBACK';
}

export interface ValhallaHealthStatus {
  status: 'up' | 'degraded';
  valhallaUrl: string;
  latencyMs: number;
  tilesetLastModified?: string;
  error?: string;
}

export interface MatrixResult {
  routingSource: 'VALHALLA' | 'DEGRADED_FALLBACK';
  cached: boolean;
  distancesKm: number[][];
  durationsMinutes: number[][];
}

const ALGERIA_BOUNDS = {
  minLat: 18.5,
  maxLat: 37.6,
  minLon: -9.0,
  maxLon: 12.5,
};

/**
 * Client HTTP souverain pour Valhalla (:8002) — Routage Poids Lourds, Élévation 3D & Map-Matching.
 * Respecte strictement AGENTS.md §6.7 (anti-SSRF : URL serveur verrouillée + bornage Algérie)
 * et §7.9 (isolation adapter + dégradation maîtrisée si le service est injoignable).
 */
@Injectable()
export class ValhallaClientService {
  private readonly logger = new Logger(ValhallaClientService.name);
  private readonly valhallaUrl: string;
  private readonly timeoutMs: number;

  constructor(@Optional() private readonly cache?: RouteCacheService) {
    const rawUrl = (process.env.VALHALLA_URL || 'http://localhost:8002').trim().replace(/\/+$/, '');
    this.valhallaUrl = this.validateServerValhallaUrl(rawUrl);
    const parsedTimeout = Number(process.env.VALHALLA_TIMEOUT_MS || 3500);
    this.timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 3500;
  }

  private validateServerValhallaUrl(raw: string): string {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protocole invalide');
      }
      return parsed.toString().replace(/\/+$/, '');
    } catch {
      this.logger.warn(`VALHALLA_URL invalide ("${raw}"), repli vers http://localhost:8002`);
      return 'http://localhost:8002';
    }
  }

  /**
   * Validation stricte des coordonnées dans l'enveloppe souveraine Algérie (58 Wilayas).
   */
  assertValidAlgeriaPoint(point: GeoPoint, label = 'point'): void {
    if (
      !point ||
      !Number.isFinite(point.lat) ||
      !Number.isFinite(point.lon) ||
      point.lat < ALGERIA_BOUNDS.minLat ||
      point.lat > ALGERIA_BOUNDS.maxLat ||
      point.lon < ALGERIA_BOUNDS.minLon ||
      point.lon > ALGERIA_BOUNDS.maxLon
    ) {
      throw new BadRequestException(
        `Coordonnées hors territoire algérien ou invalides (${label}: ${point?.lat}, ${point?.lon}).`,
      );
    }
  }

  private convertGeoJsonPolygonsToValhallaRings(
    polygons?: Record<string, unknown>[],
  ): number[][][] {
    if (!polygons || polygons.length === 0) return [];
    const rings: number[][][] = [];
    for (const poly of polygons) {
      const coords = (poly as { coordinates?: unknown }).coordinates;
      if (Array.isArray(coords) && Array.isArray(coords[0])) {
        const outerRing = coords[0] as unknown[];
        const cleaned = outerRing
          .filter((pair): pair is [number, number] => Array.isArray(pair) && pair.length >= 2)
          .map(([lon, lat]) => [Number(lon), Number(lat)])
          .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
        if (cleaned.length >= 3) {
          rings.push(cleaned);
        }
      }
    }
    return rings;
  }

  private downsamplePoints<T>(points: T[], maxPoints = 80): T[] {
    if (points.length <= maxPoints) return points;
    const step = (points.length - 1) / (maxPoints - 1);
    const sampled: T[] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(points[Math.round(i * step)]);
    }
    return sampled;
  }

  async computeTruckRoute(req: TruckRouteRequest): Promise<TruckRouteResult> {
    this.assertValidAlgeriaPoint(req.origin, 'origin');
    this.assertValidAlgeriaPoint(req.destination, 'destination');
    (req.waypoints ?? []).forEach((wp, idx) => this.assertValidAlgeriaPoint(wp, `waypoint[${idx}]`));

    const cacheKey = this.cache?.buildKey('route', req);
    if (cacheKey && this.cache) {
      const cached = await this.cache.get<TruckRouteResult>(cacheKey);
      if (cached) {
        return { ...cached, cached: true };
      }
    }

    const locations = [req.origin, ...(req.waypoints ?? []), req.destination].map((pt) => ({
      lat: pt.lat,
      lon: pt.lon,
    }));
    const excludePolygons = this.convertGeoJsonPolygonsToValhallaRings(req.excludePolygonsGeoJson);
    const costing = req.costing ?? 'truck';

    const body: Record<string, unknown> = {
      locations,
      costing,
      directions_options: {
        units: 'kilometers',
        language: req.language ?? 'fr-FR',
      },
    };

    if (costing === 'truck') {
      const opts = req.truckOptions ?? {};
      body.costing_options = {
        truck: {
          height: opts.heightM ?? 4.0,
          width: opts.widthM ?? 2.55,
          length: opts.lengthM ?? 16.5,
          weight: opts.weightTons ?? 38.0,
          axle_load: opts.axleLoadTons ?? 11.5,
          axle_count: opts.axleCount ?? 5,
          hazmat: opts.hazmat ?? false,
          exclude_unpaved: opts.excludeUnpaved ?? true,
        },
      };
    }

    if (excludePolygons.length > 0) {
      body.exclude_polygons = excludePolygons;
    }

    const straightLineKm =
      haversineMeters(req.origin.lat, req.origin.lon, req.destination.lat, req.destination.lon) / 1000;

    try {
      const response = await fetch(`${this.valhallaUrl}/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} sur /route`);
      }

      const data = (await response.json()) as {
        trip?: {
          summary?: { length?: number; time?: number };
          legs?: Array<{ shape?: string; maneuvers?: unknown[] }>;
        };
      };

      const distanceKm = Number((data.trip?.summary?.length ?? 0).toFixed(2));
      const durationMinutes = Math.round((data.trip?.summary?.time ?? 0) / 60);
      const legs = data.trip?.legs ?? [];
      const polylinePoints = legs.flatMap((leg) =>
        leg.shape ? decodePolyline6(leg.shape) : [],
      );
      const maneuversCount = legs.reduce((acc, leg) => acc + (leg.maneuvers?.length ?? 0), 0);

      let elevationProfile: ElevationProfile = {
        roadDistanceKm: distanceKm,
        netDeltaHm: 0,
        ascentM: 0,
        descentM: 0,
        maxGradientPct: 0,
        meanGradientPct: 0,
        gradientProfile: [],
      };

      if (req.includeElevationProfile !== false && polylinePoints.length >= 2) {
        elevationProfile = await this.getElevationProfile(
          this.downsamplePoints(polylinePoints, 80),
          distanceKm,
        );
      }

      const sanity = validateRouteSanity(straightLineKm, distanceKm);
      const warnings: string[] = [];
      if (elevationProfile.maxGradientPct >= 7.0) {
        warnings.push(
          `Pente sévère détectée (${elevationProfile.maxGradientPct}%) : surchauffe freins / retarder probable pour Poids Lourd.`,
        );
      }
      if (sanity.reason) {
        warnings.push(sanity.reason);
      }

      const result: TruckRouteResult = {
        routingSource: 'VALHALLA',
        cached: false,
        distanceKm,
        durationMinutes,
        polylinePoints,
        elevationProfile,
        sanity,
        maneuversCount,
        warnings,
      };

      if (cacheKey && this.cache) {
        await this.cache.set(cacheKey, result);
      }
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Valhalla /route indisponible (${msg}), bascule estimation dégradée.`);
      const fallbackKm = Math.round(straightLineKm * 1.25 * 10) / 10;
      return {
        routingSource: 'DEGRADED_FALLBACK',
        cached: false,
        distanceKm: fallbackKm,
        durationMinutes: Math.round((fallbackKm / 60) * 60),
        polylinePoints: [req.origin, ...(req.waypoints ?? []), req.destination],
        elevationProfile: {
          roadDistanceKm: fallbackKm,
          netDeltaHm: 0,
          ascentM: 0,
          descentM: 0,
          maxGradientPct: 0,
          meanGradientPct: 0,
          gradientProfile: [],
        },
        sanity: {
          isValid: true,
          quality: 'DEGRADED',
          reason: `Valhalla hors ligne (${msg}) : distance estimée par facteur sinuosité.`,
        },
        maneuversCount: 0,
        warnings: ['Calcul routier effectué en mode dégradé (Valhalla injoignable).'],
      };
    }
  }

  async getElevationProfile(
    points: GeoPoint[],
    knownRoadDistanceKm?: number,
  ): Promise<ElevationProfile> {
    if (points.length === 0) {
      return {
        roadDistanceKm: 0,
        netDeltaHm: 0,
        ascentM: 0,
        descentM: 0,
        maxGradientPct: 0,
        meanGradientPct: 0,
        gradientProfile: [],
      };
    }
    points.forEach((pt, idx) => this.assertValidAlgeriaPoint(pt, `points[${idx}]`));

    const sampled = this.downsamplePoints(points, 100);
    const totalKm =
      knownRoadDistanceKm ??
      sampled.slice(1).reduce((acc, pt, i) => acc + haversineMeters(sampled[i].lat, sampled[i].lon, pt.lat, pt.lon) / 1000, 0);

    try {
      const response = await fetch(`${this.valhallaUrl}/height`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shape: sampled.map((p) => ({ lat: p.lat, lon: p.lon })),
          range: true,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} sur /height`);
      }

      const data = (await response.json()) as {
        height?: Array<number | null>;
        range_height?: Array<[number, number | null]>;
      };

      const latLonElev: LatLonElev[] = sampled.map((pt, i) => {
        const rh = data.range_height?.[i]?.[1];
        const h = rh ?? data.height?.[i] ?? 0;
        return {
          lat: pt.lat,
          lon: pt.lon,
          elevationM: typeof h === 'number' && Number.isFinite(h) ? h : 0,
        };
      });

      return computeElevationProfile(latLonElev, Math.round(totalKm * 100) / 100);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Valhalla /height indisponible (${msg}).`);
      return {
        roadDistanceKm: Math.round(totalKm * 100) / 100,
        netDeltaHm: 0,
        ascentM: 0,
        descentM: 0,
        maxGradientPct: 0,
        meanGradientPct: 0,
        gradientProfile: [],
      };
    }
  }

  /**
   * Estime la pente locale (%) autour d'un point GPS via deux relevés /height espacés de 100 m.
   */
  async getRoadGradeAtPoint(lat: number, lon: number, headingDeg = 0): Promise<RoadGradeResult> {
    this.assertValidAlgeriaPoint({ lat, lon }, 'incidentPoint');

    const rad = (headingDeg * Math.PI) / 180;
    const dLat = (50 / 111320) * Math.cos(rad);
    const dLon = (50 / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(rad);

    const pBack: GeoPoint = {
      lat: Math.max(ALGERIA_BOUNDS.minLat, Math.min(ALGERIA_BOUNDS.maxLat, lat - dLat)),
      lon: Math.max(ALGERIA_BOUNDS.minLon, Math.min(ALGERIA_BOUNDS.maxLon, lon - dLon)),
    };
    const pAhead: GeoPoint = {
      lat: Math.max(ALGERIA_BOUNDS.minLat, Math.min(ALGERIA_BOUNDS.maxLat, lat + dLat)),
      lon: Math.max(ALGERIA_BOUNDS.minLon, Math.min(ALGERIA_BOUNDS.maxLon, lon + dLon)),
    };

    try {
      const response = await fetch(`${this.valhallaUrl}/height`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shape: [pBack, { lat, lon }, pAhead],
          range: true,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} sur /height`);
      }

      const data = (await response.json()) as {
        range_height?: Array<[number, number | null]>;
        height?: Array<number | null>;
      };

      const h0 = data.range_height?.[0]?.[1] ?? data.height?.[0];
      const h1 = data.range_height?.[1]?.[1] ?? data.height?.[1];
      const h2 = data.range_height?.[2]?.[1] ?? data.height?.[2];

      if (typeof h0 !== 'number' || typeof h2 !== 'number') {
        return { roadGradePercent: 0, elevationM: typeof h1 === 'number' ? h1 : 0, source: 'DEGRADED_FALLBACK' };
      }

      const distM = Math.max(20, haversineMeters(pBack.lat, pBack.lon, pAhead.lat, pAhead.lon));
      const rawSlopePct = ((h2 - h0) / distM) * 100;
      const clampedSlope = Math.round(Math.max(-25, Math.min(25, rawSlopePct)) * 10) / 10;

      return {
        roadGradePercent: clampedSlope,
        elevationM: typeof h1 === 'number' ? Math.round(h1) : Math.round((h0 + h2) / 2),
        source: 'VALHALLA',
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Résolution pente Valhalla /height impossible (${msg}), repli pente=0%.`);
      return { roadGradePercent: 0, elevationM: 0, source: 'DEGRADED_FALLBACK' };
    }
  }

  async traceRoute(
    shape: Array<{ lat: number; lon: number; time?: number }>,
    costing: 'truck' | 'auto' = 'truck',
  ): Promise<TruckRouteResult> {
    if (shape.length < 2) {
      throw new BadRequestException('Au moins 2 points GPS sont requis pour trace_route.');
    }
    shape.forEach((pt, idx) => this.assertValidAlgeriaPoint(pt, `trace[${idx}]`));

    const sampled = this.downsamplePoints(shape, 120);
    const origin = sampled[0];
    const destination = sampled[sampled.length - 1];
    const straightLineKm = haversineMeters(origin.lat, origin.lon, destination.lat, destination.lon) / 1000;

    try {
      const response = await fetch(`${this.valhallaUrl}/trace_route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shape: sampled,
          costing,
          shape_match: 'map_snap',
          directions_options: { units: 'kilometers', language: 'fr-FR' },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} sur /trace_route`);
      }

      const data = (await response.json()) as {
        trip?: {
          summary?: { length?: number; time?: number };
          legs?: Array<{ shape?: string; maneuvers?: unknown[] }>;
        };
      };

      const distanceKm = Number((data.trip?.summary?.length ?? 0).toFixed(2));
      const durationMinutes = Math.round((data.trip?.summary?.time ?? 0) / 60);
      const legs = data.trip?.legs ?? [];
      const polylinePoints = legs.flatMap((leg) =>
        leg.shape ? decodePolyline6(leg.shape) : [],
      );
      const elevationProfile =
        polylinePoints.length >= 2
          ? await this.getElevationProfile(this.downsamplePoints(polylinePoints, 80), distanceKm)
          : await this.getElevationProfile(sampled, distanceKm);

      return {
        routingSource: 'VALHALLA',
        cached: false,
        distanceKm,
        durationMinutes,
        polylinePoints,
        elevationProfile,
        sanity: validateRouteSanity(straightLineKm, distanceKm),
        maneuversCount: legs.reduce((acc, leg) => acc + (leg.maneuvers?.length ?? 0), 0),
        warnings: [],
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Valhalla /trace_route indisponible (${msg}).`);
      return this.computeTruckRoute({ origin, destination, costing });
    }
  }

  /**
   * Matrice Origines → Destinations (Valhalla POST /sources_to_targets)
   * Utilisée pour arbitrer les substitutions multi-véhicules au dispatch.
   */
  async getMatrix(
    sources: GeoPoint[],
    targets: GeoPoint[],
    costing: 'truck' | 'auto' = 'truck',
  ): Promise<MatrixResult> {
    if (sources.length === 0 || targets.length === 0) {
      throw new BadRequestException('Au moins une source et une destination sont requises.');
    }
    sources.forEach((pt, idx) => this.assertValidAlgeriaPoint(pt, `sources[${idx}]`));
    targets.forEach((pt, idx) => this.assertValidAlgeriaPoint(pt, `targets[${idx}]`));

    const cacheKey = this.cache?.buildKey('matrix', { sources, targets, costing });
    if (cacheKey && this.cache) {
      const cached = await this.cache.get<MatrixResult>(cacheKey);
      if (cached) {
        return { ...cached, cached: true };
      }
    }

    try {
      const response = await fetch(`${this.valhallaUrl}/sources_to_targets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sources: sources.map((s) => ({ lat: s.lat, lon: s.lon })),
          targets: targets.map((t) => ({ lat: t.lat, lon: t.lon })),
          costing,
          units: 'kilometers',
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} sur /sources_to_targets`);
      }

      const data = (await response.json()) as {
        sources_to_targets?: Array<Array<{ distance?: number | null; time?: number | null }>>;
      };

      const rows = data.sources_to_targets ?? [];
      const distancesKm = sources.map((s, rIdx) =>
        targets.map((t, cIdx) => {
          const cell = rows[rIdx]?.[cIdx];
          if (typeof cell?.distance === 'number' && Number.isFinite(cell.distance)) {
            return Number(cell.distance.toFixed(2));
          }
          const straightKm = haversineMeters(s.lat, s.lon, t.lat, t.lon) / 1000;
          return Math.round(straightKm * 1.25 * 10) / 10;
        }),
      );
      const durationsMinutes = sources.map((_, rIdx) =>
        targets.map((__, cIdx) => {
          const cell = rows[rIdx]?.[cIdx];
          if (typeof cell?.time === 'number' && Number.isFinite(cell.time)) {
            return Math.round(cell.time / 60);
          }
          return Math.round(distancesKm[rIdx][cIdx]);
        }),
      );

      const result: MatrixResult = {
        routingSource: 'VALHALLA',
        cached: false,
        distancesKm,
        durationsMinutes,
      };
      if (cacheKey && this.cache) {
        await this.cache.set(cacheKey, result);
      }
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Valhalla /sources_to_targets indisponible (${msg}), bascule estimation Haversine.`);
      const distancesKm = sources.map((s) =>
        targets.map((t) => {
          const straightKm = haversineMeters(s.lat, s.lon, t.lat, t.lon) / 1000;
          return Math.round(straightKm * 1.25 * 10) / 10;
        }),
      );
      const durationsMinutes = distancesKm.map((row) => row.map((km) => Math.round((km / 60) * 60)));
      return {
        routingSource: 'DEGRADED_FALLBACK',
        cached: false,
        distancesKm,
        durationsMinutes,
      };
    }
  }

  async checkHealth(): Promise<ValhallaHealthStatus> {
    const start = Date.now();
    try {
      const response = await fetch(`${this.valhallaUrl}/status`, {
        method: 'GET',
        signal: AbortSignal.timeout(1500),
      });
      const latencyMs = Date.now() - start;
      if (!response.ok) {
        return {
          status: 'degraded',
          valhallaUrl: this.valhallaUrl,
          latencyMs,
          error: `HTTP ${response.status}`,
        };
      }
      const data = (await response.json().catch(() => ({}))) as { tileset_last_modified?: number };
      return {
        status: 'up',
        valhallaUrl: this.valhallaUrl,
        latencyMs,
        tilesetLastModified: data.tileset_last_modified
          ? new Date(data.tileset_last_modified * 1000).toISOString()
          : undefined,
      };
    } catch (err: unknown) {
      return {
        status: 'degraded',
        valhallaUrl: this.valhallaUrl,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

