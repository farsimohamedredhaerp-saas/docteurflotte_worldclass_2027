import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService, runInTenantContext } from '../database/database.service';
import {
  RelationshipClassification,
  SignalCorrelationRecord,
} from '../correlation/signal-correlation.service';

export type ControlCaseType =
  | 'FUEL_INTEGRITY'
  | 'SAFETY_CRITICAL'
  | 'MAINTENANCE_COMPLIANCE'
  | 'CLAIMS_DISPUTE'
  | 'OPERATIONAL_CONTROL'
  | 'REGULATORY_COMPLIANCE';

export type ControlCasePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ControlCaseStatus =
  | 'OPEN'
  | 'TRIAGED'
  | 'IN_INVESTIGATION'
  | 'ACTION_PENDING'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED'
  | 'CANCELLED';

export interface ControlCaseActor {
  userId: string;
  email?: string;
}

export interface ControlCaseEvidenceRef {
  evidenceId: string;
  evidenceType: string;
  level?: string;
  notes?: string;
}

export interface QualificationPolicyRecord {
  id: string;
  tenantId: string | null;
  policyCode: string;
  nameFr: string;
  caseType: ControlCaseType;
  componentDomain: string;
  minCorrelationClassification: RelationshipClassification;
  minSignalCount: number;
  minConfidenceScore: number;
  defaultPriority: ControlCasePriority;
  slaAcknowledgeMinutes: number;
  slaResolveMinutes: number;
  escalationAfterMinutes: number;
  requireClosureEvidence: boolean;
  isActive: boolean;
}

export interface UpsertQualificationPolicyInput {
  policyCode: string;
  nameFr: string;
  caseType: ControlCaseType;
  componentDomain: string;
  minCorrelationClassification: RelationshipClassification;
  minSignalCount: number;
  minConfidenceScore: number;
  defaultPriority?: ControlCasePriority;
  slaAcknowledgeMinutes?: number;
  slaResolveMinutes?: number;
  escalationAfterMinutes?: number;
  requireClosureEvidence?: boolean;
  isActive?: boolean;
}

