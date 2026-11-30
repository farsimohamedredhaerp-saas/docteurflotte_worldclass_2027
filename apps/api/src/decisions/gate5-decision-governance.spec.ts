import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DecisionStatus, UserRole } from '@docteurflotte/contracts';
import {
  CoerciveActionType,
  DecisionsService,
  EvidenceLevel,
} from './decisions.service';
import { DecisionGovernanceService } from './services/decision-governance.service';

const TENANT_UUID = '11111111-1111-4111-8111-111111111111';
const ASSET_UUID_1 = '22222222-2222-4222-8222-222222222221';
const ASSET_UUID_2 = '22222222-2222-4222-8222-222222222222';
const USER_REQ = '33333333-3333-4333-8333-333333333331';
const USER_APP = '33333333-3333-4333-8333-333333333332';
const USER_EXEC = '33333333-3333-4333-8333-333333333333';
const DEC_UUID = '44444444-4444-4444-8444-444444444444';
const WO_UUID = '55555555-5555-4555-8555-555555555555';

describe('Gate 5 — Decision Governance & Dispatch Persistence', () => {
  it('bloque inconditionnellement l auto-approbation d une action coercitive même pour TENANT_ADMIN et trace SOD_BLOCKED', async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [
          {
            id: DEC_UUID,
            tenant_id: TENANT_UUID,
            asset_id: ASSET_UUID_1,
            rule_id: 'RULE_IMMOBILIZATION_01',
            rule_version: '1.0',
            urgency: 'danger',
            title: 'Immobilisation véhicule',
            description: 'Défaut critique',
            estimated_action_cost: 50000,
            cost_inaction_risk: 200000,
            net_expected_savings: 150000,
            confidence_score: 95,
            status: DecisionStatus.PENDING,
            requested_by_user_id: USER_REQ,
            requested_by_email: 'admin@nexttransit.dz',
            explanation_dossier: {
              coerciveActionType: CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION,
              evidenceLevels: [EvidenceLevel.P1_LEGAL_OFFICIAL],
            },
          },
        ],
      }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockGov = { recordApprovalHistory: jest.fn().mockResolvedValue(undefined) };

    const svc = new DecisionsService(mockDb as any, undefined, mockGov as any);

    await expect(
      svc.approveDecision(
        TENANT_UUID,
        DEC_UUID,
        {},
        { userId: USER_REQ, email: 'admin@nexttransit.dz', role: UserRole.TENANT_ADMIN },
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockGov.recordApprovalHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: TENANT_UUID,
        decisionId: DEC_UUID,
        actionType: 'SOD_BLOCKED',
        outcome: 'REJECTED_SOD',
      }),
      mockClient,
    );
  });

  it('recordDecisionExecution exige une preuve d exécution et impose SoD Approver ≠ Executor sur décision restreinte', async () => {
    const approvedRow = {
      id: DEC_UUID,
      tenant_id: TENANT_UUID,
      asset_id: ASSET_UUID_1,
      asset_name: 'Scania R450',
      asset_code: 'PL-16-001',
      asset_category: 'HEAVY_TRUCK',
      rule_id: 'RULE_IMMOBILIZATION_01',
      rule_version: '1.0',
      decision_version: 1,
      urgency: 'danger',
      title: 'Immobilisation',
      description: 'Blocage',
      estimated_action_cost: 50000,
      cost_inaction_risk: 200000,
      net_expected_savings: 150000,
      confidence_score: 95,
      status: DecisionStatus.APPROVED,
      approved_by_user_id: USER_APP,
      approved_by_email: 'approver@nexttransit.dz',
      explanation_dossier: {
        coerciveActionType: CoerciveActionType.VEHICLE_ADMINISTRATIVE_IMMOBILIZATION,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const mockClient = {
      query: jest
        .fn()
        // Appel 2 : SoD violation (Approver === Executor)
        .mockResolvedValueOnce({ rows: [approvedRow] })
        // Appel 3 : Succès avec Executor distinct + preuve
        .mockResolvedValueOnce({ rows: [approvedRow] })
        .mockResolvedValueOnce({
          rows: [
            {
              ...approvedRow,
              status: 'EXECUTED',
              executed_by_user_id: USER_EXEC,
              decision_version: 2,
            },
          ],
        }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockGov = { recordApprovalHistory: jest.fn().mockResolvedValue(undefined) };

    const svc = new DecisionsService(mockDb as any, undefined, mockGov as any);

    // 1. Sans preuve d'exécution -> BadRequestException
    await expect(
      svc.recordDecisionExecution(
        TENANT_UUID,
        DEC_UUID,
        { executionEvidenceRefs: [] },
        { userId: USER_EXEC },
      ),
    ).rejects.toThrow(BadRequestException);

    // 2. Approver === Executor sur action restreinte -> ForbiddenException
    await expect(
      svc.recordDecisionExecution(
        TENANT_UUID,
        DEC_UUID,
        { executionEvidenceRefs: [{ evidenceId: 'ev-exec-1', type: 'PV_ATELIER' }] },
        { userId: USER_APP, email: 'approver@nexttransit.dz' },
      ),
    ).rejects.toThrow(ForbiddenException);

    // 3. Executor distinct + preuve -> EXECUTED + historique
    const executed = await svc.recordDecisionExecution(
      TENANT_UUID,
      DEC_UUID,
      {
        justification: 'Immobilisation effectuée sur parc Alger avec PV signé.',
        executionEvidenceRefs: [{ evidenceId: 'ev-exec-1', type: 'PV_ATELIER' }],
      },
      { userId: USER_EXEC, email: 'executor@nexttransit.dz' },
    );

    expect(executed.status).toBe('EXECUTED');
    expect(mockGov.recordApprovalHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        decisionId: DEC_UUID,
        decisionVersion: 2,
        actionType: 'EXECUTED',
        outcome: 'EXECUTED',
      }),
      mockClient,
    );
  });

  it('persistDispatchDecision remplace les faux IDs OT-MECH-* par un vrai work_orders.id persisté et sauvegarde dans dispatch_decision_records', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // SAVEPOINT sp_dispatch_wo
        .mockResolvedValueOnce({ rows: [{ id: WO_UUID }] }) // INSERT work_orders RETURNING id
        .mockResolvedValueOnce({ rows: [] }) // RELEASE SAVEPOINT
        .mockResolvedValueOnce({ rows: [{ id: '66666666-6666-4666-8666-666666666666' }] }), // INSERT dispatch_decision_records
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const gov = new DecisionGovernanceService(mockDb as any);

    const saved = await gov.persistDispatchDecision(
      TENANT_UUID,
      { userId: USER_REQ, email: 'ops@nexttransit.dz', role: UserRole.OPERATOR },
      {
        missionId: 'MIS-001',
        decisionTimestampUtc: new Date().toISOString(),
        decisionOutcome: 'REJECTED_NO_ELIGIBLE_ASSET',
        assignedVehicleId: null,
        assignedRegistrationPlate: null,
        assignedDriverId: null,
        assignedDriverName: null,
        originalEtdUtc: new Date().toISOString(),
        recommendedEtdUtc: new Date().toISOString(),
        valhallaAvoidPolygons: [],
        routeAdvisoryNotes: [],
        violationsDetected: [],
        generatedWorkOrders: [
          {
            workOrderId: 'OT-MECH-FAKE99',
            vehicleId: ASSET_UUID_1,
            registrationPlate: 'PL-16-001',
            priority: 'URGENT_IMMOBILIZATION',
            category: 'MECHANICAL_PREDICTIVE',
            title: 'Freinage critique',
            tasksToPerform: ['Remplacer plaquettes'],
            estimatedDowntimeHours: 4,
            createdAtUtc: new Date().toISOString(),
          },
        ],
        rankedSubstitutions: [],
      },
    );

    expect(saved.generatedWorkOrders[0].workOrderId).toBe(WO_UUID);
    expect(saved.generatedWorkOrders[0].workOrderId).not.toContain('OT-MECH');
    expect(saved.decisionRecordId).toBe('66666666-6666-4666-8666-666666666666');
    expect(saved.decisionCode).toMatch(/^DISP-/);
  });

  it('evaluateTenantDispatch (/decisions/evaluate-dispatch) substitue un actif bloqué DVIR vers un actif conforme et persiste la décision', async () => {
    const mockClient = {
      query: jest
        .fn()
        // 1. SELECT assets
        .mockResolvedValueOnce({
          rows: [
            {
              id: ASSET_UUID_1,
              code: 'PL-16-001',
              name: 'Scania Bloqué',
              status: 'ACTIVE',
              current_meter_value: 100000,
              next_maintenance_meter_value: 120000,
            },
            {
              id: ASSET_UUID_2,
              code: 'PL-16-002',
              name: 'Volvo Conforme',
              status: 'ACTIVE',
              current_meter_value: 80000,
              next_maintenance_meter_value: 120000,
            },
          ],
        })
        // 2. SAVEPOINT sp_dvir_dispatch_check
        .mockResolvedValueOnce({ rows: [] })
        // 3. SELECT dvir_inspection_reports -> ASSET_UUID_1 bloqué
        .mockResolvedValueOnce({ rows: [{ asset_id: ASSET_UUID_1 }] })
        // 4. RELEASE SAVEPOINT
        .mockResolvedValueOnce({ rows: [] })
        // 5. INSERT dispatch_decision_records
        .mockResolvedValueOnce({ rows: [{ id: '77777777-7777-4777-8777-777777777777' }] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const gov = new DecisionGovernanceService(mockDb as any);

    const result = await gov.evaluateTenantDispatch(
      TENANT_UUID,
      { userId: USER_REQ, email: 'ops@nexttransit.dz', role: UserRole.OPERATOR },
      { assetId: ASSET_UUID_1 },
    );

    expect(result.decisionOutcome).toBe('SUBSTITUTED_AUTOMATICALLY');
    expect(result.assignedVehicleId).toBe(ASSET_UUID_2);
    expect(result.violationsDetected).toHaveLength(1);
    expect(result.decisionRecordId).toBe('77777777-7777-4777-8777-777777777777');
  });

  it('evaluateTenantDispatch bloque un actif en RUL critique longue distance et substitue vers un actif sain', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            { id: ASSET_UUID_1, code: 'PL-16-001', name: 'Tracteur RUL Critique', status: 'OPERATIONAL', current_meter_value: 100000, next_maintenance_meter_value: 120000 },
            { id: ASSET_UUID_2, code: 'PL-16-002', name: 'Tracteur Sain', status: 'OPERATIONAL', current_meter_value: 50000, next_maintenance_meter_value: 120000 },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: '88888888-8888-4888-8888-888888888888' }] }),
    };
    const mockDb = { withTenantContext: jest.fn(async (_t, cb) => cb(mockClient)) };
    const mockFleetRul = {
      getFleetRul: jest.fn().mockResolvedValue({
        assets: [
          {
            id: ASSET_UUID_1,
            activeDtcs: [],
            subsystems: {
              BRAKES_APS: { status: 'CRITICAL_OVERDUE', rulRemainingHours: 12, rulRemainingKm: 400 },
            },
          },
          {
            id: ASSET_UUID_2,
            activeDtcs: [],
            subsystems: {
              BRAKES_APS: { status: 'OPTIMAL', rulRemainingHours: 450, rulRemainingKm: 25000 },
            },
          },
        ],
      }),
    };

    const gov = new DecisionGovernanceService(mockDb as any, undefined, undefined, mockFleetRul as any);
    const result = await gov.evaluateTenantDispatch(
      TENANT_UUID,
      { userId: USER_REQ, email: 'ops@nexttransit.dz', role: UserRole.OPERATOR },
      { assetId: ASSET_UUID_1, distanceKm: 1200 },
    );

    expect(result.decisionOutcome).toBe('SUBSTITUTED_AUTOMATICALLY');
    expect(result.assignedVehicleId).toBe(ASSET_UUID_2);
    expect(result.violationsDetected[0].gate).toBe('PREDICTIVE_VHI_RUL');
    expect(result.violationsDetected[0].messageFr).toContain('RUL critique sur BRAKES_APS');
  });
});
