import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUser, UserRole } from '@docteurflotte/contracts';
import { DatabaseService } from '../database/database.service';
import { PasswordService } from '../auth/password.service';
import { CreateTenantUserDto } from './dto/tenant-user.dto';

const ALLOWED_TENANT_ROLES = new Set<UserRole>([
  UserRole.TENANT_ADMIN,
  UserRole.FLEET_MANAGER,
  UserRole.MAINTENANCE_SUPERVISOR,
  UserRole.TECHNICIAN,
  UserRole.FINANCIAL_CONTROLLER,
  UserRole.OPERATOR,
]);

@Injectable()
export class UsersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
  ) {}

  private mapUserRow(row: any): AuthUser {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.role as UserRole,
      isActive: Boolean(row.is_active),
      preferredLocale: row.preferred_locale || 'fr',
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    };
  }

  private assertAssignableRole(role: UserRole): void {
    if (role === UserRole.PLATFORM_ADMIN || !ALLOWED_TENANT_ROLES.has(role)) {
      throw new ForbiddenException(
        `Attribution du rôle ${role} interdite au niveau tenant.`,
      );
    }
  }

  async listUsers(tenantId: string): Promise<AuthUser[]> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, tenant_id, email, first_name, last_name, role, is_active, preferred_locale, created_at
         FROM users
         ORDER BY created_at ASC`,
      );
      return res.rows.map((r: any) => this.mapUserRow(r));
    });
  }

  async createUser(tenantId: string, dto: CreateTenantUserDto): Promise<AuthUser> {
    this.assertAssignableRole(dto.role);

    const strength = this.passwordService.validateStrength(dto.temporaryPassword);
    if (!strength.isValid) {
      throw new BadRequestException(strength.message);
    }

    const passwordHash = await this.passwordService.hashPassword(dto.temporaryPassword);
    const preferredLocale =
      dto.preferredLocale && ['fr', 'ar', 'en'].includes(dto.preferredLocale)
        ? dto.preferredLocale
        : 'fr';

    try {
      return await this.databaseService.withTenantContext(tenantId, async (client) => {
        const res = await client.query(
          `INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role, is_active, preferred_locale)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7)
           RETURNING id, tenant_id, email, first_name, last_name, role, is_active, preferred_locale, created_at`,
          [
            tenantId,
            dto.email.toLowerCase().trim(),
            passwordHash,
            dto.firstName.trim(),
            dto.lastName.trim(),
            dto.role,
            preferredLocale,
          ],
        );
        return this.mapUserRow(res.rows[0]);
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('uq_tenant_user_email') || msg.includes('duplicate key')) {
        throw new ConflictException('Un collaborateur avec cet email existe déjà dans cette organisation.');
      }
      throw err;
    }
  }

  async updateUserRole(
    tenantId: string,
    actorUserId: string,
    targetUserId: string,
    nextRole: UserRole,
  ): Promise<AuthUser> {
    this.assertAssignableRole(nextRole);

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const currentRes = await client.query(
        `SELECT id, role, is_active FROM users WHERE id = $1`,
        [targetUserId],
      );
      if (currentRes.rowCount === 0) {
        throw new NotFoundException('Utilisateur introuvable dans cette organisation.');
      }

      const target = currentRes.rows[0];
      if (target.role === UserRole.TENANT_ADMIN && nextRole !== UserRole.TENANT_ADMIN) {
        if (targetUserId === actorUserId) {
          throw new BadRequestException('Vous ne pouvez pas rétrograder votre propre compte administrateur.');
        }
        const adminCountRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM users WHERE role = $1 AND is_active = TRUE`,
          [UserRole.TENANT_ADMIN],
        );
        if ((adminCountRes.rows[0]?.cnt ?? 0) <= 1) {
          throw new BadRequestException('Impossible de rétrograder le dernier administrateur actif du tenant.');
        }
      }

      const updated = await client.query(
        `UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2
         RETURNING id, tenant_id, email, first_name, last_name, role, is_active, preferred_locale, created_at`,
        [nextRole, targetUserId],
      );
      return this.mapUserRow(updated.rows[0]);
    });
  }

  async updateUserStatus(
    tenantId: string,
    actorUserId: string,
    targetUserId: string,
    isActive: boolean,
  ): Promise<AuthUser> {
    if (!isActive && targetUserId === actorUserId) {
      throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte.');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const currentRes = await client.query(
        `SELECT id, role, is_active FROM users WHERE id = $1`,
        [targetUserId],
      );
      if (currentRes.rowCount === 0) {
        throw new NotFoundException('Utilisateur introuvable dans cette organisation.');
      }

      const target = currentRes.rows[0];
      if (!isActive && target.role === UserRole.TENANT_ADMIN && target.is_active) {
        const adminCountRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM users WHERE role = $1 AND is_active = TRUE`,
          [UserRole.TENANT_ADMIN],
        );
        if ((adminCountRes.rows[0]?.cnt ?? 0) <= 1) {
          throw new BadRequestException('Impossible de désactiver le dernier administrateur actif du tenant.');
        }
      }

      const updated = await client.query(
        `UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2
         RETURNING id, tenant_id, email, first_name, last_name, role, is_active, preferred_locale, created_at`,
        [isActive, targetUserId],
      );

      if (!isActive) {
        await client.query(
          `UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [targetUserId],
        );
      }

      return this.mapUserRow(updated.rows[0]);
    });
  }
}

