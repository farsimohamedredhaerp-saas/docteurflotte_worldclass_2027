import { BadRequestException } from '@nestjs/common';
import { ControlCasesService } from './control-cases.service';
import { SignalCorrelationRecord } from '../correlation/signal-correlation.service';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const USER_UUID = '33333333-3333-4333-8333-333333333333';
const CORR_UUID = '44444444-4444-4444-8444-444444444444';
const CASE_UUID = '55555555-5555-4555-8555-555555555555';
const WO_UUID = '66666666-6666-4666-8666-666666666666';

function buildCaseRow(overrides: Record<string, any> = {}) {
  const now = '2026-11-29T12:00:00.000Z';
  const due = '2026-11-30T12:00:00.000Z';
  return {
    id: CASE_UUID,
    case_code: 'CASE-20261129-ABC123',
    tenant_id: TENANT_UUID,
    case_type: 'FUEL_INTEGRITY',
    qualification_policy_code: 'QUAL_FUEL_INTEGRITY',
    asset_id: ASSET_UUID,
    source_signal_ids: [],
    evidence_refs: [],
    correlation_ids: [CORR_UUID],
    title_fr: '[FUEL_INTEGRITY] CORR-20261129-ABCDEF',
    description_fr: 'Anomalie carburant corroborée',
    priority: 'HIGH',
    status: 'OPEN',
    owner_user_id: USER_UUID,
    owner_email: 'chef.parc@nexttransit.dz',
    assigned_to_user_id: null,
    assigned_to_email: null,
    assigned_at: null,
    sla_acknowledge_due_at: due,
    sla_resolve_due_at: due,
    acknowledged_at: null,
    sla_breached: false,
    escalation_level: 0,
    escalated_at: null,
    escalated_to_email: null,
    require_closure_evidence: true,
    resolution_code: null,
    resolution_summary: null,
    resolved_at: null,
    resolved_by_user_id: null,
    resolved_by_email: null,
    closure_evidence_refs: [],
    closed_at: null,
    closed_by_user_id: null,
    closed_by_email: null,
    reopen_count: 0,
    last_reopened_at: null,
    last_reopen_reason: null,
    linked_work_order_id: null,
    linked_decision_id: null,
    linked_claim_id: null,
    metadata: {},
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function buildCorrelation(overrides: Partial<SignalCorrelationRecord> = {}): SignalCorrelationRecord {
  const now = '2026-11-29T12:00:00.000Z';
  return {
    id: CORR_UUID,
    correlationCode: 'CORR-20261129-ABCDEF',
    tenantId: TENANT_UUID,
    policyId: null,
    policyCode: 'CORR_FUEL_INTEGRITY',
    assetId: ASSET_UUID,
    componentDomain: 'FUEL_SYSTEM',
    relationshipClassification: 'POTENTIAL_RELATIONSHIP',
    status: 'OPEN',
    confidenceScore: 0.5,
    evidenceQuality: 'MEDIUM',
    signalCount: 1,
    duplicateCount: 0,
    windowStart: now,
    windowEnd: now,
    reevaluationCount: 0,
    lastReevaluatedAt: null,
    verifiedByUserId: null,
    verifiedByEmail: null,
    verifiedAt: null,
    causalityJustification: null,
    summaryFr: 'Corrélation carburant',
    metadata: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Gate 4 — Control Case Management', () => {
  it('ne crée PAS de Control Case pour un événement isolé ne remplissant pas la politique de qualification', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [
          {
            id: 'pol-1',
            tenant_id: null,
            policy_code: 'QUAL_FUEL_INTEGRITY',
            name_fr: 'Qualification Carburant',
            case_type: 'FUEL_INTEGRITY',
            component_domain: 'FUEL_SYSTEM',
            min_correlation_classification: 'CORROBORATED_PATTERN',
            min_signal_count: 2,
            min_confidence_score: 0.65,
            default_priority: 'HIGH',
            sla_acknowledge_minutes: 120,
            sla_resolve_minutes: 1440,
            escalation_after_minutes: 480,
            require_closure_evidence: true,
            is_active: true,
          },
        ],
      }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    const res = await svc.evaluateQualificationForCorrelation(
      TENANT_UUID,
      buildCorrelation({
        relationshipClassification: 'POTENTIAL_RELATIONSHIP',
        signalCount: 1,
        confidenceScore: 0.5,
      }),
    );

    expect(res.qualified).toBe(false);
    expect(res.controlCase).toBeUndefined();
    expect(mockClient.query).toHaveBeenCalledTimes(1);
  });

  it('crée un Control Case qualifié lorsqu une corrélation satisfait la politique configurable', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'pol-1',
              tenant_id: null,
              policy_code: 'QUAL_FUEL_INTEGRITY',
              name_fr: 'Qualification Carburant',
              case_type: 'FUEL_INTEGRITY',
              component_domain: 'FUEL_SYSTEM',
              min_correlation_classification: 'CORROBORATED_PATTERN',
              min_signal_count: 2,
              min_confidence_score: 0.65,
              default_priority: 'HIGH',
              sla_acknowledge_minutes: 120,
              sla_resolve_minutes: 1440,
              escalation_after_minutes: 480,
              require_closure_evidence: true,
              is_active: true,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // aucun cas actif existant
        .mockResolvedValueOnce({ rows: [buildCaseRow()] }) // INSERT control_cases
        .mockResolvedValueOnce({ rows: [] }), // INSERT control_case_audit_history
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    const res = await svc.evaluateQualificationForCorrelation(
      TENANT_UUID,
      buildCorrelation({
        relationshipClassification: 'CORROBORATED_PATTERN',
        signalCount: 2,
        confidenceScore: 0.72,
      }),
    );

    expect(res.qualified).toBe(true);
    expect(res.createdNew).toBe(true);
    expect(res.controlCase?.caseType).toBe('FUEL_INTEGRITY');
    expect(res.controlCase?.status).toBe('OPEN');
  });

  it('rejette les transitions d état interdites côté backend (OPEN -> CLOSED)', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({ rows: [buildCaseRow({ status: 'OPEN' })] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    await expect(
      svc.transitionStatus(
        TENANT_UUID,
        CASE_UUID,
        { targetStatus: 'CLOSED' },
        { userId: USER_UUID, email: 'chef@nexttransit.dz' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuse la clôture (RESOLVED -> CLOSED) sans preuve de clôture, puis l autorise avec closureEvidenceRefs', async () => {
    const mockClient = {
      query: jest
        .fn()
        // 1er appel : sans preuve -> rejeté avant UPDATE
        .mockResolvedValueOnce({ rows: [buildCaseRow({ status: 'RESOLVED' })] })
        // 2e appel : avec preuve -> SELECT + UPDATE + INSERT audit
        .mockResolvedValueOnce({ rows: [buildCaseRow({ status: 'RESOLVED' })] })
        .mockResolvedValueOnce({
          rows: [
            buildCaseRow({
              status: 'CLOSED',
              closure_evidence_refs: [{ evidenceId: 'ev-close-1', evidenceType: 'PV_CLOTURE' }],
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    await expect(
      svc.transitionStatus(
        TENANT_UUID,
        CASE_UUID,
        { targetStatus: 'CLOSED', closureEvidenceRefs: [] },
        { userId: USER_UUID },
      ),
    ).rejects.toThrow(BadRequestException);

    const closed = await svc.transitionStatus(
      TENANT_UUID,
      CASE_UUID,
      {
        targetStatus: 'CLOSED',
        closureEvidenceRefs: [{ evidenceId: 'ev-close-1', evidenceType: 'PV_CLOTURE', level: 'P3' }],
      },
      { userId: USER_UUID, email: 'chef@nexttransit.dz' },
    );

    expect(closed.status).toBe('CLOSED');
    expect(closed.closureEvidenceRefs).toHaveLength(1);
  });

  it('gère la réouverture tracée (CLOSED -> REOPENED) avec justification obligatoire', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [buildCaseRow({ status: 'CLOSED', reopen_count: 0 })] })
        .mockResolvedValueOnce({ rows: [buildCaseRow({ status: 'CLOSED', reopen_count: 0 })] })
        .mockResolvedValueOnce({
          rows: [
            buildCaseRow({
              status: 'REOPENED',
              reopen_count: 1,
              last_reopen_reason: 'Nouveau siphonnage constaté 48h après clôture.',
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    await expect(
      svc.transitionStatus(
        TENANT_UUID,
        CASE_UUID,
        { targetStatus: 'REOPENED', reasonFr: 'court' },
        { userId: USER_UUID },
      ),
    ).rejects.toThrow(BadRequestException);

    const reopened = await svc.transitionStatus(
      TENANT_UUID,
      CASE_UUID,
      {
        targetStatus: 'REOPENED',
        reasonFr: 'Nouveau siphonnage constaté 48h après clôture.',
      },
      { userId: USER_UUID, email: 'chef@nexttransit.dz' },
    );

    expect(reopened.status).toBe('REOPENED');
    expect(reopened.reopenCount).toBe(1);
  });

  it('escalade un cas et lie explicitement un Work Order sans confondre les entités', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [buildCaseRow({ escalation_level: 0, priority: 'HIGH' })] })
        .mockResolvedValueOnce({
          rows: [
            buildCaseRow({
              escalation_level: 1,
              priority: 'CRITICAL',
              escalated_to_email: 'dg@nexttransit.dz',
            }),
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // audit ESCALATED
        .mockResolvedValueOnce({
          rows: [buildCaseRow({ linked_work_order_id: WO_UUID })],
        })
        .mockResolvedValueOnce({ rows: [] }), // audit WORKFLOW_LINKED
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new ControlCasesService(mockDb as any);

    const escalated = await svc.escalateCase(
      TENANT_UUID,
      CASE_UUID,
      { escalatedToEmail: 'dg@nexttransit.dz', reasonFr: 'SLA dépassé sur dossier critique.' },
      { userId: USER_UUID },
    );
    expect(escalated.escalationLevel).toBe(1);
    expect(escalated.priority).toBe('CRITICAL');

    const linked = await svc.linkWorkflowRecord(
      TENANT_UUID,
      CASE_UUID,
      { workOrderId: WO_UUID },
      { userId: USER_UUID },
    );
    expect(linked.linkedWorkOrderId).toBe(WO_UUID);
  });
});
