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
import { TmdDriversService } from './services/tmd-drivers.service';
import { TankerCompartmentsService } from './services/tanker-compartments.service';
import { TmdMissionsService } from './services/tmd-missions.service';
import {
  CreateTmdDriverCertificationDto,
  CreateFuelTankerCompartmentDto,
  UpdateCompartmentTelemetryDto,
  CreateTmdTransportMissionDto,
  TmdMissionStatus,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/tmd')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TmdAdrController {
  constructor(
    private readonly driversService: TmdDriversService,
    private readonly compartmentsService: TankerCompartmentsService,
    private readonly missionsService: TmdMissionsService,
  ) {}

  private extractTenantId(req: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  // --- HABILITATIONS & BREVETS CHAUFFEURS TMD ---
  @Get('drivers')
  async listDrivers(@Req() req: AuthenticatedRequest) {
    return this.driversService.listCertifications(this.extractTenantId(req));
  }

  @Post('drivers')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async createDriverCert(
    @Body() dto: CreateTmdDriverCertificationDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.driversService.createCertification(this.extractTenantId(req), dto);
  }

  // --- COMPARTIMENTS CITERNES HYDROCARBURES ---
  @Get('compartments')
  async listCompartments(
    @Query('assetId') assetId: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.compartmentsService.listCompartments(this.extractTenantId(req), assetId);
  }

  @Post('compartments')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async createCompartment(
    @Body() dto: CreateFuelTankerCompartmentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.compartmentsService.createCompartment(this.extractTenantId(req), dto);
  }

  @Post('compartments/telemetry')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR, UserRole.TECHNICIAN, UserRole.OPERATOR)
  async updateCompartmentTelemetry(
    @Body() dto: UpdateCompartmentTelemetryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.compartmentsService.updateCompartmentTelemetry(this.extractTenantId(req), dto);
  }

  // --- MISSIONS TMD & SÉCURITÉ VANNES ---
  @Get('missions')
  async listMissions(
    @Query('assetId') assetId: string | undefined,
    @Query('status') status: TmdMissionStatus | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.missionsService.listMissions(this.extractTenantId(req), { assetId, status });
  }

  @Post('missions')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.OPERATOR)
  async createMission(
    @Body() dto: CreateTmdTransportMissionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.missionsService.createMission(this.extractTenantId(req), dto);
  }

  @Post('missions/:id/valve-event')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.OPERATOR)
  async recordValveEvent(
    @Param('id') missionId: string,
    @Body('isWithinAuthorizedGeofence') isAuthorized: boolean,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.missionsService.recordValveOpening(
      this.extractTenantId(req),
      missionId,
      Boolean(isAuthorized),
    );
  }
}

