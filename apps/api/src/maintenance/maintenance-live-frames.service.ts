import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface LiveTelemetryFrameItem {
  timestamp: string;
  sourceProvider: string;
  protocolHint: string;
  speedKmh: number | null;
  ignitionOn: boolean | null;
  engineState: string | null;
  engineRpm: number | null;
  coolantTempC: number | null;
  oilPressureKpa: number | null;
  fuelLevelPct: number | null;
  batteryMv: number | null;
  odometerKm: number | null;
  odometerDeltaKm: number | null;
  dtcCodes: string[];
}


export interface CommissioningCheckItem {
  key: string;
  label: string;
  passed: boolean;
  measuredValue: string;
  detail: string;
}

export interface CommissioningCheckResponse {
  assetId: string | null;
  assetCode: string | null;
  deviceUniqueId: string | null;
  deviceModel: string | null;
  lastFrameAt: string | null;
  overallStatus: 'CERTIFIED' | 'PARTIAL' | 'NOT_READY';
  scorePct: number;
  checks: CommissioningCheckItem[];
}

export interface LiveFramesResponse {
  assetId: string | null;
  assetCode: string | null;
  assetMeterValue: number | null;
  source: 'POSTGRESQL_LIVE';
  frames: LiveTelemetryFrameItem[];
}

@Injectable()
export class MaintenanceLiveFramesService {
  constructor(private readonly db: DatabaseService) {}

  async getLiveFrames(
    tenantId: string,
    assetId?: string,
    limitRaw?: number,
  ): Promise<LiveFramesResponse> {
    const limit = Math.min(50, Math.max(1, Number(limitRaw) || 10));

    return this.db.withTenantContext(tenantId, async (client) => {
      let targetAssetId = assetId?.trim() || null;
      let assetCode: string | null = null;
      let assetMeterValue: number | null = null;

      if (targetAssetId) {
        const assetRes = await client.query(
          'SELECT id, code, current_meter_value FROM assets WHERE tenant_id = $1 AND id = $2 LIMIT 1',
          [tenantId, targetAssetId],
        );
        if (assetRes.rows[0]) {
          assetCode = assetRes.rows[0].code;
          assetMeterValue = Number(assetRes.rows[0].current_meter_value ?? 0);
        }
      } else {
        const firstAssetRes = await client.query(
          'SELECT id, code, current_meter_value FROM assets WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1',
          [tenantId],
        );
        if (firstAssetRes.rows[0]) {
          targetAssetId = firstAssetRes.rows[0].id;
          assetCode = firstAssetRes.rows[0].code;
          assetMeterValue = Number(firstAssetRes.rows[0].current_meter_value ?? 0);
        }
      }

      if (!targetAssetId) {
        return { assetId: null, assetCode: null, assetMeterValue: null, source: 'POSTGRESQL_LIVE', frames: [] };
      }

      try {
        await client.query('SAVEPOINT sp_live_frames');
        const res = await client.query(
          `SELECT
             time, source_provider, speed_kmh, ignition_on, engine_state,
             odometer_km, engine_rpm, coolant_temp_c, battery_mv,
             fuel_level_pct, oil_pressure_kpa, dtc_codes
           FROM telemetry_events
           WHERE tenant_id = $1 AND vehicle_id = $2
           ORDER BY time DESC
           LIMIT $3`,
          [tenantId, targetAssetId, limit],
        );
        await client.query('RELEASE SAVEPOINT sp_live_frames');

        const frames: LiveTelemetryFrameItem[] = (res.rows || []).map((row: Record<string, unknown>) => {
          const odo = row.odometer_km != null ? Number(row.odometer_km) : null;
          const provider = String(row.source_provider || 'TELEMETRY');
          const dtcCodes = Array.isArray(row.dtc_codes) ? row.dtc_codes.map(String) : [];
          return {
            timestamp: row.time ? new Date(String(row.time)).toISOString() : new Date().toISOString(),
            sourceProvider: provider,
            protocolHint: provider.toLowerCase().includes('flespi')
              ? 'flespi CAN/OBD'
              : provider.toLowerCase().includes('traccar')
              ? 'Traccar Multi-Protocole'
              : provider,
            speedKmh: row.speed_kmh != null ? Number(row.speed_kmh) : null,
            ignitionOn: row.ignition_on != null ? Boolean(row.ignition_on) : null,
            engineState: row.engine_state ? String(row.engine_state) : null,
            engineRpm: row.engine_rpm != null ? Number(row.engine_rpm) : null,
            coolantTempC: row.coolant_temp_c != null ? Number(row.coolant_temp_c) : null,
            oilPressureKpa: row.oil_pressure_kpa != null ? Number(row.oil_pressure_kpa) : null,
            fuelLevelPct: row.fuel_level_pct != null ? Number(row.fuel_level_pct) : null,
            batteryMv: row.battery_mv != null ? Number(row.battery_mv) : null,
            odometerKm: odo,
            odometerDeltaKm: odo !== null && assetMeterValue !== null ? Number((odo - assetMeterValue).toFixed(1)) : null,
            dtcCodes,
          };
        });

        return {
          assetId: targetAssetId,
          assetCode,
          assetMeterValue,
          source: 'POSTGRESQL_LIVE',
          frames,
        };
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_live_frames').catch(() => undefined);
        return { assetId: targetAssetId, assetCode, assetMeterValue, source: 'POSTGRESQL_LIVE', frames: [] };
      }
    });
  }

