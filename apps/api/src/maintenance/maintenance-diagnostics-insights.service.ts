import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface DataHealthSummary {
  frameCount7d: number;
  gpsCoveragePct: number;
  engineBusCoveragePct: number;
  overallScorePct: number;
  statusLabel: string;
}

export interface CorrelationInsightItem {
  correlationCode: string;
  componentDomain: string;
  classification: string;
  status: string;
  confidencePct: number;
  createdAt: string;
}

export interface IncidentTimelinePoint {
  timestamp: string;
  speedKmh: number | null;
  engineRpm: number | null;
  coolantTempC: number | null;
  engineLoadPct: number | null;
  dtcCodes: string[];
}

export interface DiagnosticsInsightsResponse {
  assetId: string | null;
  dataHealth: DataHealthSummary;
  sensorIntegrityWarnings: string[];
  correlations: CorrelationInsightItem[];
  incidentTimeline: IncidentTimelinePoint[];
}

@Injectable()
export class MaintenanceDiagnosticsInsightsService {
  constructor(private readonly db: DatabaseService) {}

  async getInsights(tenantId: string, assetId?: string): Promise<DiagnosticsInsightsResponse> {
    return this.db.withTenantContext(tenantId, async (client) => {
      let targetAssetId = assetId?.trim() || null;
      if (!targetAssetId) {
        const res = await client.query(
          'SELECT id FROM assets WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1',
          [tenantId],
        );
        targetAssetId = res.rows[0]?.id || null;
      }

      const emptyHealth: DataHealthSummary = {
        frameCount7d: 0,
        gpsCoveragePct: 0,
        engineBusCoveragePct: 0,
        overallScorePct: 0,
        statusLabel: 'Aucune trame reçue sur 7 jours',
      };

      if (!targetAssetId) {
        return {
          assetId: null,
          dataHealth: emptyHealth,
          sensorIntegrityWarnings: [],
          correlations: [],
          incidentTimeline: [],
        };
      }

      // Étape 6 : Score de Qualité des Données sur 7 jours
      let dataHealth = emptyHealth;
      try {
        await client.query('SAVEPOINT sp_data_health');
        const hRes = await client.query(
          `SELECT
             COUNT(*) AS total_frames,
             COUNT(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS gps_frames,
             COUNT(*) FILTER (WHERE engine_rpm IS NOT NULL OR coolant_temp_c IS NOT NULL OR odometer_km IS NOT NULL) AS bus_frames
           FROM telemetry_events
           WHERE tenant_id = $1 AND vehicle_id = $2 AND time >= NOW() - INTERVAL '7 days'`,
          [tenantId, targetAssetId],
        );
        await client.query('RELEASE SAVEPOINT sp_data_health');
        const row = hRes.rows[0];
        const total = Number(row?.total_frames ?? 0);
        if (total > 0) {
          const gpsPct = Math.round((Number(row.gps_frames ?? 0) / total) * 100);
          const busPct = Math.round((Number(row.bus_frames ?? 0) / total) * 100);
          const overall = Math.round(gpsPct * 0.4 + busPct * 0.6);
          dataHealth = {
            frameCount7d: total,
            gpsCoveragePct: gpsPct,
            engineBusCoveragePct: busPct,
            overallScorePct: overall,
            statusLabel:
              busPct >= 70
                ? 'Complet (GPS + Bus Moteur actifs)'
                : gpsPct >= 70
                ? 'GPS seul — Bus moteur OBD/CAN débranché ou muet'
                : 'Signal intermittent sur 7 jours',
          };
        }
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_data_health').catch(() => undefined);
      }

      // Étape 4 : Corrélations Gate 3 (signal_correlations)
      let correlations: CorrelationInsightItem[] = [];
      try {
        await client.query('SAVEPOINT sp_corr_insights');
        const cRes = await client.query(
          `SELECT correlation_code, component_domain, relationship_classification, status, confidence_score, created_at
           FROM signal_correlations
           WHERE tenant_id = $1 AND asset_id = $2
           ORDER BY created_at DESC
           LIMIT 10`,
          [tenantId, targetAssetId],
        );
        await client.query('RELEASE SAVEPOINT sp_corr_insights');
        correlations = (cRes.rows || []).map((r: Record<string, unknown>) => ({
          correlationCode: String(r.correlation_code),
          componentDomain: String(r.component_domain),
          classification: String(r.relationship_classification),
          status: String(r.status),
          confidencePct: Math.round(Number(r.confidence_score ?? 0) * 100),
          createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : '',
        }));
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_corr_insights').catch(() => undefined);
      }

      // Étape 5 : Boîte noire chronologique (15 dernières trames) + contrôle intégrité capteur
      let incidentTimeline: IncidentTimelinePoint[] = [];
      const sensorIntegrityWarnings: string[] = [];
      try {
        await client.query('SAVEPOINT sp_incident_timeline');
        const tRes = await client.query(
          `SELECT time, speed_kmh, engine_rpm, coolant_temp_c, engine_load_pct, dtc_codes
           FROM telemetry_events
           WHERE tenant_id = $1 AND vehicle_id = $2
           ORDER BY time DESC
           LIMIT 15`,
          [tenantId, targetAssetId],
        );
        await client.query('RELEASE SAVEPOINT sp_incident_timeline');
        incidentTimeline = (tRes.rows || [])
          .map((r: Record<string, unknown>) => ({
            timestamp: r.time ? new Date(String(r.time)).toISOString() : '',
            speedKmh: r.speed_kmh != null ? Number(r.speed_kmh) : null,
            engineRpm: r.engine_rpm != null ? Number(r.engine_rpm) : null,
            coolantTempC: r.coolant_temp_c != null ? Number(r.coolant_temp_c) : null,
            engineLoadPct: r.engine_load_pct != null ? Number(r.engine_load_pct) : null,
            dtcCodes: Array.isArray(r.dtc_codes) ? r.dtc_codes.map(String) : [],
          }))
          .reverse();

        if (incidentTimeline.some((p) => p.coolantTempC === -40)) {
          sensorIntegrityWarnings.push('Sonde température eau à -40 °C détectée : probable capteur débranché ou faux contact faisceau.');
        }
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_incident_timeline').catch(() => undefined);
      }

      return {
        assetId: targetAssetId,
        dataHealth,
        sensorIntegrityWarnings,
        correlations,
        incidentTimeline,
      };
    });
  }
}
