import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { UserRole } from '@docteurflotte/contracts';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { StorageCategory, StorageService, StoredObjectMetadata } from './storage.service';

const STORAGE_CATEGORIES = [
  'DVIR_PHOTO',
  'NAFTAL_TICKET',
  'ACCIDENT_PV',
  'FISCAL_G50',
  'OEM_MANUAL',
] as const;

export class RequestUploadUrlDto {
  @IsEnum(STORAGE_CATEGORIES)
  category: StorageCategory;

  @IsString()
  @MaxLength(200)
  filename: string;

  @IsString()
  contentType: string;

  @IsNumber()
  @Min(1)
  sizeBytes: number;
}

export class DirectUploadBase64Dto {
  @IsEnum(STORAGE_CATEGORIES)
  category: StorageCategory;

  @IsString()
  @MaxLength(200)
  filename: string;

  @IsString()
  contentType: string;

  @IsString()
  contentBase64: string;
}

@Controller('storage')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload-url')
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.FINANCIAL_CONTROLLER,
    UserRole.OPERATOR,
  )
  async createUploadUrl(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: RequestUploadUrlDto,
  ) {
    return this.storageService.createUploadUrl({
      tenantId: req.tenantId,
      uploadedBy: req.user?.sub,
      category: dto.category,
      filename: dto.filename,
      contentType: dto.contentType,
      sizeBytes: dto.sizeBytes,
    });
  }

  @Post('upload')
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.FLEET_MANAGER,
    UserRole.MAINTENANCE_SUPERVISOR,
    UserRole.TECHNICIAN,
    UserRole.FINANCIAL_CONTROLLER,
    UserRole.OPERATOR,
  )
  async uploadBase64(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: DirectUploadBase64Dto,
  ): Promise<StoredObjectMetadata> {
    const cleanB64 = dto.contentBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength === 0) {
      throw new BadRequestException('Contenu base64 vide ou invalide.');
    }
    return this.storageService.uploadBuffer({
      tenantId: req.tenantId,
      uploadedBy: req.user?.sub,
      category: dto.category,
      filename: dto.filename,
      contentType: dto.contentType,
      buffer,
    });
  }

  @Get('objects')
  async listObjects(
    @Req() req: AuthenticatedRequest,
    @Query('category') category?: StorageCategory,
  ): Promise<StoredObjectMetadata[]> {
    return this.storageService.listObjects(req.tenantId, category);
  }

  @Get('objects/:id/download-url')
  async getDownloadUrl(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.storageService.getDownloadUrl(req.tenantId, id);
  }
}

