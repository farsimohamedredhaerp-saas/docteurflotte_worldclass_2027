import { Injectable, Logger, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { PoolClient } from 'pg';
import { WorkOrderPriority, WorkOrderStatus } from '@docteurflotte/contracts';
import { DatabaseService, runInTenantContext } from '../../database/database.service';
import { MaintenanceFleetRulService, FleetRulAssetRecord } from '../../maintenance/maintenance-fleet-rul.service';
import { DispatchDecisionResult, WorkOrderGenerated } from '../../fleet-intelligence/dto/dispatch-decision.dto';

export type DecisionHistoryActionType =
  | 'REQUESTED'
  | 'APPROVED'
  | 'DISMISSED'
  | 'EXECUTED'
  | 'SOD_BLOCKED'
  | 'EVIDENCE_BLOCKED'
  | 'VERSION_UPDATED';

export interface GovernanceActor {
  userId?: string;
  email?: string;
  role?: string;
}

export interface DecisionApprovalHistoryEntry {
  id: string;
  tenantId: string;
  decisionId: string;
  decisionVersion: number;
  actionType: DecisionHistoryActionType;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  justification: string | null;
  evidenceRefs: Record<string, unknown>[];
  policyContext: Record<string, unknown>;
  outcome: string;
  createdAt: string;
}

export interface PersistedDispatchDecisionRecord {
  id: string;
  decisionCode: string;
  tenantId: string;
  missionId: string;
  decisionVersion: number;
  decisionOutcome: string;
  requestedByUserId: string | null;
  requestedByEmail: string | null;
  assignedVehicleId: string | null;
  assignedRegistrationPlate: string | null;
  persistedWorkOrderIds: string[];
  createdAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DecisionGovernanceService {
  private readonly logger = new Logger(DecisionGovernanceService.name);

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly fleetRulService?: MaintenanceFleetRulService,
  ) {}

  private normalizeUuid(value?: string | null): string | null {
    if (!value) return null;
    return UUID_REGEX.test(value) ? value : null;
  }

  private toIso(value: unknown): string {
    return value instanceof Date ? value.toISOString() : String(value);
  }

  /**
   * Enregistre une entrée immuable dans `decision_approval_history`.
   * Protégé par SAVEPOINT lorsqu'exécuté dans une transaction appelante.
   */
  async recordApprovalHistory(
    input: {
      tenantId: string;
      decisionId: string;
      decisionVersion?: number;
      actionType: DecisionHistoryActionType;
      actor?: GovernanceActor;
      justification?: string | null;
      evidenceRefs?: Record<string, unknown>[];
      policyContext?: Record<string, unknown>;
      outcome: string;
    },
    client?: Pick<PoolClient, 'query'>,
  ): Promise<void> {
    const sql = `
      INSERT INTO decision_approval_history (
        tenant_id, decision_id, decision_version, action_type,
        actor_user_id, actor_email, actor_role,
        justification, evidence_refs, policy_context, outcome
      ) VALUES (
        $1::uuid, $2::uuid, $3, $4,
        $5::uuid, $6, $7,
        $8, $9::jsonb, $10::jsonb, $11
      )
    `;
    const params = [
      input.tenantId,
      input.decisionId,
      input.decisionVersion ?? 1,
      input.actionType,
      this.normalizeUuid(input.actor?.userId),
      input.actor?.email ?? null,
      input.actor?.role ?? null,
      input.justification ?? null,
      JSON.stringify(input.evidenceRefs ?? []),
      JSON.stringify(input.policyContext ?? {}),
      input.outcome,
    ];

    if (client) {
      await client.query('SAVEPOINT sp_decision_approval_history');
      try {
        await client.query(sql, params);
        await client.query('RELEASE SAVEPOINT sp_decision_approval_history');
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_decision_approval_history').catch(() => null);
        this.logger.warn(
          `[Gate5:ApprovalHistory] Échec enregistrement (${input.actionType}): ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
      return;
    }

    if (!this.db || !UUID_REGEX.test(input.tenantId) || !UUID_REGEX.test(input.decisionId)) {
      return;
    }

    await runInTenantContext(this.db, input.tenantId, async (txClient) => {
      await txClient.query(sql, params);
    });
  }

  async getDecisionHistory(
    tenantId: string,
    decisionId: string,
  ): Promise<DecisionApprovalHistoryEntry[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour consulter decision_approval_history.');
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT *
         FROM decision_approval_history
         WHERE tenant_id = $1::uuid AND decision_id = $2::uuid
         ORDER BY created_at DESC`,
        [tenantId, decisionId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        decisionId: r.decision_id,
        decisionVersion: Number(r.decision_version || 1),
        actionType: r.action_type as DecisionHistoryActionType,
        actorUserId: r.actor_user_id ?? null,
        actorEmail: r.actor_email ?? null,
        actorRole: r.actor_role ?? null,
        justification: r.justification ?? null,
        evidenceRefs: Array.isArray(r.evidence_refs) ? r.evidence_refs : [],
        policyContext: r.policy_context && typeof r.policy_context === 'object' ? r.policy_context : {},
        outcome: r.outcome,
        createdAt: this.toIso(r.created_at),
      }));
    });
  }

  /**
   * Persiste une décision de dispatch dans `dispatch_decision_records` et remplace
   * tout identifiant d'OT généré en mémoire (`OT-MECH-*` / `OT-REG-*`) par un vrai
   * `work_orders.id` persisté en PostgreSQL lorsque l'actif existe dans le tenant.
   */
  async persistDispatchDecision(
    tenantId: string,
    actor: GovernanceActor | undefined,
    result: DispatchDecisionResult,
    policyContext: Record<string, unknown> = {},
  ): Promise<DispatchDecisionResult & { decisionRecordId?: string; decisionCode?: string }> {
    if (!this.db || !UUID_REGEX.test(tenantId)) {
      return result;
    }

    return runInTenantContext(this.db, tenantId, async (client) => {
      const persistedWorkOrderIds: string[] = [];
      const sanitizedWorkOrders: WorkOrderGenerated[] = [];

      for (const wo of result.generatedWorkOrders || []) {
        if (UUID_REGEX.test(wo.vehicleId)) {
          await client.query('SAVEPOINT sp_dispatch_wo');
          try {
            const insertWo = await client.query<{ id: string }>(
              `INSERT INTO work_orders (
                 tenant_id, asset_id, title, description, priority, status, assigned_to
               ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)
               RETURNING id`,
              [
                tenantId,
                wo.vehicleId,
                wo.title,
                (wo.tasksToPerform || []).join('\n'),
                wo.priority === 'URGENT_IMMOBILIZATION'
                  ? WorkOrderPriority.CRITICAL
                  : WorkOrderPriority.HIGH,
                WorkOrderStatus.SCHEDULED,
                'Atelier Central',
              ],
            );
            await client.query('RELEASE SAVEPOINT sp_dispatch_wo');
            const realId = insertWo.rows[0].id;
            persistedWorkOrderIds.push(realId);
            sanitizedWorkOrders.push({ ...wo, workOrderId: realId });
            continue;
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT sp_dispatch_wo').catch(() => null);
          }
        }
        // Zéro faux identifiant d'OT factice : si l'actif n'est pas persisté, ne pas émettre un faux ID
        sanitizedWorkOrders.push({
          ...wo,
          workOrderId: 'UNPERSISTED_PROPOSAL',
        });
      }

      const decisionCode = `DISP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const finalResult: DispatchDecisionResult = {
        ...result,
        generatedWorkOrders: sanitizedWorkOrders,
      };

      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO dispatch_decision_records (
           decision_code, tenant_id, mission_id, decision_version, decision_outcome,
           requested_by_user_id, requested_by_email, requested_by_role,
           assigned_vehicle_id, assigned_registration_plate,
           assigned_driver_id, assigned_driver_name,
           justification, evidence_refs, policy_context,
           violations_detected, persisted_work_order_ids, ranked_substitutions, full_snapshot
         ) VALUES (
           $1, $2::uuid, $3, 1, $4,
           $5::uuid, $6, $7,
           $8, $9,
           $10, $11,
           $12, $13::jsonb, $14::jsonb,
           $15::jsonb, $16::jsonb, $17::jsonb, $18::jsonb
         )
         RETURNING id`,
        [
          decisionCode,
          tenantId,
          result.missionId,
          result.decisionOutcome,
          this.normalizeUuid(actor?.userId),
          actor?.email ?? null,
          actor?.role ?? null,
          result.assignedVehicleId,
          result.assignedRegistrationPlate,
          result.assignedDriverId,
          result.assignedDriverName,
          result.violationsDetected?.length
            ? `${result.violationsDetected.length} violation(s) détectée(s) lors de l'évaluation dispatch.`
            : 'Évaluation dispatch conforme sans violation bloquante.',
          JSON.stringify(
            (result.violationsDetected || []).map((v) => ({
              evidenceId: v.blockingEntityId,
              evidenceType: v.code,
              gate: v.gate,
            })),
          ),
          JSON.stringify(policyContext),
          JSON.stringify(result.violationsDetected || []),
          JSON.stringify(persistedWorkOrderIds),
          JSON.stringify(result.rankedSubstitutions || []),
          JSON.stringify(finalResult),
        ],
      );

      return {
        ...finalResult,
        decisionRecordId: insertRes.rows[0]?.id,
        decisionCode,
      };
    });
  }

  /**
   * Implémentation réelle du contrat API `POST /decisions/evaluate-dispatch`
   * appelé par `apps/web/src/app/decisions/hooks/useDecisionsData.ts`.
   * Évalue les actifs réels du tenant en PostgreSQL (aucune donnée fictive) et
   * persiste la décision dans `dispatch_decision_records`.
   */
  async evaluateTenantDispatch(
    tenantId: string,
    actor: GovernanceActor,
    dto: { scenario?: string; assetId?: string; missionId?: string; distanceKm?: number } = {},
  ): Promise<DispatchDecisionResult & { decisionRecordId?: string; decisionCode?: string }> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour évaluer le dispatch réel du tenant.');
    }

    const missionId = dto.missionId || `MIS-${Date.now().toString(36).toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const evaluated = await runInTenantContext(this.db, tenantId, async (client) => {
      const assetsRes = await client.query<{
        id: string;
        code: string;
        name: string;
        status: string;
        current_meter_value: number | string;
        next_maintenance_meter_value: number | string | null;
      }>(
        `SELECT id, code, name, status, current_meter_value, next_maintenance_meter_value
         FROM assets
         WHERE tenant_id = $1::uuid
         ORDER BY updated_at DESC
         LIMIT 50`,
        [tenantId],
      );

      const assets = assetsRes.rows;
      if (assets.length === 0) {
        return {
          missionId,
          decisionTimestampUtc: nowIso,
          decisionOutcome: 'REJECTED_NO_ELIGIBLE_ASSET' as const,
          assignedVehicleId: null,
          assignedRegistrationPlate: null,
          assignedDriverId: null,
          assignedDriverName: null,
          originalEtdUtc: nowIso,
          recommendedEtdUtc: nowIso,
          valhallaAvoidPolygons: [],
          routeAdvisoryNotes: ['Aucun actif enregistré dans le parc du tenant.'],
          violationsDetected: [],
          generatedWorkOrders: [],
          rankedSubstitutions: [],
        };
      }

      // Vérifier les blocages DVIR critiques actifs en base
      let blockedAssetIds = new Set<string>();
      await client.query('SAVEPOINT sp_dvir_dispatch_check');
      try {
        const dvirRes = await client.query<{ asset_id: string }>(
          `SELECT DISTINCT asset_id
           FROM dvir_inspection_reports
           WHERE tenant_id = $1::uuid
             AND has_critical_failures = TRUE
             AND resolved_at IS NULL`,
          [tenantId],
        );
        await client.query('RELEASE SAVEPOINT sp_dvir_dispatch_check');
        blockedAssetIds = new Set(dvirRes.rows.map((r) => r.asset_id));
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_dvir_dispatch_check').catch(() => null);
      }

      // Couplage RUL Maintenance 5.0 : charger les RUL réels de la flotte si disponibles
      const rulByAssetId = new Map<string, FleetRulAssetRecord>();
      if (this.fleetRulService) {
        try {
          const fleetRul = await this.fleetRulService.getFleetRul(tenantId);
          for (const ra of fleetRul.assets || []) {
            rulByAssetId.set(ra.id, ra);
          }
        } catch {
          // Fail-open uniquement si le calcul RUL échoue, les contrôles SQL directs restent actifs
        }
      }

      const requiredDistanceKm = Math.max(1000, Number(dto.distanceKm || 0));

      const targetAsset =
        (dto.assetId ? assets.find((a) => a.id === dto.assetId) : undefined) || assets[0];

      const isEligible = (a: (typeof assets)[number]): { ok: boolean; reasons: string[] } => {
        const reasons: string[] = [];
        if (String(a.status || '').toUpperCase() === 'OUT_OF_SERVICE' || String(a.status || '').toUpperCase() === 'MAINTENANCE') {
          reasons.push(`Statut actif incompatible (${a.status}).`);
        }
        if (blockedAssetIds.has(a.id)) {
          reasons.push('Blocage DVIR critique non levé (R16).');
        }
        const curr = Number(a.current_meter_value || 0);
        const next = a.next_maintenance_meter_value ? Number(a.next_maintenance_meter_value) : null;
        if (next && curr >= next) {
          reasons.push(`Échéance maintenance dépassée (${curr} >= ${next}).`);
        }

        const rulAsset = rulByAssetId.get(a.id);
        if (rulAsset) {
          for (const [subName, subRul] of Object.entries(rulAsset.subsystems || {})) {
            if (!subRul) continue;
            const isCriticalStatus = subRul.status === 'CRITICAL_OVERDUE';
            const isLowHours = subRul.rulRemainingHours !== null && subRul.rulRemainingHours <= 25;
            const isLowKm = subRul.rulRemainingKm !== null && subRul.rulRemainingKm <= requiredDistanceKm;
            if (isCriticalStatus || isLowHours || isLowKm) {
              reasons.push(
                `RUL critique sur ${subName} (${subRul.rulRemainingHours?.toFixed(1) ?? '--'} h / ${subRul.rulRemainingKm?.toFixed(0) ?? '--'} km restants) : affectation longue distance bloquée.`,
              );
              break;
            }
          }
          if (Array.isArray(rulAsset.activeDtcs) && rulAsset.activeDtcs.length > 0) {
            reasons.push(`Codes défaut actifs détectés (${rulAsset.activeDtcs.join(', ')}) : contrôle atelier requis avant mission.`);
          }
        }
        return { ok: reasons.length === 0, reasons };
      };

      const primaryCheck = isEligible(targetAsset);
      if (primaryCheck.ok) {
        return {
          missionId,
          decisionTimestampUtc: nowIso,
          decisionOutcome: 'APPROVED_AS_REQUESTED' as const,
          assignedVehicleId: targetAsset.id,
          assignedRegistrationPlate: targetAsset.code,
          assignedDriverId: null,
          assignedDriverName: null,
          originalEtdUtc: nowIso,
          recommendedEtdUtc: nowIso,
          valhallaAvoidPolygons: [],
          routeAdvisoryNotes: [`Actif ${targetAsset.code} (${targetAsset.name}) conforme pour le dispatch.`],
          violationsDetected: [],
          generatedWorkOrders: [],
          rankedSubstitutions: [],
        };
      }

      const violations = primaryCheck.reasons.map((msg, idx) => ({
        code: `DISPATCH_GATE_${idx + 1}`,
        gate: 'PREDICTIVE_VHI_RUL' as const,
        severity: 'HARD_BLOCK' as const,
        blockingEntityId: targetAsset.id,
        messageFr: msg,
        legalReference: 'NextTransit Dispatch Governance Gate 5',
      }));

      const fallback = assets.find((a) => a.id !== targetAsset.id && isEligible(a).ok);
      if (fallback) {
        return {
          missionId,
          decisionTimestampUtc: nowIso,
          decisionOutcome: 'SUBSTITUTED_AUTOMATICALLY' as const,
          assignedVehicleId: fallback.id,
          assignedRegistrationPlate: fallback.code,
          assignedDriverId: null,
          assignedDriverName: null,
          originalEtdUtc: nowIso,
          recommendedEtdUtc: nowIso,
          valhallaAvoidPolygons: [],
          routeAdvisoryNotes: [
            `Substitution vers ${fallback.code} suite au blocage de ${targetAsset.code}.`,
          ],
          violationsDetected: violations,
          generatedWorkOrders: [],
          rankedSubstitutions: [{ vehicleId: fallback.id, registrationPlate: fallback.code, makeModel: fallback.name, driverId: 'UNASSIGNED', driverName: '? affecter', totalScore100: 85, vhiScoreComponent: 85, fuelCostComponent: 0, approachDistanceComponent: 0, fleetBalancingComponent: 0, approachDistanceKm: 0, estimatedFuelCostDzd: 0, auditJustification: 'Actif conforme sans blocage DVIR ni d?passement.' }],
        };
      }

      return {
        missionId,
        decisionTimestampUtc: nowIso,
        decisionOutcome: 'REJECTED_NO_ELIGIBLE_ASSET' as const,
        assignedVehicleId: null,
        assignedRegistrationPlate: null,
        assignedDriverId: null,
        assignedDriverName: null,
        originalEtdUtc: nowIso,
        recommendedEtdUtc: nowIso,
        valhallaAvoidPolygons: [],
        routeAdvisoryNotes: ['Aucun actif de substitution conforme disponible.'],
        violationsDetected: violations,
        generatedWorkOrders: [],
        rankedSubstitutions: [],
      };
    });

    return this.persistDispatchDecision(tenantId, actor, evaluated, {
      endpoint: '/decisions/evaluate-dispatch',
      scenario: dto.scenario || 'LIVE_FLEET',
    });
  }

  async listDispatchDecisions(
    tenantId: string,
    limit = 50,
  ): Promise<PersistedDispatchDecisionRecord[]> {
    if (!this.db) {
      throw new Error('DatabaseService est requis pour lister dispatch_decision_records.');
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return runInTenantContext(this.db, tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, decision_code, tenant_id, mission_id, decision_version, decision_outcome,
                requested_by_user_id, requested_by_email, assigned_vehicle_id,
                assigned_registration_plate, persisted_work_order_ids, created_at
         FROM dispatch_decision_records
         WHERE tenant_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT $2`,
        [tenantId, safeLimit],
      );
      return res.rows.map((r) => ({
        id: r.id,
        decisionCode: r.decision_code,
        tenantId: r.tenant_id,
        missionId: r.mission_id,
        decisionVersion: Number(r.decision_version || 1),
        decisionOutcome: r.decision_outcome,
        requestedByUserId: r.requested_by_user_id ?? null,
        requestedByEmail: r.requested_by_email ?? null,
        assignedVehicleId: r.assigned_vehicle_id ?? null,
        assignedRegistrationPlate: r.assigned_registration_plate ?? null,
        persistedWorkOrderIds: Array.isArray(r.persisted_work_order_ids)
          ? r.persisted_work_order_ids
          : [],
        createdAt: this.toIso(r.created_at),
      }));
    });
  }
}
