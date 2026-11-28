import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FarmPropertiesService } from './services/farm-properties.service';
import { IrrigationPivotsService } from './services/irrigation-pivots.service';
import { HarvestCampaignsService } from './services/harvest-campaigns.service';
import {
  FarmProperty,
  CreateFarmPropertyDto,
  IrrigationPivot,
  CreateIrrigationPivotDto,
  IrrigationTelemetryLog,
  RecordIrrigationTelemetryDto,
  HarvestCampaignLog,
  RecordHarvestCampaignDto,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/agriculture')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SaharanAgricultureController {
  constructor(
    private readonly farmService: FarmPropertiesService,
    private readonly pivotService: IrrigationPivotsService,
    private readonly harvestService: HarvestCampaignsService,
  ) {}

  private requireTenantId(req: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  // 1. Domaines & Exploitations Agricoles
  @Get('farms')
  async listFarms(@Req() req: AuthenticatedRequest): Promise<FarmProperty[]> {
    return this.farmService.listFarms(this.requireTenantId(req));
  }

  @Post('farms')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async createFarm(@Body() dto: CreateFarmPropertyDto, @Req() req: AuthenticatedRequest): Promise<FarmProperty> {
    return this.farmService.createFarm(this.requireTenantId(req), dto);
  }

  @Get('farms/:id')
  async getFarm(@Param('id') id: string, @Req() req: AuthenticatedRequest): Promise<FarmProperty> {
    return this.farmService.getFarm(this.requireTenantId(req), id);
  }

  // 2. Pivots d'Irrigation & Forages Albien
  @Get('pivots')
  async listPivots(
    @Req() req: AuthenticatedRequest,
    @Query('farmId') farmId?: string,
  ): Promise<IrrigationPivot[]> {
    return this.pivotService.listPivots(this.requireTenantId(req), farmId);
  }

  @Post('pivots')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async createPivot(@Body() dto: CreateIrrigationPivotDto, @Req() req: AuthenticatedRequest): Promise<IrrigationPivot> {
    return this.pivotService.createPivot(this.requireTenantId(req), dto);
  }

  @Post('pivots/telemetry')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR, UserRole.TECHNICIAN, UserRole.OPERATOR)
  async recordTelemetry(
    @Body() dto: RecordIrrigationTelemetryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<IrrigationTelemetryLog> {
    return this.pivotService.recordTelemetry(this.requireTenantId(req), dto);
  }

  @Get('pivots/:id/telemetry')
  async listTelemetry(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
  ): Promise<IrrigationTelemetryLog[]> {
    return this.pivotService.listTelemetry(this.requireTenantId(req), id, limit ? Number(limit) : 50);
  }

  // 3. Campagnes Moisson-Battage
  @Get('harvest')
  async listHarvestLogs(
    @Req() req: AuthenticatedRequest,
    @Query('farmId') farmId?: string,
    @Query('year') year?: string,
  ): Promise<HarvestCampaignLog[]> {
    return this.harvestService.listHarvestLogs(this.requireTenantId(req), {
      farmId,
      year: year ? Number(year) : undefined,
    });
  }

  @Post('harvest')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.OPERATOR)
  async recordHarvest(
    @Body() dto: RecordHarvestCampaignDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<HarvestCampaignLog> {
    return this.harvestService.recordHarvest(this.requireTenantId(req), dto);
  }
}

