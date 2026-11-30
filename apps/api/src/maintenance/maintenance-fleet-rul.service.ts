import { Injectable } from '@nestjs/common';
import {
  AssetCategory,
  MeterType,
  calculateRul,
  type RulCalculationResult,
  type SubsystemType,
} from '@docteurflotte/contracts';
import { DatabaseService } from '../database/database.service';

export type MaintenanceAssetCategory40 =
  | 'HEAVY_TRUCK'
  | 'CONSTRUCTION_MACHINERY_BTP'
  | 'LIGHT_COMMERCIAL'
  | 'GENERATOR';

export interface FleetRulAssetRecord {
  id: string;
  vin: string;
  registrationNumber: string;
  assetCategory: MaintenanceAssetCategory40;
  make: string;
  model: string;
  year: number;
  engineModel: string;
  protocolType: 'SAE_J1939' | 'OBD2_CAN' | 'OPENDBC_CUSTOM';
  currentOdometerKm: number;
  currentEngineHours: number;
  idleHours: number;
  avgDailyKm: number;
  avgDailyEngineHours: number;
  severeDutyFactor: number;
  globalHealthScore: number;
  subsystems: Record<SubsystemType, RulCalculationResult>;
  activeDtcs: string[];
  usageBasis: 'MEASURED_READINGS' | 'BASELINE_ESTIMATE';
  lastCompletedServiceAt: string | null;
  vhiVerificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'UNAVAILABLE';
  activeSignalCount: number;
}

export interface FleetRulResponse {
  tenantId: string;
  computedAt: string;
  source: 'POSTGRESQL_LIVE';
  assetCount: number;
  summary: {
    criticalCount: number;
    attentionCount: number;
    optimalCount: number;
    averageHealthScore: number;
  };
  assets: FleetRulAssetRecord[];
}

interface AssetRow {
  id: string;
  name: string;
  code: string;
  category: AssetCategory;
  brand?: string | null;
  model?: string | null;
  year?: number | string | null;
  primary_meter_type: MeterType;
  current_meter_value: number | string;
  maintenance_interval_value?: number | string | null;
  next_maintenance_meter_value?: number | string | null;
  bound_device_model?: string | null;
  created_at: string | Date;
}

interface ReadingRateRow {
  asset_id: string;
  min_val: number | string;
  max_val: number | string;
  first_at: string | Date;
  last_at: string | Date;
  reading_count: number | string;
}

interface LastWorkOrderRow {
  asset_id: string;
  completed_at: string | Date;
  trigger_meter_value?: number | string | null;
}

interface ActiveSignalRow {
  asset_id: string;
  rule_id: string;
  signal_code?: string | null;
}

interface LatestVhiRow {
  asset_id: string;
  verification_status: string;
}

const SUBSYSTEMS: SubsystemType[] = [
  'ENGINE',
  'HYDRAULICS',
  'TRANSMISSION',
  'BRAKES_APS',
  'COOLING',
  'FILTRATION',
  'TIRES_TRACKS',
];

function mapCategoryTo40(category: AssetCategory): MaintenanceAssetCategory40 {
  switch (category) {
    case AssetCategory.HEAVY_TRUCK:
      return 'HEAVY_TRUCK';
    case AssetCategory.CONSTRUCTION_EQUIPMENT:
      return 'CONSTRUCTION_MACHINERY_BTP';
    case AssetCategory.INDUSTRIAL_MACHINE:
    case AssetCategory.TECHNICAL_DEVICE:
      return 'GENERATOR';
    default:
      return 'LIGHT_COMMERCIAL';
  }
}

@Injectable()
export class MaintenanceFleetRulService {
  constructor(private readonly db: DatabaseService) {}

  async getFleetRul(
    tenantId: string,
    categoryFilter?: string,
  ): Promise<FleetRulResponse> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const assetParams: unknown[] = [tenantId];
      let categorySql = '';
      if (categoryFilter && categoryFilter !== 'ALL') {
        assetParams.push(categoryFilter);
        categorySql = ` AND a.category = $${assetParams.length}`;
      }

