import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { AssetsService } from './assets.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { RecordMeterReadingDto } from './dto/record-meter-reading.dto';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Asset, AssetCategory, MeterReading, MeterReadingResponse, UserRole } from '@docteurflotte/contracts';

@Controller('assets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Post()
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR, UserRole.PLATFORM_ADMIN)
  async createAsset(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: CreateAssetDto,
  ): Promise<Asset> {
    return this.assetsService.createAsset(req.tenantId, dto, {
      actorRole: req.user?.role,
      actorEmail: req.user?.email,
    });
  }

  @Get()
  async listAssets(
    @Req() req: AuthenticatedRequest,
    @Query('category') category?: AssetCategory,
  ): Promise<Asset[]> {
    return this.assetsService.listAssets(req.tenantId, category);
  }

  @Get(':id')
  async getAssetById(@Req() req: AuthenticatedRequest, @Param('id') id: string): Promise<Asset> {
    return this.assetsService.getAssetById(req.tenantId, id);
  }

  @Put(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async updateAsset(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: Partial<CreateAssetDto>,
  ): Promise<Asset> {
    return this.assetsService.updateAsset(req.tenantId, id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async deleteAsset(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<{ success: boolean }> {
    return this.assetsService.deleteAsset(req.tenantId, id);
  }

  @Post(':id/readings')
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.OPERATOR,
  )
  async recordMeterReading(
    @Req() req: AuthenticatedRequest,
    @Param('id') assetId: string,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: RecordMeterReadingDto,
  ): Promise<MeterReadingResponse> {
    return this.assetsService.recordMeterReading(req.tenantId, assetId, dto);
  }

  @Get(':id/readings')
  async listMeterReadings(
    @Req() req: AuthenticatedRequest,
    @Param('id') assetId: string,
  ): Promise<MeterReading[]> {
    return this.assetsService.listMeterReadings(req.tenantId, assetId);
  }
}
