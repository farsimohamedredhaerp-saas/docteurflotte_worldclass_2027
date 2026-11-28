// Fichier : apps/api/src/copilot/copilot.controller.ts
import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CopilotService } from './copilot.service';
import { OllamaSovereignService } from './ollama-sovereign.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AskCopilotDto, ExecuteCopilotActionDto, RejectCopilotActionDto, TestInferenceDto } from './dto/copilot.dto';
import { CopilotResponse, CopilotInsightItem, CopilotActionSuggestion, UserRole } from '@docteurflotte/contracts';

@Controller('copilot')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CopilotController {
  constructor(
    private readonly copilotService: CopilotService,
    @Optional() private readonly ollamaSovereignService?: OllamaSovereignService,
  ) {}

  private requireTenantId(req?: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  private requireActorEmail(req?: AuthenticatedRequest): string {
    const actor = req?.user?.email || req?.user?.sub;
    if (!actor) {
      throw new UnauthorizedException('Identité utilisateur authentifiée requise.');
    }
    return actor;
  }

  @Get('ai-status')
  async getAiStatus() {
    return this.copilotService.getAiStatus();
  }

  @Get('ollama/status')
  async getOllamaStatus() {
    return this.copilotService.getAiStatus();
  }

  @Get('ai-logs')
  async getAiLogs() {
    return this.copilotService.getAiLogs();
  }

  @Post('test-inference')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async testInference(@Body() dto: TestInferenceDto) {
    return this.copilotService.testInference(dto);
  }

  @Post('query')
  async ask(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AskCopilotDto,
  ): Promise<CopilotResponse> {
    return this.copilotService.ask(dto, this.requireTenantId(req));
  }

  @Post('ask')
  async askAlias(
    @Body() dto: AskCopilotDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<CopilotResponse> {
    return this.copilotService.ask(dto, this.requireTenantId(req));
  }

  @Post('ocr/naftal')
  async processNaftalReceipt(@Body() body: { raw_text: string }) {
    if (!this.ollamaSovereignService) {
      return null;
    }
    return this.ollamaSovereignService.extractNaftalReceiptJson(body.raw_text);
  }

  @Get('insights')
  async getInsights(@Req() req: AuthenticatedRequest): Promise<CopilotInsightItem[]> {
    return this.copilotService.getInsights(this.requireTenantId(req));
  }

  @Get('actions/pending')
  async getPendingActions(@Req() req: AuthenticatedRequest): Promise<CopilotActionSuggestion[]> {
    return this.copilotService.getPendingActions(this.requireTenantId(req));
  }

  @Post('actions/:id/execute')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async executeAction(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ExecuteCopilotActionDto,
  ) {
    return this.copilotService.executeAction(
      id,
      dto.justification || 'Validation manuelle via le Copilote Décisionnel',
      this.requireTenantId(req),
      this.requireActorEmail(req),
    );
  }

  @Post('actions/:id/approve')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async approveAction(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ExecuteCopilotActionDto,
  ) {
    return this.copilotService.executeAction(
      id,
      dto.justification || 'Approbation explicite (Human-in-the-Loop)',
      this.requireTenantId(req),
      this.requireActorEmail(req),
    );
  }

  @Post('actions/:id/reject')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async rejectAction(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: RejectCopilotActionDto,
  ) {
    return this.copilotService.rejectAction(
      id,
      dto.reason || 'Rejeté par le gestionnaire',
      this.requireTenantId(req),
      this.requireActorEmail(req),
    );
  }
}
