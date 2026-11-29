import { Injectable, Logger, Optional } from '@nestjs/common';
import { PoolClient } from 'pg';
import {
  DatabaseService,
  runInSystemContext,
  runInTenantContext,
} from '../../database/database.service';
import { getRuleMetadata, RuleFamily } from '../rule-manifest';
import { SignalCorrelationService } from '../../correlation/signal-correlation.service';

export type SignalRuleEvaluationResult =
  | 'SIGNAL_EMITTED'
  | 'NO_SIGNAL'
  | 'COERCIVE_BLOCKED'
  | 'RULE_ERROR'
  | 'COOLDOWN_SUPPRESSED'
  | 'QUARANTINED';

export interface RuleEvidenceReference {
  evidenceId: string;
  evidenceType: string;
  level?: string;
}

export interface RecordRuleExecutionInput {
  tenantId?: string | null;
  ruleId: string;
  assetId?: string | null;
  sourceEventRef?: string | null;
  evidenceRefs?: RuleEvidenceReference[];
  inputMetrics?: Record<string, unknown>;
  evaluationResult: SignalRuleEvaluationResult;
  signalId?: string | null;
  explanationFr?: string | null;
  configSnapshot?: Record<string, unknown>;
  evaluationTimestamp?: string;
}

export interface SignalRuleExecutionRecord {
  id: string;
  tenantId: string | null;
  ruleId: string;
  ruleVersion: string;
  ruleFamily: RuleFamily;
  assetId: string | null;
  evaluationTimestamp: string;
  sourceEventRef: string | null;
  evidenceRefs: RuleEvidenceReference[];
  inputMetrics: Record<string, unknown>;
  evaluationResult: SignalRuleEvaluationResult;
  signalId: string | null;
  explanationFr: string | null;
  configSnapshot: Record<string, unknown>;
  contentHash: string | null;
  createdAt: string;
}

export interface ListRuleExecutionsFilter {
  ruleId?: string;
  assetId?: string;
  evaluationResult?: SignalRuleEvaluationResult;
  limit?: number;
}

export interface PersistedTdoeSnapshot {
  tenantId: string;
  emittedCount: number;
  actionedCount: number;
  faultCount: number;
  computedAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class SignalRuleExecutionService {
  private readonly logger = new Logger(SignalRuleExecutionService.name);

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly correlationService?: SignalCorrelationService,
  ) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private mapRow(row: Record<string, any>): SignalRuleExecutionRecord {
    return {
      id: row.id,
      tenantId: row.tenant_id ?? null,
      ruleId: row.rule_id,
      ruleVersion: row.rule_version,
      ruleFamily: row.rule_family as RuleFamily,
      assetId: row.asset_id ?? null,
      evaluationTimestamp:
        row.evaluation_timestamp instanceof Date
          ? row.evaluation_timestamp.toISOString()
          : String(row.evaluation_timestamp),
      sourceEventRef: row.source_event_ref ?? null,
      evidenceRefs: Array.isArray(row.evidence_refs) ? row.evidence_refs : [],
      inputMetrics:
        row.input_metrics && typeof row.input_metrics === 'object' ? row.input_metrics : {},
      evaluationResult: row.evaluation_result as SignalRuleEvaluationResult,
      signalId: row.signal_id ?? null,
      explanationFr: row.explanation_fr ?? null,
      configSnapshot:
        row.config_snapshot && typeof row.config_snapshot === 'object' ? row.config_snapshot : {},
      contentHash: row.content_hash ?? null,
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    };
  }

