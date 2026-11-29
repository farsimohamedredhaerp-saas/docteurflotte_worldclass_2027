import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ControlCaseEvidenceRef,
  ControlCasePriority,
  ControlCasesService,
  ControlCaseStatus,
  ControlCaseType,
  CreateControlCaseInput,
  UpsertQualificationPolicyInput,
} from './control-cases.service';

@Controller('control-cases')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ControlCasesController {
  constructor(private readonly controlCasesService: ControlCasesService) {}

  private extractActor(req: AuthenticatedRequest): { userId: string; email?: string } {
    if (!req.tenantId || !req.user?.sub) {
      throw new UnauthorizedException('Identité utilisateur authentifiée requise.');
    }
    return {
      userId: req.user.sub,
      email: req.user.email,
    };
  }

  @Get()
  async listCases(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: ControlCaseStatus,
    @Query('caseType') caseType?: ControlCaseType,
    @Query('priority') priority?: ControlCasePriority,
    @Query('assetId') assetId?: string,
    @Query('slaBreachedOnly') slaBreachedOnly?: string,
    @Query('limit') limit?: string,
  ) {
    return this.controlCasesService.listCases(req.tenantId, {
      status,
      caseType,
      priority,
      assetId,
      slaBreachedOnly: slaBreachedOnly === 'true',
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('qualification-policies')
  async listPolicies(@Req() req: AuthenticatedRequest) {
    return this.controlCasesService.listQualificationPolicies(req.tenantId);
  }

  @Post('qualification-policies')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async upsertPolicy(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpsertQualificationPolicyInput,
  ) {
    return this.controlCasesService.upsertQualificationPolicy(req.tenantId, dto);
  }

  @Get(':id')
  async getCaseDetail(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.controlCasesService.getCaseDetail(req.tenantId, id);
  }

  @Post()
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async createCase(@Req() req: AuthenticatedRequest, @Body() dto: CreateControlCaseInput) {
    return this.controlCasesService.createCase(req.tenantId, dto, this.extractActor(req));
  }

  @Post(':id/assign')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async assignCase(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: { userId?: string; email?: string; ownerUserId?: string; ownerEmail?: string },
  ) {
    return this.controlCasesService.assignCase(req.tenantId, id, body, this.extractActor(req));
  }

  @Post(':id/transition')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async transitionStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      targetStatus: ControlCaseStatus;
      reasonFr?: string;
      resolutionCode?: string;
      resolutionSummary?: string;
      closureEvidenceRefs?: ControlCaseEvidenceRef[];
    },
  ) {
    return this.controlCasesService.transitionStatus(
      req.tenantId,
      id,
      body,
      this.extractActor(req),
    );
  }

  @Post(':id/escalate')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async escalateCase(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { escalatedToEmail: string; reasonFr: string },
  ) {
    return this.controlCasesService.escalateCase(req.tenantId, id, body, this.extractActor(req));
  }

  @Post(':id/link-workflow')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async linkWorkflow(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { workOrderId?: string; decisionId?: string; claimId?: string },
  ) {
    return this.controlCasesService.linkWorkflowRecord(
      req.tenantId,
      id,
      body,
      this.extractActor(req),
    );
  }
}
