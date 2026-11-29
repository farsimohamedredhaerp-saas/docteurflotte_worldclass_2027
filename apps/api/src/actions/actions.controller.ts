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
  ActionLifecycleService,
  CreateOperationalActionInput,
  OperationalActionStatus,
} from './action-lifecycle.service';
import { TransactionalOutboxService } from './transactional-outbox.service';

@Controller('actions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ActionsController {
  constructor(
    private readonly actionService: ActionLifecycleService,
    private readonly outboxService: TransactionalOutboxService,
  ) {}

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
  async listActions(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: OperationalActionStatus,
    @Query('workOrderId') workOrderId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.actionService.listActions(req.tenantId, {
      status,
      workOrderId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post()
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async createAction(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateOperationalActionInput,
  ) {
    return this.actionService.createAction(req.tenantId, dto, this.extractActor(req));
  }

  @Post(':id/transition')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.OPERATOR,
  )
  async transitionAction(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      targetStatus: OperationalActionStatus;
      businessEventRef?: string;
      evidenceRefs?: Record<string, unknown>[];
      noteFr?: string;
      failureReason?: string;
      notifyRecipients?: string[];
    },
  ) {
    return this.actionService.transitionAction(req.tenantId, id, body, this.extractActor(req));
  }

  @Get('outbox/health')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async getOutboxHealth(@Req() req: AuthenticatedRequest) {
    return this.outboxService.getOutboxHealthStats(req.tenantId);
  }

  @Post('outbox/process')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async processOutboxBatch(
    @Req() req: AuthenticatedRequest,
    @Body() body: { limit?: number } = {},
  ) {
    return this.outboxService.processPendingBatch(req.tenantId, { limit: body.limit });
  }

  @Post('outbox/dlq/:id/requeue')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN)
  async requeueDeadLetter(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.outboxService.requeueDeadLetter(req.tenantId, id);
  }
}
