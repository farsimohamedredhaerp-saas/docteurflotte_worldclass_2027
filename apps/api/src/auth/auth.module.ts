import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthSessionService } from './auth-session.service';
import { AuthController } from './auth.controller';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { JwtAuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { PlatformAdminGuard } from '../admin/guards/platform-admin.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthSessionService, PasswordService, TokenService, JwtAuthGuard, RolesGuard, PlatformAdminGuard],
  exports: [AuthService, AuthSessionService, PasswordService, TokenService, JwtAuthGuard, RolesGuard, PlatformAdminGuard],
})
export class AuthModule {}
