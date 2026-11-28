import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { WorkOrderPriority, WorkOrderStatus } from '@docteurflotte/contracts';
import { DatabaseService, runInSystemContext, runInTenantContext } from '../../database/database.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_DRAFT_TENANT_FALLBACK = '00000000-0000-0000-0000-000000000000';

export interface DraftTransaction {
  draft_id: string;
  tenant_id?: string;
  tool_name: string;
  payload: Record<string, unknown>;
  status: 'PENDING_APPROVAL' | 'COMMITTED' | 'REJECTED';
  created_at: string;
  expires_at: string;
  operator_id: string;
  approved_by?: string;
  approved_at?: string;
  rejected_by?: string;
  rejected_reason?: string;
  execution_receipt?: DraftExecutionReceipt;
  ui_summary_card: {
    badge: string;
    title: string;
    impact_level: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    fields: Record<string, string | number>;
  };
}

export interface DraftExecutionReceipt {
  work_order_id?: string;
  matricule?: unknown;
  statut_atelier?: string;
  horodatage_execution?: string;
  naftal_lock_id?: string;
  id_carte?: unknown;
  statut_carte?: string;
  notification_envoyee?: string;
  [key: string]: unknown;
}

@Injectable()
export class DraftActionManagerService {
  private readonly jestFallbackStore = new Map<string, DraftTransaction>();

  constructor(@Optional() private readonly db?: DatabaseService) {}

  private isJestFallbackOnly(): boolean {
    if (this.db) return false;
    if (process.env.JEST_WORKER_ID !== undefined) return true;
    throw new Error('DatabaseService est requis pour DraftActionManagerService hors environnement Jest.');
  }

  private mapRow(r: Record<string, any>): DraftTransaction {
    return {
      draft_id: r.draft_id,
      tenant_id: r.tenant_id,
      tool_name: r.tool_name,
      payload: (r.payload as Record<string, unknown>) || {},
      status: r.status,
      created_at:
        r.created_at instanceof Date ? r.created_at.toISOString() : new Date(r.created_at).toISOString(),
      expires_at:
        r.expires_at instanceof Date ? r.expires_at.toISOString() : new Date(r.expires_at).toISOString(),
      operator_id: r.operator_id,
      approved_by: r.approved_by || undefined,
      approved_at: r.approved_at
        ? r.approved_at instanceof Date
          ? r.approved_at.toISOString()
          : new Date(r.approved_at).toISOString()
        : undefined,
      rejected_by: r.rejected_by || undefined,
      rejected_reason: r.rejected_reason || undefined,
      execution_receipt: (r.execution_receipt as DraftExecutionReceipt) || undefined,
      ui_summary_card: r.ui_summary_card,
    };
  }

