import { DatabaseService } from '../database/database.service';
import { MaintenanceEnterpriseImpactService } from './maintenance-enterprise-impact.service';

describe('MaintenanceEnterpriseImpactService (GET /maintenance/enterprise-impact)', () => {
  it('agrège les coûts réels, le capital stock CUMP et sépare ESTIMATED vs VERIFIED', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM tenant_settings')) return { rows: [{ currency: 'DZD' }] };
      if (sql.includes('FROM assets')) {
        return { rows: [{ id: 'a1', code: '06940-312-44', name: 'Kangoo', brand: 'Renault', model: 'Kangoo III', status: 'OPERATIONAL' }] };
      }
      if (sql.includes('FROM work_orders')) {
        return { rows: [{ asset_id: 'a1', spent: 25000, downtime: 3.5 }] };
      }
      if (sql.includes('FROM decision_recommendations')) {
        return { rows: [{ asset_id: 'a1', action_cost: 25000, inaction_risk: 110000, net_savings: 85000 }] };
      }
      if (sql.includes('FROM operational_outcomes')) {
        return { rows: [{ asset_id: 'a1', verified_val: 92000, expected_val: 0 }] };
      }
      if (sql.includes('FROM parts_inventory')) {
        return { rows: [{ cap: 450000, skus: 12 }] };
      }
      if (sql.includes('FROM maintenance_budgets')) {
        return { rows: [{ total_budget: 1500000 }] };
      }
      return { rows: [] };
    });

    const db = {
      withTenantContext: jest.fn(async (_t: string, fn: (c: { query: jest.Mock }) => unknown) => fn({ query })),
    } as unknown as DatabaseService;

    const svc = new MaintenanceEnterpriseImpactService(db);
    const res = await svc.getEnterpriseImpact('tenant-1');

    expect(res.summary.totalPreventiveSpentDzd).toBe(25000);
    expect(res.summary.verifiedSavingsDzd).toBe(92000);
    expect(res.summary.expectedSavingsDzd).toBe(85000);
    expect(res.summary.inventoryCapitalDzd).toBe(450000);
    expect(res.summary.fleetAvailabilityPct).toBe(100);
    expect(res.vehicles[0].valueBasis).toBe('VERIFIED');
  });
});
