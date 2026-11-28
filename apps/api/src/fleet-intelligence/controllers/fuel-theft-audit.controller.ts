import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  NotFoundException,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../../auth/auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import {
  CusumLegalClerkService,
  FuelIncidentEvaluationInput,
} from '../services/cusum-legal-clerk.service';
import {
  BilingualLegalAuditReport,
  PreComputedContextGraphPayload,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/fleet-intelligence/fuel-theft')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.PLATFORM_ADMIN,
  UserRole.TENANT_ADMIN,
  UserRole.FLEET_MANAGER,
  UserRole.MAINTENANCE_SUPERVISOR,
  UserRole.FINANCIAL_CONTROLLER,
)
export class FuelTheftAuditController {
  constructor(private readonly clerkService: CusumLegalClerkService) {}

  /**
   * Évalue un incident de carburant avec correction de dévers Valhalla et génère un PV bilingue opposable
   */
  @Post('evaluate')
  @HttpCode(HttpStatus.OK)
  async evaluateIncident(
    @Body() payload: FuelIncidentEvaluationInput,
    @Req() req: AuthenticatedRequest,
  ): Promise<BilingualLegalAuditReport> {
    return this.clerkService.generateAuditReport(payload, req?.tenantId);
  }

  /**
   * Génère uniquement le graphe pré-calculé (Deterministic Pre-Computed Context Graph)
   */
  @Post('graph')
  @HttpCode(HttpStatus.OK)
  generatePreComputedGraph(
    @Body() payload: FuelIncidentEvaluationInput,
  ): PreComputedContextGraphPayload {
    return this.clerkService.buildPreComputedGraph(payload);
  }

  /**
   * Liste l'ensemble des rapports d'audit juridique CUSUM générés
   */
  @Get('reports')
  async listReports(@Req() req: AuthenticatedRequest): Promise<BilingualLegalAuditReport[]> {
    return this.clerkService.listReports(req?.tenantId);
  }

  /**
   * Récupère un rapport d'audit spécifique par son identifiant scellé HMAC
   */
  @Get('reports/:id')
  async getReportById(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<BilingualLegalAuditReport> {
    const report = await this.clerkService.getReportById(id, req?.tenantId);
    if (!report) {
      throw new NotFoundException(`Rapport d'audit CUSUM introuvable : ${id}`);
    }
    return report;
  }
}

