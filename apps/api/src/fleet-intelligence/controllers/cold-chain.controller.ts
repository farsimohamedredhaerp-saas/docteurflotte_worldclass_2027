import { Body, Controller, Get, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ColdChainService } from '../services/cold-chain.service';
import { AuthenticatedRequest, JwtAuthGuard } from '../../auth/auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import {
  ReeferLiveStatus,
  ReeferTelemetryPayload,
  ReeferUnit,
  CreateReeferUnitDto,
  ReeferHaccpCertificate,
  GenerateHaccpCertificateDto,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/cold-chain')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ColdChainController {
  constructor(private readonly coldChainService: ColdChainService) {}

  private requireTenantId(req: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  @Get('live')
  async getLiveStatus(@Req() req: AuthenticatedRequest): Promise<ReeferLiveStatus[]> {
    return this.coldChainService.getLiveReeferFleet(this.requireTenantId(req));
  }

  @Get('units')
  async listUnits(@Req() req: AuthenticatedRequest): Promise<ReeferUnit[]> {
    return this.coldChainService.listReeferUnits(this.requireTenantId(req));
  }

  @Post('units')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async createUnit(@Body() dto: CreateReeferUnitDto, @Req() req: AuthenticatedRequest): Promise<ReeferUnit> {
    return this.coldChainService.createReeferUnit(this.requireTenantId(req), dto);
  }

  @Post('telemetry')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR, UserRole.TECHNICIAN, UserRole.OPERATOR)
  async ingestTelemetry(
    @Body() payload: ReeferTelemetryPayload,
    @Req() req: AuthenticatedRequest,
  ): Promise<ReeferLiveStatus> {
    return this.coldChainService.ingestReeferTelemetry(this.requireTenantId(req), payload);
  }

  @Post('certificates/generate')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async generateCertificate(
    @Body() dto: GenerateHaccpCertificateDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ReeferHaccpCertificate> {
    return this.coldChainService.generateHaccpCertificate(this.requireTenantId(req), dto);
  }

  @Get('certificates')
  async listCertificates(
    @Req() req: AuthenticatedRequest,
    @Query('reeferUnitId') reeferUnitId?: string,
  ): Promise<ReeferHaccpCertificate[]> {
    return this.coldChainService.listHaccpCertificates(this.requireTenantId(req), reeferUnitId);
  }
}
