import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PoolClient } from 'pg';
import { canonicalJson, sha256Hex } from '@docteurflotte/decision-engine';
import { DatabaseService, runInSystemContext, runInTenantContext } from '../database/database.service';
import { EvidenceLevel } from '../decisions/decisions.service';

export type EvidenceSourceType =
  | 'TELEMETRY_EVENT'
  | 'TELEMATICS_POSITION'
  | 'METER_READING'
  | 'DVIR_REPORT'
  | 'CUSUM_REPORT'
  | 'FISCAL_DOCUMENT'
  | 'NAFTAL_STATEMENT'
  | 'MANUAL_ENTRY'
  | 'WORK_ORDER';

export type EvidenceValidationStatus =
  | 'RAW'
  | 'VALIDATED'
  | 'VERIFIED'
  | 'CONTRADICTORY'
  | 'STALE'
  | 'REJECTED'
  | 'QUARANTINED';

export type EvidenceQualityStatus =
  | 'HIGH'
  | 'MEDIUM'
  | 'LOW'
  | 'UNRELIABLE'
  | 'STALE'
  | 'UNKNOWN';

export interface RecordEvidenceInput {
  tenantId: string;
  sourceType: EvidenceSourceType;
  sourceRecordId: string;
  assetId?: string;
  eventId?: string;
  evidenceType: string;
  evidenceLevel: EvidenceLevel;
  originalValue: Record<string, unknown>;
  unit?: string;
  context?: Record<string, unknown>;
  observedAt: string;
  /**
   * Un enregistrement brut ne peut jamais être promu automatiquement à VERIFIED à l'ingestion.
   */
  validationStatus?: Exclude<EvidenceValidationStatus, 'VERIFIED'>;
  qualityStatus?: EvidenceQualityStatus;
  provenance: string;
  integrityMetadata?: Record<string, unknown>;
}

export interface OperationalEvidenceRecord {
  id: string;
  tenantId: string;
  sourceType: EvidenceSourceType;
  sourceRecordId: string;
  assetId?: string;
  eventId?: string;
  evidenceType: string;
  evidenceLevel: EvidenceLevel;
  originalValue: Record<string, unknown>;
  unit?: string;
  context: Record<string, unknown>;
  observedAt: string;
  validationStatus: EvidenceValidationStatus;
  qualityStatus: EvidenceQualityStatus;
  provenance: string;
  contentHash: string;
  integrityMetadata: Record<string, unknown>;
  reviewedByUserId?: string;
  reviewedByEmail?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuarantineTelemetryInput {
  tenantId?: string;
  provider: 'FLESPI' | 'TRACCAR' | 'MODE0' | 'MANUAL';
  externalDeviceId?: string;
  assetId?: string;
  quarantineReason: string;
  rawPayload: Record<string, unknown>;
}

export interface TelemetryQuarantineRecord {
  id: string;
  tenantId?: string;
  provider: string;
  externalDeviceId?: string;
  assetId?: string;
  quarantineReason: string;
  rawPayload: Record<string, unknown>;
  payloadHash: string;
  receivedAt: string;
  resolutionStatus: string;
  resolvedAt?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class OperationalEvidenceService {
  private readonly logger = new Logger(OperationalEvidenceService.name);

  constructor(@Optional() private readonly db?: DatabaseService) {}

  private assertDbAvailable(): DatabaseService {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour OperationalEvidenceService.');
    }
    return this.db;
  }

