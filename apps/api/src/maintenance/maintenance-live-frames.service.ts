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
}