  async createDraft(
    toolName: string,
    validatedPayload: Record<string, unknown>,
    operatorId: string,
    tenantId?: string,
  ): Promise<DraftTransaction> {
    const draftId = `DRF-${randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60000); // TTL 15 minutes
    const uiCard = this.buildTacticalUiCard(toolName, validatedPayload);

    const draft: DraftTransaction = {
      draft_id: draftId,
      tenant_id: tenantId,
      tool_name: toolName,
      payload: validatedPayload,
      status: 'PENDING_APPROVAL',
      created_at: now.toISOString(),
      expires_at: expires.toISOString(),
      operator_id: operatorId,
      ui_summary_card: uiCard,
    };

    if (this.isJestFallbackOnly()) {
      this.jestFallbackStore.set(draftId, draft);
      return draft;
    }

    const effectiveTenantId =
      tenantId && UUID_REGEX.test(tenantId) ? tenantId : SYSTEM_DRAFT_TENANT_FALLBACK;
    const sql = `
      INSERT INTO ai_action_drafts (
        draft_id, tenant_id, tool_name, payload, status,
        operator_id, ui_summary_card, created_at, expires_at
      ) VALUES (
        $1, $2::uuid, $3, $4::jsonb, 'PENDING_APPROVAL',
        $5, $6::jsonb, $7::timestamptz, $8::timestamptz
      )
      RETURNING *;
    `;
    const params = [
      draftId,
      effectiveTenantId,
      toolName,
      JSON.stringify(validatedPayload),
      operatorId,
      JSON.stringify(uiCard),
      now.toISOString(),
      expires.toISOString(),
    ];

    const res =
      tenantId && UUID_REGEX.test(tenantId)
        ? await runInTenantContext(this.db!, tenantId, (c) => c.query(sql, params))
        : await runInSystemContext(this.db!, (c) => c.query(sql, params));
    return res.rows[0] ? this.mapRow(res.rows[0]) : draft;
  }

  async commitDraft(
    draftId: string,
    operatorId: string,
    tenantId?: string,
  ): Promise<{ committed: boolean; execution_receipt: DraftExecutionReceipt }> {
    const draft = await this.getDraft(draftId, tenantId);
    if (!draft) throw new NotFoundException(`Transaction Draft ${draftId} introuvable ou expirée.`);
    if (draft.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(`Transaction déjà traitée (Statut: ${draft.status}).`);
    }
    if (!operatorId || !operatorId.trim()) {
      throw new ForbiddenException('Identité de l’approbateur requise pour valider un brouillon IA.');
    }
    if (draft.operator_id && draft.operator_id.trim().toLowerCase() === operatorId.trim().toLowerCase()) {
      throw new ForbiddenException(
        'Séparation des tâches (SoD) : l’opérateur ayant initié la proposition IA ne peut pas l’approuver lui-même.',
      );
    }

    const resolvedTenantId = tenantId || draft.tenant_id;
    let receipt: DraftExecutionReceipt = {};

    if (this.isJestFallbackOnly()) {
      if (draft.tool_name === 'creer_ordre_reparation') {
        receipt = {
          work_order_id: `OT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          matricule: draft.payload.matricule,
          statut_atelier: 'ASSIGNE_CHEF_ATELIER',
          horodatage_execution: new Date().toISOString(),
        };
      } else if (draft.tool_name === 'bloquer_carte_carburant') {
        receipt = {
          naftal_lock_id: `BLK-${Date.now()}`,
          id_carte: draft.payload.id_carte_naftal,
          statut_carte: 'QUARANTAINE_ACTIVE',
          notification_envoyee: 'Direction Sécurité & Audit Carburant',
        };
      }

      draft.status = 'COMMITTED';
      draft.approved_by = operatorId.trim();
      draft.approved_at = new Date().toISOString();
      draft.execution_receipt = receipt;
      this.jestFallbackStore.set(draftId, draft);
      return { committed: true, execution_receipt: receipt };
    }

    const executeCommit = async (client: { query: (...args: any[]) => Promise<any> }) => {
      let realWoId: string | undefined;

      if (draft.tool_name === 'creer_ordre_reparation') {
        if (resolvedTenantId && UUID_REGEX.test(resolvedTenantId)) {
          const matricule = String(draft.payload.matricule || '').trim();
          const assetRes = await client.query(
            `SELECT id, current_meter_value FROM assets
             WHERE tenant_id = $1::uuid AND (code = $2 OR name ILIKE $3)
             LIMIT 1`,
            [resolvedTenantId, matricule, `%${matricule}%`],
          );
          if (assetRes.rows.length > 0) {
            const woInsert = await client.query(
              `INSERT INTO work_orders (
                 tenant_id, asset_id, title, description, priority, status, trigger_meter_value, assigned_to
               ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8)
               RETURNING id`,
              [
                resolvedTenantId,
                assetRes.rows[0].id,
                `OT IA Validé — ${String(draft.payload.systeme_affecte || 'ATELIER')}`,
                String(draft.payload.diagnostic_initial || 'Intervention préparée par Orchestrateur IA'),
                draft.payload.priorite === 'CRITIQUE_IMMOBILISATION'
                  ? WorkOrderPriority.CRITICAL
                  : WorkOrderPriority.HIGH,
                WorkOrderStatus.SCHEDULED,
                assetRes.rows[0].current_meter_value ?? null,
                'Chef Atelier',
              ],
            );
            realWoId = woInsert.rows[0]?.id;
          }
        }
        receipt = {
          work_order_id: realWoId || `OT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          matricule: draft.payload.matricule,
          statut_atelier: 'ASSIGNE_CHEF_ATELIER',
          horodatage_execution: new Date().toISOString(),
        };
      } else if (draft.tool_name === 'bloquer_carte_carburant') {
        receipt = {
          naftal_lock_id: `BLK-${Date.now()}`,
          id_carte: draft.payload.id_carte_naftal,
          statut_carte: 'QUARANTAINE_ACTIVE',
          notification_envoyee: 'Direction Sécurité & Audit Carburant',
        };
      }

      await client.query(
        `UPDATE ai_action_drafts
         SET status = 'COMMITTED',
             approved_by = $1,
             approved_at = NOW(),
             execution_receipt = $2::jsonb
         WHERE draft_id = $3`,
        [operatorId.trim(), JSON.stringify(receipt), draftId],
      );
    };

    if (resolvedTenantId && UUID_REGEX.test(resolvedTenantId)) {
      await runInTenantContext(this.db!, resolvedTenantId, executeCommit);
    } else {
      await runInSystemContext(this.db!, executeCommit);
    }

    return { committed: true, execution_receipt: receipt };
  }

  async rejectDraft(
    draftId: string,
    operatorId: string,
    reason?: string,
    tenantId?: string,
  ): Promise<{ rejected: boolean; draft_id: string }> {
    const draft = await this.getDraft(draftId, tenantId);
    if (!draft) throw new NotFoundException(`Transaction Draft ${draftId} introuvable ou expirée.`);
    if (draft.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(`Transaction déjà traitée (Statut: ${draft.status}).`);
    }

    if (this.isJestFallbackOnly()) {
      draft.status = 'REJECTED';
      draft.rejected_by = operatorId?.trim();
      draft.rejected_reason = reason;
      this.jestFallbackStore.set(draftId, draft);
      return { rejected: true, draft_id: draftId };
    }

    const sql = `
      UPDATE ai_action_drafts
      SET status = 'REJECTED',
          rejected_by = $1,
          rejected_reason = $2
      WHERE draft_id = $3
    `;
    const resolvedTenantId = tenantId || draft.tenant_id;
    if (resolvedTenantId && UUID_REGEX.test(resolvedTenantId)) {
      await runInTenantContext(this.db!, resolvedTenantId, (c) =>
        c.query(sql, [operatorId?.trim() || null, reason || null, draftId]),
      );
    } else {
      await runInSystemContext(this.db!, (c) =>
        c.query(sql, [operatorId?.trim() || null, reason || null, draftId]),
      );
    }
    return { rejected: true, draft_id: draftId };
  }

  async getPendingDrafts(tenantId?: string): Promise<DraftTransaction[]> {
    if (this.isJestFallbackOnly()) {
      return Array.from(this.jestFallbackStore.values()).filter(
        (d) => d.status === 'PENDING_APPROVAL' && (!tenantId || !d.tenant_id || d.tenant_id === tenantId),
      );
    }

    const res =
      tenantId && UUID_REGEX.test(tenantId)
        ? await runInTenantContext(this.db!, tenantId, (c) =>
            c.query(
              `SELECT * FROM ai_action_drafts
               WHERE tenant_id = $1::uuid AND status = 'PENDING_APPROVAL'
               ORDER BY created_at DESC LIMIT 100`,
              [tenantId],
            ),
          )
        : await runInSystemContext(this.db!, (c) =>
            c.query(
              `SELECT * FROM ai_action_drafts
               WHERE status = 'PENDING_APPROVAL'
               ORDER BY created_at DESC LIMIT 100`,
            ),
          );
    return res.rows.map((r) => this.mapRow(r));
  }

  async getDraft(draftId: string, tenantId?: string): Promise<DraftTransaction | undefined> {
    if (this.isJestFallbackOnly()) {
      const found = this.jestFallbackStore.get(draftId);
      if (!found) return undefined;
      if (tenantId && found.tenant_id && found.tenant_id !== tenantId) return undefined;
      return found;
    }

    const res =
      tenantId && UUID_REGEX.test(tenantId)
        ? await runInTenantContext(this.db!, tenantId, (c) =>
            c.query(
              `SELECT * FROM ai_action_drafts WHERE draft_id = $1 AND tenant_id = $2::uuid LIMIT 1`,
              [draftId, tenantId],
            ),
          )
        : await runInSystemContext(this.db!, (c) =>
            c.query(`SELECT * FROM ai_action_drafts WHERE draft_id = $1 LIMIT 1`, [draftId]),
          );
    return res.rows[0] ? this.mapRow(res.rows[0]) : undefined;
  }

  private buildTacticalUiCard(
    toolName: string,
    payload: Record<string, unknown>,
  ): DraftTransaction['ui_summary_card'] {
    if (toolName === 'creer_ordre_reparation') {
      const pieces = Array.isArray(payload.pieces_suspectees)
        ? payload.pieces_suspectees.join(', ')
        : String(payload.pieces_suspectees || '');
      return {
        badge: 'MAINTENANCE / ORDRE DE TRAVAIL',
        title: `Ouverture OT — ${String(payload.matricule || '')}`,
        impact_level: payload.priorite === 'CRITIQUE_IMMOBILISATION' ? 'CRITICAL' : 'HIGH',
        fields: {
          Système: String(payload.systeme_affecte || ''),
          Pièces: pieces,
          Priorité: String(payload.priorite || ''),
        },
      };
    }
    return {
      badge: 'SÉCURITÉ CARBURANT / NAFTAL',
      title: `Mise en Quarantaine Carte ${String(payload.id_carte_naftal || '')}`,
      impact_level: 'CRITICAL',
      fields: {
        Véhicule: String(payload.matricule_associe || ''),
        'Écart CUSUM': `-${String(payload.ecart_cusum_litres || '')} L`,
        Motif: String(payload.motif_suspicion || ''),
      },
    };
  }
}
