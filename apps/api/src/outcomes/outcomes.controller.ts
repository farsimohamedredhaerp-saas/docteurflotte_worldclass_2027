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
  OutcomeCategory,
  OutcomeEvidenceLinkInput,
  OutcomesService,
  OutcomeStatus,
} from './outcomes.service';

@Controller('outcomes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OutcomesController {
  constructor(private readonly outcomesService: OutcomesService) {}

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
  async listOutcomes(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: OutcomeStatus,
    @Query('assetId') assetId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.outcomesService.listOutcomes(req.tenantId, {
      status,
      assetId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('expected')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async recordExpected(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      outcomeCategory: OutcomeCategory;
      assetId?: string | null;
      actionId?: string | null;
      decisionId?: string | null;
      workOrderId?: string | null;
      controlCaseId?: string | null;
      expectedValue: number;
      expectedUnit: string;
      expectedAssumptions?: Record<string, unknown>;
      summaryFr: string;
    },
  ) {
    return this.outcomesService.recordExpectedOutcome(req.tenantId, body);
  }

  @Post(':id/report')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async recordReported(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      reportedValue: number;
      reportedNotes: string;
      evidenceLinks?: OutcomeEvidenceLinkInput[];
    },
  ) {
    return this.outcomesService.recordReportedOutcome(
      req.tenantId,
      id,
      body,
      this.extractActor(req),
    );
  }

  @Post(':id/measure')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async recordMeasured(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      measuredValue: number;
      measuredSource: string;
      measuredMetrics?: Record<string, unknown>;
      evidenceLinks?: OutcomeEvidenceLinkInput[];
    },
  ) {
    return this.outcomesService.recordMeasuredOutcome(
      req.tenantId,
      id,
      body,
      this.extractActor(req),
    );
  }

  @Post(':id/verify')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async verifyOutcome(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      verifiedValue: number;
      repairVerifiedSuccessful: boolean;
      verificationNotes: string;
      evidenceLinks: OutcomeEvidenceLinkInput[];
    },
  ) {
    return this.outcomesService.verifyOutcome(req.tenantId, id, body, this.extractActor(req));
  }
}
