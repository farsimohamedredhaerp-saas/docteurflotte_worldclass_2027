import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService, runInTenantContext } from '../database/database.service';
import { TransactionalOutboxService } from './transactional-outbox.service';

export type OperationalActionStatus =
  | 'REQUESTED'
  | 'AUTHORIZED'
  | 'DISPATCHED'
  | 'IN_PROGRESS'
  | 'EXECUTED'
  | 'VERIFIED'
  | 'FAILED'
  | 'CANCELLED';

export interface ActionActor {
  userId: string;
  email?: string;
}

export interface CreateOperationalActionInput {
  actionType: string;
  titleFr: string;
  descriptionFr?: string;
  assetId?: string | null;
  controlCaseId?: string | null;
  decisionId?: string | null;
  workOrderId?: string | null;
  notifyRecipients?: string[];
  metadata?: Record<string, unknown>;
}

export interface OperationalActionRecord {
  id: string;
  actionCode: string;
  tenantId: string;
  actionType: string;
  titleFr: string;
  descriptionFr: string | null;
  status: OperationalActionStatus;
  assetId: string | null;
  controlCaseId: string | null;
  decisionId: string | null;
  workOrderId: string | null;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  authorizedByUserId: string | null;
  authorizedByEmail: string | null;
  executedByUserId: string | null;
  executedByEmail: string | null;
  executionEvidenceRefs: Record<string, unknown>[];
  verifiedByUserId: string | null;
  verifiedByEmail: string | null;
  verificationEvidenceRefs: Record<string, unknown>[];
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Transitions d'état explicites Gate 6 :
 * REQUESTED -> AUTHORIZED -> DISPATCHED -> IN_PROGRESS -> EXECUTED -> VERIFIED
 */
export const ALLOWED_ACTION_TRANSITIONS: Readonly<
  Record<OperationalActionStatus, readonly OperationalActionStatus[]>
> = {
  REQUESTED: ['AUTHORIZED', 'CANCELLED'],
  AUTHORIZED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['IN_PROGRESS', 'FAILED'],
  IN_PROGRESS: ['EXECUTED', 'FAILED'],
  EXECUTED: ['VERIFIED', 'FAILED'],
  VERIFIED: [],
  FAILED: ['DISPATCHED', 'CANCELLED'],
  CANCELLED: [],
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ActionLifecycleService {
  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly outbox?: TransactionalOutboxService,
  ) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private mapAction(row: Record<string, any>): OperationalActionRecord {
    return {
      id: row.id,
      actionCode: row.action_code,
      tenantId: row.tenant_id,
      actionType: row.action_type,
      titleFr: row.title_fr,
      descriptionFr: row.description_fr ?? null,
      status: row.status as OperationalActionStatus,
      assetId: row.asset_id ?? null,
      controlCaseId: row.control_case_id ?? null,
      decisionId: row.decision_id ?? null,
      workOrderId: row.work_order_id ?? null,
      requestedByUserId: row.requested_by_user_id ?? null,
      requestedByEmail: row.requested_by_email ?? null,
      authorizedByUserId: row.authorized_by_user_id ?? null,
      authorizedByEmail: row.authorized_by_email ?? null,
      executedByUserId: row.executed_by_user_id ?? null,
      executedByEmail: row.executed_by_email ?? null,
      executionEvidenceRefs: Array.isArray(row.execution_evidence_refs)
        ? row.execution_evidence_refs
        : [],
      verifiedByUserId: row.verified_by_user_id ?? null,
      verifiedByEmail: row.verified_by_email ?? null,
      verificationEvidenceRefs: Array.isArray(row.verification_evidence_refs)
        ? row.verification_evidence_refs
        : [],
      failureReason: row.failure_reason ?? null,
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  async createAction(
    tenantId: string,
    dto: CreateOperationalActionInput,
    actor: ActionActor,
  ): Promise<OperationalActionRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour ActionLifecycleService.');
    }
    if (!dto.actionType?.trim() || !dto.titleFr?.trim()) {
      throw new BadRequestException('actionType et titleFr sont requis.');
    }

    const actionCode = `ACT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    return runInTenantContext(this.db, tenantId, async (client) => {
      const insertRes = await client.query(
        `INSERT INTO operational_actions (
           action_code, tenant_id, action_type, title_fr, description_fr, status,
           asset_id, control_case_id, decision_id, work_order_id,
           requested_by_user_id, requested_by_email, metadata
         ) VALUES (
           $1, $2::uuid, $3, $4, $5, 'REQUESTED',
           $6::uuid, $7::uuid, $8::uuid, $9::uuid,
           $10::uuid, $11, $12::jsonb
         )
         RETURNING *`,
        [
          actionCode,
          tenantId,
          dto.actionType.trim(),
          dto.titleFr.trim(),
          dto.descriptionFr?.trim() || null,
          this.normalizeUuid(dto.assetId),
          this.normalizeUuid(dto.controlCaseId),
          this.normalizeUuid(dto.decisionId),
          this.normalizeUuid(dto.workOrderId),
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          JSON.stringify({
            ...(dto.metadata || {}),
            notifyRecipients: dto.notifyRecipients || [],
          }),
        ],
      );

      const action = this.mapAction(insertRes.rows[0]);

      await client.query(
        `INSERT INTO action_state_history (
           tenant_id, action_id, previous_status, new_status,
           actor_user_id, actor_email, note_fr
         ) VALUES ($1::uuid, $2::uuid, NULL, 'REQUESTED', $3::uuid, $4, $5)`,
        [
          tenantId,
          action.id,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          `Action ${action.actionCode} demandée (${action.actionType}).`,
        ],
      );

      if (this.outbox) {
        await this.outbox.publishInTransaction(client, {
          tenantId,
          idempotencyKey: `action:${action.id}:REQUESTED`,
          aggregateType: 'OPERATIONAL_ACTION',
          aggregateId: action.id,
          eventType: 'ACTION_REQUESTED',
          payload: {
            actionId: action.id,
            actionCode: action.actionCode,
            actionType: action.actionType,
            titleFr: action.titleFr,
            notifyRecipients: dto.notifyRecipients || [],
          },
        });
      }

      return action;
    });
  }

  async transitionAction(
    tenantId: string,
    actionId: string,
    dto: {
      targetStatus: OperationalActionStatus;
      businessEventRef?: string;
      evidenceRefs?: Record<string, unknown>[];
      noteFr?: string;
      failureReason?: string;
      notifyRecipients?: string[];
    },
    actor: ActionActor,
  ): Promise<OperationalActionRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour ActionLifecycleService.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM operational_actions WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [actionId, tenantId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Action opérationnelle ${actionId} introuvable.`);
      }
      const existing = this.mapAction(existingRes.rows[0]);

