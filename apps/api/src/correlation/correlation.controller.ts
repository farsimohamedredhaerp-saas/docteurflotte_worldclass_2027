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
  CorrelateSignalInput,
  CorrelationComponentDomain,
  CorrelationStatus,
  RelationshipClassification,
  SignalCorrelationService,
  UpsertCorrelationPolicyInput,
} from './signal-correlation.service';

@Controller('correlations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CorrelationController {
  constructor(private readonly correlationService: SignalCorrelationService) {}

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
  async listCorrelations(
    @Req() req: AuthenticatedRequest,
    @Query('assetId') assetId?: string,
    @Query('componentDomain') componentDomain?: CorrelationComponentDomain,
    @Query('status') status?: CorrelationStatus,
    @Query('classification') classification?: RelationshipClassification,
    @Query('limit') limit?: string,
  ) {
    return this.correlationService.listCorrelations(req.tenantId, {
      assetId,
      componentDomain,
      status,
      classification,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('policies')
  async listPolicies(@Req() req: AuthenticatedRequest) {
    return this.correlationService.listPolicies(req.tenantId);
  }

  @Post('policies')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async upsertPolicy(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpsertCorrelationPolicyInput,
  ) {
    return this.correlationService.upsertTenantPolicy(req.tenantId, dto);
  }

  @Get(':id')
  async getCorrelationDetail(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.correlationService.getCorrelationDetail(req.tenantId, id);
  }

  @Post('ingest')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async ingestSignal(
    @Req() req: AuthenticatedRequest,
    @Body() dto: Omit<CorrelateSignalInput, 'tenantId'>,
  ) {
    return this.correlationService.correlateSignal({
      ...dto,
      tenantId: req.tenantId,
    });
  }

  @Post(':id/reevaluate')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async reevaluateCorrelation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { reasonFr: string },
  ) {
    return this.correlationService.reevaluateCorrelation(
      req.tenantId,
      id,
      body?.reasonFr || '',
      this.extractActor(req),
    );
  }

  @Post(':id/verify-causality')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async verifyCausality(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { justification: string; supportingEvidenceIds: string[] },
  ) {
    return this.correlationService.verifyCausality(
      req.tenantId,
      id,
      this.extractActor(req),
      body?.justification || '',
      body?.supportingEvidenceIds || [],
    );
  }
}
