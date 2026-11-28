import { BadRequestException } from '@nestjs/common';
import {
  DVIRInspectionType,
  DVIRItemStatus,
  WorkOrderPriority,
} from '@docteurflotte/contracts';
import { OperationalEvidenceService } from './operational-evidence.service';
import { DvirService } from '../fleet-intelligence/services/dvir.service';
import { CusumLegalClerkService } from '../fleet-intelligence/services/cusum-legal-clerk.service';
import { StatefulJ1939EngineService } from '../fleet-intelligence/services/stateful-j1939-engine.service';
import { DraftActionManagerService } from '../ai-orchestrator/services/draft-action-manager.service';
import { RegulatoryStudioService } from '../regulatory-studio/regulatory-studio.service';
import {
  CoerciveActionForbiddenException,
  DecisionsService,
  EvidenceLevel,
} from '../decisions/decisions.service';
import { TelemetryIngestionController } from '../fleet-intelligence/controllers/telemetry-ingestion.controller';
import { CanJ1939DecoderService } from '../fleet-intelligence/services/can-j1939-decoder.service';
import { TelemetryNormalizerService } from '../fleet-intelligence/services/telemetry-normalizer.service';
import { DatabaseService } from '../database/database.service';

describe('Gate 1 — Data, Persistence & Operational Evidence Verification', () => {
  const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
  const ASSET_UUID = '22222222-2222-4222-8222-222222222222';

  it('OperationalEvidenceService persists RAW/VALIDATED evidence, verifies with reviewer identity, and blocks QUARANTINED promotion', async () => {
    const queryMock = jest.fn();
    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
    } as unknown as DatabaseService;

    const evidenceSvc = new OperationalEvidenceService(mockDb);

    // 1. Record RAW evidence
    queryMock.mockResolvedValueOnce({
      rows: [
        {
          id: 'ev-1',
          tenant_id: TENANT_UUID,
          source_type: 'DVIR_REPORT',
          source_record_id: 'dvir-1',
          asset_id: ASSET_UUID,
          evidence_type: 'DVIR_INSPECTION_PASS',
          evidence_level: EvidenceLevel.P3_FIELD_DOCUMENT,
          original_value: { ok: true },
          context: {},
          observed_at: new Date('2026-11-28T10:00:00Z'),
          validation_status: 'RAW',
          quality_status: 'MEDIUM',
          provenance: 'DVIR_PWA_SUBMISSION',
          content_hash: 'a'.repeat(64),
          integrity_metadata: {},
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    });

    const recorded = await evidenceSvc.recordEvidence({
      tenantId: TENANT_UUID,
      sourceType: 'DVIR_REPORT',
      sourceRecordId: 'dvir-1',
      assetId: ASSET_UUID,
      evidenceType: 'DVIR_INSPECTION_PASS',
      evidenceLevel: EvidenceLevel.P3_FIELD_DOCUMENT,
      originalValue: { ok: true },
      observedAt: '2026-11-28T10:00:00Z',
      provenance: 'DVIR_PWA_SUBMISSION',
    });

    expect(recorded?.validationStatus).toBe('RAW');
    expect(recorded?.contentHash).toHaveLength(64);

    // 2. Verify -> transitions to VERIFIED with reviewer attribution
    queryMock
      .mockResolvedValueOnce({
        rows: [{ id: 'ev-1', tenant_id: TENANT_UUID, validation_status: 'RAW' }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'ev-1',
            tenant_id: TENANT_UUID,
            source_type: 'DVIR_REPORT',
            source_record_id: 'dvir-1',
            evidence_type: 'DVIR_INSPECTION_PASS',
            evidence_level: EvidenceLevel.P3_FIELD_DOCUMENT,
            original_value: { ok: true },
            context: {},
            observed_at: new Date('2026-11-28T10:00:00Z'),
            validation_status: 'VERIFIED',
            quality_status: 'HIGH',
            provenance: 'DVIR_PWA_SUBMISSION',
            content_hash: 'a'.repeat(64),
            integrity_metadata: {},
            reviewed_by_email: 'inspecteur@flotte.dz',
            reviewed_at: new Date(),
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      });

    const verified = await evidenceSvc.verifyEvidence(TENANT_UUID, 'ev-1', {
      email: 'inspecteur@flotte.dz',
    });
    expect(verified.validationStatus).toBe('VERIFIED');
    expect(verified.reviewedByEmail).toBe('inspecteur@flotte.dz');

    // 3. Reject verifying a QUARANTINED record
    queryMock.mockResolvedValueOnce({
      rows: [{ id: 'ev-q', tenant_id: TENANT_UUID, validation_status: 'QUARANTINED' }],
    });

    await expect(
      evidenceSvc.verifyEvidence(TENANT_UUID, 'ev-q', { email: 'inspecteur@flotte.dz' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('DvirService persists reports in dvir_reports, creates real work_orders for UUID assets, and returns [] without fake demo rows', async () => {
    const queryMock = jest
      .fn()
      // 1. Idempotency check
      .mockResolvedValueOnce({ rows: [] })
      // 2. Asset lookup
      .mockResolvedValueOnce({
        rows: [{ id: ASSET_UUID, code: '16-10492-00', name: 'Actros 3340', current_meter_value: 280000 }],
      })
      // 3. INSERT INTO work_orders -> real UUID
      .mockResolvedValueOnce({ rows: [{ id: '33333333-3333-4333-8333-333333333333' }] })
      // 4. INSERT INTO dvir_reports
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'dvir-real-1',
            tenant_id: TENANT_UUID,
            asset_id: ASSET_UUID,
            asset_code: '16-10492-00',
            asset_name: 'Actros 3340',
            driver_id: 'drv-1',
            driver_name: 'Karim',
            inspection_type: DVIRInspectionType.PRE_TRIP,
            is_compliant: false,
            has_critical_failures: true,
            odometer_km: 280000,
            items: [{ code: 'BRAKES', category: 'TIRES_BRAKES', label: 'Freins', status: DVIRItemStatus.FAIL_CRITICAL }],
            generated_work_order_id: '33333333-3333-4333-8333-333333333333',
            submitted_at: '2026-11-28T08:00:00.000Z',
          },
        ],
      })
      // 5. Empty getRecentReports
      .mockResolvedValueOnce({ rows: [] });

    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
    } as unknown as DatabaseService;

    const dvir = new DvirService(mockDb);
    const saved = await dvir.submitReport(
      {
        assetId: ASSET_UUID,
        driverId: 'drv-1',
        driverName: 'Karim',
        inspectionType: DVIRInspectionType.PRE_TRIP,
        items: [{ code: 'BRAKES', category: 'TIRES_BRAKES', label: 'Freins', status: DVIRItemStatus.FAIL_CRITICAL }],
        submittedAt: '2026-11-28T08:00:00.000Z',
      },
      TENANT_UUID,
    );

    expect(saved.generatedWorkOrderId).toBe('33333333-3333-4333-8333-333333333333');
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO work_orders'),
      expect.arrayContaining([TENANT_UUID, ASSET_UUID, WorkOrderPriority.CRITICAL]),
    );

    const empty = await dvir.getRecentReports(TENANT_UUID);
    expect(empty).toEqual([]);
  });

  it('CusumLegalClerkService persists reports to PostgreSQL and refuses missing CUSUM_HMAC_SECRET in production', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.CUSUM_HMAC_SECRET;
    process.env.NODE_ENV = 'production';
    delete process.env.CUSUM_HMAC_SECRET;
    try {
      expect(() => new CusumLegalClerkService()).toThrow(/CUSUM_HMAC_SECRET/);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret !== undefined) process.env.CUSUM_HMAC_SECRET = prevSecret;
    }

    const queryMock = jest.fn().mockResolvedValue({ rows: [] });
    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
    } as unknown as DatabaseService;
    const evidenceSvc = new OperationalEvidenceService(mockDb);
    const clerk = new CusumLegalClerkService(undefined, undefined, mockDb, evidenceSvc);

    const report = await clerk.generateAuditReport(
      {
        eventId: 'EVT-CUSUM-DB-01',
        vehicleId: ASSET_UUID,
        vehiclePlate: '00412-116-17',
        location: {
          latitude: 34.67,
          longitude: 3.25,
          wilayaCode: 17,
          wilayaName: 'Djelfa',
          roadName: 'RN1',
          roadGradePercent: 0.5,
        },
        telemetry: { speedKmh: 0, engineRpm: 0, ignitionOn: false, durationStationarySeconds: 1800 },
        fuelReading: { tankCapacityLiters: 400, rawLevelsLiters: [350, 310] },
        context: { nearestNaftalStationKm: 25, hasLegitimateFuelReceipt: false },
      },
      TENANT_UUID,
    );

    expect(report.reportId).toContain('PV-CUSUM-');
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO cusum_audit_reports'),
      expect.arrayContaining([report.reportId, TENANT_UUID]),
    );
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO operational_evidence'),
      expect.arrayContaining([TENANT_UUID, 'CUSUM_REPORT', report.reportId]),
    );
  });

  it('StatefulJ1939EngineService persists idle state into j1939_idle_state', async () => {
    const queryMock = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] }) // SELECT j1939_idle_state
      .mockResolvedValueOnce({ rows: [] }); // UPSERT j1939_idle_state

    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
    } as unknown as DatabaseService;

    const j1939 = new StatefulJ1939EngineService(undefined, mockDb);
    const state = await j1939.processAndPersistIdlePacket(TENANT_UUID, {
      assetId: ASSET_UUID,
      deviceTimestampMs: Date.now(),
      speedKmh: 0,
      engineRpm: 650,
      ptoEngaged: false,
    });

    expect(state.currentState).toBe('IDLE_CANDIDATE');
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO j1939_idle_state'),
      expect.arrayContaining([TENANT_UUID, ASSET_UUID, 'IDLE_CANDIDATE']),
    );
  });

  it('DraftActionManagerService persists drafts and RegulatoryStudioService persists reg_pack into PostgreSQL', async () => {
    const queryMock = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            draft_id: 'DRF-AABBCC11',
            tenant_id: TENANT_UUID,
            tool_name: 'creer_ordre_reparation',
            payload: { matricule: '16-10492-00', systeme_affecte: 'FREINAGE' },
            status: 'PENDING_APPROVAL',
            operator_id: 'op@flotte.dz',
            ui_summary_card: { badge: 'MAINT', title: 'OT', impact_level: 'HIGH', fields: {} },
            created_at: new Date(),
            expires_at: new Date(Date.now() + 900000),
          },
        ],
      });

    const sysQueryMock = jest.fn().mockResolvedValue({ rows: [] });
    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
      withSystemContext: jest.fn(async (fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: sysQueryMock }),
      ),
    } as unknown as DatabaseService;

    const draftMgr = new DraftActionManagerService(mockDb);
    const draft = await draftMgr.createDraft(
      'creer_ordre_reparation',
      { matricule: '16-10492-00', systeme_affecte: 'FREINAGE' },
      'op@flotte.dz',
      TENANT_UUID,
    );
    expect(draft.draft_id).toBe('DRF-AABBCC11');
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO ai_action_drafts'),
      expect.any(Array),
    );

    const studio = new RegulatoryStudioService(mockDb);
    await studio.listPacks();
    expect(sysQueryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO reg_pack'),
      expect.any(Array),
    );
  });

  it('DecisionsService.approveDecision enforces P1 or P2+P3 evidence for coercive actions', async () => {
    const queryMock = jest.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'dec-coercive-1',
          tenant_id: TENANT_UUID,
          asset_id: ASSET_UUID,
          rule_id: 'COERCIVE_IMMOBILIZATION',
          status: 'PENDING',
          estimated_action_cost: 0,
          cost_inaction_risk: 100000,
          net_expected_savings: 100000,
          explanation_dossier: {
            coerciveActionType: 'VEHICLE_ADMINISTRATIVE_IMMOBILIZATION',
            evidenceLevels: [EvidenceLevel.P4_MANUAL_ENTRY],
          },
          current_meter_value: 150000,
        },
      ],
    });
    const mockDb = {
      withTenantContext: jest.fn(async (_tId: string, fn: (c: { query: jest.Mock }) => Promise<unknown>) =>
        fn({ query: queryMock }),
      ),
    } as unknown as DatabaseService;

    const decisions = new DecisionsService(mockDb);
    await expect(
      decisions.approveDecision(TENANT_UUID, 'dec-coercive-1', {}, { email: 'admin@flotte.dz' }),
    ).rejects.toThrow(CoerciveActionForbiddenException);
  });

  it('TelemetryIngestionController quarantines invalid/unbound Flespi telemetry instead of silently dropping', async () => {
    const mockEvidence = {
      quarantineTelemetry: jest.fn().mockResolvedValue({ id: 'q-1' }),
    } as unknown as OperationalEvidenceService;
    const mockStorage = {
      getGatewayRuntimeConfig: jest.fn().mockResolvedValue(null),
      resolveImeiToVehicle: jest.fn().mockResolvedValue(null),
    };
    const controller = new TelemetryIngestionController(
      new TelemetryNormalizerService(new CanJ1939DecoderService()),
      mockStorage as any,
      mockEvidence,
    );

    await controller.ingestFlespiFailoverStream([
      { ident: '860000000000999', 'position.latitude': 36.7, 'position.longitude': 3.0 },
    ]);

    expect((mockEvidence.quarantineTelemetry as jest.Mock)).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'FLESPI',
        externalDeviceId: '860000000000999',
        quarantineReason: 'UNBOUND_OR_UNKNOWN_DEVICE',
      }),
    );
  });
});
