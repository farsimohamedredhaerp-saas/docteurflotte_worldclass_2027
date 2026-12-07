import { BadRequestException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { TelemetryIngestionController } from './telemetry-ingestion.controller';

describe('TelemetryIngestionController — authentification des webhooks', () => {
  const originalEnv = { ...process.env };

  const storage = {
    resolveImeiToVehicle: jest.fn(),
    persistCanonicalEvent: jest.fn(),
    persistCanonicalEventBatch: jest.fn(),
    claimIngestionIdempotency: jest.fn().mockResolvedValue(true),
    getGatewayRuntimeConfig: jest.fn(),
  };
  const normalizer = {
    fromTraccarWebhook: jest.fn(),
    fromMode0VirtualEvent: jest.fn(),
    fromFlespiMessage: jest.fn(),
    stripCanFieldsForGpsOnly: jest.fn((evt: any) => ({
      ...evt,
      engineRpm: null,
      coolantTempC: null,
      fuelLevelPct: null,
      extraIotSensors: {},
    })),
    extractFlespiImei: jest.fn((msg: any) => String(msg.ident ?? msg['device.ident'] ?? '').trim()),
    validateFlespiMessage: jest.fn(() => ({ valid: true })),
  };

  const traccarPayload = { device: { uniqueId: '123456789012345' } } as any;

  let controller: TelemetryIngestionController;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.TRACCAR_WEBHOOK_SECRET;
    delete process.env.FLESPI_WEBHOOK_TOKEN;
    storage.getGatewayRuntimeConfig.mockResolvedValue({
      providerType: 'FLESPI_FAILOVER',
      ingestionEnabled: true,
      canDecodingEnabled: true,
      ingestionMode: 'GPS_AND_CAN',
      webhookTokenHash: null,
    });
    controller = new TelemetryIngestionController(normalizer as any, storage as any);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('refuse le webhook Traccar en production quand aucun secret n\'est configuré', async () => {
    process.env.NODE_ENV = 'production';

    await expect(
      controller.ingestTraccarWebhook(traccarPayload, undefined),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(storage.resolveImeiToVehicle).not.toHaveBeenCalled();
  });

  it('refuse un jeton invalide quand un secret est configuré', async () => {
    process.env.NODE_ENV = 'production';
    process.env.TRACCAR_WEBHOOK_SECRET = 'mock_webhook_secret_for_test_0123456789';

    await expect(
      controller.ingestTraccarWebhook(traccarPayload, 'mauvais-jeton'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(storage.resolveImeiToVehicle).not.toHaveBeenCalled();
  });

  it('accepte un jeton valide et poursuit vers la résolution de l\'IMEI', async () => {
    process.env.NODE_ENV = 'production';
    const mockValidSecret = 'mock_webhook_secret_for_test_0123456789';
    process.env.TRACCAR_WEBHOOK_SECRET = mockValidSecret;
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-1', vehicleId: 'v-1' });
    normalizer.fromTraccarWebhook.mockReturnValue({ id: 'evt-1' });

    await expect(
      controller.ingestTraccarWebhook(
        traccarPayload,
        mockValidSecret,
      ),
    ).resolves.toEqual({ id: 'evt-1' });
    expect(storage.persistCanonicalEvent).toHaveBeenCalledTimes(1);
  });

  it('reste permissif hors production sans secret (développement local)', async () => {
    process.env.NODE_ENV = 'development';
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-1', vehicleId: 'v-1' });
    normalizer.fromTraccarWebhook.mockReturnValue({ id: 'evt-2' });

    await expect(
      controller.ingestTraccarWebhook(traccarPayload, undefined),
    ).resolves.toEqual({ id: 'evt-2' });
  });

  it('protège mode0-virtual par JWT/RolesGuard et force req.tenantId au lieu du body', async () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      TelemetryIngestionController.prototype.ingestMode0VirtualEvent,
    );
    expect(Array.isArray(guards)).toBe(true);
    expect(guards.length).toBeGreaterThanOrEqual(1);

    normalizer.fromMode0VirtualEvent.mockReturnValue({
      tenantId: 'tenant-jwt-real',
      vehicleId: 'v-1',
    });

    const result = await controller.ingestMode0VirtualEvent(
      { tenantId: 'tenant-jwt-real' } as any,
      { tenantId: 'tenant-spoofed', vehicleId: 'v-1' } as any,
    );

    expect(normalizer.fromMode0VirtualEvent).toHaveBeenCalledWith(
      { tenantId: 'tenant-spoofed', vehicleId: 'v-1' },
      'tenant-jwt-real',
    );
    expect(storage.persistCanonicalEvent).toHaveBeenCalledTimes(1);
    expect(result.tenantId).toBe('tenant-jwt-real');
  });

  it('rejette mode0-virtual si req.tenantId est absent', async () => {
    await expect(
      controller.ingestMode0VirtualEvent({} as any, { vehicleId: 'v-1' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('ignore la persistance d’un webhook Traccar rejoué (idempotence)', async () => {
    process.env.NODE_ENV = 'development';
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-1', vehicleId: 'v-1' });
    normalizer.fromTraccarWebhook.mockReturnValue({ time: '2026-11-26T08:00:00Z' });
    storage.claimIngestionIdempotency.mockResolvedValueOnce(false);

    await controller.ingestTraccarWebhook(
      { device: { uniqueId: '123456789012345' }, position: { id: 99, fixTime: '2026-11-26T08:00:00Z' } } as any,
      undefined,
    );

    expect(storage.persistCanonicalEvent).not.toHaveBeenCalled();
  });

  it('refuse le webhook Flespi en production quand FLESPI_WEBHOOK_TOKEN est absent', async () => {
    process.env.NODE_ENV = 'production';

    await expect(
      controller.ingestFlespiFailoverStream([{ ident: '864200051234567' }], undefined, undefined),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepte le format natif tableau JSON Flespi avec Authorization: FlespiToken', async () => {
    process.env.NODE_ENV = 'production';
    process.env.FLESPI_WEBHOOK_TOKEN = 'flespi_secret_token_2027';
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-1', vehicleId: 'asset-1' });
    normalizer.fromFlespiMessage.mockReturnValue({
      time: '2026-11-27T12:00:00.000Z',
      tenantId: 't-1',
      vehicleId: 'asset-1',
      deviceImei: '864200051234567',
    });

    const result = await controller.ingestFlespiFailoverStream(
      [
        {
          ident: '864200051234567',
          timestamp: 1795780800,
          'position.latitude': 36.7538,
          'position.longitude': 3.0588,
          'position.speed': 64,
        },
      ],
      undefined,
      'FlespiToken flespi_secret_token_2027',
    );

    expect(result).toHaveLength(1);
    expect(storage.resolveImeiToVehicle).toHaveBeenCalledWith('864200051234567');
    expect(storage.persistCanonicalEventBatch).toHaveBeenCalledTimes(1);
  });

  it('accepte aussi le format encapsulé { messages: [...] } avec x-flespi-token', async () => {
    process.env.NODE_ENV = 'production';
    process.env.FLESPI_WEBHOOK_TOKEN = 'flespi_secret_token_2027';
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-2', vehicleId: 'asset-2' });
    normalizer.fromFlespiMessage.mockReturnValue({
      time: '2026-11-27T12:05:00.000Z',
      tenantId: 't-2',
      vehicleId: 'asset-2',
      deviceImei: '864200059999999',
    });

    const result = await controller.ingestFlespiFailoverStream(
      {
        messages: [
          {
            ident: '864200059999999',
            timestamp: 1795781100,
            'position.latitude': 35.697,
            'position.longitude': -0.6308,
          },
        ],
      },
      'flespi_secret_token_2027',
      undefined,
    );

    expect(result).toHaveLength(1);
    expect(storage.persistCanonicalEventBatch).toHaveBeenCalledTimes(1);
  });

  it('rejette un payload Flespi structurellement invalide (400 Bad Request)', async () => {
    process.env.NODE_ENV = 'development';

    await expect(
      controller.ingestFlespiFailoverStream({ foo: 'bar' }, undefined, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ignore un boîtier Flespi inconnu ou non appairé sans créer de device implicite', async () => {
    process.env.NODE_ENV = 'development';
    storage.resolveImeiToVehicle.mockResolvedValue(null);

    const result = await controller.ingestFlespiFailoverStream(
      [
        {
          ident: '860000000000001',
          timestamp: 1795781100,
          'position.latitude': 36.75,
          'position.longitude': 3.05,
        },
      ],
      undefined,
      undefined,
    );

    expect(result).toEqual([]);
    expect(storage.persistCanonicalEventBatch).not.toHaveBeenCalled();
  });

  it('retourne 503 ServiceUnavailable si la base de données échoue lors de la résolution IMEI (pas de fausse quarantaine)', async () => {
    process.env.NODE_ENV = 'development';
    const storageWithDiag = {
      ...storage,
      resolveImeiToVehicle: jest.fn().mockResolvedValue(null),
      resolveImeiDiagnostic: jest.fn().mockResolvedValue({
        status: 'DB_ERROR',
        errorCode: '28P01',
        errorMessage: 'password authentication failed for user "df_runtime_app"',
        messageFr: 'Erreur base de données lors de la vérification du boîtier.',
      }),
    };
    const evidenceMock = { quarantineTelemetry: jest.fn() };
    const ctrl = new TelemetryIngestionController(normalizer as any, storageWithDiag as any, evidenceMock as any);

    await expect(
      ctrl.ingestTraccarWebhook({ device: { uniqueId: '168L1E2026008201' } } as any, undefined),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(evidenceMock.quarantineTelemetry).not.toHaveBeenCalled();
  });

  it('quarantaine avec raison explicite DEVICE_NOT_MOUNTED_ON_VEHICLE quand le module est attribué mais non embarqué', async () => {
    process.env.NODE_ENV = 'development';
    const storageWithDiag = {
      ...storage,
      resolveImeiToVehicle: jest.fn().mockResolvedValue(null),
      resolveImeiDiagnostic: jest.fn().mockResolvedValue({
        status: 'DEVICE_NOT_MOUNTED_ON_VEHICLE',
        tenantId: 't-1',
        deviceId: 'dev-1',
        messageFr: 'Module GPS 168L1E2026008201 attribué à l organisation mais non embarqué sur un véhicule actif.',
      }),
    };
    const evidenceMock = { quarantineTelemetry: jest.fn().mockResolvedValue(null) };
    const ctrl = new TelemetryIngestionController(normalizer as any, storageWithDiag as any, evidenceMock as any);

    const res = await ctrl.ingestFlespiFailoverStream(
      [{ ident: '168L1E2026008201', timestamp: 1795781100, 'position.latitude': 36.75, 'position.longitude': 3.05 }],
      undefined,
      undefined,
    );

    expect(res).toEqual([]);
    expect(evidenceMock.quarantineTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'FLESPI',
        tenantId: 't-1',
        externalDeviceId: '168L1E2026008201',
        quarantineReason: 'DEVICE_NOT_MOUNTED_ON_VEHICLE',
      }),
    );
  });

  it('valide le token Flespi configuré via Admin DB (hash SHA-256) même sans variable .env', async () => {
    process.env.NODE_ENV = 'production';
    const dbToken = 'df_admin_configured_secret_token_2027';
    const dbHash = crypto.createHash('sha256').update(dbToken).digest('hex');

    storage.getGatewayRuntimeConfig.mockResolvedValueOnce({
      providerType: 'FLESPI_FAILOVER',
      ingestionEnabled: true,
      canDecodingEnabled: true,
      ingestionMode: 'GPS_AND_CAN',
      webhookTokenHash: dbHash,
    });
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-db', vehicleId: 'a-db' });
    normalizer.fromFlespiMessage.mockReturnValue({
      time: '2026-11-27T12:10:00.000Z',
      tenantId: 't-db',
      vehicleId: 'a-db',
      deviceImei: '864200051234567',
    });

    const result = await controller.ingestFlespiFailoverStream(
      [{ ident: '864200051234567', timestamp: 1795781400, 'position.latitude': 36.75, 'position.longitude': 3.05 }],
      dbToken,
      undefined,
    );

    expect(result).toHaveLength(1);
    expect(storage.persistCanonicalEventBatch).toHaveBeenCalledTimes(1);
  });

  it('refuse une passerelle désactivée dans les paramètres Admin (503 ServiceUnavailable)', async () => {
    storage.getGatewayRuntimeConfig.mockResolvedValueOnce({
      providerType: 'FLESPI_FAILOVER',
      ingestionEnabled: false,
      canDecodingEnabled: true,
      ingestionMode: 'GPS_AND_CAN',
      webhookTokenHash: null,
    });

    await expect(
      controller.ingestFlespiFailoverStream([{ ident: '864200051234567' }], undefined, undefined),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('supprime les métriques CAN lorsque le mode Admin est configuré en GPS_ONLY', async () => {
    storage.getGatewayRuntimeConfig.mockResolvedValueOnce({
      providerType: 'FLESPI_FAILOVER',
      ingestionEnabled: true,
      canDecodingEnabled: false,
      ingestionMode: 'GPS_ONLY',
      webhookTokenHash: null,
    });
    storage.resolveImeiToVehicle.mockResolvedValue({ tenantId: 't-1', vehicleId: 'a-1' });
    normalizer.fromFlespiMessage.mockReturnValue({
      time: '2026-11-27T12:10:00.000Z',
      tenantId: 't-1',
      vehicleId: 'a-1',
      deviceImei: '864200051234567',
      engineRpm: 1650,
      coolantTempC: 92,
      fuelLevelPct: 70,
      extraIotSensors: { dpfSootLoadPct: 40 },
    });

    const result = await controller.ingestFlespiFailoverStream(
      [{ ident: '864200051234567', timestamp: 1795781400, 'position.latitude': 36.75, 'position.longitude': 3.05 }],
      undefined,
      undefined,
    );

    expect(normalizer.stripCanFieldsForGpsOnly).toHaveBeenCalledTimes(1);
    expect(result[0].engineRpm).toBeNull();
    expect(result[0].coolantTempC).toBeNull();
  });
});
