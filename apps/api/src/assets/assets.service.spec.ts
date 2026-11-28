import { Test, TestingModule } from '@nestjs/testing';
import { AssetsService } from './assets.service';
import { DatabaseService } from '../database/database.service';
import {
  AssetCategory,
  AssetStatus,
  MeterSource,
  MeterType,
  UserRole,
} from '@docteurflotte/contracts';

describe('AssetsService (Unit)', () => {
  let service: AssetsService;
  let mockDatabaseService: any;
  let mockClient: any;

  beforeEach(async () => {
    mockClient = {
      query: jest.fn(),
    };

    mockDatabaseService = {
      withTenantContext: jest.fn(async (tenantId, cb) => cb(mockClient)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssetsService,
        {
          provide: DatabaseService,
          useValue: mockDatabaseService,
        },
      ],
    }).compile();

    service = module.get<AssetsService>(AssetsService);
  });

  it('createAsset crée un actif et calcule le seuil préventif initial', async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ data_origin: 'USER_ENTRY' }] }) // SELECT data_origin
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'asset-1',
            tenant_id: 'tenant-1',
            name: 'Scania R450',
            code: 'PL-16-001-DZ',
            category: AssetCategory.HEAVY_TRUCK,
            status: AssetStatus.OPERATIONAL,
            primary_meter_type: MeterType.ODOMETER_KM,
            current_meter_value: 100000,
            maintenance_interval_value: 10000,
            next_maintenance_meter_value: 110000,
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      }) // INSERT INTO assets
      .mockResolvedValueOnce({ rows: [] }); // INSERT INTO meter_readings

    const asset = await service.createAsset('tenant-1', {
      name: 'Scania R450',
      code: 'PL-16-001-DZ',
      category: AssetCategory.HEAVY_TRUCK,
      primaryMeterType: MeterType.ODOMETER_KM,
      initialMeterValue: 100000,
      maintenanceIntervalValue: 10000,
    });

    expect(asset.id).toBe('asset-1');
    expect(asset.currentMeterValue).toBe(100000);
    expect(asset.nextMaintenanceMeterValue).toBe(110000);
  });

  it('recordMeterReading rejette un recul anormal de compteur sous alerte', async () => {
    // Actif avec compteur actuel = 100000
    mockClient.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: 'asset-1',
            tenant_id: 'tenant-1',
            current_meter_value: 100000,
            primary_meter_type: MeterType.ODOMETER_KM,
            next_maintenance_meter_value: 110000,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ alert_thresholds: { odometerRollbackToleranceKm: 5 } }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'reading-1',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            meter_type: MeterType.ODOMETER_KM,
            value: 95000,
            source: MeterSource.MANUAL,
            recorded_at: new Date(),
            is_validated: false,
            validation_error: 'METER_ROLLBACK_DETECTED',
          },
        ],
      });

    // Relevé avec 95000 km (recul de 5000 km, supérieur à la tolérance de 5 km)
    const res = await service.recordMeterReading('tenant-1', 'asset-1', {
      meterType: MeterType.ODOMETER_KM,
      value: 95000,
    });

    expect(res.success).toBe(false);
    expect(res.rollbackDetected).toBe(true);
    expect(res.currentValue).toBe(100000); // Le compteur courant n'a pas été écrasé
  });

  it('recordMeterReading déclenche un ordre de travail préventif lors du franchissement du seuil', async () => {
    // Compteur à 109 000 km avec seuil d'entretien à 110 000 km
    mockClient.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: 'asset-1',
            tenant_id: 'tenant-1',
            current_meter_value: 109000,
            primary_meter_type: MeterType.ODOMETER_KM,
            next_maintenance_meter_value: 110000,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ alert_thresholds: { odometerRollbackToleranceKm: 0 } }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'reading-2',
            tenant_id: 'tenant-1',
            asset_id: 'asset-1',
            meter_type: MeterType.ODOMETER_KM,
            value: 110500,
            source: MeterSource.MANUAL,
            recorded_at: new Date(),
            is_validated: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // UPDATE assets SET current_meter_value
      .mockResolvedValueOnce({ rows: [] }) // INSERT INTO work_orders
      .mockResolvedValueOnce({ rows: [] }); // UPDATE assets SET status = MAINTENANCE_REQUIRED

    // Nouveau relevé à 110 500 km (franchissement du seuil 110 000 km)
    const res = await service.recordMeterReading('tenant-1', 'asset-1', {
      meterType: MeterType.ODOMETER_KM,
      value: 110500,
    });

    expect(res.success).toBe(true);
    expect(res.rollbackDetected).toBe(false);
    expect(res.maintenanceTriggered).toBe(true);
    expect(res.currentValue).toBe(110500);
  });

  it('createAsset avec telematicsImei crée le boîtier, l appaire à l actif et pousse vers les passerelles', async () => {
    const mockGatewaySync: any = {
      assertImeiAvailableForTenant: jest.fn().mockResolvedValue(undefined),
      pushDeviceToConfiguredGateways: jest
        .fn()
        .mockResolvedValue({ pushedProviders: ['TRACCAR_SELF_HOSTED'], warnings: [] }),
    };
    const mockStorage: any = {
      invalidateImeiCache: jest.fn().mockResolvedValue(undefined),
    };
    const svcWithSync = new AssetsService(mockDatabaseService, mockGatewaySync, mockStorage);

    mockClient.query
      .mockResolvedValueOnce({ rows: [{ data_origin: 'USER_ENTRY' }] }) // SELECT data_origin
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'asset-2',
            tenant_id: 'tenant-1',
            name: 'Renault K480',
            code: '16-48000-00',
            category: AssetCategory.HEAVY_TRUCK,
            status: AssetStatus.OPERATIONAL,
            primary_meter_type: MeterType.ODOMETER_KM,
            current_meter_value: 0,
            maintenance_interval_value: 20000,
            next_maintenance_meter_value: 20000,
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      }) // INSERT INTO assets
      .mockResolvedValueOnce({ rows: [] }) // INSERT INTO meter_readings
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'dev-99',
            tenant_id: 'tenant-1',
            unique_id: '864200051234567',
            name: 'GPS 16-48000-00 (Renault K480)',
            model: 'Teltonika FMC650',
            status: 'ONLINE',
            attributes: {},
            created_at: new Date(),
          },
        ],
      }) // INSERT INTO telematics_devices
      .mockResolvedValueOnce({ rows: [] }) // UPDATE old bindings
      .mockResolvedValueOnce({ rows: [] }); // INSERT asset_device_bindings

    const created = await svcWithSync.createAsset('tenant-1', {
      name: 'Renault K480',
      code: '16-48000-00',
      category: AssetCategory.HEAVY_TRUCK,
      primaryMeterType: MeterType.ODOMETER_KM,
      initialMeterValue: 0,
      maintenanceIntervalValue: 20000,
      telematicsImei: '864200051234567',
      telematicsDeviceModel: 'Teltonika FMC650',
      syncToGateways: true,
    });

    expect(created.id).toBe('asset-2');
    expect(created.boundDevice?.uniqueId).toBe('864200051234567');
    expect(mockGatewaySync.assertImeiAvailableForTenant).toHaveBeenCalledWith(
      'tenant-1',
      '864200051234567',
    );
    expect(mockStorage.invalidateImeiCache).toHaveBeenCalledWith('864200051234567');
    expect(mockGatewaySync.pushDeviceToConfiguredGateways).toHaveBeenCalledTimes(1);
  });

  it('createAsset rejette telematicsImei libre si appelé par un tenant non PLATFORM_ADMIN', async () => {
    const svc = new AssetsService(mockDatabaseService);
    await expect(
      svc.createAsset(
        'tenant-1',
        {
          name: 'Renault Kangoo',
          code: '06940-312-44',
          category: AssetCategory.ROAD_VEHICLE,
          primaryMeterType: MeterType.ODOMETER_KM,
          initialMeterValue: 1000,
          telematicsImei: '860264050390591',
        },
        { actorRole: UserRole.TENANT_ADMIN, actorEmail: 'tenant@df.dz' },
      ),
    ).rejects.toThrow(/administrateur SaaS/i);
  });
});
