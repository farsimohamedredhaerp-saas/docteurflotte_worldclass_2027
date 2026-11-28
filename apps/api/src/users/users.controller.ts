import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { AuthUser, UserRole } from '@docteurflotte/contracts';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  CreateTenantUserDto,
  UpdateTenantUserRoleDto,
  UpdateTenantUserStatusDto,
} from './dto/tenant-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async listUsers(@Req() req: AuthenticatedRequest): Promise<AuthUser[]> {
    return this.usersService.listUsers(req.tenantId);
  }

  @Post()
  async createUser(
    @Req() req: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: CreateTenantUserDto,
  ): Promise<AuthUser> {
    return this.usersService.createUser(req.tenantId, dto);
  }

  @Patch(':id/role')
  async updateUserRole(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: UpdateTenantUserRoleDto,
  ): Promise<AuthUser> {
    return this.usersService.updateUserRole(req.tenantId, req.user?.sub || '', id, dto.role);
  }

  @Patch(':id/status')
  async updateUserStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    dto: UpdateTenantUserStatusDto,
  ): Promise<AuthUser> {
    return this.usersService.updateUserStatus(req.tenantId, req.user?.sub || '', id, dto.isActive);
  }
}

