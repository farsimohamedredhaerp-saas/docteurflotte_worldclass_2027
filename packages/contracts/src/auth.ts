import { ActivityPack, Tenant, TenantStatus } from './tenant';
import { DataOrigin } from './assets';

export enum UserRole {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  TENANT_ADMIN = 'TENANT_ADMIN',
  FLEET_MANAGER = 'FLEET_MANAGER',
  MAINTENANCE_SUPERVISOR = 'MAINTENANCE_SUPERVISOR',
  TECHNICIAN = 'TECHNICIAN',
  FINANCIAL_CONTROLLER = 'FINANCIAL_CONTROLLER',
  OPERATOR = 'OPERATOR',
}

export interface AuthUser {
  id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  preferredLocale?: string;
}

export interface RegisterTenantDto {
  companyName: string;
  adminEmail: string;
  adminPassword: string;
  adminFirstName: string;
  adminLastName: string;
  activityPack: ActivityPack;
  countryCode?: string;
  currency?: string;
  preferredLocale?: string;
}

export interface LoginDto {
  email: string;
  password: string;
  tenantSlug?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  user: AuthUser;
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: TenantStatus;
    activityPack: ActivityPack;
    isSetupCompleted: boolean;
    dataOrigin?: DataOrigin;
  };
}

export interface CreateTenantUserDto {
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  temporaryPassword: string;
  preferredLocale?: string;
}

export interface UpdateTenantUserRoleDto {
  role: UserRole;
}

export interface UpdateTenantUserStatusDto {
  isActive: boolean;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordDto {
  email: string;
  tenantSlug?: string;
}

export interface ResetPasswordDto {
  token: string;
  newPassword: string;
}

export interface UserProfileResponse {
  user: AuthUser;
  tenant: Tenant & {
    is_setup_completed?: boolean;
    measurement_system?: string;
  };
}

export interface JwtPayload {
  sub: string; // user id
  tenantId: string;
  email: string;
  role: UserRole;
  preferredLocale?: string;
  iat?: number;
  exp?: number;
}
