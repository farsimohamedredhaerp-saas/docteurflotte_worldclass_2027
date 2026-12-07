import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { sha256Hex, canonicalJson } from '@docteurflotte/decision-engine';
import { DatabaseService } from '../database/database.service';
import { DecisionRulesEngine } from './decision-rules.engine';
import { SignalRuleExecutionService } from './services/signal-rule-execution.service';
import { DecisionGovernanceService } from './services/decision-governance.service';
import {
  ApproveDecisionDto,
  BudgetVarianceReport,
  CategoryVariance,
  CreateBudgetDto,
  DataOrigin,
  DecisionExplanationDossier,
  DecisionRecommendation,
  DecisionStatus,
  DismissDecisionDto,
  UserRole,
  WorkOrderPriority,
  WorkOrderStatus,
  resolveCountryPack,
} from '@docteurflotte/contracts';

export interface DecisionActor {
  userId?: string;
  email?: string;
  role?: string;
}

export enum EvidenceLevel {
  P1_LEGAL_OFFICIAL = 'P1_LEGAL_OFFICIAL',           // Texte JORADP, Arrêté ENACTA, Barème DGI
  P2_DETERMINISTIC_PROOF = 'P2_DETERMINISTIC_PROOF', // Calcul mathématique reproductible signé SHA-256
  P3_FIELD_DOCUMENT = 'P3_FIELD_DOCUMENT',           // Photo DVIR horodatée, bon Naftal scanné
  P4_MANUAL_ENTRY = 'P4_MANUAL_ENTRY',               // Saisie manuelle non vérifiée
  P5_HEURISTIC_AI = 'P5_HEURISTIC_AI',               // Heuristique, score RUL, prédiction
}

export enum CoerciveActionType {
  SALARY_WITHHOLDING = 'SALARY_WITHHOLDING',                                     // Retenue financière sur bulletin
  VEHICLE_ADMINISTRATIVE_IMMOBILIZATION = 'VEHICLE_ADMINISTRATIVE_IMMOBILIZATION', // Retrait dispatch / mise à pied du véhicule
  DISCIPLINARY_SUMMONS = 'DISCIPLINARY_SUMMONS',                                 // Convocation formelle en commission de discipline
  LEGAL_FINE_TRANSFER = 'LEGAL_FINE_TRANSFER',                                   // Imputation légale d'amende au chauffeur
}

export enum OperationalFaultType {
  FALSE_CRITICAL_IMMOBILIZATION = 'FALSE_CRITICAL_IMMOBILIZATION',               // Arrêt infondé réfuté par contre-expertise atelier
  UNJUSTIFIED_FINANCIAL_RETENTION = 'UNJUSTIFIED_FINANCIAL_RETENTION',           // Retenue pécuniaire annulée après justificatif régulier
  UNFOUNDED_FRAUD_ACCUSATION = 'UNFOUNDED_FRAUD_ACCUSATION',                     // Alerte vol/siphonnage réfutée (capteur décalibré)
  PREVENTABLE_BREAKDOWN_MISSED = 'PREVENTABLE_BREAKDOWN_MISSED',                 // Panne sur organe ignoré ou alerte rejetée à tort
}

export class CoerciveActionForbiddenException extends BadRequestException {
  constructor(levels: EvidenceLevel[], reason?: string) {
    super(
      `[INVARIANT VIOLATION] Action coercitive interdite. Preuves fournies: [${levels.join(', ')}]. ${reason || 'Une action coercitive (sanction, immobilisation, retenue) exige impérativement une preuve P1 (légale) ou la combinaison simultanée P2 (calcul physique déterministe signé) + P3 (constat matériel terrain).'}`
    );
  }
}

interface DecisionDatabaseRow {
  id: string;
  tenant_id: string;
  asset_id: string;
  asset_name?: string;
  asset_code?: string;
  asset_category?: string;
  rule_id: string;
  rule_version: string;
  urgency: DecisionRecommendation['urgency'];
  title: string;
  description: string;
  estimated_action_cost: number | string;
  cost_inaction_risk: number | string;
  net_expected_savings: number | string;
  confidence_score: number | string;
  explanation_dossier?: DecisionExplanationDossier;
  status: string;
  resolved_work_order_id?: string;
  data_origin?: string;
  requested_by_user_id?: string | null;
  requested_by_email?: string | null;
  approved_by_user_id?: string | null;
  approved_by_email?: string | null;
  approved_at?: string | null;
  executed_by_user_id?: string | null;
  executed_by_email?: string | null;
  executed_at?: string | null;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class DecisionsService {
  private readonly logger = new Logger(DecisionsService.name);

  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly ruleExecutionService?: SignalRuleExecutionService,
    @Optional() private readonly governanceService?: DecisionGovernanceService,
  ) {}