      const assetsRes = await client.query(
        `SELECT
           a.id, a.name, a.code, a.category, a.brand, a.model, a.year,
           a.primary_meter_type, a.current_meter_value,
           a.maintenance_interval_value, a.next_maintenance_meter_value,
           a.created_at,
           td.model AS bound_device_model
         FROM assets a
         LEFT JOIN LATERAL (
           SELECT b.device_id
           FROM asset_device_bindings b
           WHERE b.tenant_id = a.tenant_id
             AND b.asset_id = a.id
             AND b.is_active = TRUE
           ORDER BY b.bound_at DESC
           LIMIT 1
         ) ab ON TRUE
         LEFT JOIN telematics_devices td
           ON td.id = ab.device_id AND td.tenant_id = a.tenant_id
         WHERE a.tenant_id = $1${categorySql}
         ORDER BY a.created_at DESC`,
        assetParams,
      );

      const assetRows = (assetsRes.rows || []) as AssetRow[];
      if (assetRows.length === 0) {
        return {
          tenantId,
          computedAt: new Date().toISOString(),
          source: 'POSTGRESQL_LIVE',
          assetCount: 0,
          summary: {
            criticalCount: 0,
            attentionCount: 0,
            optimalCount: 0,
            averageHealthScore: 0,
          },
          assets: [],
        };
      }

      const assetIds = assetRows.map((a) => a.id);

      // 1. Taux d'usage journalier réel depuis meter_readings (90 derniers jours)
      const readingsMap = new Map<string, ReadingRateRow>();
      try {
        await client.query('SAVEPOINT sp_fleet_rul_readings');
        const readingsRes = await client.query(
          `SELECT
             asset_id,
             MIN(value) AS min_val,
             MAX(value) AS max_val,
             MIN(recorded_at) AS first_at,
             MAX(recorded_at) AS last_at,
             COUNT(*) AS reading_count
           FROM meter_readings
           WHERE tenant_id = $1
             AND asset_id = ANY($2::uuid[])
             AND is_validated = TRUE
             AND recorded_at >= NOW() - INTERVAL '90 days'
           GROUP BY asset_id`,
          [tenantId, assetIds],
        );
        for (const row of (readingsRes.rows || []) as ReadingRateRow[]) {
          readingsMap.set(row.asset_id, row);
        }
        await client.query('RELEASE SAVEPOINT sp_fleet_rul_readings');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_fleet_rul_readings').catch(() => undefined);
      }

      // 2. Dernier ordre de travail clôturé par actif
      const lastWoMap = new Map<string, LastWorkOrderRow>();
      try {
        await client.query('SAVEPOINT sp_fleet_rul_wo');
        const woRes = await client.query(
          `SELECT DISTINCT ON (asset_id)
             asset_id,
             completed_at,
             trigger_meter_value
           FROM work_orders
           WHERE tenant_id = $1
             AND asset_id = ANY($2::uuid[])
             AND status = 'COMPLETED'
             AND completed_at IS NOT NULL
           ORDER BY asset_id, completed_at DESC`,
          [tenantId, assetIds],
        );
        for (const row of (woRes.rows || []) as LastWorkOrderRow[]) {
          lastWoMap.set(row.asset_id, row);
        }
        await client.query('RELEASE SAVEPOINT sp_fleet_rul_wo');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_fleet_rul_wo').catch(() => undefined);
      }

      // 3. Signaux actifs Gate 2 (signal_rule_executions sur 30 jours)
      const signalsByAsset = new Map<string, string[]>();
      try {
        await client.query('SAVEPOINT sp_fleet_rul_signals');
        const sigRes = await client.query(
          `SELECT DISTINCT
             asset_id::text AS asset_id,
             rule_id,
             COALESCE(output_payload->>'dtcCode', rule_id) AS signal_code
           FROM signal_rule_executions
           WHERE tenant_id = $1
             AND asset_id IS NOT NULL
             AND outcome = 'SIGNAL_EMITTED'
             AND executed_at >= NOW() - INTERVAL '30 days'`,
          [tenantId],
        );
        for (const row of (sigRes.rows || []) as ActiveSignalRow[]) {
          const code = row.signal_code || row.rule_id;
          const existing = signalsByAsset.get(row.asset_id) || [];
          if (!existing.includes(code)) {
            existing.push(code);
          }
          signalsByAsset.set(row.asset_id, existing);
        }
        await client.query('RELEASE SAVEPOINT sp_fleet_rul_signals');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_fleet_rul_signals').catch(() => undefined);
      }

