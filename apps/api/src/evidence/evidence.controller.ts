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
import { OperationalEvidenceService } from './operational-evidence.service';

@Controller('api/v1/evidence')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EvidenceController {
  constructor(private readonly evidenceService: OperationalEvidenceService) {}

  @Get()
  async listEvidence(
    @Req() req: AuthenticatedRequest,
    @Query('assetId') assetId?: string,
    @Query('status') validationStatus?: string,
    @Query('limit') limit?: string,
  ) {
    return this.evidenceService.listEvidence(req.tenantId, {
      assetId,
      validationStatus,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post(':id/verify')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.FINANCIAL_CONTROLLER,
  )
  async verifyEvidence(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { notes?: string },
  ) {
    const email = req.user?.email;
    if (!email) {
      throw new UnauthorizedException('Identité du vérificateur authentifiée requise.');
    }
    return this.evidenceService.verifyEvidence(
      req.tenantId,
      id,
      { userId: req.user?.sub, email },
      body?.notes,
    );
  }

  @Get('quarantine')
  async listQuarantine(
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
  ) {
    return this.evidenceService.listQuarantinedTelemetry(
      req.tenantId,
      limit ? Number(limit) : undefined,
    );
  }

  @Post('telemetry/:assetId/staleness-check')
  async evaluateStaleness(
    @Req() req: AuthenticatedRequest,
    @Param('assetId') assetId: string,
    @Body() body: { thresholdMinutes?: number },
  ) {
    return this.evidenceService.evaluateStaleTelemetry(
      req.tenantId,
      assetId,
      body?.thresholdMinutes,
    );
  }
}
