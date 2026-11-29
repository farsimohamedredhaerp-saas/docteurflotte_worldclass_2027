import { BadRequestException } from '@nestjs/common';
import { SignalCorrelationService } from './signal-correlation.service';
import { SignalRuleExecutionService } from '../decisions/services/signal-rule-execution.service';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const USER_UUID = '33333333-3333-4333-8333-333333333333';
const CORR_UUID = '44444444-4444-4444-8444-444444444444';
const EXEC_UUID_1 = '55555555-5555-4555-8555-555555555551';
const EXEC_UUID_2 = '55555555-5555-4555-8555-555555555552';
const MEMBER_UUID_1 = '66666666-6666-4666-8666-666666666661';
const MEMBER_UUID_2 = '66666666-6666-4666-8666-666666666662';
const POLICY_FUEL_UUID = '77777777-7777-4777-8777-777777777771';

function buildCorrRow(overrides: Record<string, any> = {}) {
  const now = '2026-11-29T12:00:00.000Z';
  return {
    id: CORR_UUID,
    correlation_code: 'CORR-20261129-ABCDEF',
    tenant_id: TENANT_UUID,
    policy_id: POLICY_FUEL_UUID,
    policy_code: 'CORR_FUEL_INTEGRITY',
    asset_id: ASSET_UUID,
    component_domain: 'FUEL_SYSTEM',
    relationship_classification: 'POTENTIAL_RELATIONSHIP',
    status: 'OPEN',
    confidence_score: 0.5,
    evidence_quality: 'MEDIUM',
    signal_count: 1,
    duplicate_count: 0,
    window_start: now,
    window_end: now,
    reevaluation_count: 0,
    last_reevaluated_at: null,
    verified_by_user_id: null,
    verified_by_email: null,
    verified_at: null,
    causality_justification: null,
    summary_fr: 'Corrélation carburant',
    metadata: {},
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe('Gate 3 — Cross-Signal Correlation Engine', () => {
  it('crée une corrélation POTENTIAL_RELATIONSHIP (jamais VERIFIED_CAUSALITY automatiquement) sur premier signal', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // 1. idempotency lookup -> none
        .mockResolvedValueOnce({
          // 2. policy lookup
          rows: [
            {
              id: POLICY_FUEL_UUID,
              tenant_id: null,
              policy_code: 'CORR_FUEL_INTEGRITY',
              name_fr: 'Intégrité Carburant',
              component_domain: 'FUEL_SYSTEM',
              eligible_rule_ids: ['RULE_T01_CUSUM', 'RULE_T02_GHOST_REFUEL'],
              time_window_minutes: 360,
              duplicate_window_minutes: 30,
              require_same_asset: true,
              require_same_component: true,
              min_signals_for_corroboration: 2,
              is_active: true,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // 3. candidate lookup -> none
        .mockResolvedValueOnce({ rows: [buildCorrRow()] }) // 4. INSERT signal_correlations
        .mockResolvedValueOnce({ rows: [{ id: MEMBER_UUID_1 }] }) // 5. INSERT member
        .mockResolvedValueOnce({ rows: [] }), // 6. INSERT history
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new SignalCorrelationService(mockDb as any);

    const outcome = await svc.correlateSignal({
      tenantId: TENANT_UUID,
      signalExecutionId: EXEC_UUID_1,
      ruleId: 'RULE_T01_CUSUM',
      assetId: ASSET_UUID,
      sourceEventRef: 'EVT-CUSUM-01',
      signalTimestamp: '2026-11-29T12:00:00.000Z',
      evidenceRefs: [
        { evidenceId: 'ev-1', evidenceType: 'CUSUM_SIPHONNAGE', level: 'P2_DETERMINISTIC_PROOF' },
      ],
    });

    expect(outcome?.action).toBe('CREATED');
    expect(outcome?.correlation.relationshipClassification).toBe('POTENTIAL_RELATIONSHIP');
    expect(outcome?.correlation.componentDomain).toBe('FUEL_SYSTEM');
    expect(outcome?.idempotentReplay).toBe(false);
  });

  it('rattache un second signal compatible (actif + composant + fenêtre) et promeut en CORROBORATED_PATTERN sans jamais auto-vérifier la causalité', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // 1. idempotency
        .mockResolvedValueOnce({
          // 2. policy
          rows: [
            {
              id: POLICY_FUEL_UUID,
              tenant_id: null,
              policy_code: 'CORR_FUEL_INTEGRITY',
              name_fr: 'Intégrité Carburant',
              component_domain: 'FUEL_SYSTEM',
              eligible_rule_ids: ['RULE_T01_CUSUM', 'RULE_T02_GHOST_REFUEL'],
              time_window_minutes: 360,
              duplicate_window_minutes: 30,
              require_same_asset: true,
              require_same_component: true,
              min_signals_for_corroboration: 2,
              is_active: true,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [buildCorrRow()] }) // 3. candidate correlation matched
        .mockResolvedValueOnce({ rows: [] }) // 4. duplicate check -> not duplicate
        .mockResolvedValueOnce({ rows: [{ id: MEMBER_UUID_2 }] }) // 5. INSERT member
        .mockResolvedValueOnce({
          // 6. aggregates
          rows: [
            {
              distinct_signals: 2,
              distinct_rules: 2,
              dup_count: 0,
              min_ts: '2026-11-29T12:00:00.000Z',
              max_ts: '2026-11-29T13:15:00.000Z',
            },
          ],
        })
        .mockResolvedValueOnce({
          // 7. UPDATE signal_correlations
          rows: [
            buildCorrRow({
              relationship_classification: 'CORROBORATED_PATTERN',
              confidence_score: 0.72,
              signal_count: 2,
              window_end: '2026-11-29T13:15:00.000Z',
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }), // 8. INSERT history
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new SignalCorrelationService(mockDb as any);

    const outcome = await svc.correlateSignal({
      tenantId: TENANT_UUID,
      signalExecutionId: EXEC_UUID_2,
      ruleId: 'RULE_T02_GHOST_REFUEL',
      assetId: ASSET_UUID,
      sourceEventRef: 'EVT-NAFTAL-02',
      signalTimestamp: '2026-11-29T13:15:00.000Z',
    });

    expect(outcome?.action).toBe('ATTACHED');
    expect(outcome?.isDuplicate).toBe(false);
    expect(outcome?.correlation.relationshipClassification).toBe('CORROBORATED_PATTERN');
    expect(outcome?.correlation.relationshipClassification).not.toBe('VERIFIED_CAUSALITY');
    expect(outcome?.matchReasons).toEqual(
      expect.arrayContaining(['ASSET_MATCH', 'COMPONENT_MATCH:FUEL_SYSTEM']),
    );
  });

  it('ne fusionne JAMAIS deux situations indépendantes sur le même véhicule (ex: FUEL_SYSTEM vs SAFETY_DVIR)', async () => {
    const svc = new SignalCorrelationService();
    const fuelDomain = svc.resolveComponentDomain('RULE_T01_CUSUM');
    const dvirDomain = svc.resolveComponentDomain('R16');

    expect(fuelDomain).toBe('FUEL_SYSTEM');
    expect(dvirDomain).toBe('SAFETY_DVIR');
    expect(fuelDomain).not.toBe(dvirDomain);

    // Vérifie que la requête SQL candidate impose policy_code ET component_domain
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // idempotency
        .mockResolvedValueOnce({
          rows: [
            {
              id: '88888888-8888-4888-8888-888888888888',
              tenant_id: null,
              policy_code: 'CORR_SAFETY_DVIR',
              name_fr: 'Sécurité DVIR',
              component_domain: 'SAFETY_DVIR',
              eligible_rule_ids: ['R16'],
              time_window_minutes: 720,
              duplicate_window_minutes: 60,
              require_same_asset: true,
              require_same_component: true,
              min_signals_for_corroboration: 2,
              is_active: true,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // aucun candidat SAFETY_DVIR même si FUEL_SYSTEM est ouvert sur le même asset
        .mockResolvedValueOnce({
          rows: [
            buildCorrRow({
              id: '99999999-9999-4999-8999-999999999999',
              policy_code: 'CORR_SAFETY_DVIR',
              component_domain: 'SAFETY_DVIR',
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: MEMBER_UUID_2 }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const scopedSvc = new SignalCorrelationService(mockDb as any);

    const outcome = await scopedSvc.correlateSignal({
      tenantId: TENANT_UUID,
      ruleId: 'R16',
      assetId: ASSET_UUID,
      sourceEventRef: 'DVIR-CRIT-01',
    });

    expect(outcome?.action).toBe('CREATED');
    expect(outcome?.correlation.componentDomain).toBe('SAFETY_DVIR');
    expect(mockClient.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('AND policy_code = $2'),
      expect.arrayContaining(['CORR_SAFETY_DVIR', true, 'SAFETY_DVIR']),
    );
  });

  it('détecte les doublons dans la fenêtre duplicate_window_minutes sans gonfler le score de confiance', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // idempotency
        .mockResolvedValueOnce({
          rows: [
            {
              id: POLICY_FUEL_UUID,
              tenant_id: null,
              policy_code: 'CORR_FUEL_INTEGRITY',
              name_fr: 'Intégrité Carburant',
              component_domain: 'FUEL_SYSTEM',
              eligible_rule_ids: ['RULE_T01_CUSUM'],
              time_window_minutes: 360,
              duplicate_window_minutes: 30,
              require_same_asset: true,
              require_same_component: true,
              min_signals_for_corroboration: 2,
              is_active: true,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [buildCorrRow({ confidence_score: 0.5 })] }) // candidate
        .mockResolvedValueOnce({ rows: [{ id: MEMBER_UUID_1, rule_id: 'RULE_T01_CUSUM' }] }) // duplicate hit!
        .mockResolvedValueOnce({ rows: [{ id: MEMBER_UUID_2 }] }) // INSERT duplicate member
        .mockResolvedValueOnce({
          rows: [
            {
              distinct_signals: 1,
              distinct_rules: 1,
              dup_count: 1,
              min_ts: '2026-11-29T12:00:00.000Z',
              max_ts: '2026-11-29T12:10:00.000Z',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [buildCorrRow({ confidence_score: 0.5, duplicate_count: 1 })],
        })
        .mockResolvedValueOnce({ rows: [] }), // history DUPLICATE_DETECTED
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new SignalCorrelationService(mockDb as any);

    const outcome = await svc.correlateSignal({
      tenantId: TENANT_UUID,
      ruleId: 'RULE_T01_CUSUM',
      assetId: ASSET_UUID,
      sourceEventRef: 'EVT-CUSUM-01-ECHO',
      signalTimestamp: '2026-11-29T12:10:00.000Z',
    });

    expect(outcome?.action).toBe('DUPLICATE_DETECTED');
    expect(outcome?.isDuplicate).toBe(true);
    expect(outcome?.correlation.confidenceScore).toBe(0.5);
    expect(outcome?.correlation.duplicateCount).toBe(1);
  });

  it('assure un traitement strictement idempotent sur rejeu du même signal', async () => {
    const existingRow = {
      ...buildCorrRow(),
      id: MEMBER_UUID_1,
      correlation_id: CORR_UUID,
      is_duplicate: false,
      match_reasons: ['INITIAL_SIGNAL'],
      c_created_at: '2026-11-29T12:00:00.000Z',
      c_updated_at: '2026-11-29T12:00:00.000Z',
    };
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({ rows: [existingRow] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new SignalCorrelationService(mockDb as any);

    const outcome = await svc.correlateSignal({
      tenantId: TENANT_UUID,
      signalExecutionId: EXEC_UUID_1,
      ruleId: 'RULE_T01_CUSUM',
      assetId: ASSET_UUID,
      sourceEventRef: 'EVT-CUSUM-01',
    });

    expect(outcome?.action).toBe('IDEMPOTENT_REPLAY');
    expect(outcome?.idempotentReplay).toBe(true);
    expect(mockClient.query).toHaveBeenCalledTimes(1);
  });

  it('exige justification et preuves pour promouvoir en VERIFIED_CAUSALITY', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [buildCorrRow({ relationship_classification: 'CORROBORATED_PATTERN' })] })
        .mockResolvedValueOnce({
          rows: [
            buildCorrRow({
              relationship_classification: 'VERIFIED_CAUSALITY',
              status: 'CONFIRMED',
              confidence_score: 0.95,
              verified_by_user_id: USER_UUID,
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new SignalCorrelationService(mockDb as any);

    await expect(
      svc.verifyCausality(TENANT_UUID, CORR_UUID, { userId: USER_UUID }, 'court', ['ev-1']),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.verifyCausality(
        TENANT_UUID,
        CORR_UUID,
        { userId: USER_UUID },
        'Constat physique atelier confirmant le siphonnage sur réservoir principal.',
        [],
      ),
    ).rejects.toThrow(BadRequestException);

    const verified = await svc.verifyCausality(
      TENANT_UUID,
      CORR_UUID,
      { userId: USER_UUID, email: 'chef.parc@nexttransit.dz' },
      'Constat physique atelier confirmant le siphonnage sur réservoir principal.',
      ['ev-p2-cusum', 'ev-p3-photo'],
    );

    expect(verified.relationshipClassification).toBe('VERIFIED_CAUSALITY');
    expect(verified.status).toBe('CONFIRMED');
  });

  it('câble automatiquement SignalRuleExecutionService -> SignalCorrelationService sur SIGNAL_EMITTED uniquement', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // SAVEPOINT
        .mockResolvedValueOnce({
          rows: [
            {
              id: EXEC_UUID_1,
              tenant_id: TENANT_UUID,
              rule_id: 'RULE_T01_CUSUM',
              rule_version: '1.0',
              rule_family: 'PILIER_2_TELEMETRY',
              asset_id: ASSET_UUID,
              evaluation_timestamp: '2026-11-29T12:00:00.000Z',
              source_event_ref: 'EVT-CUSUM-01',
              evidence_refs: [],
              input_metrics: {},
              evaluation_result: 'SIGNAL_EMITTED',
              signal_id: null,
              explanation_fr: 'Siphonnage détecté',
              config_snapshot: {},
              content_hash: 'hash1',
              created_at: '2026-11-29T12:00:00.000Z',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }), // RELEASE SAVEPOINT
    };
    const mockCorr = { correlateSignal: jest.fn().mockResolvedValue(null) };

    const execSvc = new SignalRuleExecutionService(undefined, mockCorr as any);
    await execSvc.recordExecution(
      {
        tenantId: TENANT_UUID,
        ruleId: 'RULE_T01_CUSUM',
        assetId: ASSET_UUID,
        sourceEventRef: 'EVT-CUSUM-01',
        evaluationResult: 'SIGNAL_EMITTED',
        explanationFr: 'Siphonnage détecté',
      },
      mockClient as any,
    );

    expect(mockCorr.correlateSignal).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        signalExecutionId: EXEC_UUID_1,
        ruleId: 'RULE_T01_CUSUM',
        assetId: ASSET_UUID,
      }),
      mockClient,
    );
  });
});
