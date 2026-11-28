import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Req,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { MiningSitesService } from './services/mining-sites.service';
import { OtrTiresService } from './services/otr-tires.service';
import { DumperHaulingService } from './services/dumper-hauling.service';
import {
  CreateMiningSiteDto,
  CreateOtrTireDto,
  UpdateOtrTireTelemetryDto,
  RecordHaulingCycleDto,
  OtrTireStatus,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/mining')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MiningQuarriesController {
  constructor(
    private readonly sitesService: MiningSitesService,
    private readonly tiresService: OtrTiresService,
    private readonly haulingService: DumperHaulingService,
  ) {}

  private extractTenantId(req: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  // --- SITES MINIERS & CARRIÈRES ---
  @Get('sites')
  async listSites(@Req() req: AuthenticatedRequest) {
    return this.sitesService.listSites(this.extractTenantId(req));
  }

  @Post('sites')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async createSite(
    @Body() dto: CreateMiningSiteDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sitesService.createSite(this.extractTenantId(req), dto);
  }

  // --- PNEUMATIQUES HORS-ROUTE (OTR) ---
  @Get('tires')
  async listTires(
    @Query('assetId') assetId: string | undefined,
    @Query('status') status: OtrTireStatus | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tiresService.listTires(this.extractTenantId(req), { assetId, status });
  }

  @Post('tires')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async createTire(
    @Body() dto: CreateOtrTireDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tiresService.createTire(this.extractTenantId(req), dto);
  }

  @Post('tires/telemetry')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR, UserRole.TECHNICIAN, UserRole.OPERATOR)
  async updateTireTelemetry(
    @Body() dto: UpdateOtrTireTelemetryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tiresService.updateTireTelemetry(this.extractTenantId(req), dto);
  }

  // --- CYCLES DE ROULAGE & DÉTERMINISME TKPH ---
  @Get('cycles')
  async listCycles(
    @Query('siteId') siteId: string | undefined,
    @Query('assetId') assetId: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.haulingService.listCycles(this.extractTenantId(req), {
      siteId,
      assetId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('cycles')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.OPERATOR)
  async recordCycle(
    @Body() dto: RecordHaulingCycleDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.haulingService.recordCycle(this.extractTenantId(req), dto);
  }
}

