import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import {
  DVIRChecklistItem,
  DVIRInspectionReport,
  DVIRItemStatus,
  DVIRResolveBlockResult,
  DVIRSubmissionDto,
  DVIRSyncBatchDto,
  DVIRSyncBatchResult,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@docteurflotte/contracts';
import { DatabaseService, runInTenantContext } from '../../database/database.service';
import { OperationalEvidenceService } from '../../evidence/operational-evidence.service';
import { EvidenceLevel } from '../../decisions/decisions.service';
import { getRuleMetadata } from '../../decisions/rule-manifest';
import { SignalRuleExecutionService } from '../../decisions/services/signal-rule-execution.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DvirService {
  private readonly logger = new Logger(DvirService.name);
  private readonly maxReportsPerTenant = 250;
  // Uniquement pour repli isolé dans les tests unitaires Jest sans DatabaseService injecté
  private readonly jestFallbackStore: DVIRInspectionReport[] = [];

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly evidenceService?: OperationalEvidenceService,
    @Optional() private readonly ruleExecutionService?: SignalRuleExecutionService,
  ) {}

  private isJestFallbackOnly(): boolean {
    if (this.db) return false;
    if (process.env.JEST_WORKER_ID !== undefined) return true;
    throw new Error('DatabaseService est requis pour DvirService hors environnement Jest.');
  }

  private mapRow(row: Record<string, any>): DVIRInspectionReport {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      assetId: row.asset_id,
      assetCode: row.asset_code || `DZ-${String(row.asset_id).slice(-4).toUpperCase()}`,
      assetName: row.asset_name || `Véhicule ${row.asset_id}`,
      driverId: row.driver_id,
      driverName: row.driver_name,
      inspectionType: row.inspection_type,
      isCompliant: Boolean(row.is_compliant),
      hasCriticalFailures: Boolean(row.has_critical_failures),
      odometerKm: row.odometer_km != null ? Number(row.odometer_km) : undefined,
      items: Array.isArray(row.items) ? row.items : [],
      signatureDataUrl: row.signature_data_url || undefined,
      generatedWorkOrderId: row.generated_work_order_id || undefined,
      submittedAt:
        row.submitted_at instanceof Date
          ? row.submitted_at.toISOString()
          : new Date(row.submitted_at).toISOString(),
      resolvedAt: row.resolved_at
        ? row.resolved_at instanceof Date
          ? row.resolved_at.toISOString()
          : new Date(row.resolved_at).toISOString()
        : undefined,
      resolvedByWorkOrderId: row.resolved_by_work_order_id || undefined,
      resolutionNotes: row.resolution_notes || undefined,
    };
  }

  async submitReport(
    dto: DVIRSubmissionDto,
    tenantId: string,
  ): Promise<DVIRInspectionReport> {
    if (!tenantId || !tenantId.trim()) {
      throw new BadRequestException('Contexte tenant obligatoire pour soumettre un DVIR.');
    }

    const submittedAt = dto.submittedAt
      ? new Date(dto.submittedAt).toISOString()
      : new Date().toISOString();

    const hasCriticalFailures = (dto.items || []).some((item: DVIRChecklistItem) => {
      const legacyItem = item as DVIRChecklistItem & { severity?: string };
      return item.status === DVIRItemStatus.FAIL_CRITICAL || legacyItem.severity === 'CRITICAL';
    });
    const isCompliant = !hasCriticalFailures;

    if (this.isJestFallbackOnly()) {
      const existing = this.jestFallbackStore.find(
        (r) => r.tenantId === tenantId && r.assetId === dto.assetId && r.submittedAt === submittedAt,
      );
      if (existing) return existing;

      const generatedWorkOrderId = hasCriticalFailures
        ? `ot-dvir-${dto.assetId}-${Date.parse(submittedAt).toString().slice(-6)}`
        : undefined;

      const report: DVIRInspectionReport = {
        id: `dvir-${Date.parse(submittedAt).toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
        tenantId,
        assetId: dto.assetId,
        assetCode: `DZ-${dto.assetId.slice(-4).toUpperCase()}`,
        assetName: `Véhicule ${dto.assetId}`,
        driverId: dto.driverId,
        driverName: dto.driverName,
        inspectionType: dto.inspectionType,
        isCompliant,
        hasCriticalFailures,
        odometerKm: dto.odometerKm,
        items: dto.items,
        signatureDataUrl: dto.signatureDataUrl,
        generatedWorkOrderId,
        submittedAt,
      };
      this.jestFallbackStore.unshift(report);
      return report;
    }

    return runInTenantContext(this.db!, tenantId, async (client) => {
      // 1. Idempotence stricte (tenant_id, asset_id, submitted_at)
      const existingRes = await client.query(
        `SELECT * FROM dvir_reports
         WHERE tenant_id = $1 AND asset_id = $2 AND submitted_at = $3::timestamptz
         LIMIT 1`,
        [tenantId, dto.assetId, submittedAt],
      );
      if (existingRes.rows.length > 0) {
        this.logger.log(
          `[DVIR IDEMPOTENT] Rapport déjà ingéré en BDD pour l'actif ${dto.assetId} à ${submittedAt}.`,
        );
        return this.mapRow(existingRes.rows[0]);
      }

      // 2. Résoudre les métadonnées réelles de l'actif si UUID valide présent en BDD
      let assetCode = `DZ-${dto.assetId.slice(-4).toUpperCase()}`;
      let assetName = `Véhicule ${dto.assetId}`;
      let assetExistsInDb = false;
      let currentMeterValue: number | null = dto.odometerKm ?? null;

      if (UUID_REGEX.test(dto.assetId)) {
        const assetRes = await client.query(
          `SELECT id, code, name, current_meter_value FROM assets WHERE id = $1::uuid AND tenant_id = $2 LIMIT 1`,
          [dto.assetId, tenantId],
        );
        if (assetRes.rows.length > 0) {
          assetExistsInDb = true;
          assetCode = assetRes.rows[0].code || assetCode;
          assetName = assetRes.rows[0].name || assetName;
          if (currentMeterValue == null && assetRes.rows[0].current_meter_value != null) {
            currentMeterValue = Number(assetRes.rows[0].current_meter_value);
          }
        }
      }

      // 3. Création d'un vrai Ordre de Travail en PostgreSQL si l'actif est en base, sinon référence traçable
      let generatedWorkOrderId: string | undefined = undefined;
      if (hasCriticalFailures) {
        const criticalLabels = (dto.items || [])
          .filter((i) => i.status === DVIRItemStatus.FAIL_CRITICAL)
          .map((i) => `${i.label}${i.comment ? ` (${i.comment})` : ''}`)
          .join(' ; ');

        if (assetExistsInDb) {
          const woRes = await client.query<{ id: string }>(
            `INSERT INTO work_orders (
               tenant_id, asset_id, title, description, priority, status, trigger_meter_value, assigned_to
             ) VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8)
             RETURNING id`,
            [
              tenantId,
              dto.assetId,
              `Consignation DVIR Critique — ${assetCode}`,
              `Déclenché par inspection ${dto.inspectionType} (${dto.driverName}). Défauts : ${criticalLabels || 'Critique'}`,
              WorkOrderPriority.CRITICAL,
              WorkOrderStatus.SCHEDULED,
              currentMeterValue,
              'Atelier Sécurité & Freinage',
            ],
          );
          generatedWorkOrderId = woRes.rows[0]?.id;
        } else {
          generatedWorkOrderId = `ot-dvir-${dto.assetId}-${Date.parse(submittedAt).toString().slice(-6)}`;
        }

        this.logger.warn(
          `[DVIR CRITIQUE] Actif ${dto.assetId} recalé (${dto.inspectionType}). Ordre de travail : ${generatedWorkOrderId}`,
        );
      }

      const reportId = `dvir-${Date.parse(submittedAt).toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

      const insertRes = await client.query(
        `INSERT INTO dvir_reports (
           id, tenant_id, asset_id, asset_code, asset_name,
           driver_id, driver_name, inspection_type, is_compliant,
           has_critical_failures, odometer_km, items, signature_data_url,
           generated_work_order_id, submitted_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9,
           $10, $11, $12::jsonb, $13,
           $14, $15::timestamptz, NOW()
         )
         ON CONFLICT (tenant_id, asset_id, submitted_at) DO UPDATE
           SET updated_at = NOW()
         RETURNING *`,
        [
          reportId,
          tenantId,
          dto.assetId,
          assetCode,
          assetName,
          dto.driverId,
          dto.driverName,
          dto.inspectionType,
          isCompliant,
          hasCriticalFailures,
          dto.odometerKm ?? null,
          JSON.stringify(dto.items || []),
          dto.signatureDataUrl || null,
          generatedWorkOrderId || null,
          submittedAt,
        ],
      );

      const saved = this.mapRow(insertRes.rows[0]);

      // 4. Consignation de la preuve opérationnelle normalisée (P3 si signature/photo, sinon P4)
      let recordedEvidenceId: string | undefined;
      if (this.evidenceService && UUID_REGEX.test(tenantId)) {
        const hasPhysicalProof = Boolean(
          dto.signatureDataUrl || (dto.items || []).some((i) => Boolean(i.photoUrl)),
        );
        try {
          await client.query('SAVEPOINT sp_dvir_evidence');
          const ev = await this.evidenceService.recordEvidence(
            {
              tenantId,
              sourceType: 'DVIR_REPORT',
              sourceRecordId: saved.id,
              assetId: dto.assetId,
              evidenceType: hasCriticalFailures ? 'DVIR_CRITICAL_DEFECT' : 'DVIR_INSPECTION_PASS',
              evidenceLevel: hasPhysicalProof
                ? EvidenceLevel.P3_FIELD_DOCUMENT
                : EvidenceLevel.P4_MANUAL_ENTRY,
              originalValue: {
                inspectionType: dto.inspectionType,
                odometerKm: dto.odometerKm ?? null,
                criticalCount: (dto.items || []).filter(
                  (i) => i.status === DVIRItemStatus.FAIL_CRITICAL,
                ).length,
                hasSignature: Boolean(dto.signatureDataUrl),
              },
              unit: 'INSPECTION_ITEMS',
              observedAt: submittedAt,
              validationStatus: hasPhysicalProof ? 'VALIDATED' : 'RAW',
              qualityStatus: hasPhysicalProof ? 'HIGH' : 'MEDIUM',
              provenance: 'DVIR_PWA_SUBMISSION',
            },
            client,
          );
          recordedEvidenceId = ev?.id;
          await client.query('RELEASE SAVEPOINT sp_dvir_evidence');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT sp_dvir_evidence').catch(() => null);
        }
      }

      if (this.ruleExecutionService && UUID_REGEX.test(tenantId)) {
        const ruleMeta = getRuleMetadata('R16');
        const criticalCount = (dto.items || []).filter(
          (i) => i.status === DVIRItemStatus.FAIL_CRITICAL,
        ).length;
        await this.ruleExecutionService.recordExecution(
          {
            tenantId,
            ruleId: ruleMeta.id,
            assetId: dto.assetId,
            sourceEventRef: `DVIR-${saved.id}`,
            evidenceRefs: recordedEvidenceId
              ? [
                  {
                    evidenceId: recordedEvidenceId,
                    evidenceType: hasCriticalFailures ? 'DVIR_CRITICAL_DEFECT' : 'DVIR_INSPECTION_PASS',
                    level: EvidenceLevel.P3_FIELD_DOCUMENT,
                  },
                ]
              : [],
            inputMetrics: {
              inspectionType: dto.inspectionType,
              odometerKm: dto.odometerKm ?? null,
              criticalCount,
              hasCriticalFailures,
            },
            evaluationResult: hasCriticalFailures ? 'SIGNAL_EMITTED' : 'NO_SIGNAL',
            explanationFr: hasCriticalFailures
              ? `Blocage dispatch R16 déclenché : ${criticalCount} défaut(s) critique(s) DVIR.`
              : `Inspection DVIR conforme (aucun blocage dispatch R16).`,
            configSnapshot: {
              ruleVersion: ruleMeta.version,
              generatedWorkOrderId: generatedWorkOrderId ?? null,
            },
          },
          client,
        );
      }

      return saved;
    });
  }

  /**
   * Synchronisation en rafale différée des fiches DVIR prises en mode hors-ligne
   * Respecte le contrat Store-and-Forward : tri chronologique par device_timestamp
   * pour éviter d'écraser un état récent par un état antérieur.
   */
  async syncOfflineReports(
    dto: DVIRSyncBatchDto,
    tenantId: string,
  ): Promise<DVIRSyncBatchResult> {
    const rawReports = dto.reports || [];
    this.logger.log(
      `[DVIR STORE-AND-FORWARD] Réception d'un lot de ${rawReports.length} fiches hors-ligne (Device: ${dto.syncDeviceId || 'PWA-Offline'})`,
    );

    const sortedSubmissions = [...rawReports].sort((a, b) => {
      const timeA = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const timeB = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return timeA - timeB;
    });

    const processedReports: DVIRInspectionReport[] = [];
    const generatedWorkOrderIds: string[] = [];

    for (const sub of sortedSubmissions) {
      const report = await this.submitReport(sub, tenantId);
      processedReports.push(report);
      if (report.generatedWorkOrderId && !generatedWorkOrderIds.includes(report.generatedWorkOrderId)) {
        generatedWorkOrderIds.push(report.generatedWorkOrderId);
      }
    }

    const criticalCount = processedReports.filter((r) => r.hasCriticalFailures).length;

    return {
      totalReceived: rawReports.length,
      syncedCount: processedReports.length,
      criticalFailuresCount: criticalCount,
      generatedWorkOrderIds,
      processedReports,
    };
  }

  /**
   * Vérifie si un véhicule est actuellement sous interdiction de départ DVIR
   */
  async hasActiveCriticalDvirBlock(assetId: string, tenantId: string): Promise<boolean> {
    if (this.isJestFallbackOnly()) {
      const assetReports = this.jestFallbackStore.filter(
        (r) => r.assetId === assetId && r.tenantId === tenantId,
      );
      return assetReports.length > 0 ? assetReports[0].hasCriticalFailures : false;
    }

    return runInTenantContext(this.db!, tenantId, async (client) => {
      const res = await client.query<{ has_critical_failures: boolean }>(
        `SELECT has_critical_failures
         FROM dvir_reports
         WHERE tenant_id = $1 AND asset_id = $2
         ORDER BY submitted_at DESC
         LIMIT 1`,
        [tenantId, assetId],
      );
      return res.rows.length > 0 ? Boolean(res.rows[0].has_critical_failures) : false;
    });
  }

  /**
   * Clôture / Levée de consignation suite à intervention certifiée d'atelier.
   * Réconcilie l'Ordre de Travail avec le rapport d'inspection DVIR défaillant.
   */
  async resolveDvirBlock(
    assetId: string,
    workOrderId?: string,
    tenantId?: string,
    resolutionNotes?: string,
  ): Promise<DVIRResolveBlockResult> {
    if (!tenantId || !tenantId.trim()) {
      throw new BadRequestException('Contexte tenant obligatoire pour lever un blocage DVIR.');
    }

    const unblockedAt = new Date().toISOString();
    const effectiveNotes =
      resolutionNotes || "Anomalie critique résolue et certifiée conforme par l'atelier.";

    if (this.isJestFallbackOnly()) {
      let resolved = false;
      const reportsToResolve = this.jestFallbackStore.filter(
        (r) => r.tenantId === tenantId && r.assetId === assetId && r.hasCriticalFailures,
      );
      for (const rep of reportsToResolve) {
        rep.hasCriticalFailures = false;
        rep.isCompliant = true;
        rep.resolvedAt = unblockedAt;
        rep.resolvedByWorkOrderId = workOrderId || rep.generatedWorkOrderId;
        rep.resolutionNotes = effectiveNotes;
        resolved = true;
      }
      const activeBlockRemaining = await this.hasActiveCriticalDvirBlock(assetId, tenantId);
      return {
        resolved,
        assetId,
        unblockedAt,
        resolvedWorkOrderId: workOrderId,
        activeBlockRemaining,
      };
    }

    const resolved = await runInTenantContext(this.db!, tenantId, async (client) => {
      const res = await client.query(
        `UPDATE dvir_reports
         SET has_critical_failures = FALSE,
             is_compliant = TRUE,
             resolved_at = $1::timestamptz,
             resolved_by_work_order_id = COALESCE($2, generated_work_order_id),
             resolution_notes = $3,
             updated_at = NOW()
         WHERE tenant_id = $4
           AND asset_id = $5
           AND has_critical_failures = TRUE
         RETURNING id`,
        [unblockedAt, workOrderId || null, effectiveNotes, tenantId, assetId],
      );
      return (res.rowCount ?? res.rows.length ?? 0) > 0;
    });

    if (resolved) {
      this.logger.log(
        `[LEVÉE CONSIGNATION DVIR] Actif ${assetId} déconsigné en BDD suite à clôture OT ${workOrderId || 'ATELIER'}.`,
      );
    }

    const activeBlockRemaining = await this.hasActiveCriticalDvirBlock(assetId, tenantId);
    return {
      resolved,
      assetId,
      unblockedAt,
      resolvedWorkOrderId: workOrderId,
      activeBlockRemaining,
    };
  }

  async getReportsByAsset(assetId: string, tenantId: string): Promise<DVIRInspectionReport[]> {
    if (this.isJestFallbackOnly()) {
      return this.jestFallbackStore.filter((r) => r.assetId === assetId && r.tenantId === tenantId);
    }

    return runInTenantContext(this.db!, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM dvir_reports
         WHERE tenant_id = $1 AND asset_id = $2
         ORDER BY submitted_at DESC
         LIMIT $3`,
        [tenantId, assetId, this.maxReportsPerTenant],
      );
      return res.rows.map((r) => this.mapRow(r));
    });
  }

  clearStore(): void {
    this.jestFallbackStore.length = 0;
  }

  async getRecentReports(tenantId: string): Promise<DVIRInspectionReport[]> {
    if (this.isJestFallbackOnly()) {
      return this.jestFallbackStore
        .filter((r) => r.tenantId === tenantId)
        .slice(0, this.maxReportsPerTenant);
    }

    return runInTenantContext(this.db!, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM dvir_reports
         WHERE tenant_id = $1
         ORDER BY submitted_at DESC
         LIMIT $2`,
        [tenantId, this.maxReportsPerTenant],
      );
      return res.rows.map((r) => this.mapRow(r));
    });
  }
}
