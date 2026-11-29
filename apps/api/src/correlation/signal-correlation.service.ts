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
import { getRuleMetadata } from '../decisions/rule-manifest';
import { RuleEvidenceReference } from '../decisions/services/signal-rule-execution.service';
import { ControlCasesService } from '../control-cases/control-cases.service';

export type CorrelationComponentDomain =
  | 'FUEL_SYSTEM'
  | 'ENGINE_THERMAL'
  | 'IDLE_OPERATIONS'
  | 'SAFETY_DVIR'
  | 'MAINTENANCE_SCHEDULE'
  | 'ODOMETER_INTEGRITY'
  | 'BRAKING'
  | 'FISCAL_COMPLIANCE'
  | 'GENERAL';

export type RelationshipClassification =
  | 'POTENTIAL_RELATIONSHIP'
  | 'CORROBORATED_PATTERN'
  | 'VERIFIED_CAUSALITY';

export type CorrelationStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'CONFIRMED'
  | 'DISMISSED'
  | 'SUPERSEDED';

export type CorrelationEvidenceQuality = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';

export interface CorrelationPolicyRecord {
  id: string;
  tenantId: string | null;
  policyCode: string;
  nameFr: string;
  componentDomain: CorrelationComponentDomain;
  eligibleRuleIds: string[];
  timeWindowMinutes: number;
  duplicateWindowMinutes: number;
  requireSameAsset: boolean;
  requireSameComponent: boolean;
  minSignalsForCorroboration: number;
  isActive: boolean;
}

export interface UpsertCorrelationPolicyInput {
  policyCode: string;
  nameFr: string;
  componentDomain: CorrelationComponentDomain;
  eligibleRuleIds: string[];
  timeWindowMinutes: number;
  duplicateWindowMinutes: number;
  requireSameAsset?: boolean;
  requireSameComponent?: boolean;
  minSignalsForCorroboration?: number;
  isActive?: boolean;
}

export interface CorrelateSignalInput {
  tenantId: string;
  signalExecutionId?: string | null;
  ruleId: string;
  ruleVersion?: string;
  assetId?: string | null;
  componentDomain?: CorrelationComponentDomain;
  sourceEventRef?: string | null;
  signalTimestamp?: string;
  evidenceRefs?: RuleEvidenceReference[];
  idempotencyKey?: string;
  explanationFr?: string | null;
}

export interface SignalCorrelationRecord {
  id: string;
  correlationCode: string;
  tenantId: string;
  policyId: string | null;
  policyCode: string;
  assetId: string | null;
  componentDomain: CorrelationComponentDomain;
  relationshipClassification: RelationshipClassification;
  status: CorrelationStatus;
  confidenceScore: number;
  evidenceQuality: CorrelationEvidenceQuality;
  signalCount: number;
  duplicateCount: number;
  windowStart: string;
  windowEnd: string;
  reevaluationCount: number;
  lastReevaluatedAt: string | null;
  verifiedByUserId: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  causalityJustification: string | null;
  summaryFr: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SignalCorrelationMemberRecord {
  id: string;
  correlationId: string;
  signalExecutionId: string | null;
  ruleId: string;
  ruleVersion: string;
  sourceEventRef: string | null;
  assetId: string | null;
  componentDomain: CorrelationComponentDomain;
  signalTimestamp: string;
  evidenceRefs: RuleEvidenceReference[];
  idempotencyKey: string;
  isDuplicate: boolean;
  duplicateOfMemberId: string | null;
  matchReasons: string[];
  createdAt: string;
}

export interface SignalCorrelationHistoryRecord {
  id: string;
  correlationId: string;
  actionType: string;
  previousClassification: string | null;
  newClassification: string | null;
  previousConfidence: number | null;
  newConfidence: number | null;
  actorUserId: string | null;
  actorEmail: string | null;
  reasonFr: string;
  snapshot: Record<string, unknown>;
  createdAt: string;
}

export interface CorrelateSignalOutcome {
  correlation: SignalCorrelationRecord;
  memberId: string;
  action: 'CREATED' | 'ATTACHED' | 'DUPLICATE_DETECTED' | 'IDEMPOTENT_REPLAY';
  isDuplicate: boolean;
  idempotentReplay: boolean;
  matchReasons: string[];
}

export interface CorrelationActor {
  userId: string;
  email?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RULE_DEFAULT_COMPONENT_MAP: Readonly<Record<string, CorrelationComponentDomain>> = {
  RULE_T01_CUSUM: 'FUEL_SYSTEM',
  R6: 'FUEL_SYSTEM',
  RULE_T02_GHOST_REFUEL: 'FUEL_SYSTEM',
  R8: 'FUEL_SYSTEM',
  R1: 'ENGINE_THERMAL',
  RULE_T04_IDLE_WASTE: 'IDLE_OPERATIONS',
  R17: 'IDLE_OPERATIONS',
  R16: 'SAFETY_DVIR',
  'RULE-DEC-001': 'MAINTENANCE_SCHEDULE',
  'RULE-DEC-002': 'MAINTENANCE_SCHEDULE',
  R2: 'MAINTENANCE_SCHEDULE',
  R7: 'ODOMETER_INTEGRITY',
  RULE_A03_ODOMETER_CHECK: 'ODOMETER_INTEGRITY',
  RULE_09_RAS: 'FISCAL_COMPLIANCE',
  RULE_11_STAMP_DUTY: 'FISCAL_COMPLIANCE',
};

@Injectable()
export class SignalCorrelationService {
  private readonly logger = new Logger(SignalCorrelationService.name);

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly controlCasesService?: ControlCasesService,
  ) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    return String(value);
  }

