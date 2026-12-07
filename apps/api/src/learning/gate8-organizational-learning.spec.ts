import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LearningService } from './learning.service';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID = '22222222-2222-4222-8222-222222222222';
const USER_REQ = '33333333-3333-4333-8333-333333333331';
const USER_APP = '33333333-3333-4333-8333-333333333332';
const OUTCOME_UUID = '44444444-4444-4444-8444-444444444444';
const REVIEW_UUID = '55555555-5555-4555-8555-555555555555';
const RCR_UUID = '66666666-6666-4666-8666-666666666666';

describe('Gate 8 — Organizational Learning (Unit / Mocked DB)', () => {
  it('refuse de créer une revue post-intervention tant que le résultat n est pas VERIFIED ou REFUTED', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [{ id: OUTCOME_UUID, status: 'REPORTED', asset_id: ASSET_UUID }],
      }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new LearningService(mockDb as any);

    await expect(
      svc.createPostInterventionReview(
        TENANT_UUID,
        {
          outcomeId: OUTCOME_UUID,
          componentDomain: 'FUEL_SYSTEM',
          rootCauseCategory: 'SIPHONING_UNSECURED_PARKING',
          rootCauseAnalysisFr: 'Stationnement nocturne non sécurisé hors dépôt.',
          lessonsLearnedFr: 'Imposer le géofencing de stationnement nocturne.',
        },
        { userId: USER_REQ },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('crée une revue post-intervention sur résultat VERIFIED et détecte automatiquement la récurrence', async () => {
    const now = '2026-11-29T12:00:00.000Z';
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: OUTCOME_UUID,
              status: 'VERIFIED',
              asset_id: ASSET_UUID,
              control_case_id: null,
              work_order_id: null,
              decision_id: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ count: '2' }] }) // 2 occurrences préalables -> recurrenceCount = 3
        .mockResolvedValueOnce({
          rows: [
            {
              id: REVIEW_UUID,
              review_code: 'REV-20261129-ABC123',
              tenant_id: TENANT_UUID,
              outcome_id: OUTCOME_UUID,
              asset_id: ASSET_UUID,
              component_domain: 'FUEL_SYSTEM',
              root_cause_category: 'SIPHONING_UNSECURED_PARKING',
              root_cause_analysis_fr: 'Stationnement non sécurisé',
              lessons_learned_fr: 'Bouchon anti-siphonnage + géofencing',
              improvement_proposals: [{ proposal: 'Installer crépine anti-siphonnage' }],
              is_recurring_failure: true,
              recurrence_count: 3,
              status: 'DRAFT',
              reviewer_email: 'chef@nexttransit.dz',
              created_at: now,
            },
          ],
        }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new LearningService(mockDb as any);

    const review = await svc.createPostInterventionReview(
      TENANT_UUID,
      {
        outcomeId: OUTCOME_UUID,
        componentDomain: 'FUEL_SYSTEM',
        rootCauseCategory: 'SIPHONING_UNSECURED_PARKING',
        rootCauseAnalysisFr: 'Stationnement non sécurisé',
        lessonsLearnedFr: 'Bouchon anti-siphonnage + géofencing',
        improvementProposals: [{ proposal: 'Installer crépine anti-siphonnage' }],
      },
      { userId: USER_REQ, email: 'chef@nexttransit.dz' },
    );

    expect(review.isRecurringFailure).toBe(true);
    expect(review.recurrenceCount).toBe(3);
    expect(review.status).toBe('DRAFT');
  });

  it('refuse toute demande de modification sur une règle verrouillée par la loi (R1 / RULE_09_RAS)', async () => {
    const mockDb = { withTenantContext: jest.fn() };
    const svc = new LearningService(mockDb as any);

    await expect(
      svc.proposeRuleChange(
        TENANT_UUID,
        {
          outcomeId: OUTCOME_UUID,
          ruleId: 'R1',
          proposedRuleVersion: '1.1',
          proposedChanges: { threshold: 120 },
          justificationFr: 'Proposition de relever le seuil de sécurité critique.',
        },
        { userId: USER_REQ },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('impose la SoD (demandeur ≠ approbateur) sur l approbation versionnée d un changement de règle', async () => {
    const now = '2026-11-29T12:00:00.000Z';
    const rcrRow = {
      id: RCR_UUID,
      request_code: 'RCR-20261129-ABC123',
      tenant_id: TENANT_UUID,
      review_id: REVIEW_UUID,
      outcome_id: OUTCOME_UUID,
      rule_id: 'RULE_T01_CUSUM',
      current_rule_version: '1.0',
      proposed_rule_version: '1.1',
      proposed_changes: { cusum_threshold_h_liters: 12.0 },
      justification_fr: 'Calibration CUSUM basée sur 3 audits vérifiés.',
      origin_source: 'HUMAN_REVIEW',
      auto_apply_forbidden: true,
      status: 'PROPOSED',
      approval_version: 1,
      requested_by_user_id: USER_REQ,
      requested_by_email: 'analyst@nexttransit.dz',
      approved_by_user_id: null,
      approved_by_email: null,
      approved_at: null,
      approval_notes: null,
      created_at: now,
    };

    const mockClient = {
      query: jest
        .fn()
        // 1. Auto-approbation -> ForbiddenException
        .mockResolvedValueOnce({ rows: [rcrRow] })
        // 2. Approbation par un second acteur -> APPROVED + INSERT learning_rule_change_approvals
        .mockResolvedValueOnce({ rows: [rcrRow] })
        .mockResolvedValueOnce({
          rows: [
            {
              ...rcrRow,
              status: 'APPROVED',
              approval_version: 2,
              approved_by_user_id: USER_APP,
              approved_by_email: 'director@nexttransit.dz',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new LearningService(mockDb as any);

    await expect(
      svc.decideRuleChange(
        TENANT_UUID,
        RCR_UUID,
        { decision: 'APPROVED', notesFr: 'Auto-validation interdite par SoD.' },
        { userId: USER_REQ, email: 'analyst@nexttransit.dz' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const approved = await svc.decideRuleChange(
      TENANT_UUID,
      RCR_UUID,
      { decision: 'APPROVED', notesFr: 'Validé après revue des 3 résultats vérifiés.' },
      { userId: USER_APP, email: 'director@nexttransit.dz' },
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvalVersion).toBe(2);
    expect(approved.autoApplyForbidden).toBe(true);
  });

  it('liste les revues post-intervention et les demandes de changement de règle sous contexte tenant', async () => {
    const now = '2026-12-04T08:00:00.000Z';
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: REVIEW_UUID,
              review_code: 'REV-20261204-001',
              tenant_id: TENANT_UUID,
              outcome_id: OUTCOME_UUID,
              asset_id: ASSET_UUID,
              component_domain: 'MOTEUR',
              root_cause_category: 'THERMAL_DRIFT',
              root_cause_analysis_fr: 'Radiateur obstrué par poussière saharienne.',
              lessons_learned_fr: 'Nettoyage soufflage tous les 5000 km Sud.',
              improvement_proposals: [],
              is_recurring_failure: true,
              recurrence_count: 2,
              status: 'VALIDATED',
              created_at: now,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: RCR_UUID,
              request_code: 'RCR-20261204-001',
              tenant_id: TENANT_UUID,
              review_id: REVIEW_UUID,
              outcome_id: OUTCOME_UUID,
              rule_id: 'RULE_T01_CUSUM',
              current_rule_version: '1.0',
              proposed_rule_version: '1.1',
              proposed_changes: { cusum_threshold_h_liters: 14 },
              justification_fr: 'Réduction faux positifs route RN1.',
              origin_source: 'HUMAN_REVIEW',
              auto_apply_forbidden: true,
              status: 'PROPOSED',
              approval_version: 1,
              created_at: now,
            },
          ],
        }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const svc = new LearningService(mockDb as any);

    const reviews = await svc.listReviews(TENANT_UUID, { status: 'VALIDATED' });
    const changes = await svc.listRuleChanges(TENANT_UUID, { ruleId: 'RULE_T01_CUSUM' });

    expect(reviews).toHaveLength(1);
    expect(reviews[0].reviewCode).toBe('REV-20261204-001');
    expect(changes).toHaveLength(1);
    expect(changes[0].autoApplyForbidden).toBe(true);
  });
});
