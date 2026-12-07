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
import { LearningService } from './learning.service';

@Controller('learning')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  private extractActor(req: AuthenticatedRequest): { userId: string; email?: string } {
    if (!req.tenantId || !req.user?.sub) {
      throw new UnauthorizedException('Identité utilisateur authentifiée requise.');
    }
    return {
      userId: req.user.sub,
      email: req.user.email,
    };
  }

  @Get('reviews')
  async listReviews(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.learningService.listReviews(req.tenantId, {
      status,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Post('reviews')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async createReview(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      outcomeId: string;
      componentDomain: string;
      rootCauseCategory: string;
      rootCauseAnalysisFr: string;
      lessonsLearnedFr: string;
      improvementProposals?: Record<string, unknown>[];
    },
  ) {
    return this.learningService.createPostInterventionReview(
      req.tenantId,
      body,
      this.extractActor(req),
    );
  }

  @Post('reviews/:id/validate')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async validateReview(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.learningService.validateReview(req.tenantId, id, this.extractActor(req));
  }

  @Get('rule-changes')
  async listRuleChanges(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('ruleId') ruleId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.learningService.listRuleChanges(req.tenantId, {
      status,
      ruleId,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Post('rule-changes')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async proposeRuleChange(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      outcomeId: string;
      reviewId?: string | null;
      ruleId: string;
      proposedRuleVersion: string;
      proposedChanges: Record<string, unknown>;
      justificationFr: string;
      originSource?: 'HUMAN_REVIEW' | 'AI_ASSISTED_HUMAN_REVIEW';
    },
  ) {
    return this.learningService.proposeRuleChange(req.tenantId, body, this.extractActor(req));
  }

  @Post('rule-changes/:id/decide')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async decideRuleChange(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED'; notesFr: string },
  ) {
    return this.learningService.decideRuleChange(req.tenantId, id, body, this.extractActor(req));
  }

  @Get('recurring-failures')
  async getRecurringFailures(
    @Req() req: AuthenticatedRequest,
    @Query('minOccurrences') minOccurrences?: string,
  ) {
    return this.learningService.identifyRecurringFailures(
      req.tenantId,
      minOccurrences ? parseInt(minOccurrences, 10) : 2,
    );
  }

  @Get('historical-comparison')
  async getHistoricalComparison(
    @Req() req: AuthenticatedRequest,
    @Query('ruleId') ruleId?: string,
  ) {
    return this.learningService.getHistoricalComparison(req.tenantId, ruleId || '');
  }
}
