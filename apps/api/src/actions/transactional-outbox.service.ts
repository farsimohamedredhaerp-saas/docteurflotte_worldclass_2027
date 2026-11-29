import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService, runInTenantContext } from '../database/database.service';
import { NotificationChannel, NotificationEventType, NotificationService } from '../notifications/notification.service';

export type OutboxEventStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PUBLISHED'
  | 'RETRY_SCHEDULED'
  | 'DEAD_LETTER';

export interface PublishOutboxEventInput {
  tenantId: string;
  idempotencyKey?: string;
  aggregateType: 'OPERATIONAL_ACTION' | 'DECISION' | 'WORK_ORDER' | 'CONTROL_CASE' | 'NOTIFICATION';
  aggregateId?: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export interface OutboxEventRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  aggregateType: string;
  aggregateId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  status: OutboxEventStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  publishedAt: string | null;
  deadLetteredAt: string | null;
  createdAt: string;
}

export interface OutboxBatchProcessResult {
  processed: number;
  published: number;
  retried: number;
  deadLettered: number;
}

export interface OutboxHealthStats {
  pendingCount: number;
  retryScheduledCount: number;
  processingCount: number;
  publishedCount: number;
  deadLetterCount: number;
  oldestPendingAgeSeconds: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TransactionalOutboxService {
  private readonly logger = new Logger(TransactionalOutboxService.name);
  private readonly workerId = `worker-${process.pid}-${crypto.randomBytes(2).toString('hex')}`;

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private buildIdempotencyKey(input: PublishOutboxEventInput): string {
    if (input.idempotencyKey?.trim()) return input.idempotencyKey.trim();
    const raw = `${input.tenantId}|${input.aggregateType}|${input.aggregateId || 'none'}|${input.eventType}|${JSON.stringify(input.payload)}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  /**
   * Publication transaction-safe & idempotente dans `operational_outbox_events`.
   * Utilise le `client` transactionnel de l'appelant pour garantir l'atomicité
   * état métier + événement outbox (zéro perte silencieuse d'événement).
   */
  async publishInTransaction(
    client: Pick<PoolClient, 'query'>,
    input: PublishOutboxEventInput,
  ): Promise<{ id: string | null; deduplicated: boolean }> {
    const idempotencyKey = this.buildIdempotencyKey(input);
    const maxAttempts = Math.min(Math.max(Number(input.maxAttempts) || 5, 1), 15);

    await client.query('SAVEPOINT sp_outbox_publish');
    try {
      const res = await client.query<{ id: string }>(
        `INSERT INTO operational_outbox_events (
           tenant_id, idempotency_key, aggregate_type, aggregate_id,
           event_type, payload, status, attempts, max_attempts, next_attempt_at
         ) VALUES (
           $1::uuid, $2, $3, $4::uuid,
           $5, $6::jsonb, 'PENDING', 0, $7, NOW()
         )
         ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
         RETURNING id`,
        [
          input.tenantId,
          idempotencyKey,
          input.aggregateType,
          this.normalizeUuid(input.aggregateId),
          input.eventType,
          JSON.stringify(input.payload || {}),
          maxAttempts,
        ],
      );
      await client.query('RELEASE SAVEPOINT sp_outbox_publish');
      if (res.rows.length === 0) {
        return { id: null, deduplicated: true };
      }
      return { id: res.rows[0].id, deduplicated: false };
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT sp_outbox_publish').catch(() => null);
      this.logger.warn(
        `[Gate6:Outbox] Échec publication ${input.eventType}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return { id: null, deduplicated: false };
    }
  }

