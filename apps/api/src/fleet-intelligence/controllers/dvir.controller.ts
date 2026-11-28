import { Body, Controller, Get, Param, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { DvirService } from '../services/dvir.service';
import { AuthenticatedRequest, JwtAuthGuard } from '../../auth/auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import {
  DVIRInspectionReport,
  DVIRResolveBlockDto,
  DVIRResolveBlockResult,
  DVIRSubmissionDto,
  DVIRSyncBatchDto,
  DVIRSyncBatchResult,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('api/v1/dvir')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DvirController {
  constructor(private readonly dvirService: DvirService) {}

  private extractTenantId(req?: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié obligatoire.');
    }
    return tenantId;
  }

  @Post('submit')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.OPERATOR,
  )
  async submitReport(
    @Body() dto: DVIRSubmissionDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<DVIRInspectionReport> {
    const resolvedTenantId = this.extractTenantId(req);
    return this.dvirService.submitReport(dto, resolvedTenantId);
  }

  @Post('sync-batch')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.OPERATOR,
  )
  async syncOfflineBatch(
    @Body() dto: DVIRSyncBatchDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<DVIRSyncBatchResult> {
    const resolvedTenantId = this.extractTenantId(req);
    return this.dvirService.syncOfflineReports(dto, resolvedTenantId);
  }

  @Post('resolve-block')
  @Roles(
    UserRole.PLATFORM_ADMIN,
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
  )
  async resolveBlock(
    @Body() dto: DVIRResolveBlockDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<DVIRResolveBlockResult> {
    const resolvedTenantId = this.extractTenantId(req);
    return this.dvirService.resolveDvirBlock(
      dto.assetId,
      dto.workOrderId,
      resolvedTenantId,
      dto.resolutionNotes,
    );
  }

  @Get('status/:assetId')
  async getAssetDvirStatus(
    @Param('assetId') assetId: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<{
    assetId: string;
    isBlockedByDvir: boolean;
    latestReport?: DVIRInspectionReport;
  }> {
    const resolvedTenantId = this.extractTenantId(req);
    const reports = await this.dvirService.getReportsByAsset(assetId, resolvedTenantId);
    const latest = reports.length > 0 ? reports[0] : undefined;
    return {
      assetId,
      isBlockedByDvir: latest ? latest.hasCriticalFailures : false,
      latestReport: latest,
    };
  }

  @Get('reports')
  async getReports(
    @Query('tenantId') _ignoredTenantId?: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<DVIRInspectionReport[]> {
    const resolvedTenantId = this.extractTenantId(req);
    return this.dvirService.getRecentReports(resolvedTenantId);
  }
}
