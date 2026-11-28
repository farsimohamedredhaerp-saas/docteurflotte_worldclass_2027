import { Controller, Post, Get, Body, Param, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { QwenOrchestratorService } from './services/qwen-orchestrator.service';
import { DraftActionManagerService } from './services/draft-action-manager.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '@docteurflotte/contracts';

@Controller('api/v1/copilot')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiOrchestratorController {
  constructor(
    private readonly orchestrator: QwenOrchestratorService,
    private readonly draftManager: DraftActionManagerService,
  ) {}

  private requireActorId(req: AuthenticatedRequest): string {
    const actor = req?.user?.email || req?.user?.sub;
    if (!actor) {
      throw new UnauthorizedException('Identité opérateur authentifiée requise.');
    }
    return actor;
  }

  @Post('orchestrate')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async handleCommand(
    @Body() body: { prompt: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const operatorId = this.requireActorId(req);
    return this.orchestrator.processOperatorPrompt(body.prompt, operatorId, req.tenantId);
  }

  @Post('commit/:draftId')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async commitPendingAction(
    @Param('draftId') draftId: string,
    @Body() _body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    const approverId = this.requireActorId(req);
    return this.draftManager.commitDraft(draftId, approverId, req.tenantId);
  }

  @Post('reject/:draftId')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
  )
  async rejectPendingAction(
    @Param('draftId') draftId: string,
    @Body() body: { reason?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const actorId = this.requireActorId(req);
    return this.draftManager.rejectDraft(draftId, actorId, body.reason, req.tenantId);
  }

  @Get('drafts/pending')
  async getPendingDrafts(@Req() req: AuthenticatedRequest) {
    return this.draftManager.getPendingDrafts(req.tenantId);
  }
}