  async evaluateTenantDecisions(tenantId: string, actor?: DecisionActor): Promise<DecisionRecommendation[]> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const settingsRes = await client.query(
        `SELECT economic_rates, currency FROM tenant_settings WHERE tenant_id = $1`,
        [tenantId],
      );
      const economicRates = settingsRes.rows[0]?.economic_rates || {};

      const assetsRes = await client.query(
        `SELECT * FROM assets WHERE tenant_id = $1`,
        [tenantId],
      );

      for (const assetRow of assetsRes.rows) {
        const asset = {
          id: assetRow.id,
          tenantId: assetRow.tenant_id,
          name: assetRow.name,
          code: assetRow.code,
          category: assetRow.category,
          status: assetRow.status,
          primaryMeterType: assetRow.primary_meter_type,
          currentMeterValue: Number(assetRow.current_meter_value),
          maintenanceIntervalValue: assetRow.maintenance_interval_value
            ? Number(assetRow.maintenance_interval_value)
            : undefined,
          nextMaintenanceMeterValue: assetRow.next_maintenance_meter_value
            ? Number(assetRow.next_maintenance_meter_value)
            : undefined,
          dataOrigin: assetRow.data_origin || DataOrigin.USER_ENTRY,
          createdAt: assetRow.created_at,
          updatedAt: assetRow.updated_at,
        };

        const recommendation = DecisionRulesEngine.evaluateAsset(asset, economicRates);

        if (recommendation) {
          const existingRes = await client.query(
            `SELECT id FROM decision_recommendations
             WHERE tenant_id = $1 AND asset_id = $2 AND rule_id = $3 AND status = $4`,
            [tenantId, asset.id, recommendation.ruleId, DecisionStatus.PENDING],
          );

          if (existingRes.rows.length === 0) {
            const insertRes =
              actor?.userId || actor?.email
                ? await client.query(
                    `INSERT INTO decision_recommendations (
                       tenant_id, asset_id, rule_id, rule_version, urgency,
                       title, description, estimated_action_cost, cost_inaction_risk,
                       net_expected_savings, confidence_score, explanation_dossier, status, data_origin,
                       requested_by_user_id, requested_by_email
                     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
                     RETURNING id`,
                    [
                      tenantId,
                      asset.id,
                      recommendation.ruleId,
                      recommendation.ruleVersion,
                      recommendation.urgency,
                      recommendation.title,
                      recommendation.description,
                      recommendation.estimatedActionCost,
                      recommendation.costInactionRisk,
                      recommendation.netExpectedSavings,
                      recommendation.confidenceScore,
                      JSON.stringify(recommendation.explanationDossier),
                      DecisionStatus.PENDING,
                      assetRow.data_origin || 'ESTIMATED',
                      actor.userId || null,
                      actor.email || null,
                    ],
                  )
                : await client.query(
                    `INSERT INTO decision_recommendations (
                       tenant_id, asset_id, rule_id, rule_version, urgency,
                       title, description, estimated_action_cost, cost_inaction_risk,
                       net_expected_savings, confidence_score, explanation_dossier, status, data_origin
                     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                     RETURNING id`,
                    [
                      tenantId,
                      asset.id,
                      recommendation.ruleId,
                      recommendation.ruleVersion,
                      recommendation.urgency,
                      recommendation.title,
                      recommendation.description,
                      recommendation.estimatedActionCost,
                      recommendation.costInactionRisk,
                      recommendation.netExpectedSavings,
                      recommendation.confidenceScore,
                      JSON.stringify(recommendation.explanationDossier),
                      DecisionStatus.PENDING,
                      assetRow.data_origin || 'ESTIMATED',
                    ],
                  );

            const emittedSignalId: string | null = insertRes?.rows?.[0]?.id ?? null;

            if (this.ruleExecutionService) {
              await this.ruleExecutionService.recordExecution(
                {
                  tenantId,
                  ruleId: recommendation.ruleId,
                  assetId: asset.id,
                  sourceEventRef: `ASSET-EVAL-${asset.id}`,
                  evidenceRefs: [
                    {
                      evidenceId: asset.id,
                      evidenceType: 'ASSET_METER_STATE',
                      level: recommendation.minimumEvidenceLevel || 'P4',
                    },
                  ],
                  inputMetrics: recommendation.explanationDossier.inputMetrics,
                  evaluationResult: 'SIGNAL_EMITTED',
                  signalId: emittedSignalId,
                  explanationFr: recommendation.description,
                  configSnapshot: {
                    economicRates,
                    ruleVersion: recommendation.ruleVersion,
                  },
                },
                client,
              );
            }

            this.logger.log(
              `[Décisionnel] Arbitrage ${recommendation.ruleId}@${recommendation.ruleVersion} émis pour l'actif ${asset.code}`,
            );
          }
        } else if (this.ruleExecutionService && asset.nextMaintenanceMeterValue) {
          await this.ruleExecutionService.recordExecution(
            {
              tenantId,
              ruleId: 'RULE-DEC-001',
              assetId: asset.id,
              sourceEventRef: `ASSET-EVAL-${asset.id}`,
              inputMetrics: {
                currentMeterValue: asset.currentMeterValue,
                nextMaintenanceMeterValue: asset.nextMaintenanceMeterValue,
              },
              evaluationResult: 'NO_SIGNAL',
              explanationFr: `Actif ${asset.code} sous le seuil d'échéance maintenance.`,
              configSnapshot: { economicRates },
            },
            client,
          );
        }
      }

