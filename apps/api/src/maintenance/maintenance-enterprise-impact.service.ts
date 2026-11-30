import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface VehicleEnterpriseImpactItem {
  assetId: string;
  registrationNumber: string;
  makeModel: string;
  status: string;
  preventiveSpentDzd: number;
  inactionRiskDzd: number;
  expectedSavingsDzd: number;
  verifiedSavingsDzd: number;
  roiRatio: number;
  downtimeHours: number;
  valueBasis: 'VERIFIED' | 'ESTIMATED' | 'NO_DATA';
}

export interface EnterpriseImpactResponse {
  currency: string;
  source: 'POSTGRESQL_LIVE';
  summary: {
    assetCount: number;
    fleetAvailabilityPct: number;
    totalPreventiveSpentDzd: number;
    expectedSavingsDzd: number;
    verifiedSavingsDzd: number;
    inventoryCapitalDzd: number;
    activeSkuCount: number;
    totalDowntimeHours: number;
    annualBudgetDzd: number;
  };
  vehicles: VehicleEnterpriseImpactItem[];
}

@Injectable()
export class MaintenanceEnterpriseImpactService {
  constructor(private readonly db: DatabaseService) {}

  async getEnterpriseImpact(tenantId: string): Promise<EnterpriseImpactResponse> {
    return this.db.withTenantContext(tenantId, async (client) => {
      let currency = 'DZD';
      try {
        await client.query('SAVEPOINT sp_ei_curr');
        const cRes = await client.query('SELECT currency FROM tenant_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]);
        if (cRes.rows[0]?.currency) currency = String(cRes.rows[0].currency);
        await client.query('RELEASE SAVEPOINT sp_ei_curr');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_curr').catch(() => undefined);
      }

      const assetsRes = await client.query(
        'SELECT id, code, name, brand, model, status FROM assets WHERE tenant_id = $1 ORDER BY created_at DESC',
        [tenantId],
      );
      const assets = assetsRes.rows || [];

      const woByAsset = new Map<string, { spent: number; downtime: number }>();
      try {
        await client.query('SAVEPOINT sp_ei_wo');
        const woRes = await client.query(
          'SELECT asset_id::text AS asset_id, COALESCE(SUM(COALESCE(total_cost, COALESCE(labor_cost, 0) + COALESCE(parts_cost, 0))), 0) AS spent, COALESCE(SUM(COALESCE(downtime_hours, 0)), 0) AS downtime FROM work_orders WHERE tenant_id = $1 GROUP BY asset_id',
          [tenantId],
        );
        for (const r of woRes.rows || []) {
          woByAsset.set(String(r.asset_id), { spent: Number(r.spent ?? 0), downtime: Number(r.downtime ?? 0) });
        }
        await client.query('RELEASE SAVEPOINT sp_ei_wo');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_wo').catch(() => undefined);
      }

      const decByAsset = new Map<string, { actionCost: number; inactionRisk: number; expectedSavings: number }>();
      try {
        await client.query('SAVEPOINT sp_ei_dec');
        const decRes = await client.query(
          'SELECT asset_id::text AS asset_id, COALESCE(SUM(COALESCE(estimated_action_cost, 0)), 0) AS action_cost, COALESCE(SUM(COALESCE(cost_inaction_risk, 0)), 0) AS inaction_risk, COALESCE(SUM(COALESCE(net_expected_savings, 0)), 0) AS net_savings FROM decision_recommendations WHERE tenant_id = $1 GROUP BY asset_id',
          [tenantId],
        );
        for (const r of decRes.rows || []) {
          decByAsset.set(String(r.asset_id), {
            actionCost: Number(r.action_cost ?? 0),
            inactionRisk: Number(r.inaction_risk ?? 0),
            expectedSavings: Number(r.net_savings ?? 0),
          });
        }
        await client.query('RELEASE SAVEPOINT sp_ei_dec');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_dec').catch(() => undefined);
      }

      const outByAsset = new Map<string, { verified: number; expected: number }>();
      try {
        await client.query('SAVEPOINT sp_ei_out');
        const outRes = await client.query(
          "SELECT asset_id::text AS asset_id, COALESCE(SUM(CASE WHEN status = 'VERIFIED' THEN COALESCE(verified_value, 0) ELSE 0 END), 0) AS verified_val, COALESCE(SUM(CASE WHEN status <> 'VERIFIED' AND status <> 'REFUTED' THEN COALESCE(expected_value, 0) ELSE 0 END), 0) AS expected_val FROM operational_outcomes WHERE tenant_id = $1 AND asset_id IS NOT NULL GROUP BY asset_id",
          [tenantId],
        );
        for (const r of outRes.rows || []) {
          outByAsset.set(String(r.asset_id), { verified: Number(r.verified_val ?? 0), expected: Number(r.expected_val ?? 0) });
        }
        await client.query('RELEASE SAVEPOINT sp_ei_out');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_out').catch(() => undefined);
      }

      let inventoryCapitalDzd = 0;
      let activeSkuCount = 0;
      try {
        await client.query('SAVEPOINT sp_ei_inv');
        const invRes = await client.query(
          'SELECT COALESCE(SUM(COALESCE(total_quantity_in_stock, 0) * COALESCE(average_weighted_cost_dzd, 0)), 0) AS cap, COUNT(*) AS skus FROM parts_inventory WHERE tenant_id = $1 AND is_active = TRUE',
          [tenantId],
        );
        inventoryCapitalDzd = Math.round(Number(invRes.rows[0]?.cap ?? 0));
        activeSkuCount = Number(invRes.rows[0]?.skus ?? 0);
        await client.query('RELEASE SAVEPOINT sp_ei_inv');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_inv').catch(() => undefined);
      }

      let annualBudgetDzd = 0;
      try {
        await client.query('SAVEPOINT sp_ei_bud');
        const budRes = await client.query(
          'SELECT COALESCE(SUM(budget_amount), 0) AS total_budget FROM maintenance_budgets WHERE tenant_id = $1 AND period_year = $2',
          [tenantId, new Date().getFullYear()],
        );
        annualBudgetDzd = Math.round(Number(budRes.rows[0]?.total_budget ?? 0));
        await client.query('RELEASE SAVEPOINT sp_ei_bud');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ei_bud').catch(() => undefined);
      }

      let totalPreventiveSpentDzd = 0;
      let expectedSavingsDzd = 0;
      let verifiedSavingsDzd = 0;
      let totalDowntimeHours = 0;
      let operationalCount = 0;

      const vehicles: VehicleEnterpriseImpactItem[] = assets.map((a: Record<string, unknown>) => {
        const id = String(a.id);
        const wo = woByAsset.get(id) || { spent: 0, downtime: 0 };
        const dec = decByAsset.get(id) || { actionCost: 0, inactionRisk: 0, expectedSavings: 0 };
        const out = outByAsset.get(id) || { verified: 0, expected: 0 };
        const status = String(a.status || 'OPERATIONAL');
        if (status === 'OPERATIONAL' || status === 'IN_SERVICE') operationalCount++;

        const preventiveSpentDzd = Math.round(wo.spent);
        const expected = Math.round(dec.expectedSavings + out.expected);
        const verified = Math.round(out.verified);
        const denom = preventiveSpentDzd > 0 ? preventiveSpentDzd : dec.actionCost;
        const roiRatio = denom > 0 ? Number(((verified > 0 ? verified : dec.inactionRisk) / denom).toFixed(1)) : 0;

        totalPreventiveSpentDzd += preventiveSpentDzd;
        expectedSavingsDzd += expected;
        verifiedSavingsDzd += verified;
        totalDowntimeHours += wo.downtime;

        return {
          assetId: id,
          registrationNumber: String(a.code || a.name || id),
          makeModel: [a.brand, a.model].filter(Boolean).join(' ') || String(a.name || 'Actif'),
          status,
          preventiveSpentDzd,
          inactionRiskDzd: Math.round(dec.inactionRisk),
          expectedSavingsDzd: expected,
          verifiedSavingsDzd: verified,
          roiRatio,
          downtimeHours: Number(wo.downtime.toFixed(1)),
          valueBasis: verified > 0 ? 'VERIFIED' : expected > 0 || preventiveSpentDzd > 0 ? 'ESTIMATED' : 'NO_DATA',
        };
      });

      const fleetAvailabilityPct = assets.length > 0 ? Math.round((operationalCount / assets.length) * 100) : 0;

      return {
        currency,
        source: 'POSTGRESQL_LIVE',
        summary: {
          assetCount: assets.length,
          fleetAvailabilityPct,
          totalPreventiveSpentDzd,
          expectedSavingsDzd,
          verifiedSavingsDzd,
          inventoryCapitalDzd,
          activeSkuCount,
          totalDowntimeHours: Number(totalDowntimeHours.toFixed(1)),
          annualBudgetDzd,
        },
        vehicles,
      };
    });
  }
}
