import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import {
  FleetRulResponse,
  MaintenanceFleetRulService,
} from './maintenance-fleet-rul.service';

@Controller('maintenance')
@UseGuards(JwtAuthGuard)
export class MaintenanceController {
  constructor(
    private readonly fleetRulService: MaintenanceFleetRulService,
  ) {}

  @Get('fleet-rul')
  async getFleetRul(
    @Req() req: AuthenticatedRequest,
    @Query('category') category?: string,
  ): Promise<FleetRulResponse> {
    return this.fleetRulService.getFleetRul(req.tenantId, category);
  }
}
