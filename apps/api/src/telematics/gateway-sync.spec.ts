import { ConflictException } from '@nestjs/common';
import { DeviceStatus } from '@docteurflotte/contracts';
import { encryptGatewaySecret, decryptGatewaySecret } from '../common/secret-crypto.util';
import { GatewaySyncService } from './gateway-sync.service';
import { TraccarAdapterService } from './traccar-adapter.service';
import { CanJ1939DecoderService } from '../fleet-intelligence/services/can-j1939-decoder.service';
import { TelemetryNormalizerService } from '../fleet-intelligence/services/telemetry-normalizer.service';

describe('SecretCryptoUtil & GatewaySyncService (Unit)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('chiffre et déchiffre un jeton API en AES-256-GCM sans exposer le clair', () => {
    const secret = 'fl_rest_token_mock_test_987654'; // mock
    const encrypted = encryptGatewaySecret(secret);

    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(decryptGatewaySecret(encrypted)).toBe(secret);
    expect(decryptGatewaySecret('corrupted')).toBeNull();
  });

  it('assertImeiAvailableForTenant rejette un IMEI déjà attribué à un autre tenant', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ tenant_id: 'other-tenant' }] }) // SELECT
        .mockResolvedValue({ rows: [] }), // COMMIT / fallback
      release: jest.fn(),
    };
    const mockDb: any = {
      getPool: () => ({ connect: jest.fn().mockResolvedValue(mockClient) }),
    };

    const service = new GatewaySyncService(mockDb, new TraccarAdapterService());
    await expect(
      service.assertImeiAvailableForTenant('tenant-a', '864200051234567'),
    ).rejects.toThrow(ConflictException);
  });

  it('syncDevicesForTenant importe Traccar et Flespi en filtrant les IMEI d autres tenants', async () => {
    const encFlespi = encryptGatewaySecret('flespi-secret-token-123456');
    const encTraccar = encryptGatewaySecret('traccar-secret-token-123456');

    const poolQuery = jest.fn().mockImplementation((sql: string) => {
      if (sql.includes('FROM platform_telematics_gateways')) {
        return Promise.resolve({
          rows: [
            {
              id: 'gw-traccar',
              provider_type: 'TRACCAR_SELF_HOSTED',
              endpoint_url: 'http://localhost:8085',
              api_port: 8085,
              is_active_gateway: true,
              rest_sync_enabled: true,
              rest_api_token_enc: encTraccar,
              rest_api_username: null,
            },
            {
              id: 'gw-flespi',
              provider_type: 'FLESPI_FAILOVER',
              endpoint_url: 'https://flespi.io',
              api_port: 443,
              is_active_gateway: false,
              rest_sync_enabled: true,
              rest_api_token_enc: encFlespi,
              flespi_default_device_type_id: 11,
              flespi_stream_id: 42,
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const ownershipClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({
          rows: [{ unique_id: '864200099999999', tenant_id: 'tenant-b' }],
        }) // SELECT existing owners
        .mockResolvedValueOnce({ rows: [] }), // COMMIT
      release: jest.fn(),
    };

    const tenantClient = { query: jest.fn().mockResolvedValue({ rows: [] }) };
    const mockDb: any = {
      getPool: () => ({
        query: poolQuery,
        connect: jest.fn().mockResolvedValue(ownershipClient),
      }),
      withTenantContext: jest.fn(async (_t: string, cb: any) => cb(tenantClient)),
    };

    global.fetch = jest.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/devices')) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 10, uniqueId: '864200011111111', name: 'Scania Traccar', status: 'online' },
            { id: 11, uniqueId: '864200099999999', name: 'Other Tenant Box', status: 'online' },
          ],
        } as any);
      }
      if (String(url).includes('/gw/devices/all')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            result: [
              {
                id: 501,
                name: 'Flespi Box 01',
                device_type_id: 11,
                configuration: { ident: '864200022222222' },
                connected: true,
              },
            ],
          }),
        } as any);
      }
      return Promise.resolve({ ok: false, status: 404 } as any);
    }) as any;

    const mockStorage: any = { invalidateImeiCache: jest.fn() };
    const service = new GatewaySyncService(mockDb, new TraccarAdapterService(), mockStorage);

    const report = await service.syncDevicesForTenant('tenant-a');
    expect(report.totalDevicesSynced).toBe(2);

    const traccar = report.providers.find((p) => p.provider === 'TRACCAR_SELF_HOSTED')!;
    expect(traccar.pulledCount).toBe(2);
    expect(traccar.createdInDbCount).toBe(1);
    expect(traccar.skippedCrossTenantCount).toBe(1);

    const flespi = report.providers.find((p) => p.provider === 'FLESPI_FAILOVER')!;
    expect(flespi.pulledCount).toBe(1);
    expect(flespi.createdInDbCount).toBe(1);
    expect(mockStorage.invalidateImeiCache).toHaveBeenCalledTimes(2);
  });

  it('pushDeviceToConfiguredGateways crée les boîtiers côté Traccar et Flespi (+ stream)', async () => {
    const encFlespi = encryptGatewaySecret('flespi-secret-token-123456');
    const encTraccar = encryptGatewaySecret('traccar-secret-token-123456');

    const mockDb: any = {
      getPool: () => ({
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: 'gw-traccar',
              provider_type: 'TRACCAR_SELF_HOSTED',
              endpoint_url: 'http://localhost:8085',
              api_port: 8085,
              is_active_gateway: true,
              rest_sync_enabled: true,
              rest_api_token_enc: encTraccar,
            },
            {
              id: 'gw-flespi',
              provider_type: 'FLESPI_FAILOVER',
              endpoint_url: 'https://flespi.io',
              api_port: 443,
              is_active_gateway: false,
              rest_sync_enabled: true,
              rest_api_token_enc: encFlespi,
              flespi_default_device_type_id: 11,
              flespi_stream_id: 77,
            },
          ],
        }),
      }),
      withTenantContext: jest.fn(async (_t: string, cb: any) =>
        cb({ query: jest.fn().mockResolvedValue({ rows: [] }) }),
      ),
    };

    const fetchCalls: string[] = [];
    global.fetch = jest.fn().mockImplementation((url: string, init?: any) => {
      const u = String(url);
      fetchCalls.push(`${init?.method || 'GET'} ${u}`);
      if (u.includes('/api/devices?uniqueId=')) {
        return Promise.resolve({ ok: true, json: async () => [] } as any);
      }
      if (u.endsWith('/api/devices') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 88, uniqueId: '864200033333333', name: 'Tracker 03' }),
        } as any);
      }
      if (u.includes('/gw/devices/configuration.ident=')) {
        return Promise.resolve({ ok: true, json: async () => ({ result: [] }) } as any);
      }
      if (u.endsWith('/gw/devices') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ result: [{ id: 909, device_type_id: 11 }] }),
        } as any);
      }
      if (u.includes('/gw/streams/77/devices/909')) {
        return Promise.resolve({ ok: true, json: async () => ({ result: [] }) } as any);
      }
      return Promise.resolve({ ok: false, status: 404 } as any);
    }) as any;

    const service = new GatewaySyncService(mockDb, new TraccarAdapterService());
    const res = await service.pushDeviceToConfiguredGateways('tenant-a', {
      id: 'dev-3',
      tenantId: 'tenant-a',
      uniqueId: '864200033333333',
      name: 'Tracker 03',
      model: 'Teltonika FMB920',
      status: DeviceStatus.ONLINE,
      createdAt: new Date().toISOString(),
    });

    expect(res.pushedProviders).toEqual(['TRACCAR_SELF_HOSTED', 'FLESPI_FAILOVER']);
    expect(res.warnings).toEqual([]);
    expect(fetchCalls.some((c) => c.includes('POST https://flespi.io/gw/streams/77/devices/909'))).toBe(true);
  });

  it('pollFlespiTelemetryIfEnabled tire les derniers messages Flespi pour les boîtiers appairés et les met en micro-batch', async () => {
    const encFlespi = encryptGatewaySecret('flespi-secret-token-123456');
    const mockDb: any = {
      getPool: () => ({
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              id: 'gw-flespi',
              provider_type: 'FLESPI_FAILOVER',
              endpoint_url: 'https://flespi.io',
              api_port: 443,
              is_active_gateway: true,
              rest_sync_enabled: true,
              rest_api_token_enc: encFlespi,
            },
          ],
        }),
      }),
    };

    const nowSec = Math.floor(Date.now() / 1000) - 10;
    global.fetch = jest.fn().mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes('/gw/devices/all')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            result: [
              {
                id: 9526736,
                name: 'kangoo reda',
                configuration: { ident: '168L1E2026008201' },
                connected: true,
                last_active: nowSec,
              },
            ],
          }),
        } as any);
      }
      if (u.includes('/gw/devices/9526736/messages')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            result: [
              {
                ident: '168L1E2026008201',
                timestamp: nowSec,
                'position.latitude': 36.26017,
                'position.longitude': 2.22433,
                'position.speed': 48,
                'can.engine.rpm.1': 1750,
                'total.trip.mileage': 6.032,
              },
            ],
          }),
        } as any);
      }
      return Promise.resolve({ ok: false, status: 404 } as any);
    }) as any;

    const mockStorage: any = {
      resolveImeiToVehicle: jest.fn().mockResolvedValue({
        tenantId: 'tenant-a',
        vehicleId: 'asset-kangoo',
        deviceId: 'dev-kangoo',
      }),
      claimIngestionIdempotency: jest.fn().mockResolvedValue(true),
      enqueueCanonicalEventBatch: jest.fn().mockResolvedValue(1),
    };
    const normalizer = new TelemetryNormalizerService(new CanJ1939DecoderService());
    const service = new GatewaySyncService(mockDb, new TraccarAdapterService(), mockStorage, normalizer);

    const firstCount = await service.pollFlespiTelemetryIfEnabled();
    expect(firstCount).toBe(1);
    expect(mockStorage.enqueueCanonicalEventBatch).toHaveBeenCalledTimes(1);
    const batch = mockStorage.enqueueCanonicalEventBatch.mock.calls[0][0];
    expect(batch[0].latitude).toBe(36.26017);
    expect(batch[0].engineRpm).toBe(1750);
    expect(batch[0].odometerKm).toBe(6.032);

    // Un 2e appel sans nouvelle activité sur Flespi ne doit pas re-interroger /messages
    const secondCount = await service.pollFlespiTelemetryIfEnabled();
    expect(secondCount).toBe(0);
    expect(mockStorage.enqueueCanonicalEventBatch).toHaveBeenCalledTimes(1);
  });
});