  resolveComponentDomain(
    ruleId: string,
    explicitDomain?: CorrelationComponentDomain,
  ): CorrelationComponentDomain {
    if (explicitDomain) return explicitDomain;
    return RULE_DEFAULT_COMPONENT_MAP[ruleId] || 'GENERAL';
  }

  buildIdempotencyKey(input: CorrelateSignalInput): string {
    if (input.idempotencyKey?.trim()) {
      return input.idempotencyKey.trim();
    }
    const raw = [
      input.tenantId,
      input.ruleId,
      input.assetId || 'no-asset',
      input.signalExecutionId || input.sourceEventRef || input.signalTimestamp || 'evt',
    ].join('|');
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private assessEvidenceQuality(evidenceRefs: RuleEvidenceReference[]): CorrelationEvidenceQuality {
    if (!evidenceRefs || evidenceRefs.length === 0) return 'LOW';
    const levels = new Set(evidenceRefs.map((e) => String(e.level || '')));
    if (
      levels.has('P1_LEGAL_OFFICIAL') ||
      levels.has('P1') ||
      ((levels.has('P2_DETERMINISTIC_PROOF') || levels.has('P2+P3')) &&
        (levels.has('P3_FIELD_DOCUMENT') || levels.has('P2+P3')))
    ) {
      return 'HIGH';
    }
    if (levels.has('P2_DETERMINISTIC_PROOF') || levels.has('P3_FIELD_DOCUMENT')) {
      return 'MEDIUM';
    }
    return 'LOW';
  }

  private computeConfidenceAndClassification(params: {
    distinctSignalCount: number;
    distinctRuleCount: number;
    evidenceQuality: CorrelationEvidenceQuality;
    minSignalsForCorroboration: number;
    currentClassification?: RelationshipClassification;
  }): { confidenceScore: number; classification: RelationshipClassification } {
    // Ne jamais rétrograder une causalité vérifiée humainement lors d'une corrélation automatique
    if (params.currentClassification === 'VERIFIED_CAUSALITY') {
      return {
        confidenceScore: 0.95,
        classification: 'VERIFIED_CAUSALITY',
      };
    }

    const baseByQuality: Record<CorrelationEvidenceQuality, number> = {
      HIGH: 0.65,
      MEDIUM: 0.5,
      LOW: 0.35,
      UNKNOWN: 0.3,
    };

    const signalBonus = Math.min(0.25, Math.max(0, params.distinctSignalCount - 1) * 0.12);
    const crossRuleBonus = params.distinctRuleCount >= 2 ? 0.1 : 0;
    const confidenceScore = Number(
      Math.min(0.92, baseByQuality[params.evidenceQuality] + signalBonus + crossRuleBonus).toFixed(
        4,
      ),
    );

    // INVARIANT GATE 3 : VERIFIED_CAUSALITY n'est jamais attribué automatiquement.
    const classification: RelationshipClassification =
      params.distinctSignalCount >= params.minSignalsForCorroboration
        ? 'CORROBORATED_PATTERN'
        : 'POTENTIAL_RELATIONSHIP';

    return { confidenceScore, classification };
  }

  private mapCorrelation(row: Record<string, any>): SignalCorrelationRecord {
    return {
      id: row.id,
      correlationCode: row.correlation_code,
      tenantId: row.tenant_id,
      policyId: row.policy_id ?? null,
      policyCode: row.policy_code,
      assetId: row.asset_id ?? null,
      componentDomain: row.component_domain as CorrelationComponentDomain,
      relationshipClassification: row.relationship_classification as RelationshipClassification,
      status: row.status as CorrelationStatus,
      confidenceScore: Number(row.confidence_score),
      evidenceQuality: row.evidence_quality as CorrelationEvidenceQuality,
      signalCount: Number(row.signal_count),
      duplicateCount: Number(row.duplicate_count),
      windowStart: this.toIso(row.window_start),
      windowEnd: this.toIso(row.window_end),
      reevaluationCount: Number(row.reevaluation_count || 0),
      lastReevaluatedAt: row.last_reevaluated_at ? this.toIso(row.last_reevaluated_at) : null,
      verifiedByUserId: row.verified_by_user_id ?? null,
      verifiedByEmail: row.verified_by_email ?? null,
      verifiedAt: row.verified_at ? this.toIso(row.verified_at) : null,
      causalityJustification: row.causality_justification ?? null,
      summaryFr: row.summary_fr,
      metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  private mapPolicy(row: Record<string, any>): CorrelationPolicyRecord {
    return {
      id: row.id,
      tenantId: row.tenant_id ?? null,
      policyCode: row.policy_code,
      nameFr: row.name_fr,
      componentDomain: row.component_domain as CorrelationComponentDomain,
      eligibleRuleIds: Array.isArray(row.eligible_rule_ids) ? row.eligible_rule_ids : [],
      timeWindowMinutes: Number(row.time_window_minutes),
      duplicateWindowMinutes: Number(row.duplicate_window_minutes),
      requireSameAsset: Boolean(row.require_same_asset),
      requireSameComponent: Boolean(row.require_same_component),
      minSignalsForCorroboration: Number(row.min_signals_for_corroboration),
      isActive: Boolean(row.is_active),
    };
  }

  private mapMember(row: Record<string, any>): SignalCorrelationMemberRecord {
    return {
      id: row.id,
      correlationId: row.correlation_id,
      signalExecutionId: row.signal_execution_id ?? null,
      ruleId: row.rule_id,
      ruleVersion: row.rule_version,
      sourceEventRef: row.source_event_ref ?? null,
      assetId: row.asset_id ?? null,
      componentDomain: row.component_domain as CorrelationComponentDomain,
      signalTimestamp: this.toIso(row.signal_timestamp),
      evidenceRefs: Array.isArray(row.evidence_refs) ? row.evidence_refs : [],
      idempotencyKey: row.idempotency_key,
      isDuplicate: Boolean(row.is_duplicate),
      duplicateOfMemberId: row.duplicate_of_member_id ?? null,
      matchReasons: Array.isArray(row.match_reasons) ? row.match_reasons : [],
      createdAt: this.toIso(row.created_at),
    };
  }

  private mapHistory(row: Record<string, any>): SignalCorrelationHistoryRecord {
    return {
      id: row.id,
      correlationId: row.correlation_id,
      actionType: row.action_type,
      previousClassification: row.previous_classification ?? null,
      newClassification: row.new_classification ?? null,
      previousConfidence:
        row.previous_confidence !== null && row.previous_confidence !== undefined
          ? Number(row.previous_confidence)
          : null,
      newConfidence:
        row.new_confidence !== null && row.new_confidence !== undefined
          ? Number(row.new_confidence)
          : null,
      actorUserId: row.actor_user_id ?? null,
      actorEmail: row.actor_email ?? null,
      reasonFr: row.reason_fr,
      snapshot: row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {},
      createdAt: this.toIso(row.created_at),
    };
  }

  private async resolvePolicyForSignal(
    client: Pick<PoolClient, 'query'>,
    tenantId: string,
    ruleId: string,
    componentDomain: CorrelationComponentDomain,
  ): Promise<CorrelationPolicyRecord> {
    // Priorité : politique spécifique au tenant, puis politique globale active
    const res = await client.query(
      `SELECT *
       FROM correlation_policies
       WHERE is_active = TRUE
         AND (tenant_id = $1::uuid OR tenant_id IS NULL)
         AND (component_domain = $2 OR $3 = ANY(eligible_rule_ids))
       ORDER BY (tenant_id IS NOT NULL) DESC, ($3 = ANY(eligible_rule_ids)) DESC, updated_at DESC
       LIMIT 1`,
      [tenantId, componentDomain, ruleId],
    );

    if (res.rows.length > 0) {
      return this.mapPolicy(res.rows[0]);
    }

    // Repli déterministe isolé par composant (jamais de fusion cross-composant par défaut)
    return {
      id: '',
      tenantId: null,
      policyCode: `CORR_ISOLATED_${componentDomain}`,
      nameFr: `Corrélation isolée ${componentDomain}`,
      componentDomain,
      eligibleRuleIds: [ruleId],
      timeWindowMinutes: 240,
      duplicateWindowMinutes: 30,
      requireSameAsset: true,
      requireSameComponent: true,
      minSignalsForCorroboration: 2,
      isActive: true,
    };
  }

  /**
   * Point d'entrée principal Gate 3 : corrèle un signal de façon persistante et idempotente.
   * Respecte strictement :
   *  - Idempotence par (tenant_id, idempotency_key)
   *  - Matching actif + composant + fenêtre temporelle configurable
   *  - Non-fusion de situations indépendantes sur le même véhicule
   *  - Détection de doublons
   *  - Distinction POTENTIAL_RELATIONSHIP / CORROBORATED_PATTERN vs VERIFIED_CAUSALITY
   */
  async correlateSignal(
    input: CorrelateSignalInput,
    client?: Pick<PoolClient, 'query'>,
  ): Promise<CorrelateSignalOutcome | null> {
    if (!UUID_REGEX.test(input.tenantId)) {
      throw new BadRequestException('tenantId UUID valide requis pour la corrélation.');
    }

    const ruleMeta = getRuleMetadata(input.ruleId);
    const ruleVersion = input.ruleVersion || ruleMeta.version;
    const assetUuid = this.normalizeUuid(input.assetId);
    const executionUuid = this.normalizeUuid(input.signalExecutionId);
    const componentDomain = this.resolveComponentDomain(ruleMeta.id, input.componentDomain);
    const signalTimestamp = input.signalTimestamp || new Date().toISOString();
    const idempotencyKey = this.buildIdempotencyKey({
      ...input,
      ruleId: ruleMeta.id,
      signalTimestamp,
    });
    const evidenceRefs = input.evidenceRefs || [];

    const execute = async (txClient: Pick<PoolClient, 'query'>): Promise<CorrelateSignalOutcome> => {
      // 1. Contrôle d'idempotence strict
      const existingMemberRes = await txClient.query(
        `SELECT m.*, c.correlation_code, c.policy_id, c.policy_code, c.relationship_classification,
                c.status, c.confidence_score, c.evidence_quality, c.signal_count, c.duplicate_count,
                c.window_start, c.window_end, c.reevaluation_count, c.last_reevaluated_at,
                c.verified_by_user_id, c.verified_by_email, c.verified_at,
                c.causality_justification, c.summary_fr, c.metadata,
                c.created_at AS c_created_at, c.updated_at AS c_updated_at
         FROM signal_correlation_members m
         JOIN signal_correlations c ON c.id = m.correlation_id
         WHERE m.tenant_id = $1::uuid AND m.idempotency_key = $2
         LIMIT 1`,
        [input.tenantId, idempotencyKey],
      );

      if (existingMemberRes.rows.length > 0) {
        const row = existingMemberRes.rows[0];
        return {
          correlation: this.mapCorrelation({
            id: row.correlation_id,
            correlation_code: row.correlation_code,
            tenant_id: row.tenant_id,
            policy_id: row.policy_id,
            policy_code: row.policy_code,
            asset_id: row.asset_id,
            component_domain: row.component_domain,
            relationship_classification: row.relationship_classification,
            status: row.status,
            confidence_score: row.confidence_score,
            evidence_quality: row.evidence_quality,
            signal_count: row.signal_count,
            duplicate_count: row.duplicate_count,
            window_start: row.window_start,
            window_end: row.window_end,
            reevaluation_count: row.reevaluation_count,
            last_reevaluated_at: row.last_reevaluated_at,
            verified_by_user_id: row.verified_by_user_id,
            verified_by_email: row.verified_by_email,
            verified_at: row.verified_at,
            causality_justification: row.causality_justification,
            summary_fr: row.summary_fr,
            metadata: row.metadata,
            created_at: row.c_created_at,
            updated_at: row.c_updated_at,
          }),
          memberId: row.id,
          action: 'IDEMPOTENT_REPLAY',
          isDuplicate: Boolean(row.is_duplicate),
          idempotentReplay: true,
          matchReasons: Array.isArray(row.match_reasons) ? row.match_reasons : [],
        };
      }

      // 2. Résolution de la politique de corrélation configurable
      const policy = await this.resolvePolicyForSignal(
        txClient,
        input.tenantId,
        ruleMeta.id,
        componentDomain,
      );
      const effectiveDomain = policy.requireSameComponent ? policy.componentDomain : componentDomain;

      // 3. Recherche d'une corrélation ouverte compatible (actif + composant + politique + fenêtre temporelle)
      // GARDE ANTI-FUSION : policy_code ET component_domain doivent correspondre.
      const candidateRes = await txClient.query(
        `SELECT *
         FROM signal_correlations
         WHERE tenant_id = $1::uuid
           AND status IN ('OPEN', 'UNDER_REVIEW')
           AND policy_code = $2
           AND ($3::boolean = FALSE OR component_domain = $4)
           AND ($5::boolean = FALSE OR (asset_id IS NOT NULL AND asset_id = $6::uuid))
           AND window_end >= ($7::timestamptz - ($8::integer * INTERVAL '1 minute'))
           AND window_start <= ($7::timestamptz + ($8::integer * INTERVAL '1 minute'))
         ORDER BY window_end DESC
         LIMIT 1`,
        [
          input.tenantId,
          policy.policyCode,
          policy.requireSameComponent,
          effectiveDomain,
          policy.requireSameAsset,
          assetUuid,
          signalTimestamp,
          policy.timeWindowMinutes,
        ],
      );

      const signalEvidenceQuality = this.assessEvidenceQuality(evidenceRefs);

      // 4A. Aucune corrélation compatible -> création d'une nouvelle corrélation POTENTIAL_RELATIONSHIP
      if (candidateRes.rows.length === 0) {
        const correlationCode = `CORR-${new Date(signalTimestamp)
          .toISOString()
          .slice(0, 10)
          .replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

        const initialScore = this.computeConfidenceAndClassification({
          distinctSignalCount: 1,
          distinctRuleCount: 1,
          evidenceQuality: signalEvidenceQuality,
          minSignalsForCorroboration: policy.minSignalsForCorroboration,
        });

        const summaryFr =
          input.explanationFr ||
          `Corrélation potentielle [${policy.policyCode}] ouverte sur ${effectiveDomain} (règle ${ruleMeta.id}@${ruleVersion}).`;

        const corrInsertRes = await txClient.query(
          `INSERT INTO signal_correlations (
             correlation_code, tenant_id, policy_id, policy_code, asset_id, component_domain,
             relationship_classification, status, confidence_score, evidence_quality,
             signal_count, duplicate_count, window_start, window_end, summary_fr, metadata
           ) VALUES (
             $1, $2::uuid, $3::uuid, $4, $5::uuid, $6,
             $7, 'OPEN', $8, $9,
             1, 0, $10::timestamptz, $10::timestamptz, $11, $12::jsonb
           )
           RETURNING *`,
          [
            correlationCode,
            input.tenantId,
            policy.id || null,
            policy.policyCode,
            assetUuid,
            effectiveDomain,
            initialScore.classification,
            initialScore.confidenceScore,
            signalEvidenceQuality,
            signalTimestamp,
            summaryFr,
            JSON.stringify({
              initialRuleId: ruleMeta.id,
              timeWindowMinutes: policy.timeWindowMinutes,
              duplicateWindowMinutes: policy.duplicateWindowMinutes,
            }),
          ],
        );

        const correlation = this.mapCorrelation(corrInsertRes.rows[0]);
        const matchReasons = ['INITIAL_SIGNAL', `POLICY:${policy.policyCode}`, `DOMAIN:${effectiveDomain}`];

        const memberRes = await txClient.query(
          `INSERT INTO signal_correlation_members (
             tenant_id, correlation_id, signal_execution_id, rule_id, rule_version,
             source_event_ref, asset_id, component_domain, signal_timestamp,
             evidence_refs, idempotency_key, is_duplicate, duplicate_of_member_id, match_reasons
           ) VALUES (
             $1::uuid, $2::uuid, $3::uuid, $4, $5,
             $6, $7::uuid, $8, $9::timestamptz,
             $10::jsonb, $11, FALSE, NULL, $12::jsonb
           )
           RETURNING id`,
          [
            input.tenantId,
            correlation.id,
            executionUuid,
            ruleMeta.id,
            ruleVersion,
            input.sourceEventRef ?? null,
            assetUuid,
            effectiveDomain,
            signalTimestamp,
            JSON.stringify(evidenceRefs),
            idempotencyKey,
            JSON.stringify(matchReasons),
          ],
        );

        await txClient.query(
          `INSERT INTO signal_correlation_history (
             tenant_id, correlation_id, action_type, previous_classification, new_classification,
             previous_confidence, new_confidence, reason_fr, snapshot
           ) VALUES ($1::uuid, $2::uuid, 'CREATED', NULL, $3, NULL, $4, $5, $6::jsonb)`,
          [
            input.tenantId,
            correlation.id,
            correlation.relationshipClassification,
            correlation.confidenceScore,
            `Création corrélation ${correlation.correlationCode} à partir de ${ruleMeta.id}@${ruleVersion}.`,
            JSON.stringify({ memberId: memberRes.rows[0].id, ruleId: ruleMeta.id }),
          ],
        );

        if (this.controlCasesService) {
          await this.controlCasesService
            .evaluateQualificationForCorrelation(
              input.tenantId,
              correlation,
              {
                sourceSignalIds: executionUuid ? [executionUuid] : [],
                evidenceRefs,
              },
              txClient,
            )
            .catch(() => null);
        }

        return {
          correlation,
          memberId: memberRes.rows[0].id,
          action: 'CREATED',
          isDuplicate: false,
          idempotentReplay: false,
          matchReasons,
        };
      }

      // 4B. Corrélation compatible trouvée -> vérifier détection de doublon
      const existingCorr = this.mapCorrelation(candidateRes.rows[0]);

      const dupRes = await txClient.query(
        `SELECT id, rule_id, source_event_ref, signal_timestamp
         FROM signal_correlation_members
         WHERE correlation_id = $1::uuid
           AND is_duplicate = FALSE
           AND (
             (source_event_ref IS NOT NULL AND source_event_ref = $2)
             OR (
               rule_id = $3
               AND ABS(EXTRACT(EPOCH FROM (signal_timestamp - $4::timestamptz))) <= ($5::integer * 60)
             )
           )
         ORDER BY signal_timestamp DESC
         LIMIT 1`,
        [
          existingCorr.id,
          input.sourceEventRef ?? null,
          ruleMeta.id,
          signalTimestamp,
          policy.duplicateWindowMinutes,
        ],
      );

      const isDuplicate = dupRes.rows.length > 0;
      const duplicateOfMemberId: string | null = isDuplicate ? dupRes.rows[0].id : null;
      const matchReasons = [
        ...(policy.requireSameAsset ? ['ASSET_MATCH'] : []),
        ...(policy.requireSameComponent ? [`COMPONENT_MATCH:${effectiveDomain}`] : []),
        `TEMPORAL_WINDOW:${policy.timeWindowMinutes}m`,
        `POLICY:${policy.policyCode}`,
        ...(isDuplicate ? [`DUPLICATE_WITHIN:${policy.duplicateWindowMinutes}m`] : []),
      ];

      const memberInsertRes = await txClient.query(
        `INSERT INTO signal_correlation_members (
           tenant_id, correlation_id, signal_execution_id, rule_id, rule_version,
           source_event_ref, asset_id, component_domain, signal_timestamp,
           evidence_refs, idempotency_key, is_duplicate, duplicate_of_member_id, match_reasons
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4, $5,
           $6, $7::uuid, $8, $9::timestamptz,
           $10::jsonb, $11, $12, $13::uuid, $14::jsonb
         )
         RETURNING id`,
        [
          input.tenantId,
          existingCorr.id,
          executionUuid,
          ruleMeta.id,
          ruleVersion,
          input.sourceEventRef ?? null,
          assetUuid,
          effectiveDomain,
          signalTimestamp,
          JSON.stringify(evidenceRefs),
          idempotencyKey,
          isDuplicate,
          duplicateOfMemberId,
          JSON.stringify(matchReasons),
        ],
      );

      const newMemberId: string = memberInsertRes.rows[0].id;

      // Recalcul agrégé à partir des membres persistés
      const aggRes = await txClient.query(
        `SELECT
           COUNT(*) FILTER (WHERE is_duplicate = FALSE) AS distinct_signals,
           COUNT(DISTINCT rule_id) FILTER (WHERE is_duplicate = FALSE) AS distinct_rules,
           COUNT(*) FILTER (WHERE is_duplicate = TRUE) AS dup_count,
           MIN(signal_timestamp) AS min_ts,
           MAX(signal_timestamp) AS max_ts
         FROM signal_correlation_members
         WHERE correlation_id = $1::uuid`,
        [existingCorr.id],
      );

      const distinctSignals = Number(aggRes.rows[0]?.distinct_signals || existingCorr.signalCount);
      const distinctRules = Number(aggRes.rows[0]?.distinct_rules || 1);
      const dupCount = Number(aggRes.rows[0]?.dup_count || existingCorr.duplicateCount);
      const minTs = aggRes.rows[0]?.min_ts || existingCorr.windowStart;
      const maxTs = aggRes.rows[0]?.max_ts || existingCorr.windowEnd;

      const qualityRank: Record<CorrelationEvidenceQuality, number> = {
        HIGH: 3,
        MEDIUM: 2,
        LOW: 1,
        UNKNOWN: 0,
      };
      const mergedQuality =
        qualityRank[signalEvidenceQuality] > qualityRank[existingCorr.evidenceQuality]
          ? signalEvidenceQuality
          : existingCorr.evidenceQuality;

      const recomputed = isDuplicate
        ? {
            confidenceScore: existingCorr.confidenceScore,
            classification: existingCorr.relationshipClassification,
          }
        : this.computeConfidenceAndClassification({
            distinctSignalCount: distinctSignals,
            distinctRuleCount: distinctRules,
            evidenceQuality: mergedQuality,
            minSignalsForCorroboration: policy.minSignalsForCorroboration,
            currentClassification: existingCorr.relationshipClassification,
          });

      const updatedCorrRes = await txClient.query(
        `UPDATE signal_correlations
         SET relationship_classification = $1,
             confidence_score = $2,
             evidence_quality = $3,
             signal_count = $4,
             duplicate_count = $5,
             window_start = $6::timestamptz,
             window_end = $7::timestamptz,
             updated_at = NOW()
         WHERE id = $8::uuid AND tenant_id = $9::uuid
         RETURNING *`,
        [
          recomputed.classification,
          recomputed.confidenceScore,
          mergedQuality,
          distinctSignals,
          dupCount,
          minTs,
          maxTs,
          existingCorr.id,
          input.tenantId,
        ],
      );

      const updatedCorr = this.mapCorrelation(updatedCorrRes.rows[0]);

      await txClient.query(
        `INSERT INTO signal_correlation_history (
           tenant_id, correlation_id, action_type, previous_classification, new_classification,
           previous_confidence, new_confidence, reason_fr, snapshot
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
        [
          input.tenantId,
          updatedCorr.id,
          isDuplicate ? 'DUPLICATE_DETECTED' : 'SIGNAL_ATTACHED',
          existingCorr.relationshipClassification,
          updatedCorr.relationshipClassification,
          existingCorr.confidenceScore,
          updatedCorr.confidenceScore,
          isDuplicate
            ? `Doublon détecté pour ${ruleMeta.id}@${ruleVersion} (fenêtre ${policy.duplicateWindowMinutes} min).`
            : `Signal ${ruleMeta.id}@${ruleVersion} rattaché (${distinctSignals} signaux distincts, ${distinctRules} règle(s)).`,
          JSON.stringify({
            memberId: newMemberId,
            duplicateOfMemberId,
            matchReasons,
          }),
        ],
      );

      if (!isDuplicate && this.controlCasesService) {
        await this.controlCasesService
          .evaluateQualificationForCorrelation(
            input.tenantId,
            updatedCorr,
            {
              sourceSignalIds: executionUuid ? [executionUuid] : [],
              evidenceRefs,
            },
            txClient,
          )
          .catch(() => null);
      }

      return {
        correlation: updatedCorr,
        memberId: newMemberId,
        action: isDuplicate ? 'DUPLICATE_DETECTED' : 'ATTACHED',
        isDuplicate,
        idempotentReplay: false,
        matchReasons,
      };
    };

    if (client) {
      await client.query('SAVEPOINT sp_signal_correlation');
      try {
        const res = await execute(client);
        await client.query('RELEASE SAVEPOINT sp_signal_correlation');
        return res;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_signal_correlation').catch(() => null);
        this.logger.warn(
          `[Gate3:Correlation] Échec corrélation ${ruleMeta.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        return null;
      }
    }

    if (!this.db) {
      throw new Error('DatabaseService est requis pour SignalCorrelationService.');
    }

    return runInTenantContext(this.db, input.tenantId, (txClient) => execute(txClient));
  }

  /**
   * Ré-évaluation justifiée d'une corrélation (ex: nouvelles preuves ou changement de politique).
   */
  async reevaluateCorrelation(
    tenantId: string,
    correlationId: string,
    reasonFr: string,
    actor?: CorrelationActor,
  ): Promise<SignalCorrelationRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour ré-évaluer une corrélation.');
    }
    if (!reasonFr || reasonFr.trim().length < 5) {
      throw new BadRequestException('Une justification explicite est requise pour ré-évaluer.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const corrRes = await client.query(
        `SELECT * FROM signal_correlations WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [correlationId, tenantId],
      );
      if (corrRes.rows.length === 0) {
        throw new NotFoundException(`Corrélation ${correlationId} introuvable.`);
      }
      const existing = this.mapCorrelation(corrRes.rows[0]);

      const membersRes = await client.query(
        `SELECT * FROM signal_correlation_members WHERE correlation_id = $1::uuid ORDER BY signal_timestamp ASC`,
        [correlationId],
      );
      const members = membersRes.rows.map((r) => this.mapMember(r));
      const nonDuplicates = members.filter((m) => !m.isDuplicate);
      const distinctRules = new Set(nonDuplicates.map((m) => m.ruleId)).size;
      const allEvidence = nonDuplicates.flatMap((m) => m.evidenceRefs);
      const quality = this.assessEvidenceQuality(allEvidence);

      const policy = await this.resolvePolicyForSignal(
        client,
        tenantId,
        nonDuplicates[0]?.ruleId || 'R1',
        existing.componentDomain,
      );

      const recomputed = this.computeConfidenceAndClassification({
        distinctSignalCount: nonDuplicates.length,
        distinctRuleCount: distinctRules,
        evidenceQuality: quality,
        minSignalsForCorroboration: policy.minSignalsForCorroboration,
        currentClassification: existing.relationshipClassification,
      });

      const updRes = await client.query(
        `UPDATE signal_correlations
         SET relationship_classification = $1,
             confidence_score = $2,
             evidence_quality = $3,
             signal_count = $4,
             duplicate_count = $5,
             reevaluation_count = reevaluation_count + 1,
             last_reevaluated_at = NOW(),
             updated_at = NOW()
         WHERE id = $6::uuid AND tenant_id = $7::uuid
         RETURNING *`,
        [
          recomputed.classification,
          recomputed.confidenceScore,
          quality,
          nonDuplicates.length,
          members.length - nonDuplicates.length,
          correlationId,
          tenantId,
        ],
      );

      const updated = this.mapCorrelation(updRes.rows[0]);

      await client.query(
        `INSERT INTO signal_correlation_history (
           tenant_id, correlation_id, action_type, previous_classification, new_classification,
           previous_confidence, new_confidence, actor_user_id, actor_email, reason_fr, snapshot
         ) VALUES ($1::uuid, $2::uuid, 'REEVALUATED', $3, $4, $5, $6, $7::uuid, $8, $9, $10::jsonb)`,
        [
          tenantId,
          correlationId,
          existing.relationshipClassification,
          updated.relationshipClassification,
          existing.confidenceScore,
          updated.confidenceScore,
          this.normalizeUuid(actor?.userId),
          actor?.email ?? null,
          reasonFr.trim(),
          JSON.stringify({
            distinctSignals: nonDuplicates.length,
            distinctRules,
            evidenceQuality: quality,
          }),
        ],
      );

      return updated;
    });
  }

  /**
   * Promotion explicite vers VERIFIED_CAUSALITY (validation humaine + preuves obligatoires).
   */
  async verifyCausality(
    tenantId: string,
    correlationId: string,
    actor: CorrelationActor,
    justification: string,
    supportingEvidenceIds: string[],
  ): Promise<SignalCorrelationRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour vérifier la causalité.');
    }
    if (!actor?.userId || !UUID_REGEX.test(actor.userId)) {
      throw new BadRequestException('Un identifiant utilisateur authentifié est requis.');
    }
    if (!justification || justification.trim().length < 10) {
      throw new BadRequestException(
        'Une justification technique détaillée (>= 10 caractères) est requise pour établir une causalité vérifiée.',
      );
    }
    if (!supportingEvidenceIds || supportingEvidenceIds.length === 0) {
      throw new BadRequestException(
        'Au moins une référence de preuve vérifiée est requise pour promouvoir une relation potentielle en VERIFIED_CAUSALITY.',
      );
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const corrRes = await client.query(
        `SELECT * FROM signal_correlations WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [correlationId, tenantId],
      );
      if (corrRes.rows.length === 0) {
        throw new NotFoundException(`Corrélation ${correlationId} introuvable.`);
      }
      const existing = this.mapCorrelation(corrRes.rows[0]);

      const updRes = await client.query(
        `UPDATE signal_correlations
         SET relationship_classification = 'VERIFIED_CAUSALITY',
             status = 'CONFIRMED',
             confidence_score = GREATEST(confidence_score, 0.9500),
             evidence_quality = 'HIGH',
             verified_by_user_id = $1::uuid,
             verified_by_email = $2,
             verified_at = NOW(),
             causality_justification = $3,
             metadata = metadata || $4::jsonb,
             updated_at = NOW()
         WHERE id = $5::uuid AND tenant_id = $6::uuid
         RETURNING *`,
        [
          actor.userId,
          actor.email ?? null,
          justification.trim(),
          JSON.stringify({ supportingEvidenceIds }),
          correlationId,
          tenantId,
        ],
      );

      const updated = this.mapCorrelation(updRes.rows[0]);

      await client.query(
        `INSERT INTO signal_correlation_history (
           tenant_id, correlation_id, action_type, previous_classification, new_classification,
           previous_confidence, new_confidence, actor_user_id, actor_email, reason_fr, snapshot
         ) VALUES ($1::uuid, $2::uuid, 'CAUSALITY_VERIFIED', $3, 'VERIFIED_CAUSALITY', $4, $5, $6::uuid, $7, $8, $9::jsonb)`,
        [
          tenantId,
          correlationId,
          existing.relationshipClassification,
          existing.confidenceScore,
          updated.confidenceScore,
          actor.userId,
          actor.email ?? null,
          justification.trim(),
          JSON.stringify({ supportingEvidenceIds }),
        ],
      );

      return updated;
    });
  }

  async listCorrelations(
    tenantId: string,
    filter: {
      assetId?: string;
      componentDomain?: CorrelationComponentDomain;
      status?: CorrelationStatus;
      classification?: RelationshipClassification;
      limit?: number;
    } = {},
  ): Promise<SignalCorrelationRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les corrélations.');
    }

    const conditions: string[] = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (filter.assetId && UUID_REGEX.test(filter.assetId)) {
      params.push(filter.assetId);
      conditions.push(`asset_id = $${params.length}::uuid`);
    }
    if (filter.componentDomain) {
      params.push(filter.componentDomain);
      conditions.push(`component_domain = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filter.classification) {
      params.push(filter.classification);
      conditions.push(`relationship_classification = $${params.length}`);
    }

    const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
    params.push(limit);

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT *
         FROM signal_correlations
         WHERE ${conditions.join(' AND ')}
         ORDER BY updated_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => this.mapCorrelation(r));
    });
  }

