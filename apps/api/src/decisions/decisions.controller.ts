import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { DecisionsService, DecisionActor, OperationalFaultType } from './decisions.service';
import {
  SignalRuleEvaluationResult,
  SignalRuleExecutionRecord,
  SignalRuleExecutionService,
} from './services/signal-rule-execution.service';
import { ACTIVE_RULES, RULE_MANIFEST, RuleManifestEntry } from './rule-manifest';
import { DecisionGovernanceService } from './services/decision-governance.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ApproveDecisionDto,
  BudgetVarianceReport,
  CreateBudgetDto,
  DecisionRecommendation,
  DecisionStatus,
  DismissDecisionDto,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('decisions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DecisionsController {
  constructor(
    private readonly decisionsService: DecisionsService,
    @Optional() private readonly ruleExecutionService?: SignalRuleExecutionService,
    @Optional() private readonly governanceService?: DecisionGovernanceService,
  ) {}

  private extractActor(req: AuthenticatedRequest): DecisionActor {
    if (!req.tenantId || !req.user?.sub) {
      throw new UnauthorizedException('Identité utilisateur authentifiée requise.');
    }
    return {
      userId: req.user.sub,
      email: req.user.email,
      role: req.user.role,
    };
  }

  @Get()
  async listDecisions(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: DecisionStatus,
  ): Promise<DecisionRecommendation[]> {
    return this.decisionsService.listDecisions(req.tenantId, status);
  }

  @Get('tdoe')
  async getLiveTdoe(@Req() req: AuthenticatedRequest) {
    return this.decisionsService.getLiveTdoeSummary(req.tenantId);
  }

  @Get('operational-faults')
  async listOperationalFaults(
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
  ) {
    return this.decisionsService.listOperationalFaults(
      req.tenantId,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Post('operational-faults')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async recordOperationalFault(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      faultType: OperationalFaultType;
      relatedDecisionId?: string | null;
      relatedWorkOrderId?: string | null;
      assetId?: string | null;
      descriptionFr: string;
    },
  ) {
    return this.decisionsService.recordOperationalFault(
      req.tenantId,
      body,
      this.extractActor(req),
    );
  }

  @Get('rule-manifest')
  getRuleManifest(@Query('status') status?: 'active' | 'planned' | 'deprecated'): {
    total: number;
    activeCount: number;
    rules: readonly RuleManifestEntry[];
  } {
    const rules = status ? RULE_MANIFEST.filter((r) => r.status === status) : RULE_MANIFEST;
    return {
      total: rules.length,
      activeCount: ACTIVE_RULES.length,
      rules,
    };
  }

  @Get('rule-executions')
  async listRuleExecutions(
    @Req() req: AuthenticatedRequest,
    @Query('ruleId') ruleId?: string,
    @Query('assetId') assetId?: string,
    @Query('evaluationResult') evaluationResult?: SignalRuleEvaluationResult,
    @Query('limit') limit?: string,
  ): Promise<SignalRuleExecutionRecord[]> {
    if (!this.ruleExecutionService) {
      return [];
    }
    return this.ruleExecutionService.listExecutions(req.tenantId, {
      ruleId,
      assetId,
      evaluationResult,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('evaluate-dispatch')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async evaluateDispatch(
    @Req() req: AuthenticatedRequest,
    @Body() body: { scenario?: string; assetId?: string; missionId?: string; distanceKm?: number } = {},
  ) {
    if (!this.governanceService) {
      throw new UnauthorizedException('Service de gouvernance dispatch indisponible.');
    }
    return this.governanceService.evaluateTenantDispatch(
      req.tenantId,
      this.extractActor(req),
      body,
    );
  }

  @Get('dispatch-history')
  async listDispatchHistory(
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
  ) {
    if (!this.governanceService) return [];
    return this.governanceService.listDispatchDecisions(
      req.tenantId,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Get(':id/history')
  async getDecisionHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (!this.governanceService) return [];
    return this.governanceService.getDecisionHistory(req.tenantId, id);
  }

  @Post(':id/execute')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async executeDecision(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      justification?: string;
      executionEvidenceRefs: Record<string, unknown>[];
    },
  ): Promise<DecisionRecommendation> {
    return this.decisionsService.recordDecisionExecution(
      req.tenantId,
      id,
      body,
      this.extractActor(req),
    );
  }

  @Post('evaluate')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async evaluateDecisions(@Req() req: AuthenticatedRequest): Promise<DecisionRecommendation[]> {
    return this.decisionsService.evaluateTenantDecisions(req.tenantId, this.extractActor(req));
  }

  @Post(':id/approve')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async approveDecision(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ApproveDecisionDto,
  ): Promise<{ decision: DecisionRecommendation; workOrderId: string }> {
    return this.decisionsService.approveDecision(req.tenantId, id, dto, this.extractActor(req));
  }

  @Post(':id/dismiss')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async dismissDecision(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: DismissDecisionDto,
  ): Promise<DecisionRecommendation> {
    return this.decisionsService.dismissDecision(req.tenantId, id, dto, this.extractActor(req));
  }

  @Post('budgets')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async setBudget(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateBudgetDto,
  ): Promise<{ success: boolean; message: string }> {
    await this.decisionsService.setBudget(req.tenantId, dto);
    return { success: true, message: 'Budget prévisionnel enregistré avec succès.' };
  }

  @Get('budget-variance')
  async getBudgetVariance(
    @Req() req: AuthenticatedRequest,
    @Query('year') year?: string,
    @Query('period') period?: string,
  ): Promise<BudgetVarianceReport> {
    const rawYear = year || period;
    const selectedYear = rawYear ? parseInt(rawYear, 10) : new Date().getFullYear();
    return this.decisionsService.getBudgetVarianceReport(req.tenantId, selectedYear);
  }
}
