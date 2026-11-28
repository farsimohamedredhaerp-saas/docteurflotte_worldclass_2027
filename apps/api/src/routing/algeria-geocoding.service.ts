import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  ALGERIA_GEO_PLACES_SEED,
  AlgeriaGeoPlace,
  WILAYA_CENTER_BY_CODE,
} from './algeria-wilayas-geo';
import { haversineMeters } from './topographic-router';

export interface GeocodingMatch extends AlgeriaGeoPlace {
  distanceKm?: number;
  source: 'POSTGRES_OSM' | 'SOVEREIGN_INDEX';
}

const ALGERIA_BOUNDS = {
  minLat: 18.5,
  maxLat: 37.6,
  minLon: -9.0,
  maxLon: 12.5,
};

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Service de Géocodage & Géocodage Inverse 100 % Souverain pour l'Algérie (58 Wilayas).
 * Interroge la table PostgreSQL `algeria_geo_places` (alimentée par `.osm.pbf`) lorsqu'elle est disponible,
 * avec repli déterministe instantané sur le référentiel en mémoire des 58 Wilayas et pôles logistiques DZ.
 * Zéro requête vers Nominatim / Google Maps / serveurs externes (Loi 18-07 ANPDP).
 */
@Injectable()
export class AlgeriaGeocodingService {
  private readonly logger = new Logger(AlgeriaGeocodingService.name);

  constructor(@Optional() private readonly db?: DatabaseService) {}

  getWilayaCenter(wilayaCode: number): AlgeriaGeoPlace | undefined {
    return WILAYA_CENTER_BY_CODE[wilayaCode];
  }

  async search(rawQuery: string, limit = 10): Promise<GeocodingMatch[]> {
    const query = (rawQuery || '').trim();
    const safeLimit = Math.max(1, Math.min(25, Math.floor(limit || 10)));

    if (!query) {
      return ALGERIA_GEO_PLACES_SEED.slice(0, safeLimit).map((p) => ({
        ...p,
        source: 'SOVEREIGN_INDEX',
      }));
    }

    if (this.db) {
      try {
        const numericCode = /^\d{1,2}$/.test(query) ? Number(query) : null;
        const likePattern = `%${query}%`;
        const res = await this.db.query<{
          wilaya_code: number;
          name_fr: string;
          name_ar: string;
          place_type: AlgeriaGeoPlace['placeType'];
          latitude: number;
          longitude: number;
        }>(
          `SELECT wilaya_code, name_fr, name_ar, place_type, latitude, longitude
           FROM algeria_geo_places
           WHERE ($1::int IS NOT NULL AND wilaya_code = $1)
              OR name_fr ILIKE $2
              OR name_ar ILIKE $2
           ORDER BY CASE WHEN place_type = 'wilaya' THEN 0 ELSE 1 END, wilaya_code ASC
           LIMIT $3`,
          [numericCode, likePattern, safeLimit],
        );

        if (res.rows.length > 0) {
          return res.rows.map((r) => ({
            wilayaCode: r.wilaya_code,
            nameFr: r.name_fr,
            nameAr: r.name_ar,
            placeType: r.place_type,
            lat: Number(r.latitude),
            lon: Number(r.longitude),
            source: 'POSTGRES_OSM',
          }));
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.debug(`Repli géocodage mémoire (${msg})`);
      }
    }

    const norm = normalizeSearch(query);
    const numeric = /^\d{1,2}$/.test(norm) ? Number(norm) : null;

    return ALGERIA_GEO_PLACES_SEED.filter((place) => {
      if (numeric !== null && place.wilayaCode === numeric) return true;
      return (
        normalizeSearch(place.nameFr).includes(norm) ||
        place.nameAr.includes(query)
      );
    })
      .slice(0, safeLimit)
      .map((p) => ({ ...p, source: 'SOVEREIGN_INDEX' }));
  }

  async reverse(lat: number, lon: number): Promise<GeocodingMatch> {
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < ALGERIA_BOUNDS.minLat ||
      lat > ALGERIA_BOUNDS.maxLat ||
      lon < ALGERIA_BOUNDS.minLon ||
      lon > ALGERIA_BOUNDS.maxLon
    ) {
      throw new BadRequestException(
        `Coordonnées hors territoire algérien (${lat}, ${lon}).`,
      );
    }

    if (this.db) {
      try {
        const res = await this.db.query<{
          wilaya_code: number;
          name_fr: string;
          name_ar: string;
          place_type: AlgeriaGeoPlace['placeType'];
          latitude: number;
          longitude: number;
        }>(
          `SELECT wilaya_code, name_fr, name_ar, place_type, latitude, longitude
           FROM algeria_geo_places
           ORDER BY ((latitude - $1) * (latitude - $1) + (longitude - $2) * (longitude - $2)) ASC
           LIMIT 1`,
          [lat, lon],
        );

        if (res.rows.length > 0) {
          const row = res.rows[0];
          const distanceKm =
            Math.round(
              (haversineMeters(lat, lon, Number(row.latitude), Number(row.longitude)) / 1000) * 10,
            ) / 10;
          return {
            wilayaCode: row.wilaya_code,
            nameFr: row.name_fr,
            nameAr: row.name_ar,
            placeType: row.place_type,
            lat: Number(row.latitude),
            lon: Number(row.longitude),
            distanceKm,
            source: 'POSTGRES_OSM',
          };
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.debug(`Repli géocodage inverse mémoire (${msg})`);
      }
    }

    let best: AlgeriaGeoPlace = ALGERIA_GEO_PLACES_SEED[0];
    let bestDistM = Infinity;
    for (const place of ALGERIA_GEO_PLACES_SEED) {
      const d = haversineMeters(lat, lon, place.lat, place.lon);
      if (d < bestDistM) {
        bestDistM = d;
        best = place;
      }
    }

    return {
      ...best,
      distanceKm: Math.round((bestDistM / 1000) * 10) / 10,
      source: 'SOVEREIGN_INDEX',
    };
  }
}

