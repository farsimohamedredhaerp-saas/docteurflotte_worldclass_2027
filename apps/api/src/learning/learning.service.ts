import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService, runInTenantContext } from '../database/database.service';
import { getRuleMetadata } from '../decisions/rule-manifest';

export interface LearningActor {
  userId: string;
  email?: string;
}

export interface PostInterventionReviewRecord {
  id: string;
  reviewCode: string;
  tenantId: string;
  outcomeId: string;
  assetId: string | null;
  controlCaseId: string | null;
  workOrderId: string | null;
  decisionId: string | null;
  componentDomain: string;
  rootCauseCategory: string;
  rootCauseAnalysisFr: string;
  lessonsLearnedFr: string;
  improvementProposals: Record<string, unknown>[];
  isRecurringFailure: boolean;
  recurrenceCount: number;
  status: 'DRAFT' | 'VALIDATED' | 'ARCHIVED';
  reviewerEmail: string | null;
  validatedByEmail: string | null;
  validatedAt: string | null;
  createdAt: string;
}

export interface RuleChangeRequestRecord {
  id: string;
  requestCode: string;
  tenantId: string;
  reviewId: string | null;
  outcomeId: string;
  ruleId: string;
  currentRuleVersion: string;
  proposedRuleVersion: string;
  proposedChanges: Record<string, unknown>;
  justificationFr: string;
  originSource: 'HUMAN_REVIEW' | 'AI_ASSISTED_HUMAN_REVIEW';
  autoApplyForbidden: boolean;
  status: 'PROPOSED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'APPLIED_MANUALLY';
  approvalVersion: number;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  approvedByUserId: string | null;
  approvedByEmail: string | null;
  approvedAt: string | null;
  approvalNotes: string | null;
  createdAt: string;
}

export interface RecurringFailureSummary {
  componentDomain: string;
  rootCauseCategory: string;
  occurrenceCount: number;
  affectedAssetsCount: number;
  latestOccurrenceAt: string;
}

