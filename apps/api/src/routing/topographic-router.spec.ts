import {
  decodePolyline6WithElevation,
  encodePolyline6WithElevation,
  computeElevationProfile,
  validateRouteSanity,
  haversineMeters,
  LatLonElev,
} from './topographic-router';

describe('TopographicRouter & Valhalla 3D Elevation Algorithm', () => {
  it('should encode and decode polyline6 with 3D elevation losslessly', () => {
    const points: LatLonElev[] = [
      { lat: 36.7538, lon: 3.0588, elevationM: 24 }, // Alger Port
      { lat: 36.4212, lon: 3.2845, elevationM: 486 }, // Montée
      { lat: 36.2541, lon: 4.1205, elevationM: 878 }, // Col de Beni Slimane
      { lat: 36.1898, lon: 5.4103, elevationM: 1080 }, // Sétif
    ];

    const encoded = encodePolyline6WithElevation(points);
    expect(typeof encoded).toBe('string');
    expect(encoded.length).toBeGreaterThan(10);

    const decoded = decodePolyline6WithElevation(encoded);
    expect(decoded).toHaveLength(4);

    expect(decoded[0].lat).toBeCloseTo(36.7538, 4);
    expect(decoded[0].lon).toBeCloseTo(3.0588, 4);
    expect(decoded[0].elevationM).toBe(24);

    expect(decoded[3].lat).toBeCloseTo(36.1898, 4);
    expect(decoded[3].lon).toBeCloseTo(5.4103, 4);
    expect(decoded[3].elevationM).toBe(1080);
  });

  it('should compute elevation profile (Alger -> Sétif: netDeltaHm +1056m, positive ascent and descent)', () => {
    const points: LatLonElev[] = [
      { lat: 36.7538, lon: 3.0588, elevationM: 24 }, // Alger
      { lat: 36.5000, lon: 3.5000, elevationM: 300 }, // +276m
      { lat: 36.3500, lon: 4.0000, elevationM: 878 }, // +578m
      { lat: 36.3000, lon: 4.5000, elevationM: 734 }, // -144m descent
      { lat: 36.1898, lon: 5.4103, elevationM: 1080 }, // +346m -> Net = 1080 - 24 = 1056m
    ];

    const profile = computeElevationProfile(points, 320.4);

    expect(profile.roadDistanceKm).toBe(320.4);
    expect(profile.netDeltaHm).toBe(1056);
    expect(profile.ascentM).toBe(276 + 578 + 346); // 1200m
    expect(profile.descentM).toBe(144);
    expect(profile.maxGradientPct).toBeGreaterThan(0);
    expect(profile.gradientProfile.length).toBe(4);
  });

  it('should handle reverse descent (Sétif -> Alger: negative net delta and high brake dissipation potential)', () => {
    const points: LatLonElev[] = [
      { lat: 36.1898, lon: 5.4103, elevationM: 1080 }, // Sétif
      { lat: 36.3000, lon: 4.5000, elevationM: 734 },
      { lat: 36.3500, lon: 4.0000, elevationM: 878 },
      { lat: 36.5000, lon: 3.5000, elevationM: 300 },
      { lat: 36.7538, lon: 3.0588, elevationM: 24 }, // Alger
    ];

    const profile = computeElevationProfile(points, 320.4);
    expect(profile.netDeltaHm).toBe(-1056);
    expect(profile.descentM).toBe(1200);
    expect(profile.ascentM).toBe(144);
  });

  describe('Route Sanity Checks', () => {
    it('should validate optimal routes', () => {
      const res = validateRouteSanity(270, 320.4);
      expect(res.isValid).toBe(true);
      expect(res.quality).toBe('OPTIMAL');
    });

    it('should reject impossible routes where road is significantly shorter than straight line', () => {
      const res = validateRouteSanity(270, 200);
      expect(res.isValid).toBe(false);
      expect(res.quality).toBe('REJECTED');
    });

    it('should flag suspicious detours (> 3x straight line) as DEGRADED without rejecting', () => {
      const res = validateRouteSanity(30, 100);
      expect(res.isValid).toBe(true);
      expect(res.quality).toBe('DEGRADED');
    });

    it('should reject non-positive or NaN values', () => {
      expect(validateRouteSanity(100, 0).isValid).toBe(false);
      expect(validateRouteSanity(100, -10).isValid).toBe(false);
      expect(validateRouteSanity(100, NaN).isValid).toBe(false);
    });
  });

  it('should compute Haversine distance with high accuracy', () => {
    // Distance Alger (36.7538, 3.0588) to Sétif (36.1898, 5.4103) is ~219 km vol d'oiseau
    const distMeters = haversineMeters(36.7538, 3.0588, 36.1898, 5.4103);
    const distKm = distMeters / 1000;
    expect(distKm).toBeGreaterThan(210);
    expect(distKm).toBeLessThan(230);
  });
});
