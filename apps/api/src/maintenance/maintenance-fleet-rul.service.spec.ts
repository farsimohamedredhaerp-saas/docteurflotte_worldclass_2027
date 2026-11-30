import { AssetCategory, MeterType } from '@docteurflotte/contracts';
import { DatabaseService } from '../database/database.service';
import { MaintenanceFleetRulService } from './maintenance-fleet-rul.service';

describe('MaintenanceFleetRulService (GET /maintenance/fleet-rul)', () => {
  const createMockDb = (queryImpl: jest.Mock) =>
    ({
      withTenantContext: jest.fn(async (_tenantId: string, fn: (client: { query: jest.Mock }) => unknown) =>
        fn({ query: queryImpl }),
      ),
    }) as unknown as DatabaseService;

  it('retourne une flotte vide proprement quand aucun actif n existe (zéro véhicule fictif)', async () => {
    const query = jest.fn().mockResolvedValueOnce({ rows: [] });
    const service = new MaintenanceFleetRulService(createMockDb(query));

    const res = await service.getFleetRul('tenant-empty');

    expect(res.source).toBe('POSTGRESQL_LIVE');
    expect(res.assetCount).toBe(0);
    expect(res.assets).toEqual([]);
    expect(res.summary.averageHealthScore).toBe(0);
  });

  it('calcule le RUL serveur depuis les relevés réels meter_readings et pénalise avec les signaux Gate 2', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM assets a')) {
        return {
          rows: [
            {
              id: 'asset-1',
              name: 'Renault Kangoo III',
              code: '06940-312-44',
              category: AssetCategory.ROAD_VEHICLE,
              brand: 'Renault',
              model: 'Kangoo III',
              year: 2026,
              primary_meter_type: MeterType.ODOMETER_KM,
              current_meter_value: 600400,
              maintenance_interval_value: 10000,
              next_maintenance_meter_value: 602000,
              bound_device_model: 'Teltonika FMB920',
              created_at: '2026-01-01T00:00:00.000Z',
            },
          ],
        };
      }
      if (sql.includes('FROM meter_readings')) {
        return {
          rows: [
            {
              asset_id: 'asset-1',
              min_val: 590400,
              max_val: 600400,
              first_at: '2026-10-01T00:00:00.000Z',
              last_at: '2026-11-20T00:00:00.000Z',
              reading_count: 12,
            },
          ],
        };
      }
      if (sql.includes('FROM work_orders')) {
        return {
          rows: [
            {
              asset_id: 'asset-1',
              completed_at: '2026-10-15T00:00:00.000Z',
              trigger_meter_value: 592000,
            },
          ],
        };
      }
      if (sql.includes('FROM signal_rule_executions')) {
        return {
          rows: [
            {
              asset_id: 'asset-1',
              rule_id: 'RULE_T01_CUSUM',
              signal_code: 'SPN-100-FMI-1',
            },
          ],
        };
      }
      if (sql.includes('FROM asset_vhi_history')) {
        return {
          rows: [
            {
              asset_id: 'asset-1',
              verification_status: 'VERIFIED',
            },
          ],
        };
      }
      return { rows: [] };
    });

    const service = new MaintenanceFleetRulService(createMockDb(query));
    const res = await service.getFleetRul('tenant-1');

    expect(res.assetCount).toBe(1);
    const asset = res.assets[0];
    expect(asset.registrationNumber).toBe('06940-312-44');
    expect(asset.usageBasis).toBe('MEASURED_READINGS');
    expect(asset.avgDailyKm).toBe(200);
    expect(asset.activeDtcs).toEqual(['SPN-100-FMI-1']);
    expect(asset.activeSignalCount).toBe(1);
    expect(asset.vhiVerificationStatus).toBe('VERIFIED');
    expect(asset.subsystems.ENGINE).toBeDefined();
    expect(asset.subsystems.FILTRATION).toBeDefined();
    expect(asset.globalHealthScore).toBeGreaterThanOrEqual(0);
    expect(asset.globalHealthScore).toBeLessThanOrEqual(100);
  });
});