export interface HistoricalOutcomeComparison {
  ruleId: string;
  totalVerifiedOutcomes: number;
  successfulRepairsCount: number;
  refutedOutcomesCount: number;
  successRatePct: number;
  avgExpectedValue: number | null;
  avgVerifiedValue: number | null;
  avgVariance: number | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class LearningService {
  constructor(@Optional() private readonly db?: DatabaseService) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private mapReview(r: Record<string, any>): PostInterventionReviewRecord {
    return {
      id: r.id,
      reviewCode: r.review_code,
      tenantId: r.tenant_id,
      outcomeId: r.outcome_id,
      assetId: r.asset_id ?? null,
      controlCaseId: r.control_case_id ?? null,
      workOrderId: r.work_order_id ?? null,
      decisionId: r.decision_id ?? null,
      componentDomain: r.component_domain,
      rootCauseCategory: r.root_cause_category,
      rootCauseAnalysisFr: r.root_cause_analysis_fr,
      lessonsLearnedFr: r.lessons_learned_fr,
      improvementProposals: Array.isArray(r.improvement_proposals) ? r.improvement_proposals : [],
      isRecurringFailure: Boolean(r.is_recurring_failure),
      recurrenceCount: Number(r.recurrence_count || 1),
      status: r.status,
      reviewerEmail: r.reviewer_email ?? null,
      validatedByEmail: r.validated_by_email ?? null,
      validatedAt: r.validated_at ? this.toIso(r.validated_at) : null,
      createdAt: this.toIso(r.created_at),
    };
  }

  private mapRuleChange(r: Record<string, any>): RuleChangeRequestRecord {
    return {
      id: r.id,
      requestCode: r.request_code,
      tenantId: r.tenant_id,
      reviewId: r.review_id ?? null,
      outcomeId: r.outcome_id,
      ruleId: r.rule_id,
      currentRuleVersion: r.current_rule_version,
      proposedRuleVersion: r.proposed_rule_version,
      proposedChanges: r.proposed_changes && typeof r.proposed_changes === 'object' ? r.proposed_changes : {},
      justificationFr: r.justification_fr,
      originSource: r.origin_source,
      autoApplyForbidden: Boolean(r.auto_apply_forbidden),
      status: r.status,
      approvalVersion: Number(r.approval_version || 1),
      requestedByUserId: r.requested_by_user_id ?? null,
      requestedByEmail: r.requested_by_email ?? null,
      approvedByUserId: r.approved_by_user_id ?? null,
      approvedByEmail: r.approved_by_email ?? null,
      approvedAt: r.approved_at ? this.toIso(r.approved_at) : null,
      approvalNotes: r.approval_notes ?? null,
      createdAt: this.toIso(r.created_at),
    };
  }

  /**
   * Crée une revue post-intervention (RCA + leçons apprises + détection récurrence).
   * INVARIANT GATE 8 : Uniquement autorisée à partir d'un résultat VERIFIED ou REFUTED.
   */
  async createPostInterventionReview(
    tenantId: string,
    dto: {
      outcomeId: string;
      componentDomain: string;
      rootCauseCategory: string;
      rootCauseAnalysisFr: string;
      lessonsLearnedFr: string;
      improvementProposals?: Record<string, unknown>[];
    },
    actor: LearningActor,
  ): Promise<PostInterventionReviewRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour LearningService.');
    }
    if (!dto.rootCauseAnalysisFr?.trim() || !dto.lessonsLearnedFr?.trim()) {
      throw new BadRequestException('rootCauseAnalysisFr et lessonsLearnedFr sont obligatoires.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      // 1. Vérifier que le résultat existe ET est VERIFIED ou REFUTED
      const outcomeRes = await client.query<{
        id: string;
        status: string;
        asset_id: string | null;
        control_case_id: string | null;
        work_order_id: string | null;
        decision_id: string | null;
      }>(
        `SELECT id, status, asset_id, control_case_id, work_order_id, decision_id
         FROM operational_outcomes
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         LIMIT 1`,
        [dto.outcomeId, tenantId],
      );
      if (outcomeRes.rows.length === 0) {
        throw new NotFoundException(`Résultat ${dto.outcomeId} introuvable.`);
      }
      const outcome = outcomeRes.rows[0];
      if (outcome.status !== 'VERIFIED' && outcome.status !== 'REFUTED') {
        throw new BadRequestException(
          `Apprentissage organisationnel refusé : le résultat ${dto.outcomeId} doit être VERIFIED ou REFUTED (statut actuel : ${outcome.status}).`,
        );
      }

      // 2. Identification automatique des pannes récurrentes (même domaine + même catégorie)
      const recurRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM learning_post_intervention_reviews
         WHERE tenant_id = $1::uuid
           AND component_domain = $2
           AND root_cause_category = $3`,
        [tenantId, dto.componentDomain, dto.rootCauseCategory],
      );
      const priorCount = Number(recurRes.rows[0]?.count || 0);
      const recurrenceCount = priorCount + 1;
      const isRecurringFailure = recurrenceCount >= 2;

      const reviewCode = `REV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const insertRes = await client.query(
        `INSERT INTO learning_post_intervention_reviews (
           review_code, tenant_id, outcome_id, asset_id, control_case_id,
           work_order_id, decision_id, component_domain, root_cause_category,
           root_cause_analysis_fr, lessons_learned_fr, improvement_proposals,
           is_recurring_failure, recurrence_count, status,
           reviewer_user_id, reviewer_email
         ) VALUES (
           $1, $2::uuid, $3::uuid, $4::uuid, $5::uuid,
           $6::uuid, $7::uuid, $8, $9,
           $10, $11, $12::jsonb,
           $13, $14, 'DRAFT',
           $15::uuid, $16
         )
         RETURNING *`,
        [
          reviewCode,
          tenantId,
          outcome.id,
          outcome.asset_id,
          outcome.control_case_id,
          outcome.work_order_id,
          outcome.decision_id,
          dto.componentDomain.trim(),
          dto.rootCauseCategory.trim(),
          dto.rootCauseAnalysisFr.trim(),
          dto.lessonsLearnedFr.trim(),
          JSON.stringify(dto.improvementProposals || []),
          isRecurringFailure,
          recurrenceCount,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
        ],
      );

      return this.mapReview(insertRes.rows[0]);
    });
  }

  async validateReview(
    tenantId: string,
    reviewId: string,
    actor: LearningActor,
  ): Promise<PostInterventionReviewRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour valider une revue.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const updRes = await client.query(
        `UPDATE learning_post_intervention_reviews
         SET status = 'VALIDATED',
             validated_by_user_id = $1::uuid,
             validated_by_email = $2,
             validated_at = NOW(),
             updated_at = NOW()
         WHERE id = $3::uuid AND tenant_id = $4::uuid
         RETURNING *`,
        [this.normalizeUuid(actor.userId), actor.email ?? null, reviewId, tenantId],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException(`Revue post-intervention ${reviewId} introuvable.`);
      }
      return this.mapReview(updRes.rows[0]);
    });
  }

  /**
   * Soumet une demande versionnée de modification de règle (JAMAIS appliquée automatiquement).
   * Interdit toute modification d'une règle verrouillée par la loi (`isLockedByLaw = true`).
   */
  async proposeRuleChange(
    tenantId: string,
    dto: {
      outcomeId: string;
      reviewId?: string | null;
      ruleId: string;
      proposedRuleVersion: string;
      proposedChanges: Record<string, unknown>;
      justificationFr: string;
      originSource?: 'HUMAN_REVIEW' | 'AI_ASSISTED_HUMAN_REVIEW';
    },
    actor: LearningActor,
  ): Promise<RuleChangeRequestRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour proposer un changement de règle.');
    }

    const ruleMeta = getRuleMetadata(dto.ruleId);
    if (ruleMeta.isLockedByLaw) {
      throw new ForbiddenException(
        `Modification interdite : la règle ${ruleMeta.id} est verrouillée par la loi (${ruleMeta.legalReference || 'disposition légale'}).`,
      );
    }
    if (!dto.justificationFr || dto.justificationFr.trim().length < 15) {
      throw new BadRequestException(
        'Une justification fondée sur les résultats vérifiés (>= 15 caractères) est requise.',
      );
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const outcomeRes = await client.query<{ status: string }>(
        `SELECT status FROM operational_outcomes WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [dto.outcomeId, tenantId],
      );
      if (outcomeRes.rows.length === 0) {
        throw new NotFoundException(`Résultat ${dto.outcomeId} introuvable.`);
      }
      if (outcomeRes.rows[0].status !== 'VERIFIED' && outcomeRes.rows[0].status !== 'REFUTED') {
        throw new BadRequestException(
          'Une demande de changement de règle exige un résultat opérationnel VERIFIED ou REFUTED.',
        );
      }

      const requestCode = `RCR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const res = await client.query(
        `INSERT INTO learning_rule_change_requests (
           request_code, tenant_id, review_id, outcome_id,
           rule_id, current_rule_version, proposed_rule_version,
           proposed_changes, justification_fr, origin_source,
           auto_apply_forbidden, status, approval_version,
           requested_by_user_id, requested_by_email
         ) VALUES (
           $1, $2::uuid, $3::uuid, $4::uuid,
           $5, $6, $7,
           $8::jsonb, $9, $10,
           TRUE, 'PROPOSED', 1,
           $11::uuid, $12
         )
         RETURNING *`,
        [
          requestCode,
          tenantId,
          this.normalizeUuid(dto.reviewId),
          dto.outcomeId,
          ruleMeta.id,
          ruleMeta.version,
          dto.proposedRuleVersion.trim(),
          JSON.stringify(dto.proposedChanges || {}),
          dto.justificationFr.trim(),
          dto.originSource || 'HUMAN_REVIEW',
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
        ],
      );

      return this.mapRuleChange(res.rows[0]);
    });
  }

  /**
   * Approbation ou rejet humain versionné avec SoD stricte (demandeur ≠ approbateur).
   */
  async decideRuleChange(
    tenantId: string,
    requestId: string,
    dto: { decision: 'APPROVED' | 'REJECTED'; notesFr: string },
    actor: LearningActor,
  ): Promise<RuleChangeRequestRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour approuver un changement de règle.');
    }
    if (!dto.notesFr || dto.notesFr.trim().length < 10) {
      throw new BadRequestException('Des notes d’approbation (>= 10 caractères) sont obligatoires.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const reqRes = await client.query(
        `SELECT * FROM learning_rule_change_requests WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [requestId, tenantId],
      );
      if (reqRes.rows.length === 0) {
        throw new NotFoundException(`Demande de changement ${requestId} introuvable.`);
      }
      const existing = this.mapRuleChange(reqRes.rows[0]);

      if (existing.requestedByUserId && existing.requestedByUserId === actor.userId) {
        throw new ForbiddenException(
          'Séparation des tâches (SoD) : l’auteur d’une demande de changement de règle ne peut pas l’approuver lui-même.',
        );
      }

      const nextApprovalVersion = existing.approvalVersion + 1;

      const updRes = await client.query(
        `UPDATE learning_rule_change_requests
         SET status = $1,
             approval_version = $2,
             approved_by_user_id = $3::uuid,
             approved_by_email = $4,
             approved_at = NOW(),
             approval_notes = $5,
             updated_at = NOW()
         WHERE id = $6::uuid AND tenant_id = $7::uuid
         RETURNING *`,
        [
          dto.decision,
          nextApprovalVersion,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          dto.notesFr.trim(),
          requestId,
          tenantId,
        ],
      );

      await client.query(
        `INSERT INTO learning_rule_change_approvals (
           tenant_id, change_request_id, approval_version, decision,
           actor_user_id, actor_email, notes_fr
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5::uuid, $6, $7)`,
        [
          tenantId,
          requestId,
          nextApprovalVersion,
          dto.decision,
          actor.userId,
          actor.email ?? null,
          dto.notesFr.trim(),
        ],
      );

      return this.mapRuleChange(updRes.rows[0]);
    });
  }

  async identifyRecurringFailures(
    tenantId: string,
    minOccurrences = 2,
  ): Promise<RecurringFailureSummary[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour identifier les pannes récurrentes.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query<{
        component_domain: string;
        root_cause_category: string;
        occurrence_count: string;
        affected_assets_count: string;
        latest_occurrence_at: Date | string;
      }>(
        `SELECT
           component_domain,
           root_cause_category,
           COUNT(*)::text AS occurrence_count,
           COUNT(DISTINCT asset_id)::text AS affected_assets_count,
           MAX(created_at) AS latest_occurrence_at
         FROM learning_post_intervention_reviews
         WHERE tenant_id = $1::uuid
         GROUP BY component_domain, root_cause_category
         HAVING COUNT(*) >= $2
         ORDER BY COUNT(*) DESC, MAX(created_at) DESC`,
        [tenantId, Math.max(1, minOccurrences)],
      );

      return res.rows.map((r) => ({
        componentDomain: r.component_domain,
        rootCauseCategory: r.root_cause_category,
        occurrenceCount: Number(r.occurrence_count),
        affectedAssetsCount: Number(r.affected_assets_count),
        latestOccurrenceAt: this.toIso(r.latest_occurrence_at),
      }));
    });
  }

  async getHistoricalComparison(
    tenantId: string,
    ruleId: string,
  ): Promise<HistoricalOutcomeComparison> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour la comparaison historique.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query<{
        total_verified: string;
        successful_repairs: string;
        refuted_count: string;
        avg_expected: string | null;
        avg_verified: string | null;
        avg_variance: string | null;
      }>(
        `SELECT
           COUNT(*)::text AS total_verified,
           COUNT(*) FILTER (WHERE o.repair_verified_successful = TRUE)::text AS successful_repairs,
           COUNT(*) FILTER (WHERE o.status = 'REFUTED')::text AS refuted_count,
           AVG(o.expected_value)::text AS avg_expected,
           AVG(o.verified_value)::text AS avg_verified,
           AVG(o.variance_vs_expected)::text AS avg_variance
         FROM operational_outcomes o
         LEFT JOIN decision_recommendations d ON d.id = o.decision_id
         WHERE o.tenant_id = $1::uuid
           AND o.status IN ('VERIFIED', 'REFUTED')
           AND ($2 = '' OR d.rule_id = $2)`,
        [tenantId, ruleId || ''],
      );

      const row = res.rows[0];
      const total = Number(row?.total_verified || 0);
      const success = Number(row?.successful_repairs || 0);
      return {
        ruleId: ruleId || 'ALL',
        totalVerifiedOutcomes: total,
        successfulRepairsCount: success,
        refutedOutcomesCount: Number(row?.refuted_count || 0),
        successRatePct: total > 0 ? Math.round((success / total) * 1000) / 10 : 0,
        avgExpectedValue: row?.avg_expected !== null ? Number(row.avg_expected) : null,
        avgVerifiedValue: row?.avg_verified !== null ? Number(row.avg_verified) : null,
        avgVariance: row?.avg_variance !== null ? Number(row.avg_variance) : null,
      };
    });
  }

  /**
   * Liste les revues post-intervention (RCA & leçons apprises) du tenant (sous RLS).
   */
  async listReviews(
    tenantId: string,
    filter: { status?: string; limit?: number } = {},
  ): Promise<PostInterventionReviewRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les revues.');
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    const conditions = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }

    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM learning_post_intervention_reviews
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapReview(r));
    });
  }

  /**
   * Liste les demandes versionnées de changement de règle (sous RLS).
   */
  async listRuleChanges(
    tenantId: string,
    filter: { status?: string; ruleId?: string; limit?: number } = {},
  ): Promise<RuleChangeRequestRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les demandes de changement.');
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    const conditions = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.ruleId) {
      params.push(filter.ruleId);
      conditions.push(`rule_id = $${params.length}`);
    }

    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM learning_rule_change_requests
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapRuleChange(r));
    });
  }
}