  /**
   * Exécute la distribution d'un événement outbox (ex: NotificationService).
   */
  private async dispatchEventPayload(
    tenantId: string,
    eventType: string,
    payload: Record<string, unknown>,
    customHandler?: (evt: { eventType: string; payload: Record<string, unknown> }) => Promise<void>,
  ): Promise<void> {
    if (customHandler) {
      await customHandler({ eventType, payload });
      return;
    }

    // Câblage NotificationService si le workflow demande une notification explicite
    const recipients = Array.isArray(payload.notifyRecipients)
      ? (payload.notifyRecipients as string[]).filter((r) => typeof r === 'string' && r.trim().length > 0)
      : [];

    if (recipients.length > 0 && this.notificationService) {
      const channel = (payload.notifyChannel as NotificationChannel) || 'EMAIL';
      const notifType = (payload.notificationEventType as NotificationEventType) || 'URGENT_WORK_ORDER';
      await this.notificationService.dispatchMany(tenantId, {
        channel,
        eventType: notifType,
        recipients,
        subject: String(payload.subject || `[NextTransit] ${eventType}`),
        body: String(payload.body || `Événement opérationnel ${eventType} confirmé.`),
        metadata: payload,
      });
    }
  }

  /**
   * Worker fiable : prélève un lot d'événements PENDING/RETRY_SCHEDULED dus via
   * `FOR UPDATE SKIP LOCKED`, applique un backoff exponentiel sur erreur, et bascule
   * en `DEAD_LETTER` + `outbox_dead_letter_queue` dès que `attempts >= max_attempts`.
   */
  async processPendingBatch(
    tenantId: string,
    options: {
      limit?: number;
      baseBackoffSeconds?: number;
      handler?: (evt: { eventType: string; payload: Record<string, unknown> }) => Promise<void>;
    } = {},
  ): Promise<OutboxBatchProcessResult> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour traiter l outbox.');
    }

    const limit = Math.min(Math.max(Number(options.limit) || 25, 1), 100);
    const baseBackoffSec = Math.max(Number(options.baseBackoffSeconds) || 30, 1);

    const summary: OutboxBatchProcessResult = {
      processed: 0,
      published: 0,
      retried: 0,
      deadLettered: 0,
    };

    await runInTenantContext(this.db, tenantId, async (client) => {
      const claimRes = await client.query<{
        id: string;
        event_type: string;
        payload: Record<string, unknown>;
        attempts: number;
        max_attempts: number;
      }>(
        `WITH claimed AS (
           SELECT id
           FROM operational_outbox_events
           WHERE tenant_id = $1::uuid
             AND status IN ('PENDING', 'RETRY_SCHEDULED')
             AND next_attempt_at <= NOW()
           ORDER BY next_attempt_at ASC, created_at ASC
           LIMIT $2
           FOR UPDATE SKIP LOCKED
         )
         UPDATE operational_outbox_events o
         SET status = 'PROCESSING',
             locked_at = NOW(),
             locked_by = $3,
             updated_at = NOW()
         FROM claimed
         WHERE o.id = claimed.id
         RETURNING o.id, o.event_type, o.payload, o.attempts, o.max_attempts`,
        [tenantId, limit, this.workerId],
      );

      for (const row of claimRes.rows) {
        summary.processed++;
        const nextAttemptNumber = Number(row.attempts) + 1;
        const maxAttempts = Number(row.max_attempts || 5);

        try {
          await this.dispatchEventPayload(
            tenantId,
            row.event_type,
            row.payload || {},
            options.handler,
          );

          await client.query(
            `UPDATE operational_outbox_events
             SET status = 'PUBLISHED',
                 attempts = $1,
                 published_at = NOW(),
                 locked_at = NULL,
                 locked_by = NULL,
                 last_error = NULL,
                 updated_at = NOW()
             WHERE id = $2::uuid AND tenant_id = $3::uuid`,
            [nextAttemptNumber, row.id, tenantId],
          );
          summary.published++;
        } catch (err) {
          const errorMessage = err instanceof Error ? err.message : String(err);

          if (nextAttemptNumber >= maxAttempts) {
            await client.query(
              `UPDATE operational_outbox_events
               SET status = 'DEAD_LETTER',
                   attempts = $1,
                   last_error = $2,
                   dead_lettered_at = NOW(),
                   locked_at = NULL,
                   locked_by = NULL,
                   updated_at = NOW()
               WHERE id = $3::uuid AND tenant_id = $4::uuid`,
              [nextAttemptNumber, errorMessage, row.id, tenantId],
            );

            await client.query(
              `INSERT INTO outbox_dead_letter_queue (
                 tenant_id, outbox_event_id, event_type, payload, attempts, last_error
               ) VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, $5, $6)`,
              [
                tenantId,
                row.id,
                row.event_type,
                JSON.stringify(row.payload || {}),
                nextAttemptNumber,
                errorMessage,
              ],
            );
            summary.deadLettered++;
          } else {
            const backoffSec = baseBackoffSec * Math.pow(2, nextAttemptNumber - 1);
            await client.query(
              `UPDATE operational_outbox_events
               SET status = 'RETRY_SCHEDULED',
                   attempts = $1,
                   last_error = $2,
                   next_attempt_at = NOW() + ($3::integer * INTERVAL '1 second'),
                   locked_at = NULL,
                   locked_by = NULL,
                   updated_at = NOW()
               WHERE id = $4::uuid AND tenant_id = $5::uuid`,
              [nextAttemptNumber, errorMessage, backoffSec, row.id, tenantId],
            );
            summary.retried++;
          }
        }
      }
    });

    return summary;
  }

  async requeueDeadLetter(tenantId: string, dlqId: string): Promise<{ outboxEventId: string }> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour réinjecter une entrée DLQ.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const dlqRes = await client.query<{ id: string; outbox_event_id: string }>(
        `SELECT id, outbox_event_id
         FROM outbox_dead_letter_queue
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         LIMIT 1`,
        [dlqId, tenantId],
      );
      if (dlqRes.rows.length === 0) {
        throw new NotFoundException(`Entrée DLQ ${dlqId} introuvable.`);
      }

      const outboxEventId = dlqRes.rows[0].outbox_event_id;

      await client.query(
        `UPDATE operational_outbox_events
         SET status = 'PENDING',
             attempts = 0,
             next_attempt_at = NOW(),
             dead_lettered_at = NULL,
             last_error = NULL,
             updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid`,
        [outboxEventId, tenantId],
      );

      await client.query(
        `UPDATE outbox_dead_letter_queue
         SET requeued_at = NOW(), resolved_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid`,
        [dlqId, tenantId],
      );

      return { outboxEventId };
    });
  }

  async getOutboxHealthStats(tenantId: string): Promise<OutboxHealthStats> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour monitorer l outbox.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query<{
        pending_count: string;
        retry_count: string;
        processing_count: string;
        published_count: string;
        dlq_count: string;
        oldest_pending_sec: string | null;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'PENDING')::text AS pending_count,
           COUNT(*) FILTER (WHERE status = 'RETRY_SCHEDULED')::text AS retry_count,
           COUNT(*) FILTER (WHERE status = 'PROCESSING')::text AS processing_count,
           COUNT(*) FILTER (WHERE status = 'PUBLISHED')::text AS published_count,
           COUNT(*) FILTER (WHERE status = 'DEAD_LETTER')::text AS dlq_count,
           COALESCE(
             EXTRACT(EPOCH FROM (NOW() - MIN(created_at) FILTER (WHERE status IN ('PENDING', 'RETRY_SCHEDULED')))),
             0
           )::integer::text AS oldest_pending_sec
         FROM operational_outbox_events
         WHERE tenant_id = $1::uuid`,
        [tenantId],
      );
      const row = res.rows[0];
      return {
        pendingCount: Number(row?.pending_count || 0),
        retryScheduledCount: Number(row?.retry_count || 0),
        processingCount: Number(row?.processing_count || 0),
        publishedCount: Number(row?.published_count || 0),
        deadLetterCount: Number(row?.dlq_count || 0),
        oldestPendingAgeSeconds: Number(row?.oldest_pending_sec || 0),
      };
    });
  }
}
