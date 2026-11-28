import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { EcoDrivingService } from '../services/eco-driving.service';
import { FleetEcoSummary } from '@docteurflotte/contracts';
import { JwtAuthGuard, AuthenticatedRequest } from '../../auth/auth.guard';

@Controller('api/v1/eco-driving')
@UseGuards(JwtAuthGuard)
export class EcoDrivingController {
  constructor(private readonly ecoDrivingService: EcoDrivingService) {}

  @Get('summary')
  async getSummary(@Req() req: AuthenticatedRequest): Promise<FleetEcoSummary> {
    return this.ecoDrivingService.getFleetSummary(req.tenantId);
  }
}
