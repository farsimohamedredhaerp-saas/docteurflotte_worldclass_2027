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
import { AuthService } from './auth.service';
import { RegisterTenantDto } from './dto/register-tenant.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateLocaleDto } from './dto/update-locale.dto';
import { JwtAuthGuard, AuthenticatedRequest } from './auth.guard';
import { AuthResponse, UserProfileResponse } from '@docteurflotte/contracts';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register-tenant')
  @HttpCode(HttpStatus.CREATED)
  async registerTenant(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: RegisterTenantDto,
  ): Promise<AuthResponse> {
    return this.authService.registerTenant(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: LoginDto,
  ): Promise<AuthResponse> {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: AuthenticatedRequest): Promise<UserProfileResponse> {
    const userId = req.user?.sub || '';
    const tenantId = req.user?.tenantId || req.tenantId || '';
    return this.authService.getProfile(userId, tenantId);
  }

  @Put('preferred-locale')
  @UseGuards(JwtAuthGuard)
  async updatePreferredLocale(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: UpdateLocaleDto,
  ): Promise<{ success: boolean; preferredLocale: string }> {
    const userId = req.user?.sub || '';
    const tenantId = req.user?.tenantId || req.tenantId || '';
    return this.authService.updatePreferredLocale(userId, tenantId, dto.locale);
  }
}
