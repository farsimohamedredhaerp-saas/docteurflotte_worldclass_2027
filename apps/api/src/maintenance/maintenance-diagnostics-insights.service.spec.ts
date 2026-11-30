import { DatabaseService } from '../database/database.service';
import { MaintenanceDiagnosticsInsightsService } from './maintenance-diagnostics-insights.service';

describe('MaintenanceDiagnosticsInsightsService (Étapes 4, 5 & 6)', () => {
  it('calcule le Data Health Index, les corrélations Gate 3 et la chronologie Boîte Noire', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('COUNT(*) AS total_frames')) {
        return { rows: [{ total_frames: 100, gps_frames: 95, bus_frames: 80 }] };
      }
      if (sql.includes('FROM signal_correlations')) {
        return {
          rows: [{
            correlation_code: 'CORR-001',
            component_domain: 'COOLING',
            relationship_classification: 'CORROBORATED_PATTERN',
            status: 'CONFIRMED',
            confidence_score: 0.94,
            created_at: '2026-11-30T12:00:00.000Z',
          }],
        };
      }
      if (sql.includes('FROM telemetry_events')) {
        return {
          rows: [{
            time: '2026-11-30T12:05:00.000Z',
            speed_kmh: 65,
            engine_rpm: 1950,
            coolant_temp_c: -40,
            engine_load_pct: 55,
            dtc_codes: ['P0118'],
          }],
        };
      }
      return { rows: [] };
    });

    const db = {
      withTenantContext: jest.fn(async (_t: string, fn: (c: { query: jest.Mock }) => unknown) =>
        fn({ query }),
      ),
    } as unknown as DatabaseService;

    const svc = new MaintenanceDiagnosticsInsightsService(db);
    const res = await svc.getInsights('tenant-1', 'asset-1');

    expect(res.dataHealth.gpsCoveragePct).toBe(95);
    expect(res.dataHealth.engineBusCoveragePct).toBe(80);
    expect(res.dataHealth.overallScorePct).toBe(86);
    expect(res.correlations[0].confidencePct).toBe(94);
    expect(res.incidentTimeline).toHaveLength(1);
    expect(res.sensorIntegrityWarnings[0]).toContain('-40 °C');
  });
});
