import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthSessionService } from './auth-session.service';
import { RegisterTenantDto } from './dto/register-tenant.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateLocaleDto } from './dto/update-locale.dto';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  RefreshTokenDto,
  ResetPasswordDto,
} from './dto/auth-session.dto';
import { JwtAuthGuard, AuthenticatedRequest } from './auth.guard';
import { AuthResponse, UserProfileResponse } from '@docteurflotte/contracts';

const REFRESH_COOKIE_NAME = 'df_refresh_token';

function extractCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authSessionService: AuthSessionService,
  ) {}

  private setRefreshCookie(res: Response | undefined, refreshToken: string): void {
    if (!res || typeof res.cookie !== 'function') return;
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/auth',
      maxAge: 30 * 24 * 3600 * 1000,
    });
  }

  private clearRefreshCookie(res: Response | undefined): void {
    if (!res || typeof res.clearCookie !== 'function') return;
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/auth',
    });
  }

  @Post('register-tenant')
  @HttpCode(HttpStatus.CREATED)
  async registerTenant(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: RegisterTenantDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const auth = await this.authService.registerTenant(dto);
    const refreshToken = await this.authSessionService.issueRefreshToken({
      tenantId: auth.tenant.id,
      userId: auth.user.id,
      userAgent: req?.headers?.['user-agent'],
      ipAddress: req?.ip,
    });
    this.setRefreshCookie(res, refreshToken);
    return { ...auth, refreshToken };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const auth = await this.authService.login(dto);
    const refreshToken = await this.authSessionService.issueRefreshToken({
      tenantId: auth.tenant.id,
      userId: auth.user.id,
      userAgent: req?.headers?.['user-agent'],
      ipAddress: req?.ip,
    });
    this.setRefreshCookie(res, refreshToken);
    return { ...auth, refreshToken };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refreshSession(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const cookieToken = extractCookieValue(req?.headers?.cookie, REFRESH_COOKIE_NAME);
    const rawToken = dto?.refreshToken || cookieToken || '';
    const rotated = await this.authSessionService.rotateRefreshToken(rawToken, {
      userAgent: req?.headers?.['user-agent'],
      ipAddress: req?.ip,
    });
    if (rotated.refreshToken) {
      this.setRefreshCookie(res, rotated.refreshToken);
    }
    return rotated;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean }> {
    const cookieToken = extractCookieValue(req?.headers?.cookie, REFRESH_COOKIE_NAME);
    await this.authSessionService.revokeRefreshToken(dto?.refreshToken || cookieToken);
    this.clearRefreshCookie(res);
    return { success: true };
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean }> {
    const result = await this.authSessionService.changePassword(
      req.user?.sub || '',
      req.tenantId,
      dto.currentPassword,
      dto.newPassword,
    );
    this.clearRefreshCookie(res);
    return result;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: ForgotPasswordDto,
  ): Promise<{ success: boolean; message: string }> {
    return this.authSessionService.requestPasswordReset(dto.email, dto.tenantSlug);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    dto: ResetPasswordDto,
  ): Promise<{ success: boolean }> {
    return this.authSessionService.resetPassword(dto.token, dto.newPassword);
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
