import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { TenantsService } from './tenants.service';
import { TenantSetupDto } from './dto/tenant-setup.dto';
import { UpdateTenantSettingsDto } from './dto/update-tenant-settings.dto';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  PurgeDemoDataResponse,
  TenantSettings,
  TenantSetupResponse,
  UserRole,
} from '@docteurflotte/contracts';
import { RegulatoryStudioService } from '../regulatory-studio/regulatory-studio.service';
import { RegimeArbitrageDto } from '../regulatory-studio/dto/regulatory-studio.dto';
import { RegimeArbitrageEvaluation } from '@docteurflotte/decision-engine';

@Controller('tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TenantsController {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly regulatoryStudioService: RegulatoryStudioService,
  ) { }

  @Post('setup')
  @Roles(UserRole.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  async completeSetup(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: TenantSetupDto,
  ): Promise<TenantSetupResponse> {
    return this.tenantsService.completeSetup(req.tenantId, dto);
  }

  @Get('current')
  async getCurrent(@Req() req: AuthenticatedRequest) {
    return this.tenantsService.getCurrentTenant(req.tenantId);
  }

  @Get('settings')
  async getSettings(@Req() req: AuthenticatedRequest): Promise<TenantSettings> {
    const data = await this.tenantsService.getCurrentTenant(req.tenantId);
    return data.settings;
  }

  @Put('settings')
  @Roles(UserRole.TENANT_ADMIN)
  async updateSettings(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: UpdateTenantSettingsDto,
  ): Promise<TenantSettings> {
    return this.tenantsService.updateSettings(req.tenantId, dto);
  }

  @Post('purge-demo')
  @Roles(UserRole.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  async purgeDemo(@Req() req: AuthenticatedRequest): Promise<PurgeDemoDataResponse> {
    return this.tenantsService.purgeDemoData(req.tenantId);
  }

  /**
   * Simuler l'arbitrage prescriptif des 4 régimes fiscaux pour une organisation connectée
   */
  @Post('arbitrage-regimes')
  @HttpCode(HttpStatus.OK)
  async simulateRegimeArbitrage(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: RegimeArbitrageDto,
  ): Promise<RegimeArbitrageEvaluation> {
    const fiscalYear = dto.fiscalYear || new Date().getFullYear();
    return this.regulatoryStudioService.evaluateRegimeArbitrage({
      ...dto,
      fiscalYear,
    });
  }
}