  async getCommissioningCheck(
    tenantId: string,
    assetId?: string,
  ): Promise<CommissioningCheckResponse> {
    return this.db.withTenantContext(tenantId, async (client) => {
      let targetAssetId = assetId?.trim() || null;
      let assetCode: string | null = null;
      let deviceUniqueId: string | null = null;
      let deviceModel: string | null = null;

      const assetSql = targetAssetId
        ? `SELECT a.id, a.code, td.unique_id, td.model
           FROM assets a
           LEFT JOIN asset_device_bindings b ON b.tenant_id = a.tenant_id AND b.asset_id = a.id AND b.is_active = TRUE
           LEFT JOIN telematics_devices td ON td.id = b.device_id AND td.tenant_id = a.tenant_id
           WHERE a.tenant_id = $1 AND a.id = $2
           LIMIT 1`
        : `SELECT a.id, a.code, td.unique_id, td.model
           FROM assets a
           LEFT JOIN asset_device_bindings b ON b.tenant_id = a.tenant_id AND b.asset_id = a.id AND b.is_active = TRUE
           LEFT JOIN telematics_devices td ON td.id = b.device_id AND td.tenant_id = a.tenant_id
           WHERE a.tenant_id = $1
           ORDER BY a.created_at DESC
           LIMIT 1`;

      const assetRes = await client.query(assetSql, targetAssetId ? [tenantId, targetAssetId] : [tenantId]);
      if (assetRes.rows[0]) {
        targetAssetId = assetRes.rows[0].id;
        assetCode = assetRes.rows[0].code;
        deviceUniqueId = assetRes.rows[0].unique_id || null;
        deviceModel = assetRes.rows[0].model || null;
      }

      if (!targetAssetId) {
        return {
          assetId: null,
          assetCode: null,
          deviceUniqueId: null,
          deviceModel: null,
          lastFrameAt: null,
          overallStatus: 'NOT_READY',
          scorePct: 0,
          checks: [],
        };
      }

      let latest: Record<string, unknown> | null = null;
      try {
        await client.query('SAVEPOINT sp_commissioning');
        const telRes = await client.query(
          `SELECT time, ignition_on, odometer_km, engine_rpm, battery_mv, fuel_level_pct, dtc_codes
           FROM telemetry_events
           WHERE tenant_id = $1 AND vehicle_id = $2 AND time >= NOW() - INTERVAL '24 hours'
           ORDER BY time DESC
           LIMIT 1`,
          [tenantId, targetAssetId],
        );
        latest = telRes.rows[0] || null;
        await client.query('RELEASE SAVEPOINT sp_commissioning');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_commissioning').catch(() => undefined);
      }

      const dtcList = latest && Array.isArray(latest.dtc_codes) ? latest.dtc_codes.map(String) : [];
      const checks: CommissioningCheckItem[] = [
        {
          key: 'DEVICE_BOUND',
          label: 'Bo?tier GPS/CAN appair? et actif',
          passed: Boolean(deviceUniqueId),
          measuredValue: deviceUniqueId ? `${deviceModel || 'Bo?tier'} (${deviceUniqueId})` : 'Aucun bo?tier li?',
          detail: deviceUniqueId ? 'Liaison active d?tect?e dans le parc.' : 'Associez un bo?tier IMEI depuis la fiche actif.',
        },
        {
          key: 'IGNITION',
          label: 'Signal contact / allumage (ACC)',
          passed: latest !== null && latest.ignition_on !== null && latest.ignition_on !== undefined,
          measuredValue: latest?.ignition_on === true ? 'Contact ON' : latest?.ignition_on === false ? 'Contact OFF' : 'Non re?u',
          detail: 'Indispensable pour s?parer ralenti moteur et arr?t.',
        },
        {
          key: 'ODOMETER',
          label: 'Odom?tre r?el lu (CAN / GPS)',
          passed: latest !== null && latest.odometer_km !== null && Number(latest.odometer_km) >= 0,
          measuredValue: latest?.odometer_km != null ? `${Number(latest.odometer_km).toLocaleString('fr-FR')} km` : 'Non re?u',
          detail: 'Permet le calcul RUL kilom?trique automatique.',
        },
        {
          key: 'RPM',
          label: 'R?gime moteur (RPM)',
          passed: latest !== null && latest.engine_rpm !== null && Number(latest.engine_rpm) >= 0,
          measuredValue: latest?.engine_rpm != null ? `${Number(latest.engine_rpm)} tr/min` : 'Non re?u',
          detail: 'Confirme la lecture du bus moteur (OBD-II ou J1939).',
        },
        {
          key: 'ENERGY',
          label: 'Tension batterie ou niveau carburant',
          passed: latest !== null && (latest.battery_mv != null || latest.fuel_level_pct != null),
          measuredValue: latest?.battery_mv != null
            ? `${(Number(latest.battery_mv) / 1000).toFixed(2)} V`
            : latest?.fuel_level_pct != null
            ? `${Number(latest.fuel_level_pct)} %`
            : 'Non re?u',
          detail: 'Requis pour la d?tection de siphonnage et pannes batterie.',
        },
        {
          key: 'NO_INITIAL_DTC',
          label: 'Z?ro code d?faut actif au d?part',
          passed: latest !== null && dtcList.length === 0,
          measuredValue: latest === null ? 'En attente de trame' : dtcList.length === 0 ? 'Aucun DTC' : dtcList.join(', '),
          detail: dtcList.length > 0 ? 'Codes d?faut pr?sents d?s la mise en service.' : 'Calculateur sain.',
        },
      ];

      const passedCount = checks.filter((c) => c.passed).length;
      const scorePct = Math.round((passedCount / checks.length) * 100);
      const overallStatus = scorePct === 100 ? 'CERTIFIED' : scorePct >= 50 ? 'PARTIAL' : 'NOT_READY';

      return {
        assetId: targetAssetId,
        assetCode,
        deviceUniqueId,
        deviceModel,
        lastFrameAt: latest?.time ? new Date(String(latest.time)).toISOString() : null,
        overallStatus,
        scorePct,
        checks,
      };
    });
  }

}
