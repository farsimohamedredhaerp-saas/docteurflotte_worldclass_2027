import { DatabaseService } from '../database/database.service';
import { MaintenanceLiveFramesService } from './maintenance-live-frames.service';

describe('MaintenanceLiveFramesService (GET /maintenance/live-frames)', () => {
  const createMockDb = (queryImpl: jest.Mock) =>
    ({
      withTenantContext: jest.fn(async (_t: string, fn: (c: { query: jest.Mock }) => unknown) =>
        fn({ query: queryImpl }),
      ),
    }) as unknown as DatabaseService;

  it('retourne les derni?res trames r?elles et calcule ?cart odom?tre', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM assets')) {
        return { rows: [{ id: 'a1', code: '06940-312-44', current_meter_value: 600400 }] };
      }
      if (sql.includes('FROM telemetry_events')) {
        return {
          rows: [{
            time: '2026-11-30T13:30:00.000Z',
            source_provider: 'traccar',
            speed_kmh: 72,
            ignition_on: true,
            engine_state: 'RUNNING',
            odometer_km: 600412.5,
            engine_rpm: 2100,
            coolant_temp_c: 89,
            battery_mv: 14100,
            fuel_level_pct: 65,
            oil_pressure_kpa: 380,
            dtc_codes: ['P0087'],
          }],
        };
      }
      return { rows: [] };
    });

    const svc = new MaintenanceLiveFramesService(createMockDb(query));
    const res = await svc.getLiveFrames('tenant-1', 'a1', 10);

    expect(res.assetCode).toBe('06940-312-44');
    expect(res.frames).toHaveLength(1);
    expect(res.frames[0].odometerDeltaKm).toBe(12.5);
    expect(res.frames[0].dtcCodes).toEqual(['P0087']);
  });

  it('valide la recette 60s ? 100% quand les 6 signaux vitaux sont re?us sans DTC', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM assets a')) {
        return { rows: [{ id: 'a1', code: '06940-312-44', unique_id: '356938035643809', model: 'OBD-II' }] };
      }
      if (sql.includes('FROM telemetry_events')) {
        return {
          rows: [{
            time: '2026-11-30T13:45:00.000Z',
            ignition_on: true,
            odometer_km: 600405,
            engine_rpm: 820,
            battery_mv: 14200,
            fuel_level_pct: 70,
            dtc_codes: [],
          }],
        };
      }
      return { rows: [] };
    });

    const svc = new MaintenanceLiveFramesService(createMockDb(query));
    const res = await svc.getCommissioningCheck('tenant-1', 'a1');

    expect(res.overallStatus).toBe('CERTIFIED');
    expect(res.scorePct).toBe(100);
    expect(res.checks).toHaveLength(6);
    expect(res.checks.every((c) => c.passed)).toBe(true);
  });
});