export interface CreateControlCaseInput {
  caseType: ControlCaseType;
  assetId?: string | null;
  sourceSignalIds?: string[];
  evidenceRefs?: ControlCaseEvidenceRef[];
  correlationIds?: string[];
  titleFr: string;
  descriptionFr: string;
  priority?: ControlCasePriority;
  ownerUserId?: string | null;
  ownerEmail?: string | null;
  assignedToUserId?: string | null;
  assignedToEmail?: string | null;
  slaAcknowledgeMinutes?: number;
  slaResolveMinutes?: number;
  requireClosureEvidence?: boolean;
  qualificationPolicyCode?: string | null;
  linkedWorkOrderId?: string | null;
  linkedDecisionId?: string | null;
  linkedClaimId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface ControlCaseRecord {
  id: string;
  caseCode: string;
  tenantId: string;
  caseType: ControlCaseType;
  qualificationPolicyCode: string | null;
  assetId: string | null;
  sourceSignalIds: string[];
  evidenceRefs: ControlCaseEvidenceRef[];
  correlationIds: string[];
  titleFr: string;
  descriptionFr: string;
  priority: ControlCasePriority;
  status: ControlCaseStatus;
  ownerUserId: string | null;
  ownerEmail: string | null;
  assignedToUserId: string | null;
  assignedToEmail: string | null;
  assignedAt: string | null;
  slaAcknowledgeDueAt: string;
  slaResolveDueAt: string;
  acknowledgedAt: string | null;
  slaBreached: boolean;
  escalationLevel: number;
  escalatedAt: string | null;
  escalatedToEmail: string | null;
  requireClosureEvidence: boolean;
  resolutionCode: string | null;
  resolutionSummary: string | null;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  resolvedByEmail: string | null;
  closureEvidenceRefs: ControlCaseEvidenceRef[];
  closedAt: string | null;
  closedByUserId: string | null;
  closedByEmail: string | null;
  reopenCount: number;
  lastReopenedAt: string | null;
  lastReopenReason: string | null;
  linkedWorkOrderId: string | null;
  linkedDecisionId: string | null;
  linkedClaimId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ControlCaseAuditEvent {
  id: string;
  caseId: string;
  eventType: string;
  previousStatus: string | null;
  newStatus: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  noteFr: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface QualificationEvaluationResult {
  qualified: boolean;
  reasonFr: string;
  policyCode?: string;
  controlCase?: ControlCaseRecord;
  createdNew?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CLASSIFICATION_RANK: Readonly<Record<RelationshipClassification, number>> = {
  POTENTIAL_RELATIONSHIP: 1,
  CORROBORATED_PATTERN: 2,
  VERIFIED_CAUSALITY: 3,
};

/**
 * Transitions d'état strictement imposées côté backend (Gate 4).
 */
export const ALLOWED_CONTROL_CASE_TRANSITIONS: Readonly<
  Record<ControlCaseStatus, readonly ControlCaseStatus[]>
> = {
  OPEN: ['TRIAGED', 'IN_INVESTIGATION', 'CANCELLED'],
  TRIAGED: ['IN_INVESTIGATION', 'ACTION_PENDING', 'CANCELLED'],
  IN_INVESTIGATION: ['ACTION_PENDING', 'RESOLVED', 'CANCELLED'],
  ACTION_PENDING: ['IN_INVESTIGATION', 'RESOLVED', 'CANCELLED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['IN_INVESTIGATION', 'ACTION_PENDING', 'RESOLVED'],
  CANCELLED: ['REOPENED'],
};

@Injectable()
export class ControlCasesService {
  private readonly logger = new Logger(ControlCasesService.name);

  constructor(@Optional() private readonly db?: DatabaseService) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    return String(value);
  }

  private assertTransitionAllowed(from: ControlCaseStatus, to: ControlCaseStatus): void {
    const allowed = ALLOWED_CONTROL_CASE_TRANSITIONS[from] || [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(
        `Transition d'état interdite pour le Control Case : ${from} → ${to}. Transitions autorisées : [${allowed.join(', ')}].`,
      );
    }
  }

  private mapCase(row: Record<string, any>): ControlCaseRecord {
    return {
      id: row.id,
      caseCode: row.case_code,
      tenantId: row.tenant_id,
      caseType: row.case_type as ControlCaseType,
      qualificationPolicyCode: row.qualification_policy_code ?? null,
      assetId: row.asset_id ?? null,
      sourceSignalIds: Array.isArray(row.source_signal_ids) ? row.source_signal_ids : [],
      evidenceRefs: Array.isArray(row.evidence_refs) ? row.evidence_refs : [],
      correlationIds: Array.isArray(row.correlation_ids) ? row.correlation_ids : [],
      titleFr: row.title_fr,
      descriptionFr: row.description_fr,
      priority: row.priority as ControlCasePriority,
      status: row.status as ControlCaseStatus,
      ownerUserId: row.owner_user_id ?? null,
      ownerEmail: row.owner_email ?? null,
      assignedToUserId: row.assigned_to_user_id ?? null,
      assignedToEmail: row.assigned_to_email ?? null,
      assignedAt: row.assigned_at ? this.toIso(row.assigned_at) : null,
      slaAcknowledgeDueAt: this.toIso(row.sla_acknowledge_due_at),
      slaResolveDueAt: this.toIso(row.sla_resolve_due_at),
      acknowledgedAt: row.acknowledged_at ? this.toIso(row.acknowledged_at) : null,
      slaBreached: Boolean(row.sla_breached),
      escalationLevel: Number(row.escalation_level || 0),
      escalatedAt: row.escalated_at ? this.toIso(row.escalated_at) : null,
      escalatedToEmail: row.escalated_to_email ?? null,
      requireClosureEvidence: Boolean(row.require_closure_evidence),
      resolutionCode: row.resolution_code ?? null,
      resolutionSummary: row.resolution_summary ?? null,
      resolvedAt: row.resolved_at ? this.toIso(row.resolved_at) : null,
      resolvedByUserId: row.resolved_by_user_id ?? null,
      resolvedByEmail: row.resolved_by_email ?? null,
      closureEvidenceRefs: Array.isArray(row.closure_evidence_refs)
        ? row.closure_evidence_refs
        : [],
      closedAt: row.closed_at ? this.toIso(row.closed_at) : null,
      closedByUserId: row.closed_by_user_id ?? null,
      closedByEmail: row.closed_by_email ?? null,
      reopenCount: Number(row.reopen_count || 0),
      lastReopenedAt: row.last_reopened_at ? this.toIso(row.last_reopened_at) : null,
      lastReopenReason: row.last_reopen_reason ?? null,
      linkedWorkOrderId: row.linked_work_order_id ?? null,
      linkedDecisionId: row.linked_decision_id ?? null,
      linkedClaimId: row.linked_claim_id ?? null,
      metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  private mapPolicy(row: Record<string, any>): QualificationPolicyRecord {
    return {
      id: row.id,
      tenantId: row.tenant_id ?? null,
      policyCode: row.policy_code,
      nameFr: row.name_fr,
      caseType: row.case_type as ControlCaseType,
      componentDomain: row.component_domain,
      minCorrelationClassification:
        row.min_correlation_classification as RelationshipClassification,
      minSignalCount: Number(row.min_signal_count),
      minConfidenceScore: Number(row.min_confidence_score),
      defaultPriority: row.default_priority as ControlCasePriority,
      slaAcknowledgeMinutes: Number(row.sla_acknowledge_minutes),
      slaResolveMinutes: Number(row.sla_resolve_minutes),
      escalationAfterMinutes: Number(row.escalation_after_minutes),
      requireClosureEvidence: Boolean(row.require_closure_evidence),
      isActive: Boolean(row.is_active),
    };
  }

  private mapAudit(row: Record<string, any>): ControlCaseAuditEvent {
    return {
      id: row.id,
      caseId: row.case_id,
      eventType: row.event_type,
      previousStatus: row.previous_status ?? null,
      newStatus: row.new_status ?? null,
      actorUserId: row.actor_user_id ?? null,
      actorEmail: row.actor_email ?? null,
      noteFr: row.note_fr,
      payload: row.payload && typeof row.payload === 'object' ? row.payload : {},
      createdAt: this.toIso(row.created_at),
    };
  }

  /**
   * Évalue les politiques de qualification configurables sur une corrélation Gate 3.
   * INVARIANT GATE 4 : Ne crée pas un Control Case pour chaque événement — uniquement
   * lorsque la corrélation satisfait les critères de la politique (classification,
   * nombre de signaux, confiance minimale).
   */
  async evaluateQualificationForCorrelation(
    tenantId: string,
    correlation: SignalCorrelationRecord,
    context: {
      sourceSignalIds?: string[];
      evidenceRefs?: ControlCaseEvidenceRef[];
    } = {},
    client?: Pick<PoolClient, 'query'>,
  ): Promise<QualificationEvaluationResult> {
    if (!UUID_REGEX.test(tenantId)) {
      throw new BadRequestException('tenantId UUID valide requis.');
    }

    const execute = async (txClient: Pick<PoolClient, 'query'>): Promise<QualificationEvaluationResult> => {
      // 1. Charger la politique active applicable au domaine composant
      const polRes = await txClient.query(
        `SELECT *
         FROM control_case_qualification_policies
         WHERE is_active = TRUE
           AND component_domain = $1
           AND (tenant_id = $2::uuid OR tenant_id IS NULL)
         ORDER BY (tenant_id IS NOT NULL) DESC, updated_at DESC
         LIMIT 1`,
        [correlation.componentDomain, tenantId],
      );

      if (polRes.rows.length === 0) {
        return {
          qualified: false,
          reasonFr: `Aucune politique de qualification active pour le domaine ${correlation.componentDomain}.`,
        };
      }

      const policy = this.mapPolicy(polRes.rows[0]);

      const classRank = CLASSIFICATION_RANK[correlation.relationshipClassification] || 0;
      const minRank = CLASSIFICATION_RANK[policy.minCorrelationClassification] || 0;

      if (classRank < minRank) {
        return {
          qualified: false,
          policyCode: policy.policyCode,
          reasonFr: `Classification ${correlation.relationshipClassification} inférieure au seuil requis (${policy.minCorrelationClassification}).`,
        };
      }

      if (correlation.signalCount < policy.minSignalCount) {
        return {
          qualified: false,
          policyCode: policy.policyCode,
          reasonFr: `Nombre de signaux (${correlation.signalCount}) inférieur au minimum requis (${policy.minSignalCount}).`,
        };
      }

      if (correlation.confidenceScore < policy.minConfidenceScore) {
        return {
          qualified: false,
          policyCode: policy.policyCode,
          reasonFr: `Score de confiance (${correlation.confidenceScore}) inférieur au seuil (${policy.minConfidenceScore}).`,
        };
      }

      // 2. Vérifier si un Control Case actif existe déjà pour cette corrélation (idempotence)
      const existingRes = await txClient.query(
        `SELECT *
         FROM control_cases
         WHERE tenant_id = $1::uuid
           AND status NOT IN ('CLOSED', 'CANCELLED')
           AND correlation_ids @> $2::jsonb
         ORDER BY created_at DESC
         LIMIT 1`,
        [tenantId, JSON.stringify([correlation.id])],
      );

      if (existingRes.rows.length > 0) {
        const existing = this.mapCase(existingRes.rows[0]);
        return {
          qualified: true,
          policyCode: policy.policyCode,
          reasonFr: `Control Case ${existing.caseCode} déjà ouvert pour la corrélation ${correlation.correlationCode}.`,
          controlCase: existing,
          createdNew: false,
        };
      }

      // 3. Créer le Control Case qualifié
      const created = await this.createCaseWithClient(
        txClient,
        tenantId,
        {
          caseType: policy.caseType,
          assetId: correlation.assetId,
          sourceSignalIds: context.sourceSignalIds || [],
          evidenceRefs: context.evidenceRefs || [],
          correlationIds: [correlation.id],
          titleFr: `[${policy.caseType}] ${correlation.correlationCode} — ${correlation.componentDomain}`,
          descriptionFr: correlation.summaryFr,
          priority: policy.defaultPriority,
          slaAcknowledgeMinutes: policy.slaAcknowledgeMinutes,
          slaResolveMinutes: policy.slaResolveMinutes,
          requireClosureEvidence: policy.requireClosureEvidence,
          qualificationPolicyCode: policy.policyCode,
          metadata: {
            correlationCode: correlation.correlationCode,
            relationshipClassification: correlation.relationshipClassification,
            confidenceScore: correlation.confidenceScore,
          },
        },
        undefined,
        'QUALIFIED_FROM_CORRELATION',
      );

      return {
        qualified: true,
        policyCode: policy.policyCode,
        reasonFr: `Control Case ${created.caseCode} créé selon la politique ${policy.policyCode}.`,
        controlCase: created,
        createdNew: true,
      };
    };

    if (client) {
      await client.query('SAVEPOINT sp_control_case_qualification');
      try {
        const res = await execute(client);
        await client.query('RELEASE SAVEPOINT sp_control_case_qualification');
        return res;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_control_case_qualification').catch(() => null);
        this.logger.warn(
          `[Gate4:Qualification] Échec qualification corrélation ${correlation.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        return {
          qualified: false,
          reasonFr: `Échec technique de qualification (${err instanceof Error ? err.message : String(err)}).`,
        };
      }
    }

    if (!this.db) {
      throw new Error('DatabaseService est requis pour ControlCasesService.');
    }

    return runInTenantContext(this.db, tenantId, (txClient) => execute(txClient));
  }

  private async createCaseWithClient(
    client: Pick<PoolClient, 'query'>,
    tenantId: string,
    dto: CreateControlCaseInput,
    actor?: ControlCaseActor,
    auditEventType: 'CREATED' | 'QUALIFIED_FROM_CORRELATION' = 'CREATED',
  ): Promise<ControlCaseRecord> {
    if (!dto.titleFr?.trim() || !dto.descriptionFr?.trim()) {
      throw new BadRequestException('titleFr et descriptionFr sont requis pour créer un Control Case.');
    }

    const now = Date.now();
    const ackMinutes = dto.slaAcknowledgeMinutes ?? 120;
    const resolveMinutes = dto.slaResolveMinutes ?? 1440;
    const slaAckDue = new Date(now + ackMinutes * 60_000).toISOString();
    const slaResolveDue = new Date(now + resolveMinutes * 60_000).toISOString();
    const caseCode = `CASE-${new Date(now).toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const ownerUserId = this.normalizeUuid(dto.ownerUserId || actor?.userId);
    const ownerEmail = dto.ownerEmail || actor?.email || null;
    const assignedUserId = this.normalizeUuid(dto.assignedToUserId);
    const assignedEmail = dto.assignedToEmail || null;

    const insertRes = await client.query(
      `INSERT INTO control_cases (
         case_code, tenant_id, case_type, qualification_policy_code, asset_id,
         source_signal_ids, evidence_refs, correlation_ids,
         title_fr, description_fr, priority, status,
         owner_user_id, owner_email, assigned_to_user_id, assigned_to_email, assigned_at,
         sla_acknowledge_due_at, sla_resolve_due_at, require_closure_evidence,
         linked_work_order_id, linked_decision_id, linked_claim_id, metadata
       ) VALUES (
         $1, $2::uuid, $3, $4, $5::uuid,
         $6::jsonb, $7::jsonb, $8::jsonb,
         $9, $10, $11, 'OPEN',
         $12::uuid, $13, $14::uuid, $15, $16::timestamptz,
         $17::timestamptz, $18::timestamptz, $19,
         $20::uuid, $21::uuid, $22::uuid, $23::jsonb
       )
       RETURNING *`,
      [
        caseCode,
        tenantId,
        dto.caseType,
        dto.qualificationPolicyCode ?? null,
        this.normalizeUuid(dto.assetId),
        JSON.stringify(dto.sourceSignalIds || []),
        JSON.stringify(dto.evidenceRefs || []),
        JSON.stringify(dto.correlationIds || []),
        dto.titleFr.trim(),
        dto.descriptionFr.trim(),
        dto.priority || 'MEDIUM',
        ownerUserId,
        ownerEmail,
        assignedUserId,
        assignedEmail,
        assignedUserId || assignedEmail ? new Date(now).toISOString() : null,
        slaAckDue,
        slaResolveDue,
        dto.requireClosureEvidence ?? true,
        this.normalizeUuid(dto.linkedWorkOrderId),
        this.normalizeUuid(dto.linkedDecisionId),
        this.normalizeUuid(dto.linkedClaimId),
        JSON.stringify(dto.metadata || {}),
      ],
    );

    const created = this.mapCase(insertRes.rows[0]);

    await client.query(
      `INSERT INTO control_case_audit_history (
         tenant_id, case_id, event_type, previous_status, new_status,
         actor_user_id, actor_email, note_fr, payload
       ) VALUES ($1::uuid, $2::uuid, $3, NULL, 'OPEN', $4::uuid, $5, $6, $7::jsonb)`,
      [
        tenantId,
        created.id,
        auditEventType,
        this.normalizeUuid(actor?.userId),
        actor?.email ?? null,
        `Control Case ${created.caseCode} créé (${created.caseType}, priorité ${created.priority}).`,
        JSON.stringify({
          qualificationPolicyCode: created.qualificationPolicyCode,
          correlationIds: created.correlationIds,
          sourceSignalIds: created.sourceSignalIds,
        }),
      ],
    );

    return created;
  }

  async createCase(
    tenantId: string,
    dto: CreateControlCaseInput,
    actor?: ControlCaseActor,
  ): Promise<ControlCaseRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour créer un Control Case.');
    }
    return runInTenantContext(this.db, tenantId, (client) =>
      this.createCaseWithClient(client, tenantId, dto, actor, 'CREATED'),
    );
  }

  async assignCase(
    tenantId: string,
    caseId: string,
    assignee: { userId?: string; email?: string; ownerUserId?: string; ownerEmail?: string },
    actor: ControlCaseActor,
  ): Promise<ControlCaseRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour assigner un Control Case.');
    }
    if (!assignee.userId && !assignee.email) {
      throw new BadRequestException('Un destinataire (userId ou email) est requis.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM control_cases WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [caseId, tenantId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Control Case ${caseId} introuvable.`);
      }
      const existing = this.mapCase(existingRes.rows[0]);

      const updRes = await client.query(
        `UPDATE control_cases
         SET assigned_to_user_id = $1::uuid,
             assigned_to_email = $2,
             assigned_at = NOW(),
             owner_user_id = COALESCE($3::uuid, owner_user_id),
             owner_email = COALESCE($4, owner_email),
             acknowledged_at = COALESCE(acknowledged_at, NOW()),
             updated_at = NOW()
         WHERE id = $5::uuid AND tenant_id = $6::uuid
         RETURNING *`,
        [
          this.normalizeUuid(assignee.userId),
          assignee.email ?? null,
          this.normalizeUuid(assignee.ownerUserId),
          assignee.ownerEmail ?? null,
          caseId,
          tenantId,
        ],
      );

      const updated = this.mapCase(updRes.rows[0]);

      await client.query(
        `INSERT INTO control_case_audit_history (
           tenant_id, case_id, event_type, previous_status, new_status,
           actor_user_id, actor_email, note_fr, payload
         ) VALUES ($1::uuid, $2::uuid, 'ASSIGNED', $3, $3, $4::uuid, $5, $6, $7::jsonb)`,
        [
          tenantId,
          caseId,
          existing.status,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          `Assigné à ${assignee.email || assignee.userId}.`,
          JSON.stringify(assignee),
        ],
      );

      return updated;
    });
  }

  /**
   * Transition d'état strictement contrôlée côté backend :
   *  - Valide la matrice ALLOWED_CONTROL_CASE_TRANSITIONS
   *  - Impose resolutionSummary sur RESOLVED
   *  - Impose closureEvidenceRefs sur CLOSED si requireClosureEvidence = true
   *  - Impose reasonFr sur REOPENED et incrémente reopen_count
   */
  async transitionStatus(
    tenantId: string,
    caseId: string,
    dto: {
      targetStatus: ControlCaseStatus;
      reasonFr?: string;
      resolutionCode?: string;
      resolutionSummary?: string;
      closureEvidenceRefs?: ControlCaseEvidenceRef[];
    },
    actor: ControlCaseActor,
  ): Promise<ControlCaseRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour faire évoluer un Control Case.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM control_cases WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [caseId, tenantId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Control Case ${caseId} introuvable.`);
      }
      const existing = this.mapCase(existingRes.rows[0]);

      this.assertTransitionAllowed(existing.status, dto.targetStatus);

      if (dto.targetStatus === 'RESOLVED') {
        if (!dto.resolutionSummary || dto.resolutionSummary.trim().length < 10) {
          throw new BadRequestException(
            'Un résumé de résolution (>= 10 caractères) est obligatoire pour passer le cas à RESOLVED.',
          );
        }
      }

      const mergedClosureEvidence =
        dto.closureEvidenceRefs && dto.closureEvidenceRefs.length > 0
          ? [...existing.closureEvidenceRefs, ...dto.closureEvidenceRefs]
          : existing.closureEvidenceRefs;

      if (dto.targetStatus === 'CLOSED' && existing.requireClosureEvidence) {
        if (mergedClosureEvidence.length === 0) {
          throw new BadRequestException(
            'Clôture refusée : au moins une preuve de clôture (closureEvidenceRefs) est obligatoire.',
          );
        }
      }

      if (dto.targetStatus === 'REOPENED') {
        if (!dto.reasonFr || dto.reasonFr.trim().length < 10) {
          throw new BadRequestException(
            'Une justification (>= 10 caractères) est obligatoire pour rouvrir un Control Case.',
          );
        }
      }

      const nowIso = new Date().toISOString();
      const slaBreached =
        existing.slaBreached ||
        (dto.targetStatus !== 'CLOSED' &&
          dto.targetStatus !== 'CANCELLED' &&
          Date.now() > new Date(existing.slaResolveDueAt).getTime());

      const updRes = await client.query(
        `UPDATE control_cases
         SET status = $1,
             sla_breached = $2,
             acknowledged_at = COALESCE(acknowledged_at, CASE WHEN $1 IN ('TRIAGED', 'IN_INVESTIGATION') THEN NOW() ELSE NULL END),
             resolution_code = COALESCE($3, resolution_code),
             resolution_summary = COALESCE($4, resolution_summary),
             resolved_at = CASE WHEN $1 = 'RESOLVED' THEN $5::timestamptz ELSE resolved_at END,
             resolved_by_user_id = CASE WHEN $1 = 'RESOLVED' THEN $6::uuid ELSE resolved_by_user_id END,
             resolved_by_email = CASE WHEN $1 = 'RESOLVED' THEN $7 ELSE resolved_by_email END,
             closure_evidence_refs = $8::jsonb,
             closed_at = CASE WHEN $1 = 'CLOSED' THEN $5::timestamptz ELSE closed_at END,
             closed_by_user_id = CASE WHEN $1 = 'CLOSED' THEN $6::uuid ELSE closed_by_user_id END,
             closed_by_email = CASE WHEN $1 = 'CLOSED' THEN $7 ELSE closed_by_email END,
             reopen_count = CASE WHEN $1 = 'REOPENED' THEN reopen_count + 1 ELSE reopen_count END,
             last_reopened_at = CASE WHEN $1 = 'REOPENED' THEN $5::timestamptz ELSE last_reopened_at END,
             last_reopen_reason = CASE WHEN $1 = 'REOPENED' THEN $9 ELSE last_reopen_reason END,
             updated_at = NOW()
         WHERE id = $10::uuid AND tenant_id = $11::uuid
         RETURNING *`,
        [
          dto.targetStatus,
          slaBreached,
          dto.resolutionCode ?? null,
          dto.resolutionSummary?.trim() ?? null,
          nowIso,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          JSON.stringify(mergedClosureEvidence),
          dto.targetStatus === 'REOPENED' ? dto.reasonFr!.trim() : null,
          caseId,
          tenantId,
        ],
      );

      const updated = this.mapCase(updRes.rows[0]);
      const eventType =
        dto.targetStatus === 'RESOLVED'
          ? 'RESOLVED'
          : dto.targetStatus === 'CLOSED'
            ? 'CLOSED'
            : dto.targetStatus === 'REOPENED'
              ? 'REOPENED'
              : 'STATUS_TRANSITION';

      await client.query(
        `INSERT INTO control_case_audit_history (
           tenant_id, case_id, event_type, previous_status, new_status,
           actor_user_id, actor_email, note_fr, payload
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid, $7, $8, $9::jsonb)`,
        [
          tenantId,
          caseId,
          eventType,
          existing.status,
          updated.status,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          dto.reasonFr?.trim() ||
            dto.resolutionSummary?.trim() ||
            `Transition ${existing.status} → ${updated.status}.`,
          JSON.stringify({
            resolutionCode: dto.resolutionCode ?? null,
            closureEvidenceCount: mergedClosureEvidence.length,
            reopenCount: updated.reopenCount,
          }),
        ],
      );

      return updated;
    });
  }

  async escalateCase(
    tenantId: string,
    caseId: string,
    dto: { escalatedToEmail: string; reasonFr: string },
    actor: ControlCaseActor,
  ): Promise<ControlCaseRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour escalader un Control Case.');
    }
    if (!dto.escalatedToEmail?.trim() || !dto.reasonFr?.trim()) {
      throw new BadRequestException('escalatedToEmail et reasonFr sont requis.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM control_cases WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [caseId, tenantId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Control Case ${caseId} introuvable.`);
      }
      const existing = this.mapCase(existingRes.rows[0]);

      const updRes = await client.query(
        `UPDATE control_cases
         SET escalation_level = escalation_level + 1,
             escalated_at = NOW(),
             escalated_to_email = $1,
             priority = CASE WHEN priority = 'LOW' THEN 'MEDIUM' WHEN priority = 'MEDIUM' THEN 'HIGH' ELSE 'CRITICAL' END,
             sla_breached = CASE WHEN NOW() > sla_resolve_due_at THEN TRUE ELSE sla_breached END,
             updated_at = NOW()
         WHERE id = $2::uuid AND tenant_id = $3::uuid
         RETURNING *`,
        [dto.escalatedToEmail.trim(), caseId, tenantId],
      );
      const updated = this.mapCase(updRes.rows[0]);

      await client.query(
        `INSERT INTO control_case_audit_history (
           tenant_id, case_id, event_type, previous_status, new_status,
           actor_user_id, actor_email, note_fr, payload
         ) VALUES ($1::uuid, $2::uuid, 'ESCALATED', $3, $3, $4::uuid, $5, $6, $7::jsonb)`,
        [
          tenantId,
          caseId,
          existing.status,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          `Escalade niveau ${updated.escalationLevel} vers ${dto.escalatedToEmail.trim()} : ${dto.reasonFr.trim()}`,
          JSON.stringify({
            escalationLevel: updated.escalationLevel,
            escalatedToEmail: dto.escalatedToEmail.trim(),
          }),
        ],
      );

      return updated;
    });
  }

  async linkWorkflowRecord(
    tenantId: string,
    caseId: string,
    links: { workOrderId?: string; decisionId?: string; claimId?: string },
    actor: ControlCaseActor,
  ): Promise<ControlCaseRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lier un workflow au Control Case.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const updRes = await client.query(
        `UPDATE control_cases
         SET linked_work_order_id = COALESCE($1::uuid, linked_work_order_id),
             linked_decision_id = COALESCE($2::uuid, linked_decision_id),
             linked_claim_id = COALESCE($3::uuid, linked_claim_id),
             updated_at = NOW()
         WHERE id = $4::uuid AND tenant_id = $5::uuid
         RETURNING *`,
        [
          this.normalizeUuid(links.workOrderId),
          this.normalizeUuid(links.decisionId),
          this.normalizeUuid(links.claimId),
          caseId,
          tenantId,
        ],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException(`Control Case ${caseId} introuvable.`);
      }
      const updated = this.mapCase(updRes.rows[0]);

      await client.query(
        `INSERT INTO control_case_audit_history (
           tenant_id, case_id, event_type, previous_status, new_status,
           actor_user_id, actor_email, note_fr, payload
         ) VALUES ($1::uuid, $2::uuid, 'WORKFLOW_LINKED', $3, $3, $4::uuid, $5, $6, $7::jsonb)`,
        [
          tenantId,
          caseId,
          updated.status,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          'Liaison explicite avec un workflow opérationnel (OT / Décision / Sinistre).',
          JSON.stringify(links),
        ],
      );

      return updated;
    });
  }

  async listCases(
    tenantId: string,
    filter: {
      status?: ControlCaseStatus;
      caseType?: ControlCaseType;
      priority?: ControlCasePriority;
      assetId?: string;
      slaBreachedOnly?: boolean;
      limit?: number;
    } = {},
  ): Promise<ControlCaseRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les Control Cases.');
    }

    const conditions: string[] = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.caseType) {
      params.push(filter.caseType);
      conditions.push(`case_type = $${params.length}`);
    }
    if (filter.priority) {
      params.push(filter.priority);
      conditions.push(`priority = $${params.length}`);
    }
    if (filter.assetId && UUID_REGEX.test(filter.assetId)) {
      params.push(filter.assetId);
      conditions.push(`asset_id = $${params.length}::uuid`);
    }
    if (filter.slaBreachedOnly) {
      conditions.push(`(sla_breached = TRUE OR (status NOT IN ('CLOSED','CANCELLED') AND NOW() > sla_resolve_due_at))`);
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT *
         FROM control_cases
         WHERE ${conditions.join(' AND ')}
         ORDER BY updated_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapCase(r));
    });
  }

  async getCaseDetail(
    tenantId: string,
    caseId: string,
  ): Promise<{ controlCase: ControlCaseRecord; timeline: ControlCaseAuditEvent[] }> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour consulter un Control Case.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const caseRes = await client.query(
        `SELECT * FROM control_cases WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [caseId, tenantId],
      );
      if (caseRes.rows.length === 0) {
        throw new NotFoundException(`Control Case ${caseId} introuvable.`);
      }

      const historyRes = await client.query(
        `SELECT * FROM control_case_audit_history WHERE case_id = $1::uuid ORDER BY created_at DESC`,
        [caseId],
      );

      return {
        controlCase: this.mapCase(caseRes.rows[0]),
        timeline: historyRes.rows.map((r) => this.mapAudit(r)),
      };
    });
  }

  async listQualificationPolicies(tenantId: string): Promise<QualificationPolicyRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les politiques de qualification.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT *
         FROM control_case_qualification_policies
         WHERE tenant_id IS NULL OR tenant_id = $1::uuid
         ORDER BY (tenant_id IS NOT NULL) DESC, policy_code ASC`,
        [tenantId],
      );
      return res.rows.map((r) => this.mapPolicy(r));
    });
  }

  async upsertQualificationPolicy(
    tenantId: string,
    dto: UpsertQualificationPolicyInput,
  ): Promise<QualificationPolicyRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour configurer une politique de qualification.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO control_case_qualification_policies (
           tenant_id, policy_code, name_fr, case_type, component_domain,
           min_correlation_classification, min_signal_count, min_confidence_score,
           default_priority, sla_acknowledge_minutes, sla_resolve_minutes,
           escalation_after_minutes, require_closure_evidence, is_active, updated_at
         ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
         ON CONFLICT (tenant_id, policy_code) WHERE tenant_id IS NOT NULL
         DO UPDATE SET
           name_fr = EXCLUDED.name_fr,
           case_type = EXCLUDED.case_type,
           component_domain = EXCLUDED.component_domain,
           min_correlation_classification = EXCLUDED.min_correlation_classification,
           min_signal_count = EXCLUDED.min_signal_count,
           min_confidence_score = EXCLUDED.min_confidence_score,
           default_priority = EXCLUDED.default_priority,
           sla_acknowledge_minutes = EXCLUDED.sla_acknowledge_minutes,
           sla_resolve_minutes = EXCLUDED.sla_resolve_minutes,
           escalation_after_minutes = EXCLUDED.escalation_after_minutes,
           require_closure_evidence = EXCLUDED.require_closure_evidence,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()
         RETURNING *`,
        [
          tenantId,
          dto.policyCode.trim(),
          dto.nameFr.trim(),
          dto.caseType,
          dto.componentDomain,
          dto.minCorrelationClassification,
          dto.minSignalCount,
          dto.minConfidenceScore,
          dto.defaultPriority || 'MEDIUM',
          dto.slaAcknowledgeMinutes ?? 120,
          dto.slaResolveMinutes ?? 1440,
          dto.escalationAfterMinutes ?? 720,
          dto.requireClosureEvidence ?? true,
          dto.isActive ?? true,
        ],
      );
      return this.mapPolicy(res.rows[0]);
    });
  }
}
