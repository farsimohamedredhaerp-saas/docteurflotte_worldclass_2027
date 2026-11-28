/**
 * TopographicRouter — Décodage polyligne 3D Valhalla, calcul d'élévation et gradients
 * Conforme à la spécification docs/architecture/sovereign-valhalla-topographic-routing.md
 */

export interface LatLonElev {
  lat: number;
  lon: number;
  elevationM: number;
}

export interface ElevationProfile {
  roadDistanceKm: number;
  netDeltaHm: number;
  ascentM: number;
  descentM: number;
  maxGradientPct: number;
  meanGradientPct: number;
  gradientProfile: { segmentKm: number; gradientPct: number }[];
}

export interface RouteSanityResult {
  isValid: boolean;
  quality: 'OPTIMAL' | 'DEGRADED' | 'REJECTED';
  reason?: string;
}

/**
 * Décode la polyligne 3D Valhalla en précision 6 avec élévation (triplets lat, lon, elev).
 * Implémentation pure TypeScript sans dépendance binaire externe.
 */
export function decodePolyline6WithElevation(encoded: string): LatLonElev[] {
  const points: LatLonElev[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  let ele = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lon += (result & 1) ? ~(result >> 1) : (result >> 1);

    if (index < encoded.length) {
      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20 && index < encoded.length);
      ele += (result & 1) ? ~(result >> 1) : (result >> 1);
    }

    points.push({
      lat: Math.round((lat / 1e6) * 1e6) / 1e6,
      lon: Math.round((lon / 1e6) * 1e6) / 1e6,
      elevationM: ele,
    });
  }
  return points;
}

/**
 * Décode la polyligne 2D standard Valhalla (précision 6 : couples lat, lon).
 * Utilisé sur `trip.legs[].shape` avant enrichissement altimétrique via `POST /height`.
 */
export function decodePolyline6(encoded: string): Array<{ lat: number; lon: number }> {
  const points: Array<{ lat: number; lon: number }> = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    if (index >= encoded.length) break;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lon += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({
      lat: Math.round((lat / 1e6) * 1e6) / 1e6,
      lon: Math.round((lon / 1e6) * 1e6) / 1e6,
    });
  }

  return points;
}

/**
 * Encode des points (lat, lon, elevationM) en polyligne 6 Valhalla 3D.
 */
export function encodePolyline6WithElevation(points: LatLonElev[]): string {
  let output = '';
  let prevLat = 0;
  let prevLon = 0;
  let prevEle = 0;

  for (const pt of points) {
    const latInt = Math.round(pt.lat * 1e6);
    const lonInt = Math.round(pt.lon * 1e6);
    const eleInt = Math.round(pt.elevationM);

    output += encodeChunk(latInt - prevLat);
    output += encodeChunk(lonInt - prevLon);
    output += encodeChunk(eleInt - prevEle);

    prevLat = latInt;
    prevLon = lonInt;
    prevEle = eleInt;
  }

  return output;
}

function encodeChunk(val: number): string {
  let num = val < 0 ? ~(val << 1) : (val << 1);
  let chunk = '';
  while (num >= 0x20) {
    chunk += String.fromCharCode((0x20 | (num & 0x1f)) + 63);
    num >>= 5;
  }
  chunk += String.fromCharCode(num + 63);
  return chunk;
}

/**
 * Calcule la distance orthodromique (Haversine) en mètres entre deux coordonnées géographiques
 */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calcule le profil topographique complet : dénivelés, ascensions, déclivités et gradients
 */
export function computeElevationProfile(
  points: LatLonElev[],
  roadDistanceKm: number,
): ElevationProfile {
  if (points.length < 2) {
    return {
      roadDistanceKm,
      netDeltaHm: 0,
      ascentM: 0,
      descentM: 0,
      maxGradientPct: 0,
      meanGradientPct: 0,
      gradientProfile: [],
    };
  }

  let ascent = 0;
  let descent = 0;
  const gradientProfile: { segmentKm: number; gradientPct: number }[] = [];

  for (let i = 1; i < points.length; i++) {
    const dh = points[i].elevationM - points[i - 1].elevationM;
    if (dh > 0) {
      ascent += dh;
    } else {
      descent += -dh;
    }

    const dx = haversineMeters(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
    if (dx > 5) {
      gradientProfile.push({
        segmentKm: Math.round((dx / 1000) * 1000) / 1000,
        gradientPct: Math.round(((dh / dx) * 100) * 10) / 10,
      });
    }
  }

  const netDeltaHm = points[points.length - 1].elevationM - points[0].elevationM;
  const maxGradientPct =
    gradientProfile.length > 0
      ? Math.max(...gradientProfile.map((g) => Math.abs(g.gradientPct)))
      : 0;
  const meanGradientPct =
    roadDistanceKm > 0
      ? Math.round(((ascent + descent) / (roadDistanceKm * 1000)) * 100 * 10) / 10
      : 0;

  return {
    roadDistanceKm,
    netDeltaHm: Math.round(netDeltaHm),
    ascentM: Math.round(ascent),
    descentM: Math.round(descent),
    maxGradientPct: Math.round(maxGradientPct * 10) / 10,
    meanGradientPct,
    gradientProfile,
  };
}

/**
 * Contrôles qualité déterministes (sanity check anti-aberrations)
 */
export function validateRouteSanity(
  straightLineKm: number,
  valhallaKm: number,
): RouteSanityResult {
  if (valhallaKm <= 0 || !Number.isFinite(valhallaKm)) {
    return {
      isValid: false,
      quality: 'REJECTED',
      reason: 'Distance calculée nulle, négative ou non numérique.',
    };
  }

  if (valhallaKm < straightLineKm * 0.98) {
    return {
      isValid: false,
      quality: 'REJECTED',
      reason: `Distance routière (${valhallaKm} km) inférieure à la distance géodésique (${straightLineKm} km).`,
    };
  }

  if (valhallaKm > 3.0 * straightLineKm && straightLineKm > 20) {
    return {
      isValid: true,
      quality: 'DEGRADED',
      reason: `Détour important détecté (${valhallaKm} km pour ${straightLineKm} km vol d'oiseau). Route de montagne ou piste isolée.`,
    };
  }

  return { isValid: true, quality: 'OPTIMAL' };
}
