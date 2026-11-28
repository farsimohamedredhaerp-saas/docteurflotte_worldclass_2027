import 'reflect-metadata';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { DecisionStatus, DecisionUrgency, UserRole } from '@docteurflotte/contracts';
import { JwtAuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformAdminGuard } from '../admin/guards/platform-admin.guard';
import { AdminDecisionEngineService } from '../admin/services/admin-decision-engine.service';
import { ReferenceConfigController } from '../admin/controllers/reference-config.controller';
import { DraftActionManagerService } from '../ai-orchestrator/services/draft-action-manager.service';
import { AiOrchestratorController } from '../ai-orchestrator/ai-orchestrator.controller';
import { CopilotController } from '../copilot/copilot.controller';
import { DatabaseService, runInTenantContext, runInSystemContext } from '../database/database.service';
import { DecisionsService } from '../decisions/decisions.service';
import { DecisionsController } from '../decisions/decisions.controller';
import { EngineRulesConfigController } from '../engine-rules/engine-rules.controller';
import { BreakthroughInnovationsController } from '../fleet-intelligence/controllers/breakthrough-innovations.controller';
import { ColdChainController } from '../fleet-intelligence/controllers/cold-chain.controller';
import { DispatchDecisionController } from '../fleet-intelligence/controllers/dispatch-decision.controller';
import { DvirController } from '../fleet-intelligence/controllers/dvir.controller';
import { FuelTheftAuditController } from '../fleet-intelligence/controllers/fuel-theft-audit.controller';
import { OemScraperController } from '../fleet-intelligence/controllers/oem-scraper.controller';
import { MiningQuarriesController } from '../mining-quarries/mining-quarries.controller';
import { SaharanAgricultureController } from '../saharan-agriculture/saharan-agriculture.controller';
import { SovereignRagController } from '../sovereign-rag/sovereign-rag.controller';
import { TmdAdrController } from '../tmd-adr/tmd-adr.controller';
import { WorkshopVoiceController } from '../workshop-voice/workshop-voice.controller';