  async getCorrelationDetail(
    tenantId: string,
    correlationId: string,
  ): Promise<{
    correlation: SignalCorrelationRecord;
    members: SignalCorrelationMemberRecord[];
    history: SignalCorrelationHistoryRecord[];
  }> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour consulter une corrélation.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const corrRes = await client.query(
        `SELECT * FROM signal_correlations WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [correlationId, tenantId],
      );
      if (corrRes.rows.length === 0) {
        throw new NotFoundException(`Corrélation ${correlationId} introuvable.`);
      }

      const [membersRes, historyRes] = await Promise.all([
        client.query(
          `SELECT * FROM signal_correlation_members WHERE correlation_id = $1::uuid ORDER BY signal_timestamp ASC`,
          [correlationId],
        ),
        client.query(
          `SELECT * FROM signal_correlation_history WHERE correlation_id = $1::uuid ORDER BY created_at DESC`,
          [correlationId],
        ),
      ]);

      return {
        correlation: this.mapCorrelation(corrRes.rows[0]),
        members: membersRes.rows.map((r) => this.mapMember(r)),
        history: historyRes.rows.map((r) => this.mapHistory(r)),
      };
    });
  }

  async listPolicies(tenantId: string): Promise<CorrelationPolicyRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister les politiques de corrélation.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT *
         FROM correlation_policies
         WHERE tenant_id IS NULL OR tenant_id = $1::uuid
         ORDER BY (tenant_id IS NOT NULL) DESC, policy_code ASC`,
        [tenantId],
      );
      return res.rows.map((r) => this.mapPolicy(r));
    });
  }

  async upsertTenantPolicy(
    tenantId: string,
    dto: UpsertCorrelationPolicyInput,
  ): Promise<CorrelationPolicyRecord> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour configurer une politique de corrélation.');
    }
    if (!dto.policyCode?.trim() || !Array.isArray(dto.eligibleRuleIds) || dto.eligibleRuleIds.length === 0) {
      throw new BadRequestException('policyCode et au moins une règle éligible sont requis.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO correlation_policies (
           tenant_id, policy_code, name_fr, component_domain, eligible_rule_ids,
           time_window_minutes, duplicate_window_minutes, require_same_asset,
           require_same_component, min_signals_for_corroboration, is_active, updated_at
         ) VALUES ($1::uuid, $2, $3, $4, $5::text[], $6, $7, $8, $9, $10, $11, NOW())
         ON CONFLICT (tenant_id, policy_code) WHERE tenant_id IS NOT NULL
         DO UPDATE SET
           name_fr = EXCLUDED.name_fr,
           component_domain = EXCLUDED.component_domain,
           eligible_rule_ids = EXCLUDED.eligible_rule_ids,
           time_window_minutes = EXCLUDED.time_window_minutes,
           duplicate_window_minutes = EXCLUDED.duplicate_window_minutes,
           require_same_asset = EXCLUDED.require_same_asset,
           require_same_component = EXCLUDED.require_same_component,
           min_signals_for_corroboration = EXCLUDED.min_signals_for_corroboration,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()
         RETURNING *`,
        [
          tenantId,
          dto.policyCode.trim(),
          dto.nameFr.trim(),
          dto.componentDomain,
          dto.eligibleRuleIds,
          dto.timeWindowMinutes,
          dto.duplicateWindowMinutes,
          dto.requireSameAsset ?? true,
          dto.requireSameComponent ?? true,
          dto.minSignalsForCorroboration ?? 2,
          dto.isActive ?? true,
        ],
      );
      return this.mapPolicy(res.rows[0]);
    });
  }
}
