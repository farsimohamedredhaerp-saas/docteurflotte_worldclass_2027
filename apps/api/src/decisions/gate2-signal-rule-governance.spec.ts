import { AssetCategory, DecisionStatus, MeterType } from '@docteurflotte/contracts';
import { DecisionRulesEngine } from './decision-rules.engine';
import { RULE_BY_ID } from './rule-manifest';
import { DecisionsService } from './decisions.service';
import { SignalRuleExecutionService } from './services/signal-rule-execution.service';
import { ProactiveAnomalyDaemonService } from './services/proactive-anomaly-daemon.service';
import { StatefulJ1939EngineService } from '../fleet-intelligence/services/stateful-j1939-engine.service';
import { CusumLegalClerkService } from '../fleet-intelligence/services/cusum-legal-clerk.service';
import { TelemetryWorkerService } from '../telematics/telemetry-worker.service';
import { MetricsService } from '../monitoring/metrics.service';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const SIGNAL_UUID = '33333333-3333-4333-8333-333333333333';

describe('Gate 2 — Signal & Rule Governance', () => {
  it('DecisionRulesEngine résout ruleId/ruleVersion depuis RULE_MANIFEST et respecte le seuil préventif configurable', () => {
    const overdue = DecisionRulesEngine.evaluateAsset({
      id: ASSET_UUID,
      tenantId: TENANT_UUID,
      name: 'Scania R450',
      code: 'PL-16-001',
      category: AssetCategory.HEAVY_TRUCK,
      status: 'ACTIVE' as any,
      primaryMeterType: MeterType.ODOMETER_KM,
      currentMeterValue: 151000,
      nextMaintenanceMeterValue: 150000,
      maintenanceIntervalValue: 10000,
      dataOrigin: 'TELEMETRY' as any,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    expect(overdue).not.toBeNull();
    expect(overdue?.ruleId).toBe('RULE-DEC-001');
    expect(overdue?.ruleVersion).toBe(RULE_BY_ID['RULE-DEC-001'].version);
    expect(overdue?.ruleFamily).toBe('OPERATIONAL');

    // Seuil préventif configurable : 80% ne déclenche pas à 85% par défaut, mais déclenche si seuil = 80
    const baseAsset = {
      id: ASSET_UUID,
      tenantId: TENANT_UUID,
      name: 'Renault Master',
      code: 'VL-16-002',
      category: AssetCategory.HEAVY_TRUCK,
      status: 'ACTIVE' as any,
      primaryMeterType: MeterType.ODOMETER_KM,
      currentMeterValue: 148000,
      nextMaintenanceMeterValue: 150000,
      maintenanceIntervalValue: 10000,
      dataOrigin: 'TELEMETRY' as any,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(DecisionRulesEngine.evaluateAsset(baseAsset)).toBeNull();
    const customNotice = DecisionRulesEngine.evaluateAsset(baseAsset, {
      preventiveNoticeThresholdPct: 80,
    });
    expect(customNotice?.ruleId).toBe('RULE-DEC-002');
    expect(customNotice?.ruleVersion).toBe(RULE_BY_ID['RULE-DEC-002'].version);
  });

  it('SignalRuleExecutionService persiste dans signal_rule_executions via SAVEPOINT avec version canonique', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // SAVEPOINT
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'sre-1',
              tenant_id: TENANT_UUID,
              rule_id: 'RULE_T04_IDLE_WASTE',
              rule_version: RULE_BY_ID['RULE_T04_IDLE_WASTE'].version,
              rule_family: 'PILIER_2_TELEMETRY',
              asset_id: ASSET_UUID,
              evaluation_timestamp: new Date().toISOString(),
              source_event_ref: 't04-evt-1',
              evidence_refs: [],
              input_metrics: { durationSec: 1300 },
              evaluation_result: 'SIGNAL_EMITTED',
              signal_id: null,
              explanation_fr: 'Ralenti prolongé',
              config_snapshot: { maxIdleDurationSec: 1200 },
              content_hash: 'abc123',
              created_at: new Date().toISOString(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }), // RELEASE SAVEPOINT
    };

    const svc = new SignalRuleExecutionService();
    const rec = await svc.recordExecution(
      {
        tenantId: TENANT_UUID,
        ruleId: 'RULE_T04_IDLE_WASTE',
        assetId: ASSET_UUID,
        sourceEventRef: 't04-evt-1',
        inputMetrics: { durationSec: 1300 },
        evaluationResult: 'SIGNAL_EMITTED',
        explanationFr: 'Ralenti prolongé',
        configSnapshot: { maxIdleDurationSec: 1200 },
      },
      mockClient as any,
    );

    expect(rec?.ruleVersion).toBe(RULE_BY_ID['RULE_T04_IDLE_WASTE'].version);
    expect(rec?.ruleFamily).toBe('PILIER_2_TELEMETRY');
    expect(mockClient.query).toHaveBeenNthCalledWith(1, 'SAVEPOINT sp_signal_rule_execution');
    expect(mockClient.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO signal_rule_executions'),
      expect.arrayContaining(['RULE_T04_IDLE_WASTE', RULE_BY_ID['RULE_T04_IDLE_WASTE'].version]),
    );
  });

  it('DecisionsService.evaluateTenantDecisions enregistre SIGNAL_EMITTED dans signal_rule_executions', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ economic_rates: { hourlyLaborRate: 2000 }, currency: 'DZD' }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: ASSET_UUID,
              tenant_id: TENANT_UUID,
              name: 'Scania R450',
              code: 'PL-16-001',
              category: AssetCategory.HEAVY_TRUCK,
              current_meter_value: 151500,
              next_maintenance_meter_value: 150000,
              maintenance_interval_value: 10000,
              primary_meter_type: MeterType.ODOMETER_KM,
              data_origin: 'TELEMETRY',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // SELECT existing
        .mockResolvedValueOnce({ rows: [{ id: SIGNAL_UUID }] }) // INSERT decision_recommendations RETURNING id
        .mockResolvedValueOnce({ rows: [] }), // listDecisions
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };

    const decisionsService = new DecisionsService(mockDb as any, mockRuleExec as any);
    await decisionsService.evaluateTenantDecisions(TENANT_UUID);

    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        ruleId: 'RULE-DEC-001',
        assetId: ASSET_UUID,
        evaluationResult: 'SIGNAL_EMITTED',
        signalId: SIGNAL_UUID,
      }),
      mockClient,
    );
  });

  it('ProactiveAnomalyDaemonService enregistre COOLDOWN_SUPPRESSED (R15) lorsque le cooldown 72h est actif', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // hasOpenWorkOrder -> false
        .mockResolvedValueOnce({ rows: [{ id: 'cool-1' }] }), // hasActiveCooldown -> true
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };

    const daemon = new ProactiveAnomalyDaemonService(mockDb as any, mockRuleExec as any);
    const result = await daemon.processDetectedDrift(TENANT_UUID, {
      vehicleId: ASSET_UUID,
      vehiclePlate: '00123-116-16',
      subsystem: 'MOTEUR',
      anomalyType: 'OVERHEAT_DRIFT',
      severity: 'CRITICAL',
      evidence: {
        metricName: 'coolant_temp',
        baselineValue: 88,
        currentValue: 106,
        driftDelta: 18,
        driftPeriodDays: 4,
        physicalLaw: 'Newton',
        explanation: 'Dérive thermique moteur',
      },
      recommendedAction: 'Contrôle thermostat',
      estimatedActionCostDzd: 15000,
      inactionRiskCostDzd: 180000,
    });

    expect(result.emitted).toBe(false);
    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        ruleId: 'R15',
        evaluationResult: 'COOLDOWN_SUPPRESSED',
      }),
    );
  });

  it('StatefulJ1939EngineService enregistre RULE_T04_IDLE_WASTE sur alerte persistée', async () => {
    const now = Date.now();
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              current_state: 'IDLE_ACCUMULATING',
              state_entered_ts: String(now - 1400 * 1000),
              last_event_ts: String(now - 60 * 1000),
              consecutive_violations: 1,
              duration_sec: 1340,
              alert: false,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }), // UPSERT j1939_idle_state
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };

    const j1939 = new StatefulJ1939EngineService(undefined, mockDb as any, undefined, mockRuleExec as any);
    const state = await j1939.processAndPersistIdlePacket(TENANT_UUID, {
      assetId: ASSET_UUID,
      deviceTimestampMs: now,
      speedKmh: 0,
      engineRpm: 720,
      ptoEngaged: false,
    });

    expect(state.alert).toBe(true);
    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        ruleId: 'RULE_T04_IDLE_WASTE',
        assetId: ASSET_UUID,
        evaluationResult: 'SIGNAL_EMITTED',
      }),
      mockClient,
    );
  });

  it('CusumLegalClerkService enregistre RULE_T01_CUSUM (SIGNAL_EMITTED) sur siphonnage avéré', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };

    const clerk = new CusumLegalClerkService(
      undefined,
      undefined,
      mockDb as any,
      undefined,
      mockRuleExec as any,
    );

    const report = await clerk.generateAuditReport(
      {
        vehicleId: ASSET_UUID,
        vehiclePlate: '00456-116-16',
        location: {
          latitude: 36.75,
          longitude: 3.05,
          wilayaCode: 16,
          wilayaName: 'Alger',
          roadName: 'RN1',
          roadGradePercent: 0,
        },
        telemetry: {
          speedKmh: 0,
          engineRpm: 0,
          ignitionOn: false,
          durationStationarySeconds: 900,
        },
        fuelReading: {
          tankCapacityLiters: 400,
          rawLevelsLiters: [320, 318, 255],
        },
        context: {
          nearestNaftalStationKm: 12,
          hasLegitimateFuelReceipt: false,
        },
      },
      TENANT_UUID,
    );

    expect(report.qualification).toBe('SIPHONNAGE_AVÉRÉ');
    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        ruleId: 'RULE_T01_CUSUM',
        assetId: ASSET_UUID,
        evaluationResult: 'SIGNAL_EMITTED',
      }),
      mockClient,
    );
  });

  it('CusumLegalClerkService.evaluateTelemetryFuelFrame lit telemetry_events et déclenche un rapport + signal_rule_executions sur siphonnage continu', async () => {
    const mockClient = {
      query: jest
        .fn()
        // 1. SELECT fenêtre des 5 derniers fuel_level_pct (ordre DESC -> sera inversé)
        .mockResolvedValueOnce({
          rows: [
            { fuel_level_pct: 60, time: '2026-11-29T10:05:00.000Z' },
            { fuel_level_pct: 80, time: '2026-11-29T10:00:00.000Z' },
          ],
        })
        // 2. INSERT cusum_audit_reports
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };

    const clerk = new CusumLegalClerkService(
      undefined,
      undefined,
      mockDb as any,
      undefined,
      mockRuleExec as any,
    );

    const report = await clerk.evaluateTelemetryFuelFrame(TENANT_UUID, {
      eventId: 'TELEM-FUEL-1',
      vehicleId: ASSET_UUID,
      time: '2026-11-29T10:05:00.000Z',
      latitude: 36.75,
      longitude: 3.05,
      speedKmh: 0,
      engineRpm: 0,
      ignitionOn: false,
      fuelLevelPct: 60,
      tankCapacityLiters: 400,
    });

    expect(report).not.toBeNull();
    expect(report?.qualification).toBe('SIPHONNAGE_AVÉRÉ');
    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        ruleId: 'RULE_T01_CUSUM',
        assetId: ASSET_UUID,
        evaluationResult: 'SIGNAL_EMITTED',
      }),
      mockClient,
    );
  });

  it('TelemetryWorkerService.evaluateInlineRules persiste R1 sur surchauffe/DTC et délègue aux moteurs réels', async () => {
    const metrics = new MetricsService();
    const mockRuleExec = { recordExecution: jest.fn().mockResolvedValue(null) };
    const mockJ1939 = {
      processAndPersistIdlePacket: jest.fn().mockResolvedValue({
        currentState: 'IDLE_CRITICAL_ALERT',
        stateEnteredTimestamp: Date.now() - 1500_000,
        lastEventTimestamp: Date.now(),
        consecutiveViolations: 2,
        durationSec: 1500,
        alert: true,
      }),
    };
    const mockCusum = {
      evaluateTelemetryFuelFrame: jest.fn().mockResolvedValue(null),
    };

    const worker = new TelemetryWorkerService(
      metrics,
      undefined,
      mockJ1939 as any,
      mockCusum as any,
      mockRuleExec as any,
    );

    await worker.enqueue('traccar', {
      uniqueId: '864201040500999',
      speed: 0,
      rpm: 750,
      ignition: true,
      coolantTemp: 112,
      fuelLevel: 72,
      dtcs: ['SPN110-FMI0'],
    });
    const [res] = await worker.processBatch(1);

    expect(res.success).toBe(true);
    expect(mockRuleExec.recordExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        ruleId: 'R1',
        evaluationResult: 'SIGNAL_EMITTED',
      }),
    );
    expect(mockJ1939.processAndPersistIdlePacket).toHaveBeenCalled();
    expect(mockCusum.evaluateTelemetryFuelFrame).toHaveBeenCalled();
    expect(metrics.getMetricsAsText()).toContain(
      'df_engine_rules_evaluations_total{rule_code="R1_CRITICAL_SAFETY",scope_level="GLOBAL",status="VIOLATION"} 1',
    );
    expect(metrics.getMetricsAsText()).toContain(
      'df_engine_rules_evaluations_total{rule_code="RULE_T04_IDLE_WASTE",scope_level="TENANT",status="VIOLATION"} 1',
    );
  });

  it('DecisionsService.getLiveTdoeSummary et recordOperationalFault agrègent tdoe_by_tenant et operational_fault_ledger', async () => {
    const mockRuleExec = {
      getPersistedTdoeSnapshot: jest.fn().mockResolvedValue({
        tenantId: TENANT_UUID,
        emittedCount: 20,
        actionedCount: 18,
        faultCount: 1,
        computedAt: '2026-12-04T08:00:00.000Z',
      }),
    };
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [
          {
            id: 'fault-1',
            tenant_id: TENANT_UUID,
            fault_type: 'UNFOUNDED_FRAUD_ACCUSATION',
            related_decision_id: SIGNAL_UUID,
            related_work_order_id: null,
            asset_id: ASSET_UUID,
            description_fr: 'Capteur carburant décalibré vérifié en atelier.',
            reported_by_user_id: null,
            reported_at: '2026-12-04T08:05:00.000Z',
            resolved_at: null,
            is_contested: false,
          },
        ],
      }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const decisionsService = new DecisionsService(mockDb as any, mockRuleExec as any);

    const tdoe = await decisionsService.getLiveTdoeSummary(TENANT_UUID);
    expect(tdoe.emittedCount).toBe(20);
    expect(tdoe.actionedCount).toBe(18);
    expect(tdoe.operationalFaultCount).toBe(1);
    expect(tdoe.tdoeRatio).toBeCloseTo(0.85, 2);
    expect(tdoe.isTargetAchieved).toBe(true);

    const fault = await decisionsService.recordOperationalFault(TENANT_UUID, {
      faultType: 'UNFOUNDED_FRAUD_ACCUSATION' as any,
      relatedDecisionId: SIGNAL_UUID,
      assetId: ASSET_UUID,
      descriptionFr: 'Capteur carburant décalibré vérifié en atelier.',
    });
    expect(fault.id).toBe('fault-1');
    expect(fault.faultType).toBe('UNFOUNDED_FRAUD_ACCUSATION');
  });
});
