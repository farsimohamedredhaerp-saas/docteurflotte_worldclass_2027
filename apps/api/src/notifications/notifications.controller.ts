import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { UserRole } from '@docteurflotte/contracts';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { NotificationChannel, NotificationService } from './notification.service';

export class TestEnactaNotificationDto {
  @IsString()
  vehicleCode: string;

  @IsNumber()
  daysRemaining: number;

  @IsString()
  expiryDate: string;

  @IsArray()
  @IsString({ each: true })
  recipients: string[];

  @IsOptional()
  @IsEnum(['EMAIL', 'SMS', 'WHATSAPP'])
  channel?: NotificationChannel;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('logs')
  async listLogs(@Req() req: AuthenticatedRequest) {
    return this.notificationService.listLogs(req.tenantId);
  }

  @Post('enacta-alert')
  @Roles(UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER)
  async triggerEnactaAlert(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: TestEnactaNotificationDto,
  ) {
    return this.notificationService.notifyEnactaExpiry(req.tenantId, dto);
  }
}

