// Fichier : apps/api/src/workshop-voice/workshop-voice.controller.ts
import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { WorkshopVoiceService } from './workshop-voice.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { VoiceQueryDto, VoiceRouteResult, WorkshopDictionaryEntry } from './dto/workshop-voice.dto';

@Controller('api/v1/workshop-voice')
@UseGuards(JwtAuthGuard)
export class WorkshopVoiceController {
  constructor(private readonly voiceService: WorkshopVoiceService) {}

  private requireTenantId(req?: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  /**
   * Routeur Déterministe d'Atelier en Court-Circuit (< 400 ms).
   */
  @Post('transcribe-and-route')
  async routeVoice(
    @Req() req: AuthenticatedRequest,
    @Body() dto: VoiceQueryDto,
  ): Promise<VoiceRouteResult> {
    dto.tenantId = this.requireTenantId(req);
    return this.voiceService.processVoiceQuery(dto);
  }

  @Post('query')
  async queryVoice(
    @Req() req: AuthenticatedRequest,
    @Body() dto: VoiceQueryDto,
  ): Promise<VoiceRouteResult> {
    return this.routeVoice(req, dto);
  }

  /**
   * Récupère le glossaire phonétique mécanique Darja / Français de terrain.
   */
  @Get('dictionary')
  getDictionary(): WorkshopDictionaryEntry[] {
    return this.voiceService.getDictionary();
  }
}
