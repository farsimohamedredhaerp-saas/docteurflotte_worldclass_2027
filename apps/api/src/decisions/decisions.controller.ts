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
import { DecisionsService, DecisionActor } from './decisions.service';
import {
  SignalRuleEvaluationResult,
  SignalRuleExecutionRecord,
  SignalRuleExecutionService,
} from './services/signal-rule-execution.service';
import { ACTIVE_RULES, RULE_MANIFEST, RuleManifestEntry } from './rule-manifest';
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