      const allowed = ALLOWED_ACTION_TRANSITIONS[existing.status] || [];
      if (!allowed.includes(dto.targetStatus)) {
        throw new BadRequestException(
          `Transition d'action interdite : ${existing.status} → ${dto.targetStatus}. Autorisées : [${allowed.join(', ')}].`,
        );
      }

      const providedEvidence = Array.isArray(dto.evidenceRefs) ? dto.evidenceRefs : [];

      if (dto.targetStatus === 'EXECUTED' && providedEvidence.length === 0) {
        throw new BadRequestException(
          'Aucune action ne peut passer à EXECUTED sans preuve d’exécution (evidenceRefs).',
        );
      }

      if (dto.targetStatus === 'VERIFIED' && providedEvidence.length === 0) {
        throw new BadRequestException(
          'Aucune action ne peut passer à VERIFIED sans preuve de vérification (evidenceRefs).',
        );
      }

      const updRes = await client.query(
        `UPDATE operational_actions
         SET status = $1,
             authorized_by_user_id = CASE WHEN $1 = 'AUTHORIZED' THEN $2::uuid ELSE authorized_by_user_id END,
             authorized_by_email = CASE WHEN $1 = 'AUTHORIZED' THEN $3 ELSE authorized_by_email END,
             authorized_at = CASE WHEN $1 = 'AUTHORIZED' THEN NOW() ELSE authorized_at END,
             dispatched_at = CASE WHEN $1 = 'DISPATCHED' THEN NOW() ELSE dispatched_at END,
             started_at = CASE WHEN $1 = 'IN_PROGRESS' THEN NOW() ELSE started_at END,
             executed_by_user_id = CASE WHEN $1 = 'EXECUTED' THEN $2::uuid ELSE executed_by_user_id END,
             executed_by_email = CASE WHEN $1 = 'EXECUTED' THEN $3 ELSE executed_by_email END,
             executed_at = CASE WHEN $1 = 'EXECUTED' THEN NOW() ELSE executed_at END,
             execution_evidence_refs = CASE WHEN $1 = 'EXECUTED' THEN $4::jsonb ELSE execution_evidence_refs END,
             verified_by_user_id = CASE WHEN $1 = 'VERIFIED' THEN $2::uuid ELSE verified_by_user_id END,
             verified_by_email = CASE WHEN $1 = 'VERIFIED' THEN $3 ELSE verified_by_email END,
             verified_at = CASE WHEN $1 = 'VERIFIED' THEN NOW() ELSE verified_at END,
             verification_evidence_refs = CASE WHEN $1 = 'VERIFIED' THEN $4::jsonb ELSE verification_evidence_refs END,
             failure_reason = CASE WHEN $1 = 'FAILED' THEN $5 ELSE failure_reason END,
             updated_at = NOW()
         WHERE id = $6::uuid AND tenant_id = $7::uuid
         RETURNING *`,
        [
          dto.targetStatus,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          JSON.stringify(providedEvidence),
          dto.failureReason?.trim() || null,
          actionId,
          tenantId,
        ],
      );