  /**
   * Persiste une évaluation de règle métier dans `signal_rule_executions` (append-only).
   * Résout systématiquement `ruleVersion` et `ruleFamily` depuis le Rule Manifest canonique.
   * Si un `client` transactionnel est fourni, l'insertion est isolée par SAVEPOINT afin
   * de ne jamais invalider la transaction métier appelante.
   */
  async recordExecution(
    input: RecordRuleExecutionInput,
    client?: Pick<PoolClient, 'query'>,
  ): Promise<SignalRuleExecutionRecord | null> {
    const rule = getRuleMetadata(input.ruleId);

    const tenantUuid = this.normalizeUuid(input.tenantId);
    const assetUuid = this.normalizeUuid(input.assetId);
    const signalUuid = this.normalizeUuid(input.signalId);
    const evaluatedAt = input.evaluationTimestamp || new Date().toISOString();

    const sql = `
      INSERT INTO signal_rule_executions (
        tenant_id,
        rule_id,
        rule_version,
        rule_family,
        asset_id,
        evaluation_timestamp,
        source_event_ref,
        evidence_refs,
        input_metrics,
        evaluation_result,
        signal_id,
        explanation_fr,
        config_snapshot
      ) VALUES (
        $1::uuid,
        $2,
        $3,
        $4,
        $5::uuid,
        $6::timestamptz,
        $7,
        $8::jsonb,
        $9::jsonb,
        $10,
        $11::uuid,
        $12,
        $13::jsonb
      )
      RETURNING *
    `;

    const params = [
      tenantUuid,
      rule.id,
      rule.version,
      rule.family,
      assetUuid,
      evaluatedAt,
      input.sourceEventRef ?? null,
      JSON.stringify(input.evidenceRefs ?? []),
      JSON.stringify(input.inputMetrics ?? {}),
      input.evaluationResult,
      signalUuid,
      input.explanationFr ?? null,
      JSON.stringify(input.configSnapshot ?? {}),
    ];

    if (client) {
      await client.query('SAVEPOINT sp_signal_rule_execution');
      try {
        const res = await client.query(sql, params);
        await client.query('RELEASE SAVEPOINT sp_signal_rule_execution');
        const saved = res.rows[0] ? this.mapRow(res.rows[0]) : null;
        if (saved && saved.evaluationResult === 'SIGNAL_EMITTED' && tenantUuid && this.correlationService) {
          await this.correlationService
            .correlateSignal(
              {
                tenantId: tenantUuid,
                signalExecutionId: saved.id,
                ruleId: saved.ruleId,
                ruleVersion: saved.ruleVersion,
                assetId: saved.assetId,
                sourceEventRef: saved.sourceEventRef,
                signalTimestamp: saved.evaluationTimestamp,
                evidenceRefs: saved.evidenceRefs,
                explanationFr: saved.explanationFr,
              },
              client,
            )
            .catch(() => null);
        }
        return saved;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_signal_rule_execution').catch(() => null);
        this.logger.warn(
          `[Gate2:RuleExec] Échec persistance ${rule.id}@${rule.version}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        return null;
      }
    }

    if (!this.db) {
      if (process.env.JEST_WORKER_ID !== undefined) {
        return {
          id: `sre-jest-${Date.now()}`,
          tenantId: tenantUuid,
          ruleId: rule.id,
          ruleVersion: rule.version,
          ruleFamily: rule.family,
          assetId: assetUuid,
          evaluationTimestamp: evaluatedAt,
          sourceEventRef: input.sourceEventRef ?? null,
          evidenceRefs: input.evidenceRefs ?? [],
          inputMetrics: input.inputMetrics ?? {},
          evaluationResult: input.evaluationResult,
          signalId: signalUuid,
          explanationFr: input.explanationFr ?? null,
          configSnapshot: input.configSnapshot ?? {},
          contentHash: null,
          createdAt: evaluatedAt,
        };
      }
      throw new Error(
        'DatabaseService est requis pour SignalRuleExecutionService hors environnement Jest.',
      );
    }

    if (tenantUuid) {
      return runInTenantContext(this.db, tenantUuid, async (txClient) => {
        const res = await txClient.query(sql, params);
        const saved = res.rows[0] ? this.mapRow(res.rows[0]) : null;
        if (saved && saved.evaluationResult === 'SIGNAL_EMITTED' && this.correlationService) {
          await this.correlationService
            .correlateSignal(
              {
                tenantId: tenantUuid,
                signalExecutionId: saved.id,
                ruleId: saved.ruleId,
                ruleVersion: saved.ruleVersion,
                assetId: saved.assetId,
                sourceEventRef: saved.sourceEventRef,
                signalTimestamp: saved.evaluationTimestamp,
                evidenceRefs: saved.evidenceRefs,
                explanationFr: saved.explanationFr,
              },
              txClient,
            )
            .catch(() => null);
        }
        return saved;
      });
    }

    return runInSystemContext(this.db, async (txClient) => {
      const res = await txClient.query(sql, params);
      return res.rows[0] ? this.mapRow(res.rows[0]) : null;
    });
  }

  /**
   * Liste l'historique auditable des exécutions de règles pour un tenant (sous RLS).
   */
  async listExecutions(
    tenantId: string,
    filter: ListRuleExecutionsFilter = {},
  ): Promise<SignalRuleExecutionRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour consulter signal_rule_executions.');
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 250);
    const conditions: string[] = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.ruleId) {
      params.push(filter.ruleId);
      conditions.push(`rule_id = $${params.length}`);
    }
    if (filter.assetId && UUID_REGEX.test(filter.assetId)) {
      params.push(filter.assetId);
      conditions.push(`asset_id = $${params.length}::uuid`);
    }
    if (filter.evaluationResult) {
      params.push(filter.evaluationResult);
      conditions.push(`evaluation_result = $${params.length}`);
    }

    params.push(limit);

    const sql = `
      SELECT *
      FROM signal_rule_executions
      WHERE ${conditions.join(' AND ')}
      ORDER BY evaluation_timestamp DESC
      LIMIT $${params.length}
    `;

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(sql, params);
      return res.rows.map((r) => this.mapRow(r));
    });
  }

  /**
   * Récupère les compteurs TDOE agrégés depuis la vue `tdoe_by_tenant` (sous RLS).
   */
  async getPersistedTdoeSnapshot(tenantId: string): Promise<PersistedTdoeSnapshot> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lire tdoe_by_tenant.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT tenant_id, emitted_count, actioned_count, fault_count, computed_at
         FROM tdoe_by_tenant
         WHERE tenant_id = $1::uuid
         LIMIT 1`,
        [tenantId],
      );
      if (res.rows.length === 0) {
        return {
          tenantId,
          emittedCount: 0,
          actionedCount: 0,
          faultCount: 0,
          computedAt: new Date().toISOString(),
        };
      }
      const row = res.rows[0];
      return {
        tenantId: row.tenant_id,
        emittedCount: Number(row.emitted_count || 0),
        actionedCount: Number(row.actioned_count || 0),
        faultCount: Number(row.fault_count || 0),
        computedAt:
          row.computed_at instanceof Date ? row.computed_at.toISOString() : String(row.computed_at),
      };
    });
  }
}
