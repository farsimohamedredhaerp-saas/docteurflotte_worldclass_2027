// Fichier : apps/api/src/sovereign-rag/sovereign-rag.controller.ts
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SovereignRagService } from './sovereign-rag.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformAdminGuard } from '../admin/guards/platform-admin.guard';
import { UserRole } from '@docteurflotte/contracts';
import {
  IngestKnowledgeItemDto,
  KnowledgeQueryResponse,
  QueryKnowledgeDto,
} from './dto/sovereign-rag.dto';

@Controller('api/v1/sovereign-rag')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SovereignRagController {
  constructor(private readonly ragService: SovereignRagService) {}

  private requireTenantId(req?: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié requis.');
    }
    return tenantId;
  }

  /**
   * Recherche Hybride RRF (BM25 + Trigrammes + Spécifications JSONB).
   */
  @Post('query')
  async query(
    @Req() req: AuthenticatedRequest,
    @Body() dto: QueryKnowledgeDto,
  ): Promise<KnowledgeQueryResponse> {
    return this.ragService.searchHybrid(dto, this.requireTenantId(req));
  }

  /**
   * Extraction directe de spécifications déterministes (sans LLM).
   */
  @Get('specs')
  async getSpecs(
    @Query('manufacturer') manufacturer: string,
    @Query('subsystem') subsystem: string,
    @Query('modelSeries') modelSeries?: string,
  ) {
    return this.ragService.getExactSpecs(manufacturer, subsystem, modelSeries);
  }

  /**
   * Injection manuelle d'une nouvelle fiche technique ou procédure atelier.
   */
  @Post('ingest')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async ingest(@Req() req: AuthenticatedRequest, @Body() dto: IngestKnowledgeItemDto) {
    if (req.user?.role !== UserRole.PLATFORM_ADMIN) {
      dto.tenant_id = this.requireTenantId(req);
    }
    const id = await this.ragService.ingestItem(dto);
    return { success: true, id };
  }

  /**
   * Amorçage initial du coffre-fort avec les manuels officiels algériens (Kerax, Shacman, Actros, ENACTA).
   */
  @Post('seed')
  @UseGuards(PlatformAdminGuard)
  async seed() {
    return this.ragService.seedKnowledgeVault();
  }

  /**
   * Statistiques globales du coffre-fort souverain.
   */
  @Get('stats')
  async getStats() {
    return this.ragService.getVaultStats();
  }
}