      // 4. Statut de vérification VHI Gate 7 (asset_vhi_history)
      const vhiStatusMap = new Map<string, 'VERIFIED' | 'PENDING_VERIFICATION'>();
      try {
        await client.query('SAVEPOINT sp_fleet_rul_vhi');
        const vhiRes = await client.query(
          `SELECT DISTINCT ON (asset_id)
             asset_id::text AS asset_id,
             verification_status
           FROM asset_vhi_history
           WHERE tenant_id = $1
             AND asset_id = ANY($2::uuid[])
           ORDER BY asset_id, recorded_at DESC`,
          [tenantId, assetIds],
        );
        for (const row of (vhiRes.rows || []) as LatestVhiRow[]) {
          if (row.verification_status === 'VERIFIED') {
            vhiStatusMap.set(row.asset_id, 'VERIFIED');
          } else {
            vhiStatusMap.set(row.asset_id, 'PENDING_VERIFICATION');
          }
        }
        await client.query('RELEASE SAVEPOINT sp_fleet_rul_vhi');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_fleet_rul_vhi').catch(() => undefined);
      }

      const nowMs = Date.now();
      let criticalCount = 0;
      let attentionCount = 0;
      let optimalCount = 0;

      const computedAssets: FleetRulAssetRecord[] = assetRows.map((row) => {
        const isHoursMeter = row.primary_meter_type === MeterType.ENGINE_HOURS;
        const currentMeter = Number(row.current_meter_value ?? 0);
        const currentOdometerKm = isHoursMeter ? 0 : currentMeter;
        const currentEngineHours = isHoursMeter ? currentMeter : 0;
        const assetCategory = mapCategoryTo40(row.category);

        const defaultInterval = isHoursMeter ? 500 : 30000;
        const oemInterval =
          row.maintenance_interval_value && Number(row.maintenance_interval_value) > 0
            ? Number(row.maintenance_interval_value)
            : defaultInterval;

        const lastWo = lastWoMap.get(row.id);
        let deltaMeter: number;
        if (
          row.next_maintenance_meter_value !== null &&
          row.next_maintenance_meter_value !== undefined
        ) {
          const nextMeter = Number(row.next_maintenance_meter_value);
          deltaMeter = Math.max(0, oemInterval - (nextMeter - currentMeter));
        } else if (lastWo?.trigger_meter_value != null) {
          deltaMeter = Math.max(0, currentMeter - Number(lastWo.trigger_meter_value));
        } else {
          deltaMeter = currentMeter % oemInterval;
        }

        const lastServiceMs = lastWo?.completed_at
          ? new Date(lastWo.completed_at).getTime()
          : new Date(row.created_at).getTime();
        const deltaDays = Math.max(0, Math.floor((nowMs - lastServiceMs) / 86_400_000));

        // Calcul du taux journalier réel depuis meter_readings
        const rateRow = readingsMap.get(row.id);
        let usageBasis: 'MEASURED_READINGS' | 'BASELINE_ESTIMATE' = 'BASELINE_ESTIMATE';
        let avgDailyKm = 150;
        let avgDailyEngineHours = 6;

        if (rateRow && Number(rateRow.reading_count) >= 2) {
          const spanDays =
            (new Date(rateRow.last_at).getTime() - new Date(rateRow.first_at).getTime()) /
            86_400_000;
          const deltaVal = Number(rateRow.max_val) - Number(rateRow.min_val);
          if (spanDays >= 1 && deltaVal > 0) {
            usageBasis = 'MEASURED_READINGS';
            const dailyRate = Math.max(1, Number((deltaVal / spanDays).toFixed(1)));
            if (isHoursMeter) {
              avgDailyEngineHours = Math.min(24, dailyRate);
            } else {
              avgDailyKm = dailyRate;
            }
          }
        }

        const activeDtcs = signalsByAsset.get(row.id) || [];
        const dtcPenalties = activeDtcs.map((code) => ({
          code,
          penalty: code.includes('SPN-100') || code.includes('CRITICAL') ? 0.3 : 0.15,
        }));

        const severeDutyFactor =
          assetCategory === 'CONSTRUCTION_MACHINERY_BTP' ? 0.75 : 1.0;

        const subsystems: Partial<Record<SubsystemType, RulCalculationResult>> = {};
        for (const sub of SUBSYSTEMS) {
          const scale =
            sub === 'FILTRATION'
              ? 0.5
              : sub === 'ENGINE'
              ? 1
              : sub === 'TRANSMISSION'
              ? 3
              : 2;

          const intervalKm = isHoursMeter ? 30000 * scale : Math.round(oemInterval * scale);
          const intervalHours = isHoursMeter ? Math.round(oemInterval * scale) : 500 * scale;
          const deltaKm = isHoursMeter ? 0 : Math.min(intervalKm, Math.round(deltaMeter));
          const deltaHours = isHoursMeter ? Math.min(intervalHours, Math.round(deltaMeter)) : 0;

          subsystems[sub] = calculateRul({
            subsystem: sub,
            severeDutyFactor,
            oemIntervalKm: intervalKm,
            oemIntervalEngineHours: intervalHours,
            oemIntervalDays: 180,
            deltaOdometerKm: deltaKm,
            deltaEngineHours: deltaHours,
            deltaDays,
            idleHours: 0,
            avgDailyKm,
            avgDailyEngineHours,
            sensors: [],
            dtcs: dtcPenalties,
          });
        }

        const typedSubsystems = subsystems as Record<SubsystemType, RulCalculationResult>;
        const scores = Object.values(typedSubsystems).map((s) => 100 - s.wearIndexPercent);
        const globalHealthScore = Math.max(
          0,
          Math.min(100, Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)),
        );

        const hasCritical = Object.values(typedSubsystems).some(
          (s) =>
            s.status === 'CRITICAL_OVERDUE' ||
            (s.rulRemainingHours !== null && s.rulRemainingHours <= 25),
        );
        const hasAttention = Object.values(typedSubsystems).some(
          (s) => s.status === 'PROACTIVE_DUE' || s.status === 'PREDICTIVE_ALERT',
        );

        if (hasCritical) criticalCount++;
        else if (hasAttention) attentionCount++;
        else optimalCount++;

        const createdYear = row.created_at
          ? new Date(row.created_at).getFullYear()
          : new Date().getFullYear();

        return {
          id: row.id,
          vin: row.code || row.id,
          registrationNumber: row.code || row.name,
          assetCategory,
          make: row.brand || row.name,
          model: row.model || row.name,
          year: row.year ? Number(row.year) : createdYear,
          engineModel:
            row.bound_device_model ||
            (isHoursMeter ? 'Compteur horaire' : 'Compteur kilométrique'),
          protocolType:
            assetCategory === 'HEAVY_TRUCK' ||
            assetCategory === 'CONSTRUCTION_MACHINERY_BTP'
              ? 'SAE_J1939'
              : 'OBD2_CAN',
          currentOdometerKm,
          currentEngineHours,
          idleHours: 0,
          avgDailyKm,
          avgDailyEngineHours,
          severeDutyFactor,
          globalHealthScore,
          subsystems: typedSubsystems,
          activeDtcs,
          usageBasis,
          lastCompletedServiceAt: lastWo?.completed_at
            ? new Date(lastWo.completed_at).toISOString()
            : null,
          vhiVerificationStatus: vhiStatusMap.get(row.id) || 'UNAVAILABLE',
          activeSignalCount: activeDtcs.length,
        };
      });

      const averageHealthScore = Math.round(
        computedAssets.reduce((acc, a) => acc + a.globalHealthScore, 0) /
          computedAssets.length,
      );

      return {
        tenantId,
        computedAt: new Date().toISOString(),
        source: 'POSTGRESQL_LIVE',
        assetCount: computedAssets.length,
        summary: {
          criticalCount,
          attentionCount,
          optimalCount,
          averageHealthScore,
        },
        assets: computedAssets,
      };
    });
  }
}
