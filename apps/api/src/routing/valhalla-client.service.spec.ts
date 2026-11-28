import { BadRequestException } from '@nestjs/common';
import { RouteCacheService } from './route-cache.service';
import { ValhallaClientService } from './valhalla-client.service';
import { decodePolyline6 } from './topographic-router';

function encodePolyline6Pairs(points: Array<{ lat: number; lon: number }>): string {
  const encodeSigned = (val: number): string => {
    let num = val < 0 ? ~(val << 1) : val << 1;
    let out = '';
    while (num >= 0x20) {
      out += String.fromCharCode((0x20 | (num & 0x1f)) + 63);
      num >>= 5;
    }
    out += String.fromCharCode(num + 63);
    return out;
  };

  let res = '';
  let prevLat = 0;
  let prevLon = 0;
  for (const pt of points) {
    const latInt = Math.round(pt.lat * 1e6);
    const lonInt = Math.round(pt.lon * 1e6);
    res += encodeSigned(latInt - prevLat);
    res += encodeSigned(lonInt - prevLon);
    prevLat = latInt;
    prevLon = lonInt;
  }
  return res;
}

describe('ValhallaClientService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('rejette les coordonnées hors du territoire algérien (protection SSRF / bornage DZ)', async () => {
    const service = new ValhallaClientService(new RouteCacheService());

    await expect(
      service.computeTruckRoute({
        origin: { lat: 48.8566, lon: 2.3522 }, // Paris (hors bornes Algérie)
        destination: { lat: 36.7538, lon: 3.0588 },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('calcule un itinéraire Poids Lourds via Valhalla /route + /height, décode la polyligne 2D et met en cache', async () => {
    const cache = new RouteCacheService();
    const service = new ValhallaClientService(cache);
    const routeShape = encodePolyline6Pairs([
      { lat: 36.7538, lon: 3.0588 },
      { lat: 36.4702, lon: 2.8288 },
      { lat: 36.1911, lon: 5.4137 },
    ]);

    const fetchMock = jest.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('/route')) {
        return {
          ok: true,
          json: async () => ({
            trip: {
              summary: { length: 298.4, time: 14400 },
              legs: [{ shape: routeShape, maneuvers: [{}, {}] }],
            },
          }),
        } as Response;
      }
      if (u.endsWith('/height')) {
        return {
          ok: true,
          json: async () => ({
            range_height: [
              [0, 50],
              [150000, 920],
              [298400, 1080],
            ],
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL ${u}`);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const first = await service.computeTruckRoute({
      origin: { lat: 36.7538, lon: 3.0588 },
      destination: { lat: 36.1911, lon: 5.4137 },
      truckOptions: { weightTons: 40, heightM: 4.1, hazmat: false },
      excludePolygonsGeoJson: [
        {
          type: 'Polygon',
          coordinates: [
            [
              [3.01, 36.71],
              [3.09, 36.71],
              [3.09, 36.78],
              [3.01, 36.78],
              [3.01, 36.71],
            ],
          ],
        },
      ],
    });

    expect(first.routingSource).toBe('VALHALLA');
    expect(first.cached).toBe(false);
    expect(first.distanceKm).toBe(298.4);
    expect(first.durationMinutes).toBe(240);
    expect(first.polylinePoints).toHaveLength(3);
    expect(first.elevationProfile.ascentM).toBe(1030);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Deuxième appel identique -> hit cache (0 fetch supplémentaire)
    const second = await service.computeTruckRoute({
      origin: { lat: 36.7538, lon: 3.0588 },
      destination: { lat: 36.1911, lon: 5.4137 },
      truckOptions: { weightTons: 40, heightM: 4.1, hazmat: false },
      excludePolygonsGeoJson: [
        {
          type: 'Polygon',
          coordinates: [
            [
              [3.01, 36.71],
              [3.09, 36.71],
              [3.09, 36.78],
              [3.01, 36.78],
              [3.01, 36.71],
            ],
          ],
        },
      ],
    });
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('bascule proprement en DEGRADED_FALLBACK lorsque Valhalla est injoignable', async () => {
    const service = new ValhallaClientService(new RouteCacheService());
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;

    const result = await service.computeTruckRoute({
      origin: { lat: 36.7538, lon: 3.0588 },
      destination: { lat: 35.6971, lon: -0.6308 },
    });

    expect(result.routingSource).toBe('DEGRADED_FALLBACK');
    expect(result.distanceKm).toBeGreaterThan(350);
    expect(result.sanity.quality).toBe('DEGRADED');
  });

  it('résout automatiquement la pente routière autour d un point via /height', async () => {
    const service = new ValhallaClientService(new RouteCacheService());
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        range_height: [
          [0, 310],
          [50, 314],
          [100, 318],
        ],
      }),
    })) as unknown as typeof fetch;

    const grade = await service.getRoadGradeAtPoint(36.32, 2.76, 0);
    expect(grade.source).toBe('VALHALLA');
    expect(grade.roadGradePercent).toBeGreaterThan(7.0);
    expect(grade.elevationM).toBe(314);
  });

  it('décode correctement une polyligne 2D Valhalla précision 6', () => {
    const encoded = encodePolyline6Pairs([
      { lat: 36.7538, lon: 3.0588 },
      { lat: 35.6971, lon: -0.6308 },
    ]);
    const decoded = decodePolyline6(encoded);
    expect(decoded).toHaveLength(2);
    expect(decoded[0].lat).toBeCloseTo(36.7538, 4);
    expect(decoded[1].lon).toBeCloseTo(-0.6308, 4);
  });

  it('calcule une matrice origines-destinations via Valhalla /sources_to_targets et met en cache', async () => {
    const service = new ValhallaClientService(new RouteCacheService());
    const fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        sources_to_targets: [
          [
            { distance: 49.8, time: 2820 },
            { distance: 298.4, time: 14400 },
          ],
        ],
      }),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const matrix = await service.getMatrix(
      [{ lat: 36.7538, lon: 3.0588 }],
      [
        { lat: 36.4702, lon: 2.8288 },
        { lat: 36.1911, lon: 5.4137 },
      ],
    );

    expect(matrix.routingSource).toBe('VALHALLA');
    expect(matrix.distancesKm[0]).toEqual([49.8, 298.4]);
    expect(matrix.durationsMinutes[0]).toEqual([47, 240]);

    const cached = await service.getMatrix(
      [{ lat: 36.7538, lon: 3.0588 }],
      [
        { lat: 36.4702, lon: 2.8288 },
        { lat: 36.1911, lon: 5.4137 },
      ],
    );
    expect(cached.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('complète les cellules null de /sources_to_targets (> max_matrix_distance) sans renvoyer -1', async () => {
    const service = new ValhallaClientService(new RouteCacheService());
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        sources_to_targets: [[{ distance: 52.1, time: 2400 }, { distance: null, time: null }]],
      }),
    })) as unknown as typeof fetch;

    const matrix = await service.getMatrix(
      [{ lat: 36.7538, lon: 3.0588 }],
      [
        { lat: 36.4702, lon: 2.8288 },
        { lat: 22.785, lon: 5.5228 }, // Tamanrasset (> 1500 km)
      ],
    );

    expect(matrix.distancesKm[0][0]).toBe(52.1);
    expect(matrix.distancesKm[0][1]).toBeGreaterThan(1500);
    expect(matrix.durationsMinutes[0][1]).toBeGreaterThan(1000);
  });
});

