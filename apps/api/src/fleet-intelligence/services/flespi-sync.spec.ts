import { CanJ1939DecoderService } from './can-j1939-decoder.service';
import { TelemetryNormalizerService } from './telemetry-normalizer.service';
import { TelemetryStorageService } from './telemetry-storage.service';
import { EngineStateEnum, IngestionSource } from '../dto/telemetry-ingestion.dto';

describe('Flespi Stream Synchronization & Normalization (Unit)', () => {
  let normalizer: TelemetryNormalizerService;

  beforeEach(() => {
    normalizer = new TelemetryNormalizerService(new CanJ1939DecoderService());
  });

  it('normalise une trame Flespi GNSS standard (Teltonika / GT06) avec din.1 et vehicle.mileage', () => {
    const nowSec = Math.floor(Date.now() / 1000) - 5;
    const msg = {
      ident: '864200051122334',
      timestamp: nowSec,
      'position.latitude': 36.7538,
      'position.longitude': 3.0588,
      'position.altitude': 112,
      'position.speed': 72.5,
      'position.direction': 185,
      'position.satellites': 12,
      'position.hdop': 0.8,
      'gsm.signal.level': -71,
      'din.1': true,
      'vehicle.mileage': 142350.75,
      'external.powersource.voltage': 27.8,
      'fuel.level': 64.5,
    };

    expect(normalizer.validateFlespiMessage(msg)).toEqual({ valid: true });

    const evt = normalizer.fromFlespiMessage(msg, 'tenant-dz-1', 'asset-dz-1');
    expect(evt.sourceProvider).toBe(IngestionSource.FLESPI);
    expect(evt.deviceImei).toBe('864200051122334');
    expect(evt.latitude).toBe(36.7538);
    expect(evt.longitude).toBe(3.0588);
    expect(evt.speedKmh).toBe(72.5);
    expect(evt.ignitionOn).toBe(true);
    expect(evt.engineState).toBe(EngineStateEnum.ON);
    expect(evt.odometerKm).toBe(142350.75);
    expect(evt.batteryMv).toBe(27800);
    expect(evt.fuelLevelPct).toBe(64.5);
    expect(evt.ptoEngaged).toBe(false);
    expect(evt.extraIotSensors.satellitesCount).toBe(12);
    expect(evt.extraIotSensors.hdop).toBe(0.8);
    expect(evt.extraIotSensors.gsmSignalLevel).toBe(-71);
  });

  it('normalise les métriques J1939/CAN, DTC et PTO envoyées par Flespi', () => {
    const nowSec = Math.floor(Date.now() / 1000) - 2;
    const msg = {
      ident: '864200059876543',
      timestamp: nowSec,
      'position.latitude': 31.684,
      'position.longitude': 6.067,
      'position.speed': 0,
      'engine.ignition.status': true,
      'can.engine.rpm': 820,
      'can.engine.coolant.temperature': 91,
      'can.fuel.level': 52.3,
      'can.engine.oil.pressure': 380,
      'can.pto.status': true,
      'can.dtc': [{ code: 'SPN110-FMI0' }],
    };

    expect(normalizer.validateFlespiMessage(msg)).toEqual({ valid: true });

    const evt = normalizer.fromFlespiMessage(msg, 'tenant-dz-1', 'asset-dz-2');
    expect(evt.engineState).toBe(EngineStateEnum.IDLE);
    expect(evt.engineRpm).toBe(820);
    expect(evt.coolantTempC).toBe(91);
    expect(evt.oilPressureKpa).toBe(380);
    expect(evt.ptoEngaged).toBe(true);
    expect(evt.dtcCodes).toEqual(['SPN110-FMI0']);
  });

  it('normalise les métriques Sinocastel LT168L (can.engine.rpm.1, total.trip.mileage, can.mil.status)', () => {
    const nowSec = Math.floor(Date.now() / 1000) - 3;
    const msg = {
      ident: '168L1E2026008201',
      timestamp: nowSec,
      'position.latitude': 36.26017,
      'position.longitude': 2.22433,
      'position.speed': 42,
      'position.direction': 85,
      'position.satellites': 15,
      'engine.ignition.status': true,
      'can.engine.rpm.1': 1680,
      'total.trip.mileage': 6.032,
      'total.fuel.consumed': 12.4,
      'can.mil.status': true,
    };

    expect(normalizer.validateFlespiMessage(msg)).toEqual({ valid: true });
    const evt = normalizer.fromFlespiMessage(msg, 'tenant-dz-1', 'asset-kangoo');
    expect(evt.deviceImei).toBe('168L1E2026008201');
    expect(evt.engineRpm).toBe(1680);
    expect(evt.odometerKm).toBe(6.032);
    expect(evt.fuelUsedTotalL).toBe(12.4);
    expect(evt.extraIotSensors.milActive).toBe(true);
    expect(evt.extraIotSensors.satellitesCount).toBe(15);
  });

  it('rejette les coordonnées GPS nulles (0,0), hors bornes ou vitesses impossibles', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(
      normalizer.validateFlespiMessage({
        ident: '864200051122334',
        timestamp: nowSec,
        'position.latitude': 0,
        'position.longitude': 0,
      }).valid,
    ).toBe(false);

    expect(
      normalizer.validateFlespiMessage({
        ident: '864200051122334',
        timestamp: nowSec,
        'position.latitude': 36.75,
        'position.longitude': 3.05,
        'position.speed': 420,
      }),
    ).toEqual({ valid: false, reason: 'IMPOSSIBLE_SPEED' });

    expect(
      normalizer.validateFlespiMessage({
        ident: '864200051122334',
        timestamp: Math.floor(Date.now() / 1000) + 3600,
        'position.latitude': 36.75,
        'position.longitude': 3.05,
      }),
    ).toEqual({ valid: false, reason: 'INVALID_TIMESTAMP_WINDOW' });
  });

  it('resolveImeiToVehicle résout via telematics_devices + asset_device_bindings et rejette en cas d ambiguïté', async () => {
    const storage = new TelemetryStorageService();
    const mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    const mockRedis = {
      get: jest.fn().mockResolvedValue(null),
      setex: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      quit: jest.fn().mockResolvedValue('OK'),
    };
    const mockPgPool = {
      connect: jest.fn().mockResolvedValue(mockClient),
      end: jest.fn().mockResolvedValue(undefined),
    };

    (storage as any).redis = mockRedis;
    (storage as any).pgPool = mockPgPool;

    // 1. Cas nominal : 1 mapping actif telematics_devices -> asset_device_bindings -> assets
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({}) // set_config app.system_context
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ tenantId: 't-real', vehicleId: 'asset-real', deviceId: 'dev-real' }],
      })
      .mockResolvedValueOnce({}); // COMMIT

    const resolved = await storage.resolveImeiToVehicle('864200051122334');
    expect(resolved).toEqual({
      tenantId: 't-real',
      vehicleId: 'asset-real',
      deviceId: 'dev-real',
      targetTable: 'assets',
    });

    // 2. Cas ambigu (même IMEI actif sur >1 tenant/actif) -> rejet fail-closed
    mockClient.query.mockReset();
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({}) // set_config
      .mockResolvedValueOnce({
        rowCount: 2,
        rows: [
          { tenantId: 't-1', vehicleId: 'a-1', deviceId: 'd-1' },
          { tenantId: 't-2', vehicleId: 'a-2', deviceId: 'd-2' },
        ],
      })
      .mockResolvedValueOnce({}); // COMMIT

    const ambiguous = await storage.resolveImeiToVehicle('864200050011223');
    expect(ambiguous).toBeNull();

    await storage.onModuleDestroy();
  });

  it('décode les trames J1939 étendues (AdBlue, Turbo Boost, Freins Air, Boîte, FAP, TPMS) et OBD-II / BTP / Reefer', () => {
    const canDecoder = new CanJ1939DecoderService();

    // PGN 65270 IC1 (Boost Byte2=60 -> 120kPa, IntakeTemp Byte3=90 -> 50°C)
    // PGN 65110 AT1T1I (AdBlue Byte1=200 -> 80%)
    // PGN 65198 AIR1 (Brake1 Byte3=100 -> 800kPa, Brake2 Byte4=95 -> 760kPa)
    // PGN 64892 DPFC1 (Regen=1, Soot Byte2=110 -> 44%)
    const j1939 = canDecoder.decodeRawJ1939Frames({
      '18FEF600': 'FF3C5AFFFFFFFFFF',
      '18FE5600': 'C8FFFFFFFFFFFFFF',
      '18FEAE00': 'FFFF645FFFFFFFFF',
      '18FD7C00': 'F16EFFFFFFFFFFFF',
    });

    expect(j1939.metrics.boostPressureKpa).toBe(120);
    expect(j1939.metrics.intakeManifoldTempC).toBe(50);
    expect(j1939.metrics.defLevelPct).toBe(80);
    expect(j1939.metrics.brakeAirPressure1Kpa).toBe(800);
    expect(j1939.metrics.brakeAirPressure2Kpa).toBe(760);
    expect(j1939.metrics.dpfRegenActive).toBe(1);
    expect(j1939.metrics.dpfSootLoadPct).toBe(44);

    // Multi-métiers Flespi : OBD-II LCV + BTP Hydraulique + Reefer
    const nowSec = Math.floor(Date.now() / 1000) - 3;
    const multiNatureEvt = normalizer.fromFlespiMessage(
      {
        ident: '864200057778889',
        timestamp: nowSec,
        'position.latitude': 36.74,
        'position.longitude': 3.28,
        'obd.engine.rpm': 2100,
        'obd.maf': 42.5,
        'obd.throttle.position': 38,
        'obd.vin': 'VF1RFD00965432100',
        'can.hydraulic.oil.temperature': 74,
        'can.axle.weight': 11500,
        'refrigerator.temperature.1': -18.4,
        'door.open.status': false,
      },
      't-multi',
      'a-multi',
    );

    expect(multiNatureEvt.engineRpm).toBe(2100);
    expect(multiNatureEvt.axleWeightKg).toBe(11500);
    expect(multiNatureEvt.extraIotSensors.mafGs).toBe(42.5);
    expect(multiNatureEvt.extraIotSensors.throttlePct).toBe(38);
    expect(multiNatureEvt.extraIotSensors.vin).toBe('VF1RFD00965432100');
    expect(multiNatureEvt.extraIotSensors.hydraulicOilTempC).toBe(74);
    expect(multiNatureEvt.extraIotSensors.reeferTemp1C).toBe(-18.4);
    expect(multiNatureEvt.extraIotSensors.reeferDoorOpen).toBe(false);
  });
});