  private mapEvidenceRow(r: Record<string, any>): OperationalEvidenceRecord {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      sourceType: r.source_type,
      sourceRecordId: r.source_record_id,
      assetId: r.asset_id || undefined,
      eventId: r.event_id || undefined,
      evidenceType: r.evidence_type,
      evidenceLevel: r.evidence_level,
      originalValue: (r.original_value as Record<string, unknown>) || {},
      unit: r.unit || undefined,
      context: (r.context as Record<string, unknown>) || {},
      observedAt: new Date(r.observed_at).toISOString(),
      validationStatus: r.validation_status,
      qualityStatus: r.quality_status,
      provenance: r.provenance,
      contentHash: r.content_hash,
      integrityMetadata: (r.integrity_metadata as Record<string, unknown>) || {},
      reviewedByUserId: r.reviewed_by_user_id || undefined,
      reviewedByEmail: r.reviewed_by_email || undefined,
      reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : undefined,
      reviewNotes: r.review_notes || undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  /**
   * Enregistre une preuve opérationnelle normalisée dans PostgreSQL.
   * Garantit qu'aucune donnée brute n'est auto-promue VERIFIED sans vérification explicite.
   */
  async recordEvidence(
    input: RecordEvidenceInput,
    txClient?: { query: PoolClient['query'] },
  ): Promise<OperationalEvidenceRecord | null> {
    if (!this.db && !txClient) {
      if (process.env.JEST_WORKER_ID !== undefined) return null;
      throw new Error('DatabaseService est requis pour persister operational_evidence.');
    }

    const validationStatus: EvidenceValidationStatus = input.validationStatus || 'RAW';
    const qualityStatus: EvidenceQualityStatus =
      input.qualityStatus ||
      (validationStatus === 'CONTRADICTORY' || validationStatus === 'QUARANTINED'
        ? 'UNRELIABLE'
        : validationStatus === 'STALE'
          ? 'STALE'
          : 'MEDIUM');

    const contentHash = sha256Hex(
      canonicalJson({
        tenantId: input.tenantId,
        sourceType: input.sourceType,
        sourceRecordId: input.sourceRecordId,
        assetId: input.assetId || null,
        evidenceType: input.evidenceType,
        evidenceLevel: input.evidenceLevel,
        originalValue: input.originalValue,
        observedAt: input.observedAt,
        provenance: input.provenance,
      }),
    );

    const sql = `
      INSERT INTO operational_evidence (
        id, tenant_id, source_type, source_record_id, asset_id, event_id,
        evidence_type, evidence_level, original_value, unit, context, observed_at,
        validation_status, quality_status, provenance, content_hash, integrity_metadata,
        updated_at
      ) VALUES (
        $1::uuid, $2::uuid, $3, $4, $5, $6,
        $7, $8, $9::jsonb, $10, $11::jsonb, $12::timestamptz,
        $13, $14, $15, $16, $17::jsonb, NOW()
      )
      ON CONFLICT (tenant_id, source_type, source_record_id, evidence_type) DO UPDATE
        SET original_value = EXCLUDED.original_value,
            context = EXCLUDED.context,
            validation_status = CASE
              WHEN operational_evidence.validation_status = 'VERIFIED' THEN operational_evidence.validation_status
              ELSE EXCLUDED.validation_status
            END,
            quality_status = EXCLUDED.quality_status,
            content_hash = EXCLUDED.content_hash,
            integrity_metadata = EXCLUDED.integrity_metadata,
            updated_at = NOW()
      RETURNING *;
    `;

    const params = [
      crypto.randomUUID(),
      input.tenantId,
      input.sourceType,
      input.sourceRecordId,
      input.assetId || null,
      input.eventId || null,
      input.evidenceType,
      input.evidenceLevel,
      JSON.stringify(input.originalValue || {}),
      input.unit || null,
      JSON.stringify(input.context || {}),
      input.observedAt,
      validationStatus,
      qualityStatus,
      input.provenance,
      contentHash,
      JSON.stringify(input.integrityMetadata || {}),
    ];

    if (txClient) {
      const res = await txClient.query(sql, params);
      return res.rows[0] ? this.mapEvidenceRow(res.rows[0]) : null;
    }

    const db = this.assertDbAvailable();
    const res = await runInTenantContext(db, input.tenantId, (client) => client.query(sql, params));
    return res.rows[0] ? this.mapEvidenceRow(res.rows[0]) : null;
  }

  /**
   * Validation humaine ou contre-vérification formelle d'une preuve vers VERIFIED.
   * Refuse de promouvoir des preuves QUARANTINED / REJECTED.
   */
  async verifyEvidence(
    tenantId: string,
    evidenceId: string,
    reviewer: { userId?: string; email: string },
    notes?: string,
  ): Promise<OperationalEvidenceRecord> {
    if (!reviewer.email || !reviewer.email.trim()) {
      throw new BadRequestException('Identité du vérificateur requise pour certifier une preuve.');
    }
    const db = this.assertDbAvailable();
    return runInTenantContext(db, tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM operational_evidence WHERE id = $1 AND tenant_id = $2`,
        [evidenceId, tenantId],
      );
      if (existing.rows.length === 0) {
        throw new NotFoundException(`Preuve opérationnelle ${evidenceId} introuvable.`);
      }
      const row = existing.rows[0];
      if (row.validation_status === 'QUARANTINED' || row.validation_status === 'REJECTED') {
        throw new BadRequestException(
          `Impossible de certifier une preuve au statut ${row.validation_status}.`,
        );
      }

      const reviewerUserId =
        reviewer.userId && UUID_REGEX.test(reviewer.userId) ? reviewer.userId : null;

      const updated = await client.query(
        `UPDATE operational_evidence
         SET validation_status = 'VERIFIED',
             quality_status = 'HIGH',
             reviewed_by_user_id = $1,
             reviewed_by_email = $2,
             reviewed_at = NOW(),
             review_notes = COALESCE($3, review_notes),
             updated_at = NOW()
         WHERE id = $4 AND tenant_id = $5
         RETURNING *`,
        [reviewerUserId, reviewer.email.trim(), notes || null, evidenceId, tenantId],
      );
      return this.mapEvidenceRow(updated.rows[0]);
    });
  }

  /**
   * Détecte si la dernière télémétrie d'un actif est obsolète (STALE) et enregistre un état STALE explicite.
   */
  async evaluateStaleTelemetry(
    tenantId: string,
    assetId: string,
    staleThresholdMinutes: number = 30,
  ): Promise<{ isStale: boolean; minutesSinceLastSeen: number | null }> {
    const db = this.assertDbAvailable();
    return runInTenantContext(db, tenantId, async (client) => {
      const latestPos = await client.query<{ last_seen: string }>(
        `SELECT MAX(time)::text AS last_seen
         FROM telemetry_events
         WHERE tenant_id = $1 AND vehicle_id::text = $2`,
        [tenantId, assetId],
      );
      const lastSeenStr = latestPos.rows[0]?.last_seen;
      if (!lastSeenStr) {
        return { isStale: true, minutesSinceLastSeen: null };
      }

      const ageMs = Date.now() - new Date(lastSeenStr).getTime();
      const ageMinutes = Math.max(0, Math.round(ageMs / 60000));
      const isStale = ageMinutes > staleThresholdMinutes;

      if (isStale) {
        await this.recordEvidence(
          {
            tenantId,
            sourceType: 'TELEMETRY_EVENT',
            sourceRecordId: `stale-${assetId}-${new Date().toISOString().slice(0, 13)}`,
            assetId,
            evidenceType: 'UNRELIABLE_STALE_TELEMETRY',
            evidenceLevel: EvidenceLevel.P2_DETERMINISTIC_PROOF,
            originalValue: {
              lastSeenAt: lastSeenStr,
              minutesSinceLastSeen: ageMinutes,
              thresholdMinutes: staleThresholdMinutes,
            },
            unit: 'MINUTES',
            observedAt: new Date().toISOString(),
            validationStatus: 'STALE',
            qualityStatus: 'STALE',
            provenance: 'STALENESS_HEARTBEAT_EVALUATOR',
          },
          client,
        );
      }

      return { isStale, minutesSinceLastSeen: ageMinutes };
    });
  }

  async listEvidence(
    tenantId: string,
    filters?: { assetId?: string; validationStatus?: string; limit?: number },
  ): Promise<OperationalEvidenceRecord[]> {
    const db = this.assertDbAvailable();
    return runInTenantContext(db, tenantId, async (client) => {
      const params: unknown[] = [tenantId];
      let sql = `SELECT * FROM operational_evidence WHERE tenant_id = $1`;
      if (filters?.assetId) {
        params.push(filters.assetId);
        sql += ` AND asset_id = $${params.length}`;
      }
      if (filters?.validationStatus) {
        params.push(filters.validationStatus);
        sql += ` AND validation_status = $${params.length}`;
      }
      const limit = Math.min(Math.max(Number(filters?.limit) || 50, 1), 200);
      params.push(limit);
      sql += ` ORDER BY observed_at DESC LIMIT $${params.length}`;

      const res = await client.query(sql, params);
      return res.rows.map((r) => this.mapEvidenceRow(r));
    });
  }

  /**
   * Place en quarantaine persistante toute trame télémétrique invalide, suspecte ou non appairée.
   */
  async quarantineTelemetry(input: QuarantineTelemetryInput): Promise<TelemetryQuarantineRecord | null> {
    if (!this.db) {
      if (process.env.JEST_WORKER_ID !== undefined) return null;
      throw new Error('DatabaseService est requis pour telemetry_quarantine.');
    }

    const payloadHash = sha256Hex(canonicalJson(input.rawPayload || {}));
    const sql = `
      INSERT INTO telemetry_quarantine (
        id, tenant_id, provider, external_device_id, asset_id,
        quarantine_reason, raw_payload, payload_hash
      ) VALUES (
        $1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, $8
      )
      RETURNING *;
    `;
    const params = [
      crypto.randomUUID(),
      input.tenantId && UUID_REGEX.test(input.tenantId) ? input.tenantId : null,
      input.provider,
      input.externalDeviceId || null,
      input.assetId || null,
      input.quarantineReason,
      JSON.stringify(input.rawPayload || {}),
      payloadHash,
    ];

    const res =
      input.tenantId && UUID_REGEX.test(input.tenantId)
        ? await runInTenantContext(this.db, input.tenantId, (client) => client.query(sql, params))
        : await runInSystemContext(this.db, (client) => client.query(sql, params));

    const r = res.rows[0];
    return r
      ? {
          id: r.id,
          tenantId: r.tenant_id || undefined,
          provider: r.provider,
          externalDeviceId: r.external_device_id || undefined,
          assetId: r.asset_id || undefined,
          quarantineReason: r.quarantine_reason,
          rawPayload: r.raw_payload,
          payloadHash: r.payload_hash,
          receivedAt: new Date(r.received_at).toISOString(),
          resolutionStatus: r.resolution_status,
          resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : undefined,
        }
      : null;
  }

  async listQuarantinedTelemetry(tenantId: string, limit = 50): Promise<TelemetryQuarantineRecord[]> {
    const db = this.assertDbAvailable();
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return runInTenantContext(db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM telemetry_quarantine
         WHERE tenant_id = $1
         ORDER BY received_at DESC
         LIMIT $2`,
        [tenantId, safeLimit],
      );
      return res.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id || undefined,
        provider: r.provider,
        externalDeviceId: r.external_device_id || undefined,
        assetId: r.asset_id || undefined,
        quarantineReason: r.quarantine_reason,
        rawPayload: r.raw_payload,
        payloadHash: r.payload_hash,
        receivedAt: new Date(r.received_at).toISOString(),
        resolutionStatus: r.resolution_status,
        resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : undefined,
      }));
    });
  }
}
