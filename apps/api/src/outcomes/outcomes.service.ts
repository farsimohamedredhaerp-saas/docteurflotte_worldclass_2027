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

export type OutcomeCategory =
  | 'REPAIR_EFFECTIVENESS'
  | 'COST_SAVING'
  | 'DOWNTIME_REDUCTION'
  | 'FUEL_LOSS_RECOVERY'
  | 'SAFETY_COMPLIANCE'
  | 'VHI_RECOVERY';

export type OutcomeStatus = 'EXPECTED' | 'REPORTED' | 'MEASURED' | 'VERIFIED' | 'REFUTED';

export interface OutcomeEvidenceLinkInput {
  evidenceId: string;
  evidenceType: string;
  evidenceLevel?: string;
  notes?: string;
}

export interface OutcomeActor {
  userId: string;
  email?: string;
}

export interface OperationalOutcomeRecord {
  id: string;
  outcomeCode: string;
  tenantId: string;
  outcomeCategory: OutcomeCategory;
  status: OutcomeStatus;
  assetId: string | null;
  actionId: string | null;
  decisionId: string | null;
  workOrderId: string | null;
  controlCaseId: string | null;
  expectedValue: number | null;
  expectedUnit: string | null;
  expectedIsEstimate: boolean;
  expectedAssumptions: Record<string, unknown>;
  reportedValue: number | null;
  reportedByEmail: string | null;
  reportedAt: string | null;
  reportedNotes: string | null;
  measuredValue: number | null;
  measuredSource: string | null;
  measuredAt: string | null;
  measuredMetrics: Record<string, unknown>;
  verifiedValue: number | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  verificationNotes: string | null;
  repairVerifiedSuccessful: boolean | null;
  varianceVsExpected: number | null;
  summaryFr: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssetVhiHistoryRecord {
  id: string;
  tenantId: string;
  assetId: string;
  workOrderId: string | null;
  outcomeId: string | null;
  previousVhi: number | null;
  recalculatedVhi: number;
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
  isEstimate: boolean;
  calculationBasis: Record<string, unknown>;
  createdAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class OutcomesService {
  private readonly logger = new Logger(OutcomesService.name);

  constructor(@Optional() private readonly db?: DatabaseService) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  private mapOutcome(row: Record<string, any>): OperationalOutcomeRecord {
    return {
      id: row.id,
      outcomeCode: row.outcome_code,
      tenantId: row.tenant_id,
      outcomeCategory: row.outcome_category as OutcomeCategory,
      status: row.status as OutcomeStatus,
      assetId: row.asset_id ?? null,
      actionId: row.action_id ?? null,
      decisionId: row.decision_id ?? null,
      workOrderId: row.work_order_id ?? null,
      controlCaseId: row.control_case_id ?? null,
      expectedValue: row.expected_value !== null && row.expected_value !== undefined ? Number(row.expected_value) : null,
      expectedUnit: row.expected_unit ?? null,
      expectedIsEstimate: Boolean(row.expected_is_estimate),
      expectedAssumptions: row.expected_assumptions && typeof row.expected_assumptions === 'object' ? row.expected_assumptions : {},
      reportedValue: row.reported_value !== null && row.reported_value !== undefined ? Number(row.reported_value) : null,
      reportedByEmail: row.reported_by_email ?? null,
      reportedAt: row.reported_at ? this.toIso(row.reported_at) : null,
      reportedNotes: row.reported_notes ?? null,
      measuredValue: row.measured_value !== null && row.measured_value !== undefined ? Number(row.measured_value) : null,
      measuredSource: row.measured_source ?? null,
      measuredAt: row.measured_at ? this.toIso(row.measured_at) : null,
      measuredMetrics: row.measured_metrics && typeof row.measured_metrics === 'object' ? row.measured_metrics : {},
      verifiedValue: row.verified_value !== null && row.verified_value !== undefined ? Number(row.verified_value) : null,
      verifiedByEmail: row.verified_by_email ?? null,
      verifiedAt: row.verified_at ? this.toIso(row.verified_at) : null,
      verificationNotes: row.verification_notes ?? null,
      repairVerifiedSuccessful:
        row.repair_verified_successful === null || row.repair_verified_successful === undefined
          ? null
          : Boolean(row.repair_verified_successful),
      varianceVsExpected:
        row.variance_vs_expected !== null && row.variance_vs_expected !== undefined
          ? Number(row.variance_vs_expected)
          : null,
      summaryFr: row.summary_fr,
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  /**
   * Niveau 1 : Enregistre un résultat attendu (explicitement étiqueté comme estimation).
   */
  async recordExpectedOutcome(
    tenantId: string,
    dto: {
      outcomeCategory: OutcomeCategory;
      assetId?: string | null;
      actionId?: string | null;
      decisionId?: string | null;
      workOrderId?: string | null;
      controlCaseId?: string | null;
      expectedValue: number;
      expectedUnit: string;
      expectedAssumptions?: Record<string, unknown>;
      summaryFr: string;
    },
  ): Promise<OperationalOutcomeRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OutcomesService.');
    }

    const outcomeCode = `RES-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO operational_outcomes (
           outcome_code, tenant_id, outcome_category, status,
           asset_id, action_id, decision_id, work_order_id, control_case_id,
           expected_value, expected_unit, expected_is_estimate, expected_assumptions, summary_fr
         ) VALUES (
           $1, $2::uuid, $3, 'EXPECTED',
           $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid,
           $9, $10, TRUE, $11::jsonb, $12
         )
         RETURNING *`,
        [
          outcomeCode,
          tenantId,
          dto.outcomeCategory,
          this.normalizeUuid(dto.assetId),
          this.normalizeUuid(dto.actionId),
          this.normalizeUuid(dto.decisionId),
          this.normalizeUuid(dto.workOrderId),
          this.normalizeUuid(dto.controlCaseId),
          dto.expectedValue,
          dto.expectedUnit,
          JSON.stringify(dto.expectedAssumptions || {}),
          dto.summaryFr.trim(),
        ],
      );
      return this.mapOutcome(res.rows[0]);
    });
  }

  /**
   * Niveau 2 : Résultat déclaré (atelier / terrain) — ne peut jamais auto-promouvoir en VERIFIED.
   */
  async recordReportedOutcome(
    tenantId: string,
    outcomeId: string,
    dto: {
      reportedValue: number;
      reportedNotes: string;
      evidenceLinks?: OutcomeEvidenceLinkInput[];
    },
    actor: OutcomeActor,
  ): Promise<OperationalOutcomeRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OutcomesService.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const updRes = await client.query(
        `UPDATE operational_outcomes
         SET status = CASE WHEN status = 'EXPECTED' THEN 'REPORTED' ELSE status END,
             reported_value = $1,
             reported_by_user_id = $2::uuid,
             reported_by_email = $3,
             reported_at = NOW(),
             reported_notes = $4,
             updated_at = NOW()
         WHERE id = $5::uuid AND tenant_id = $6::uuid
         RETURNING *`,
        [
          dto.reportedValue,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          dto.reportedNotes.trim(),
          outcomeId,
          tenantId,
        ],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException(`Résultat ${outcomeId} introuvable.`);
      }

      for (const ev of dto.evidenceLinks || []) {
        await client.query(
          `INSERT INTO outcome_evidence_links (
             tenant_id, outcome_id, evidence_id, evidence_type, evidence_level, stage, notes, linked_by_user_id
           ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'REPORTED', $6, $7::uuid)`,
          [
            tenantId,
            outcomeId,
            ev.evidenceId,
            ev.evidenceType,
            ev.evidenceLevel ?? null,
            ev.notes ?? null,
            this.normalizeUuid(actor.userId),
          ],
        );
      }

      return this.mapOutcome(updRes.rows[0]);
    });
  }

  /**
   * Niveau 3 : Résultat mesuré (télémétrie / factures / compteurs) avec liens preuves.
   */
  async recordMeasuredOutcome(
    tenantId: string,
    outcomeId: string,
    dto: {
      measuredValue: number;
      measuredSource: string;
      measuredMetrics?: Record<string, unknown>;
      evidenceLinks?: OutcomeEvidenceLinkInput[];
    },
    actor?: OutcomeActor,
  ): Promise<OperationalOutcomeRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OutcomesService.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const updRes = await client.query(
        `UPDATE operational_outcomes
         SET status = CASE WHEN status IN ('EXPECTED', 'REPORTED') THEN 'MEASURED' ELSE status END,
             measured_value = $1,
             measured_source = $2,
             measured_at = NOW(),
             measured_metrics = $3::jsonb,
             variance_vs_expected = CASE WHEN expected_value IS NOT NULL THEN ($1 - expected_value) ELSE NULL END,
             updated_at = NOW()
         WHERE id = $4::uuid AND tenant_id = $5::uuid
         RETURNING *`,
        [
          dto.measuredValue,
          dto.measuredSource.trim(),
          JSON.stringify(dto.measuredMetrics || {}),
          outcomeId,
          tenantId,
        ],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException(`Résultat ${outcomeId} introuvable.`);
      }

      for (const ev of dto.evidenceLinks || []) {
        await client.query(
          `INSERT INTO outcome_evidence_links (
             tenant_id, outcome_id, evidence_id, evidence_type, evidence_level, stage, notes, linked_by_user_id
           ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'MEASURED', $6, $7::uuid)`,
          [
            tenantId,
            outcomeId,
            ev.evidenceId,
            ev.evidenceType,
            ev.evidenceLevel ?? null,
            ev.notes ?? null,
            this.normalizeUuid(actor?.userId),
          ],
        );
      }

      return this.mapOutcome(updRes.rows[0]);
    });
  }

  /**
   * Niveau 4 : Vérification formelle d'un résultat (VERIFIED ou REFUTED).
   * INVARIANT GATE 7 : Impossible de marquer un résultat VERIFIED ou une réparation
   * réussie sans au moins une preuve explicite (`evidenceLinks.length > 0`).
   */
  async verifyOutcome(
    tenantId: string,
    outcomeId: string,
    dto: {
      verifiedValue: number;
      repairVerifiedSuccessful: boolean;
      verificationNotes: string;
      evidenceLinks: OutcomeEvidenceLinkInput[];
    },
    actor: OutcomeActor,
  ): Promise<OperationalOutcomeRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OutcomesService.');
    }
    if (!dto.evidenceLinks || dto.evidenceLinks.length === 0) {
      throw new BadRequestException(
        'Vérification refusée : au moins une preuve de vérification (evidenceLinks) est obligatoire pour certifier un résultat.',
      );
    }
    if (!dto.verificationNotes || dto.verificationNotes.trim().length < 10) {
      throw new BadRequestException(
        'Des notes de vérification détaillées (>= 10 caractères) sont obligatoires.',
      );
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const targetStatus: OutcomeStatus = dto.repairVerifiedSuccessful ? 'VERIFIED' : 'REFUTED';

      const updRes = await client.query(
        `UPDATE operational_outcomes
         SET status = $1,
             verified_value = $2,
             verified_by_user_id = $3::uuid,
             verified_by_email = $4,
             verified_at = NOW(),
             verification_notes = $5,
             repair_verified_successful = $6,
             variance_vs_expected = CASE WHEN expected_value IS NOT NULL THEN ($2 - expected_value) ELSE NULL END,
             updated_at = NOW()
         WHERE id = $7::uuid AND tenant_id = $8::uuid
         RETURNING *`,
        [
          targetStatus,
          dto.verifiedValue,
          this.normalizeUuid(actor.userId),
          actor.email ?? null,
          dto.verificationNotes.trim(),
          dto.repairVerifiedSuccessful,
          outcomeId,
          tenantId,
        ],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException(`Résultat ${outcomeId} introuvable.`);
      }

      for (const ev of dto.evidenceLinks) {
        await client.query(
          `INSERT INTO outcome_evidence_links (
             tenant_id, outcome_id, evidence_id, evidence_type, evidence_level, stage, notes, linked_by_user_id
           ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'VERIFIED', $6, $7::uuid)`,
          [
            tenantId,
            outcomeId,
            ev.evidenceId,
            ev.evidenceType,
            ev.evidenceLevel ?? null,
            ev.notes ?? null,
            this.normalizeUuid(actor.userId),
          ],
        );
      }

      // Synchroniser l'historique VHI lié à ce résultat
      await client.query(
        `UPDATE asset_vhi_history
         SET verification_status = $1,
             is_estimate = FALSE,
             verified_by_user_id = $2::uuid,
             verified_at = NOW()
         WHERE tenant_id = $3::uuid AND outcome_id = $4::uuid`,
        [
          dto.repairVerifiedSuccessful ? 'VERIFIED' : 'REJECTED',
          this.normalizeUuid(actor.userId),
          tenantId,
          outcomeId,
        ],
      );

      return this.mapOutcome(updRes.rows[0]);
    });
  }

  /**
   * Persiste un recalcul VHI en base (`asset_vhi_history`) en état PENDING_VERIFICATION
   * (résout le recalcul VHI non persistant de WorkOrdersService).
   */
  async recordVhiRecalculation(
    tenantId: string,
    input: {
      assetId: string;
      workOrderId?: string | null;
      outcomeId?: string | null;
      previousVhi?: number | null;
      recalculatedVhi: number;
      calculationBasis: Record<string, unknown>;
    },
    client?: Pick<PoolClient, 'query'>,
  ): Promise<AssetVhiHistoryRecord | null> {
    const sql = `
      INSERT INTO asset_vhi_history (
        tenant_id, asset_id, work_order_id, outcome_id,
        previous_vhi, recalculated_vhi, verification_status, is_estimate, calculation_basis
      ) VALUES (
        $1::uuid, $2::uuid, $3::uuid, $4::uuid,
        $5, $6, 'PENDING_VERIFICATION', TRUE, $7::jsonb
      )
      RETURNING *
    `;
    const params = [
      tenantId,
      input.assetId,
      this.normalizeUuid(input.workOrderId),
      this.normalizeUuid(input.outcomeId),
      input.previousVhi ?? null,
      Math.max(0, Math.min(100, Number(input.recalculatedVhi))),
      JSON.stringify(input.calculationBasis || {}),
    ];

    const mapVhi = (r: Record<string, any>): AssetVhiHistoryRecord => ({
      id: r.id,
      tenantId: r.tenant_id,
      assetId: r.asset_id,
      workOrderId: r.work_order_id ?? null,
      outcomeId: r.outcome_id ?? null,
      previousVhi: r.previous_vhi !== null ? Number(r.previous_vhi) : null,
      recalculatedVhi: Number(r.recalculated_vhi),
      verificationStatus: r.verification_status,
      isEstimate: Boolean(r.is_estimate),
      calculationBasis: r.calculation_basis || {},
      createdAt: this.toIso(r.created_at),
    });

    if (client) {
      await client.query('SAVEPOINT sp_vhi_history');
      try {
        const res = await client.query(sql, params);
        await client.query('RELEASE SAVEPOINT sp_vhi_history');
        return res.rows[0] ? mapVhi(res.rows[0]) : null;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_vhi_history').catch(() => null);
        this.logger.warn(
          `[Gate7:VHI] Échec persistance VHI: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    }

    if (!this.db) return null;
    return runInTenantContext(this.db, tenantId, async (txClient) => {
      const res = await txClient.query(sql, params);
      return res.rows[0] ? mapVhi(res.rows[0]) : null;
    });
  }

  async listOutcomes(
    tenantId: string,
    filter: { status?: OutcomeStatus; assetId?: string; limit?: number } = {},
  ): Promise<OperationalOutcomeRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OutcomesService.');
    }

    const conditions = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.assetId && UUID_REGEX.test(filter.assetId)) {
      params.push(filter.assetId);
      conditions.push(`asset_id = $${params.length}::uuid`);
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM operational_outcomes WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapOutcome(r));
    });
  }
}