      const listRes = await client.query(
        `SELECT d.*, a.name as asset_name, a.code as asset_code, a.category as asset_category
         FROM decision_recommendations d
         JOIN assets a ON a.id = d.asset_id
         WHERE d.tenant_id = $1 AND d.status = $2
         ORDER BY d.created_at DESC`,
        [tenantId, DecisionStatus.PENDING],
      );
      return listRes.rows.map((r) => this.mapDecision(r));
    });
  }

  async listDecisions(
    tenantId: string,
    status?: DecisionStatus,
  ): Promise<DecisionRecommendation[]> {
    return this.db.withTenantContext(tenantId, async (client) => {
      let query = `
        SELECT d.*, a.name as asset_name, a.code as asset_code, a.category as asset_category
        FROM decision_recommendations d
        JOIN assets a ON a.id = d.asset_id
        WHERE d.tenant_id = $1
      `;
      const params: (string | DecisionStatus)[] = [tenantId];

      if (status) {
        query += ` AND d.status = $2`;
        params.push(status);
      }

      query += ` ORDER BY d.created_at DESC`;

      const res = await client.query(query, params);
      return res.rows.map((r) => this.mapDecision(r));
    });
  }

  async approveDecision(
    tenantId: string,
    decisionId: string,
    dto: ApproveDecisionDto = {},
    actor?: DecisionActor,
  ): Promise<{ decision: DecisionRecommendation; workOrderId: string }> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const decRes = await client.query(
        `SELECT d.*, a.name as asset_name, a.code as asset_code, a.current_meter_value
         FROM decision_recommendations d
         JOIN assets a ON a.id = d.asset_id
         WHERE d.id = $1 AND d.tenant_id = $2`,
        [decisionId, tenantId],
      );

      if (decRes.rows.length === 0) {
        throw new NotFoundException(`Décision ${decisionId} introuvable.`);
      }

      const dec = decRes.rows[0];
      if (dec.status !== DecisionStatus.PENDING) {
        throw new BadRequestException(
          `Cette décision a déjà été traitée (Statut : ${dec.status}).`,
        );
      }

      const dossier = (dec.explanation_dossier || {}) as Record<string, unknown>;
      const ruleIdUpper = String(dec.rule_id || '').toUpperCase();
      const coerciveAction =
        (dossier.coerciveActionType as CoerciveActionType | undefined) ||
        (/IMMOBILIZ/.test(ruleIdUpper)
          ? CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION
          : /SALARY|RETENTION/.test(ruleIdUpper)
            ? CoerciveActionType.SALARY_WITHHOLDING
            : /FINE_TRANSFER/.test(ruleIdUpper)
              ? CoerciveActionType.LEGAL_FINE_TRANSFER
              : /SANCTION|DISCIPLINARY/.test(ruleIdUpper)
                ? CoerciveActionType.DISCIPLINARY_SUMMONS
                : undefined);

      if (coerciveAction) {
        const evidenceLevels = Array.isArray(dossier.evidenceLevels)
          ? (dossier.evidenceLevels as EvidenceLevel[])
          : [];
        this.assertCoerciveActionPermitted(coerciveAction, evidenceLevels, `Décision ${decisionId}`);
      }

      if (actor && (actor.userId || actor.email)) {
        const sameRequesterById =
          Boolean(actor.userId && dec.requested_by_user_id && actor.userId === dec.requested_by_user_id);
        const sameRequesterByEmail =
          Boolean(
            actor.email &&
            dec.requested_by_email &&
            actor.email.trim().toLowerCase() === String(dec.requested_by_email).trim().toLowerCase(),
          );
        const isRequesterSameAsApprover = sameRequesterById || sameRequesterByEmail;
        if (isRequesterSameAsApprover && coerciveAction) {
          if (this.governanceService) {
            await this.governanceService.recordApprovalHistory(
              {
                tenantId,
                decisionId,
                actionType: 'SOD_BLOCKED',
                actor,
                justification: `Auto-approbation interdite sur opération restreinte (${coerciveAction}).`,
                policyContext: { ruleId: dec.rule_id, coerciveAction },
                outcome: 'REJECTED_SOD',
              },
              client,
            );
          }
          throw new ForbiddenException(
            `Séparation des tâches (SoD) : auto-approbation strictement interdite sur l'opération restreinte ${coerciveAction}.`,
          );
        }
        if (isRequesterSameAsApprover && actor.role !== UserRole.TENANT_ADMIN && actor.role !== UserRole.PLATFORM_ADMIN) {
          if (this.governanceService) {
            await this.governanceService.recordApprovalHistory(
              {
                tenantId,
                decisionId,
                actionType: 'SOD_BLOCKED',
                actor,
                justification: 'Demandeur identique à l approbateur.',
                policyContext: { ruleId: dec.rule_id },
                outcome: 'REJECTED_SOD',
              },
              client,
            );
          }
          throw new ForbiddenException(
            'Séparation des tâches (SoD) : le demandeur ne peut pas approuver sa propre recommandation décisionnelle.',
          );
        }
        if (isRequesterSameAsApprover && (actor.role === UserRole.TENANT_ADMIN || actor.role === UserRole.PLATFORM_ADMIN)) {
          // Dans un tenant multi-administrateurs/gestionnaires, interdire l'auto-approbation d'une demande critique
          try {
            await client.query('SAVEPOINT sp_other_approvers');
            const otherApproversRes = await client.query<{ count: string }>(
              `SELECT COUNT(*)::text AS count FROM users
               WHERE tenant_id = $1 AND is_active = TRUE
                 AND role IN ('TENANT_ADMIN', 'FLEET_MANAGER', 'MAINTENANCE_SUPERVISOR')
                 AND ($2::uuid IS NULL OR id <> $2::uuid)`,
              [tenantId, actor.userId || null],
            );
            await client.query('RELEASE SAVEPOINT sp_other_approvers');
            const otherCount = Number(otherApproversRes.rows[0]?.count || 0);
            if (otherCount > 0 && (dec.urgency === 'danger' || Number(dec.estimated_action_cost) > 0)) {
              throw new ForbiddenException(
                'Séparation des tâches (SoD) : un autre approbateur habilité existe dans l’organisation ; l’auto-approbation est bloquée.',
              );
            }
          } catch (err) {
            if (err instanceof ForbiddenException) throw err;
            await client.query('ROLLBACK TO SAVEPOINT sp_other_approvers').catch(() => null);
          }
        }
      }

      const targetBudget = dto.customBudget || Number(dec.estimated_action_cost);
      const woRes = await client.query(
        `INSERT INTO work_orders (
           tenant_id, asset_id, title, description, priority, status,
           trigger_meter_value, total_cost, assigned_to
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          tenantId,
          dec.asset_id,
          `OT Arbitré : ${dec.title}`,
          `Généré suite à l'arbitrage décisionnel ${dec.id} (${dec.rule_id}).\n` +
            `Économie nette projetée : ${dec.net_expected_savings} DA.\n` +
            (dto.notes ? `Notes : ${dto.notes}` : ''),
          dec.urgency === 'danger' ? WorkOrderPriority.CRITICAL : WorkOrderPriority.HIGH,
          WorkOrderStatus.SCHEDULED,
          dec.current_meter_value,
          targetBudget,
          dto.assignedTo || 'Atelier Central',
        ],
      );

      const workOrderId = woRes.rows[0].id;

      const updatedDecRes =
        actor && (actor.userId || actor.email)
          ? await client.query(
              `UPDATE decision_recommendations
               SET status = $1,
                   resolved_work_order_id = $2,
                   approved_by_user_id = $3,
                   approved_by_email = $4,
                   approved_at = NOW(),
                   updated_at = NOW()
               WHERE id = $5 AND tenant_id = $6
               RETURNING *`,
              [
                DecisionStatus.APPROVED,
                workOrderId,
                actor.userId || null,
                actor.email || null,
                decisionId,
                tenantId,
              ],
            )
          : await client.query(
              `UPDATE decision_recommendations
               SET status = $1, resolved_work_order_id = $2, updated_at = NOW()
               WHERE id = $3 AND tenant_id = $4
               RETURNING *`,
              [DecisionStatus.APPROVED, workOrderId, decisionId, tenantId],
            );

      if (this.governanceService) {
        await this.governanceService.recordApprovalHistory(
          {
            tenantId,
            decisionId,
            decisionVersion: Number(dec.decision_version || 1),
            actionType: 'APPROVED',
            actor,
            justification: dto.notes || `Approbation arbitrage ${dec.rule_id} -> OT ${workOrderId}`,
            evidenceRefs: Array.isArray(dossier.evidenceLevels)
              ? (dossier.evidenceLevels as string[]).map((lvl) => ({ level: lvl }))
              : [],
            policyContext: {
              ruleId: dec.rule_id,
              ruleVersion: dec.rule_version,
              coerciveAction: coerciveAction ?? null,
              workOrderId,
            },
            outcome: DecisionStatus.APPROVED,
          },
          client,
        );
      }

      // Enregistrement de l'événement dans le Data Plane Ledger (business_event)
      try {
        await client.query('SAVEPOINT sp_business_event');
        const payload = {
          decisionId,
          workOrderId,
          assetId: dec.asset_id,
          ruleId: dec.rule_id,
          title: dec.title,
          estimatedActionCost: Number(dec.estimated_action_cost),
          costInactionRisk: Number(dec.cost_inaction_risk),
          netExpectedSavings: Number(dec.net_expected_savings),
          requestedBy: dec.requested_by_email || null,
          approvedBy: actor?.email || null,
        };
        const sourceEventHash = sha256Hex(canonicalJson(payload));
        await client.query(
          `INSERT INTO business_event (
             id, tenant_id, event_id, event_type, source_event_hash,
             occurred_at, local_date, payload, status
           ) VALUES (
             $1::uuid, $2::uuid, $3, $4, $5,
             NOW(), CURRENT_DATE, $6::jsonb, 'PROCESSED'
           ) ON CONFLICT (tenant_id, event_id) DO NOTHING`,
          [
            crypto.randomUUID(),
            tenantId,
            `EVT-DEC-${decisionId}`,
            'MAINTENANCE_DECISION_APPROVED',
            sourceEventHash,
            JSON.stringify(payload),
          ],
        );
        await client.query('RELEASE SAVEPOINT sp_business_event');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_business_event').catch(() => null);
        // Enregistrement tolérant si schéma business_event en cours d'initialisation
      }

      return {
        decision: this.mapDecision({
          ...updatedDecRes.rows[0],
          asset_name: dec.asset_name,
          asset_code: dec.asset_code,
          asset_category: dec.asset_category,
        }),
        workOrderId,
      };
    });
  }

  /**
   * Enregistre l'exécution vérifiée d'une décision approuvée (Gate 5).
   * - Exige au moins une preuve d'exécution (`executionEvidenceRefs`).
   * - Impose la SoD Approver ≠ Executor pour les décisions restreintes/coercitives.
   * - Incrémente `decision_version` et trace `EXECUTED` dans `decision_approval_history`.
   */
  async recordDecisionExecution(
    tenantId: string,
    decisionId: string,
    dto: {
      justification?: string;
      executionEvidenceRefs: Record<string, unknown>[];
    },
    actor: DecisionActor,
  ): Promise<DecisionRecommendation> {
    if (!dto?.executionEvidenceRefs || dto.executionEvidenceRefs.length === 0) {
      throw new BadRequestException(
        'Aucune décision ne peut être marquée exécutée sans preuve d’exécution (executionEvidenceRefs).',
      );
    }

    return this.db.withTenantContext(tenantId, async (client) => {
      const decRes = await client.query(
        `SELECT d.*, a.name as asset_name, a.code as asset_code, a.category as asset_category
         FROM decision_recommendations d
         JOIN assets a ON a.id = d.asset_id
         WHERE d.id = $1 AND d.tenant_id = $2`,
        [decisionId, tenantId],
      );
      if (decRes.rows.length === 0) {
        throw new NotFoundException(`Décision ${decisionId} introuvable.`);
      }

      const dec = decRes.rows[0];
      if (dec.status !== DecisionStatus.APPROVED) {
        throw new BadRequestException(
          `Seule une décision APPROVED peut être marquée EXECUTED (statut actuel : ${dec.status}).`,
        );
      }

      const dossier = (dec.explanation_dossier || {}) as Record<string, unknown>;
      const isRestricted = Boolean(
        dossier.coerciveActionType ||
        /IMMOBILIZ|SALARY|RETENTION|FINE_TRANSFER|SANCTION|DISCIPLINARY/i.test(String(dec.rule_id || '')),
      );
      const sameApproverAsExecutor =
        Boolean(actor.userId && dec.approved_by_user_id && actor.userId === dec.approved_by_user_id) ||
        Boolean(
          actor.email &&
          dec.approved_by_email &&
          actor.email.trim().toLowerCase() === String(dec.approved_by_email).trim().toLowerCase(),
        );

      if (isRestricted && sameApproverAsExecutor) {
        if (this.governanceService) {
          await this.governanceService.recordApprovalHistory(
            {
              tenantId,
              decisionId,
              decisionVersion: Number(dec.decision_version || 1),
              actionType: 'SOD_BLOCKED',
              actor,
              justification: 'Séparation Approver ≠ Executor violée sur décision restreinte.',
              policyContext: { ruleId: dec.rule_id },
              outcome: 'REJECTED_SOD',
            },
            client,
          );
        }
        throw new ForbiddenException(
          'Séparation des tâches (SoD) : l’approbateur ne peut pas exécuter lui-même une décision restreinte.',
        );
      }

      const nextVersion = Number(dec.decision_version || 1) + 1;
      const updRes = await client.query(
        `UPDATE decision_recommendations
         SET status = $1,
             executed_by_user_id = $2,
             executed_by_email = $3,
             executed_at = NOW(),
             decision_version = $4,
             decision_outcome = 'EXECUTED',
             justification = COALESCE($5, justification),
             evidence_refs = $6::jsonb,
             updated_at = NOW()
         WHERE id = $7 AND tenant_id = $8
         RETURNING *`,
        [
          'EXECUTED',
          actor.userId || null,
          actor.email || null,
          nextVersion,
          dto.justification?.trim() || null,
          JSON.stringify(dto.executionEvidenceRefs),
          decisionId,
          tenantId,
        ],
      );

      if (this.governanceService) {
        await this.governanceService.recordApprovalHistory(
          {
            tenantId,
            decisionId,
            decisionVersion: nextVersion,
            actionType: 'EXECUTED',
            actor,
            justification: dto.justification?.trim() || 'Exécution vérifiée avec preuve.',
            evidenceRefs: dto.executionEvidenceRefs,
            policyContext: { ruleId: dec.rule_id, isRestricted },
            outcome: 'EXECUTED',
          },
          client,
        );
      }

      return this.mapDecision({
        ...updRes.rows[0],
        asset_name: dec.asset_name,
        asset_code: dec.asset_code,
        asset_category: dec.asset_category,
      });
    });
  }

  async dismissDecision(
    tenantId: string,
    decisionId: string,
    dto: DismissDecisionDto,
    actor?: DecisionActor,
  ): Promise<DecisionRecommendation> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const decRes = await client.query(
        `SELECT d.*, a.name as asset_name, a.code as asset_code, a.category as asset_category
         FROM decision_recommendations d
         JOIN assets a ON a.id = d.asset_id
         WHERE d.id = $1 AND d.tenant_id = $2`,
        [decisionId, tenantId],
      );

      if (decRes.rows.length === 0) {
        throw new NotFoundException(`Décision ${decisionId} introuvable.`);
      }

      const dec = decRes.rows[0];
      const updatedDossier = {
        ...dec.explanation_dossier,
        dismissalReason: dto.reason,
        dismissedBy: actor?.email || undefined,
        dismissedAt: new Date().toISOString(),
      };

      const res =
        actor && (actor.userId || actor.email)
          ? await client.query(
              `UPDATE decision_recommendations
               SET status = $1,
                   explanation_dossier = $2,
                   approved_by_user_id = $3,
                   approved_by_email = $4,
                   approved_at = NOW(),
                   updated_at = NOW()
               WHERE id = $5 AND tenant_id = $6
               RETURNING *`,
              [
                DecisionStatus.DISMISSED,
                JSON.stringify(updatedDossier),
                actor.userId || null,
                actor.email || null,
                decisionId,
                tenantId,
              ],
            )
          : await client.query(
              `UPDATE decision_recommendations
               SET status = $1, explanation_dossier = $2, updated_at = NOW()
               WHERE id = $3 AND tenant_id = $4
               RETURNING *`,
              [DecisionStatus.DISMISSED, JSON.stringify(updatedDossier), decisionId, tenantId],
            );

      return this.mapDecision({
        ...res.rows[0],
        asset_name: dec.asset_name,
        asset_code: dec.asset_code,
        asset_category: dec.asset_category,
      });
    });
  }

  async setBudget(tenantId: string, dto: CreateBudgetDto): Promise<void> {
    await this.db.withTenantContext(tenantId, async (client) => {
      await client.query(
        `INSERT INTO maintenance_budgets (tenant_id, period_year, period_month, budget_amount, allocated_category)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          tenantId,
          dto.periodYear,
          dto.periodMonth || null,
          dto.budgetAmount,
          dto.allocatedCategory || 'GLOBAL',
        ],
      );
    });
  }

  async getBudgetVarianceReport(
    tenantId: string,
    year: number,
  ): Promise<BudgetVarianceReport> {
    return this.db.withTenantContext(tenantId, async (client) => {
      const settingsRes = await client.query(
        `SELECT currency FROM tenant_settings WHERE tenant_id = $1`,
        [tenantId],
      );
      const currency = settingsRes.rows[0]?.currency || 'DZD';
      const countryPack = resolveCountryPack(undefined, currency);

      const budgetRes = await client.query(
        `SELECT COALESCE(SUM(budget_amount), 0) as total_budget, allocated_category
         FROM maintenance_budgets
         WHERE tenant_id = $1 AND period_year = $2
         GROUP BY allocated_category`,
        [tenantId, year],
      );

      let totalBudget = 0;
      const budgetByCategory: Record<string, number> = {};
      for (const r of budgetRes.rows) {
        const val = Number(r.total_budget);
        totalBudget += val;
        budgetByCategory[r.allocated_category] = val;
      }

      if (totalBudget === 0) {
        totalBudget = countryPack.defaultAnnualMaintenanceBudget;
      }

      const actualRes = await client.query(
        `SELECT COALESCE(SUM(w.total_cost), 0) as total_actual, a.category
         FROM work_orders w
         JOIN assets a ON a.id = w.asset_id
         WHERE w.tenant_id = $1 AND EXTRACT(YEAR FROM w.created_at) = $2
         GROUP BY a.category`,
        [tenantId, year],
      );

      let totalActual = 0;
      const actualByCategory: Record<string, number> = {};
      for (const r of actualRes.rows) {
        const val = Number(r.total_actual);
        totalActual += val;
        actualByCategory[r.category] = val;
      }

      const varianceAmount = totalActual - totalBudget;
      const variancePercentage =
        totalBudget > 0 ? Math.round((varianceAmount / totalBudget) * 1000) / 10 : 0;
      const isOverBudget = varianceAmount > 0;

      const allCategories = Array.from(
        new Set([...Object.keys(budgetByCategory), ...Object.keys(actualByCategory)]),
      );
      const categories: CategoryVariance[] = allCategories.map((cat) => {
        const b = budgetByCategory[cat] || totalBudget / (allCategories.length || 1);
        const a = actualByCategory[cat] || 0;
        const diff = a - b;
        return {
          category: cat,
          budget: Math.round(b),
          actual: Math.round(a),
          variance: Math.round(diff),
          variancePercentage: b > 0 ? Math.round((diff / b) * 1000) / 10 : 0,
        };
      });

      return {
        periodYear: year,
        totalBudget,
        totalActual,
        varianceAmount,
        variancePercentage,
        isOverBudget,
        currency,
        categories,
      };
    });
  }

  private mapDecision(row: DecisionDatabaseRow): DecisionRecommendation {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      assetId: row.asset_id,
      assetName: row.asset_name || 'Véhicule Flotte',
      assetCode: row.asset_code || 'VEH-01',
      assetCategory: row.asset_category || 'HEAVY_TRUCK',
      ruleId: row.rule_id,
      ruleVersion: row.rule_version,
      urgency: row.urgency,
      title: row.title,
      description: row.description,
      estimatedActionCost: Number(row.estimated_action_cost),
      costInactionRisk: Number(row.cost_inaction_risk),
      netExpectedSavings: Number(row.net_expected_savings),
      confidenceScore: Number(row.confidence_score),
      explanationDossier: row.explanation_dossier || {
        inputMetrics: {},
        economicHypotheses: {},
        potentialFailureModes: [],
        mitigationAction: '',
      },
      status: row.status as DecisionStatus,
      resolvedWorkOrderId: row.resolved_work_order_id,
      dataOrigin: row.data_origin || 'PRODUCTION',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * RÈGLE D'OR INVIOLABLE AGENTS.md :
   * Une action coercitive (sanction, retenue, immobilisation) exige :
   * 1. Soit au moins une preuve P1 (texte de loi officiel JORADP, arrêté ENACTA, règle fiscale DGI).
   * 2. Soit au moins une preuve P2 (calcul physique déterministe signé SHA-256) COMBINÉE avec une preuve P3 (constat matériel terrain / photo / bon scanné).
   * Tout faisceau ne contenant que P4 (déclaratif), P5 (heuristique/IA) ou P2 seul sans P3 est rejeté catégoriquement.
   */
  assertCoerciveActionPermitted(
    actionType: CoerciveActionType,
    evidenceLevels: EvidenceLevel[],
    context?: string,
  ): void {
    if (!evidenceLevels || evidenceLevels.length === 0) {
      throw new CoerciveActionForbiddenException([], `Aucune preuve fournie pour ${actionType}. ${context || ''}`);
    }

    const hasP1 = evidenceLevels.includes(EvidenceLevel.P1_LEGAL_OFFICIAL);
    const hasP2 = evidenceLevels.includes(EvidenceLevel.P2_DETERMINISTIC_PROOF);
    const hasP3 = evidenceLevels.includes(EvidenceLevel.P3_FIELD_DOCUMENT);

    if (hasP1) {
      return; // Autorisé par autorité légale
    }

    if (hasP2 && hasP3) {
      return; // Autorisé par calcul déterministe scellé + corroboration matérielle terrain
    }

    // Dans tous les autres cas (P4 seul, P5 seul, P4+P5, ou P2 seul sans constat P3) : FORBIDDEN
    throw new CoerciveActionForbiddenException(
      evidenceLevels,
      `Action ${actionType} bloquée : faisceau insuffisant. ${context || ''}`,
    );
  }

  /**
   * Calcule le TDOE (Taux de Décisions Opposables Exécutées sans Faute Opérationnelle)
   * Formule anti-gaming officielle :
   * TDOE = (décisions_actionnées / décisions_émises_par_règles_actives) * (1 - fautes_opérationnelles / décisions_actionnées)
   */
  calculateTdoe(
    emittedByActiveRulesCount: number,
    actionedCount: number,
    operationalFaultCount: number,
  ): {
    tdoeRatio: number;
    actionRate: number;
    faultRate: number;
    emittedCount: number;
    actionedCount: number;
    operationalFaultCount: number;
    isTargetAchieved: boolean;
    isCriticalBreach: boolean;
  } {
    if (emittedByActiveRulesCount <= 0) {
      return {
        tdoeRatio: 0,
        actionRate: 0,
        faultRate: 0,
        emittedCount: 0,
        actionedCount: 0,
        operationalFaultCount: 0,
        isTargetAchieved: false,
        isCriticalBreach: false,
      };
    }

    const actionRate = Math.min(1.0, Math.max(0.0, actionedCount / emittedByActiveRulesCount));
    const faultRate = actionedCount > 0
      ? Math.min(1.0, Math.max(0.0, operationalFaultCount / actionedCount))
      : 0;

    const tdoeRatio = Math.round(actionRate * (1.0 - faultRate) * 1000) / 1000;
    const isTargetAchieved = tdoeRatio >= 0.75; // Cible pilote 1 : >= 75%
    const isCriticalBreach = tdoeRatio < 0.50 && emittedByActiveRulesCount >= 10; // Alerte rouge critique si < 50%

    return {
      tdoeRatio,
      actionRate: Math.round(actionRate * 1000) / 1000,
      faultRate: Math.round(faultRate * 1000) / 1000,
      emittedCount: emittedByActiveRulesCount,
      actionedCount,
      operationalFaultCount,
      isTargetAchieved,
      isCriticalBreach,
    };
  }

  /**
   * Expose le score TDOE temps réel depuis la vue persistée `tdoe_by_tenant` (Gate 2).
   */
  async getLiveTdoeSummary(tenantId: string) {
    const snapshot = this.ruleExecutionService
      ? await this.ruleExecutionService.getPersistedTdoeSnapshot(tenantId)
      : {
          tenantId,
          emittedCount: 0,
          actionedCount: 0,
          faultCount: 0,
          computedAt: new Date().toISOString(),
        };

    const score = this.calculateTdoe(
      snapshot.emittedCount,
      snapshot.actionedCount,
      snapshot.faultCount,
    );

    return {
      ...score,
      tenantId,
      computedAt: snapshot.computedAt,
    };
  }

  /**
   * Liste les fautes opérationnelles enregistrées dans `operational_fault_ledger` (sous RLS).
   */
  async listOperationalFaults(tenantId: string, limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM operational_fault_ledger
         WHERE tenant_id = $1::uuid
         ORDER BY reported_at DESC
         LIMIT $2`,
        [tenantId, safeLimit],
      );
      return res.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        faultType: r.fault_type as OperationalFaultType,
        relatedDecisionId: r.related_decision_id ?? null,
        relatedWorkOrderId: r.related_work_order_id ?? null,
        assetId: r.asset_id ?? null,
        descriptionFr: r.description_fr,
        reportedByUserId: r.reported_by_user_id ?? null,
        reportedAt: r.reported_at instanceof Date ? r.reported_at.toISOString() : String(r.reported_at),
        resolvedAt: r.resolved_at ? (r.resolved_at instanceof Date ? r.resolved_at.toISOString() : String(r.resolved_at)) : null,
        isContested: Boolean(r.is_contested),
      }));
    });
  }

  /**
   * Enregistre une faute opérationnelle validée (impacte le calcul TDOE).
   */
  async recordOperationalFault(
    tenantId: string,
    dto: {
      faultType: OperationalFaultType;
      relatedDecisionId?: string | null;
      relatedWorkOrderId?: string | null;
      assetId?: string | null;
      descriptionFr: string;
    },
    actor?: DecisionActor,
  ) {
    if (!dto.descriptionFr || dto.descriptionFr.trim().length < 5) {
      throw new BadRequestException('Une description détaillée de la faute opérationnelle est requise.');
    }
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const normalizeUuid = (v?: string | null) => (v && uuidRegex.test(v) ? v : null);

    return this.db.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO operational_fault_ledger (
           tenant_id, fault_type, related_decision_id, related_work_order_id,
           asset_id, description_fr, reported_by_user_id
         ) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6, $7::uuid)
         RETURNING *`,
        [
          tenantId,
          dto.faultType,
          normalizeUuid(dto.relatedDecisionId),
          normalizeUuid(dto.relatedWorkOrderId),
          normalizeUuid(dto.assetId),
          dto.descriptionFr.trim(),
          normalizeUuid(actor?.userId),
        ],
      );
      const r = res.rows[0];
      return {
        id: r.id,
        tenantId: r.tenant_id,
        faultType: r.fault_type as OperationalFaultType,
        relatedDecisionId: r.related_decision_id ?? null,
        relatedWorkOrderId: r.related_work_order_id ?? null,
        assetId: r.asset_id ?? null,
        descriptionFr: r.description_fr,
        reportedByUserId: r.reported_by_user_id ?? null,
        reportedAt: r.reported_at instanceof Date ? r.reported_at.toISOString() : String(r.reported_at),
        resolvedAt: null,
        isContested: Boolean(r.is_contested),
      };
    });
  }
}
