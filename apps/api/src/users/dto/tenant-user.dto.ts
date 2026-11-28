import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '@docteurflotte/contracts';

export class CreateTenantUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  firstName: string;

  @IsString()
  @MinLength(2)
  lastName: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsString()
  @MinLength(8)
  temporaryPassword: string;

  @IsOptional()
  @IsString()
  preferredLocale?: string;
}

export class UpdateTenantUserRoleDto {
  @IsEnum(UserRole)
  role: UserRole;
}

export class UpdateTenantUserStatusDto {
  @IsBoolean()
  isActive: boolean;
}

