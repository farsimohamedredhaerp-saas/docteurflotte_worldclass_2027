import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { FleetRulResponse, MaintenanceFleetRulService } from './maintenance-fleet-rul.service';
import { CommissioningCheckResponse, LiveFramesResponse, MaintenanceLiveFramesService } from './maintenance-live-frames.service';
import { DtcDiagnosisItem, MaintenanceDtcCatalogService } from './maintenance-dtc-catalog.service';
import { DiagnosticsInsightsResponse, MaintenanceDiagnosticsInsightsService } from './maintenance-diagnostics-insights.service';
import { EnterpriseImpactResponse, MaintenanceEnterpriseImpactService } from './maintenance-enterprise-impact.service';

@Controller('maintenance')
@UseGuards(JwtAuthGuard)
export class MaintenanceController {
  constructor(
    private readonly fleetRulService: MaintenanceFleetRulService,
    private readonly liveFramesService: MaintenanceLiveFramesService,
    private readonly dtcCatalogService: MaintenanceDtcCatalogService,
    private readonly insightsService: MaintenanceDiagnosticsInsightsService,
    private readonly enterpriseImpactService: MaintenanceEnterpriseImpactService,
  ) {}

  @Get('fleet-rul')
  async getFleetRul(
    @Req() req: AuthenticatedRequest,
    @Query('category') category?: string,
  ): Promise<FleetRulResponse> {
    return this.fleetRulService.getFleetRul(req.tenantId, category);
  }

  @Get('live-frames')
  async getLiveFrames(
    @Req() req: AuthenticatedRequest,
    @Query('assetId') assetId?: string,
    @Query('limit') limit?: string,
  ): Promise<LiveFramesResponse> {
    return this.liveFramesService.getLiveFrames(req.tenantId, assetId, limit ? Number(limit) : 10);
  }
}
