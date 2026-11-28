import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { EngineRulesConfigService } from './engine-rules.service';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformAdminGuard } from '../admin/guards/platform-admin.guard';
import {
  EngineRuleCategory,
  EngineRuleCode,
  UpdateEngineRuleParamDto,
  UserRole,
} from '@docteurflotte/contracts';

@Controller('engine-rules')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EngineRulesConfigController {
  constructor(private readonly rulesService: EngineRulesConfigService) {}

  private resolveAuthorizedTenantId(req: AuthenticatedRequest): string {
    const tenantId = req?.tenantId || req?.user?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Contexte tenant authentifié manquant.');
    }
    return tenantId;
  }

  @Get()
  async listRules(
    @Req() req: AuthenticatedRequest,
    @Query('category') category?: EngineRuleCategory,
  ) {
    const tenantId = req.user?.role === UserRole.PLATFORM_ADMIN ? undefined : this.resolveAuthorizedTenantId(req);
    return this.rulesService.listRules(tenantId, category);
  }

  @Get('summary/fiscal')
  async getFiscalSummary(@Req() req: AuthenticatedRequest) {
    const tenantId = req.user?.role === UserRole.PLATFORM_ADMIN ? undefined : this.resolveAuthorizedTenantId(req);
    const [ras, guarantee, stampDuty, f20, vatForfeiture] = await Promise.all([
      this.rulesService.getFiscalRasParams(tenantId),
      this.rulesService.getGuaranteeWithholdingParams(tenantId),
      this.rulesService.getStampDutyParams(tenantId),
      this.rulesService.getF20FranchiseParams(tenantId),
      this.rulesService.getVatForfeitureParams(tenantId),
    ]);

    return {
      ras,
      guarantee,
      stampDuty,
      f20,
      vatForfeiture,
    };
  }

  @Get('summary/telematics')
  async getTelematicsSummary(@Req() req: AuthenticatedRequest) {
    const tenantId = req.user?.role === UserRole.PLATFORM_ADMIN ? undefined : this.resolveAuthorizedTenantId(req);
    const [cusum, ghostRefuel, cylinderHead, idleWaste, clutchSlip] = await Promise.all([
      this.rulesService.getTelematicsCusumParams(tenantId),
      this.rulesService.getGhostRefuelParams(tenantId),
      this.rulesService.getCylinderHeadParams(tenantId),
      this.rulesService.getIdleWasteParams(tenantId),
      this.rulesService.getClutchSlipParams(tenantId),
    ]);

    return {
      cusum,
      ghostRefuel,
      cylinderHead,
      idleWaste,
      clutchSlip,
    };
  }

  @Get('summary/regulatory')
  async getRegulatorySummary(@Req() req: AuthenticatedRequest) {
    const tenantId = req.user?.role === UserRole.PLATFORM_ADMIN ? undefined : this.resolveAuthorizedTenantId(req);
    const [enacta, drivingHours, coldChain] = await Promise.all([
      this.rulesService.getEnactaParams(tenantId),
      this.rulesService.getDrivingHoursParams(tenantId),
      this.rulesService.getColdChainParams(tenantId),
    ]);

    return {
      enacta,
      drivingHours,
      coldChain,
    };
  }

  @Get('summary/procurement')
  async getProcurementSummary(@Req() req: AuthenticatedRequest) {
    const tenantId = req.user?.role === UserRole.PLATFORM_ADMIN ? undefined : this.resolveAuthorizedTenantId(req);
    const [threeWayMatch, sparePartsSerial, odometerCheck] = await Promise.all([
      this.rulesService.getThreeWayMatchParams(tenantId),
      this.rulesService.getSparePartsSerialParams(tenantId),
      this.rulesService.getOdometerCheckParams(tenantId),
    ]);

    return {
      threeWayMatch,
      sparePartsSerial,
      odometerCheck,
    };
  }

  @Post('tenant')
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async setTenantParam(
    @Body() dto: UpdateEngineRuleParamDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const tenantId = this.resolveAuthorizedTenantId(req);
    return this.rulesService.setTenantParam(
      tenantId,
      dto.ruleCategory,
      dto.ruleCode,
      dto.paramKey,
      dto.paramValue,
      dto.description,
    );
  }

  @Post('superadmin')
  @UseGuards(PlatformAdminGuard)
  async setSuperAdminParam(
    @Body()
    dto: UpdateEngineRuleParamDto & { isLockedByLaw?: boolean },
  ) {
    return this.rulesService.setSuperAdminParam(
      dto.ruleCategory,
      dto.ruleCode,
      dto.paramKey,
      dto.paramValue,
      dto.isLockedByLaw || false,
      dto.description,
    );
  }

  @Delete('tenant/:ruleCode/:paramKey')
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async resetTenantParam(
    @Param('ruleCode') ruleCode: EngineRuleCode,
    @Param('paramKey') paramKey: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const tenantId = this.resolveAuthorizedTenantId(req);
    return this.rulesService.resetTenantParam(tenantId, ruleCode, paramKey);
  }
}