describe('Gate 0 — Security Containment, Tenant Authority & SoD', () => {
  it('verifies @UseGuards(JwtAuthGuard, RolesGuard) is attached to all sensitive controllers', () => {
    const guardedControllers = [
      DvirController,
      DispatchDecisionController,
      FuelTheftAuditController,
      BreakthroughInnovationsController,
      ColdChainController,
      OemScraperController,
      MiningQuarriesController,
      SaharanAgricultureController,
      TmdAdrController,
      EngineRulesConfigController,
      CopilotController,
      SovereignRagController,
      AiOrchestratorController,
      DecisionsController,
    ];

    for (const Ctrl of guardedControllers) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, Ctrl) || [];
      expect(guards).toContain(JwtAuthGuard);
      expect(guards).toContain(RolesGuard);
    }

    const workshopGuards = Reflect.getMetadata(GUARDS_METADATA, WorkshopVoiceController) || [];
    expect(workshopGuards).toContain(JwtAuthGuard);

    const engineSuperAdminGuards =
      Reflect.getMetadata(GUARDS_METADATA, EngineRulesConfigController.prototype.setSuperAdminParam) || [];
    expect(engineSuperAdminGuards).toContain(PlatformAdminGuard);

    const ragSeedGuards =
      Reflect.getMetadata(GUARDS_METADATA, SovereignRagController.prototype.seed) || [];
    expect(ragSeedGuards).toContain(PlatformAdminGuard);
  });

  it('rejects missing authenticated tenantId and never honors spoofed x-tenant-id headers', async () => {
    const dvir = new DvirController({} as any);
    await expect(
      dvir.getReports('tenant-spoof', { headers: { 'x-tenant-id': 'tenant-spoof' } } as any),
    ).rejects.toThrow(UnauthorizedException);

    const mining = new MiningQuarriesController({} as any, {} as any, {} as any);
    await expect(mining.listSites({ headers: { 'x-tenant-id': 'tenant-spoof' } } as any)).rejects.toThrow(
      UnauthorizedException,
    );

    const tmd = new TmdAdrController({} as any, {} as any, {} as any);
    await expect(tmd.listDrivers({ headers: { 'x-tenant-id': 'tenant-spoof' } } as any)).rejects.toThrow(
      UnauthorizedException,
    );

    const agri = new SaharanAgricultureController({} as any, {} as any, {} as any);
    await expect(agri.listFarms({ headers: { 'x-tenant-id': 'tenant-spoof' } } as any)).rejects.toThrow(
      UnauthorizedException,
    );

    const coldChain = new ColdChainController({} as any);
    await expect(coldChain.listUnits({ headers: { 'x-tenant-id': 'tenant-spoof' } } as any)).rejects.toThrow(
      UnauthorizedException,
    );

    const rulesService = { setTenantParam: jest.fn(), listRules: jest.fn() };
    const rulesCtrl = new EngineRulesConfigController(rulesService as any);
    await expect(
      rulesCtrl.setTenantParam(
        {
          ruleCategory: 'TELEMATICS' as any,
          ruleCode: 'RULE_T01_CUSUM' as any,
          paramKey: 'k',
          paramValue: 1,
        },
        { headers: { 'x-tenant-id': 'tenant-spoof' } } as any,
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(rulesService.setTenantParam).not.toHaveBeenCalled();

    const refPoolQuery = jest.fn();
    const refCtrl = new ReferenceConfigController(
      { getFuelPrices: jest.fn().mockResolvedValue([]) } as any,
      { getPool: () => ({ query: refPoolQuery }), withTenantContext: jest.fn() } as any,
    );
    const tariffs = await refCtrl.getReferenceTariffs({
      headers: { 'x-tenant-id': 'tenant-spoof' },
    } as any);
    expect(tariffs.tenantEconomicRates).toBeUndefined();
    expect(refPoolQuery).not.toHaveBeenCalled();
  });

  it('rejects self-approval in AdminDecisionEngineService without fake identity spoofing', async () => {
    const mockPool = { query: jest.fn() };
    const service = new AdminDecisionEngineService({ getPool: () => mockPool } as any);
    jest.spyOn(service, 'getConfigById').mockResolvedValue({
      id: 'cfg-1',
      version: 'v2.1-DRAFT',
      status: 'DRAFT',
      author_email: 'admin@docteurflotte.dz',
    } as any);

    await expect(service.approveConfig('cfg-1', 'ADMIN@docteurflotte.dz')).rejects.toThrow(ForbiddenException);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  it('enforces Requester vs Approver SoD in DraftActionManagerService and DecisionsService', async () => {
    const draftManager = new DraftActionManagerService();
    const draft = await draftManager.createDraft(
      'bloquer_carte_carburant',
      { id_carte_naftal: 'CARD-001', matricule: '00112-116-16', motif_blocage: 'Siphonnage', volume_anormal_litres: 50 },
      'operateur@flotte.dz',
    );
    await expect(draftManager.commitDraft(draft.draft_id, 'OPERATEUR@flotte.dz')).rejects.toThrow(ForbiddenException);

    const committed = await draftManager.commitDraft(draft.draft_id, 'directeur@flotte.dz');
    expect(committed.committed).toBe(true);

    const mockClient = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [
          {
            id: 'dec-sod-1',
            tenant_id: '11111111-1111-4111-8111-111111111111',
            asset_id: 'asset-1',
            status: DecisionStatus.PENDING,
            urgency: DecisionUrgency.CRITICAL,
            estimated_action_cost: 120000,
            cost_inaction_risk: 450000,
            net_expected_savings: 330000,
            requested_by_user_id: 'user-req-1',
            requested_by_email: 'operator@flotte.dz',
          },
        ],
      }),
    };
    const decService = new DecisionsService({
      withTenantContext: jest.fn(async (_t, fn) => fn(mockClient)),
    } as any);

    await expect(
      decService.approveDecision('11111111-1111-4111-8111-111111111111', 'dec-sod-1', {}, {
        userId: 'user-req-1',
        email: 'operator@flotte.dz',
        role: UserRole.FLEET_MANAGER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects non-UUID tenantId in DatabaseService.withTenantContext and fails closed outside Jest mocks', async () => {
    const realDb = new DatabaseService({ get: () => undefined } as any);
    await expect(realDb.withTenantContext('tenant-demo', async () => null)).rejects.toThrow();

    const originalJestWorkerId = process.env.JEST_WORKER_ID;
    try {
      delete process.env.JEST_WORKER_ID;
      await expect(
        runInTenantContext({ query: jest.fn() } as any, '11111111-1111-4111-8111-111111111111', async () => null),
      ).rejects.toThrow('withTenantContext est requis');
      await expect(
        runInSystemContext({ query: jest.fn() } as any, async () => null),
      ).rejects.toThrow('withSystemContext est requis');
    } finally {
      process.env.JEST_WORKER_ID = originalJestWorkerId;
    }
  });
});