      const updated = this.mapAction(updRes.rows[0]);

      await client.query(
        `INSERT INTO action_state_history (
           tenant_id, action_id, previous_status, new_status,
           business_event_ref, actor_user_id, actor_email, evidence_refs, note_fr
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid, $7, $8::jsonb, $9)`,
        [
          tenantId,
          actionId,
          existing.status,
          updated.status,
          dto.businessEventRef ?? null,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          JSON.stringify(providedEvidence),
          dto.noteFr?.trim() || `Transition ${existing.status} → ${updated.status}.`,
        ],
      );

      if (this.outbox) {
        await this.outbox.publishInTransaction(client, {
          tenantId,
          idempotencyKey: `action:${actionId}:${updated.status}:${dto.businessEventRef || 'step'}`,
          aggregateType: 'OPERATIONAL_ACTION',
          aggregateId: actionId,
          eventType: `ACTION_${updated.status}`,
          payload: {
            actionId,
            actionCode: updated.actionCode,
            previousStatus: existing.status,
            newStatus: updated.status,
            businessEventRef: dto.businessEventRef ?? null,
            notifyRecipients: dto.notifyRecipients || [],
            subject: `[NextTransit] Action ${updated.actionCode} -> ${updated.status}`,
            body: dto.noteFr?.trim() || `L'action ${updated.actionCode} est passée à ${updated.status}.`,
          },
        });
      }

      return updated;
    });
  }

  async listActions(
    tenantId: string,
    filter: { status?: OperationalActionStatus; workOrderId?: string; limit?: number } = {},
  ): Promise<OperationalActionRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les actions.');
    }

    const conditions = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.workOrderId && UUID_REGEX.test(filter.workOrderId)) {
      params.push(filter.workOrderId);
      conditions.push(`work_order_id = $${params.length}::uuid`);
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM operational_actions WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapAction(r));
    });
  }
}
