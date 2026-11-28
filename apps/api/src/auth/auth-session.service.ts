import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  AuthResponse,
  AuthUser,
  TenantStatus,
  UserRole,
} from '@docteurflotte/contracts';
import { DatabaseService } from '../database/database.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

const REFRESH_TTL_DAYS = 30;
const RESET_TTL_MINUTES = 30;
const DEFAULT_ACCESS_TTL_SECONDS = 900; // 15 minutes quand rotation refresh active

@Injectable()
export class AuthSessionService {
  private readonly logger = new Logger(AuthSessionService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
  ) {}

  hashOpaqueToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  getAccessTtlSeconds(): number {
    const raw = Number(process.env.JWT_ACCESS_TTL_SECONDS);
    return Number.isFinite(raw) && raw >= 60 ? Math.floor(raw) : DEFAULT_ACCESS_TTL_SECONDS;
  }

  async issueRefreshToken(params: {
    tenantId: string;
    userId: string;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<string> {
    const rawToken = crypto.randomBytes(48).toString('base64url');
    const tokenHash = this.hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 3600 * 1000);

    await this.databaseService.withTenantContext(params.tenantId, async (client) => {
      await client.query(
        `INSERT INTO auth_refresh_tokens (tenant_id, user_id, token_hash, expires_at, user_agent, ip_address)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          params.tenantId,
          params.userId,
          tokenHash,
          expiresAt.toISOString(),
          params.userAgent?.slice(0, 250) || null,
          params.ipAddress?.slice(0, 60) || null,
        ],
      );
    });

    return rawToken;
  }

  async rotateRefreshToken(
    rawToken: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResponse> {
    if (!rawToken || typeof rawToken !== 'string') {
      throw new UnauthorizedException('Jeton de rafraîchissement manquant.');
    }

    const tokenHash = this.hashOpaqueToken(rawToken);

    return this.databaseService.withSystemContext(async (client) => {
      const res = await client.query(
        `SELECT rt.id AS token_id, rt.tenant_id, rt.user_id, rt.expires_at, rt.revoked_at,
                u.email, u.first_name, u.last_name, u.role, u.is_active, u.preferred_locale, u.created_at,
                t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status, t.activity_pack,
                s.is_setup_completed
         FROM auth_refresh_tokens rt
         JOIN users u ON u.id = rt.user_id
         JOIN tenants t ON t.id = rt.tenant_id
         LEFT JOIN tenant_settings s ON s.tenant_id = t.id
         WHERE rt.token_hash = $1`,
        [tokenHash],
      );

      if (res.rowCount === 0) {
        throw new UnauthorizedException('Jeton de rafraîchissement invalide.');
      }

      const row = res.rows[0];

      // Détection de rejeu d'un jeton déjà révoqué -> révocation de toute la famille de sessions utilisateur
      if (row.revoked_at) {
        await client.query(
          `UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [row.user_id],
        );
        this.logger.warn(`Alerte sécurité : réutilisation d'un refresh token révoqué pour user=${row.user_id}`);
        throw new UnauthorizedException('Session révoquée suite à une réutilisation suspecte.');
      }

      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new UnauthorizedException('Jeton de rafraîchissement expiré. Veuillez vous reconnecter.');
      }

      if (!row.is_active) {
        throw new UnauthorizedException('Compte utilisateur désactivé.');
      }

      const nextRawToken = crypto.randomBytes(48).toString('base64url');
      const nextHash = this.hashOpaqueToken(nextRawToken);
      const nextExpiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 3600 * 1000);

      await client.query(
        `UPDATE auth_refresh_tokens SET revoked_at = NOW(), replaced_by_hash = $1 WHERE id = $2`,
        [nextHash, row.token_id],
      );

      await client.query(
        `INSERT INTO auth_refresh_tokens (tenant_id, user_id, token_hash, expires_at, user_agent, ip_address)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          row.tenant_id,
          row.user_id,
          nextHash,
          nextExpiresAt.toISOString(),
          meta?.userAgent?.slice(0, 250) || null,
          meta?.ipAddress?.slice(0, 60) || null,
        ],
      );

      const ttl = this.getAccessTtlSeconds();
      const accessToken = this.tokenService.sign(
        {
          sub: row.user_id,
          tenantId: row.tenant_id,
          email: row.email,
          role: row.role as UserRole,
          preferredLocale: row.preferred_locale || 'fr',
        },
        ttl,
      );

      const authUser: AuthUser = {
        id: row.user_id,
        tenantId: row.tenant_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        role: row.role as UserRole,
        isActive: row.is_active,
        preferredLocale: row.preferred_locale || 'fr',
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
      };

      return {
        accessToken,
        refreshToken: nextRawToken,
        expiresInSeconds: ttl,
        user: authUser,
        tenant: {
          id: row.tenant_id,
          name: row.tenant_name,
          slug: row.tenant_slug,
          status: row.tenant_status as TenantStatus,
          activityPack: row.activity_pack,
          isSetupCompleted: Boolean(row.is_setup_completed),
        },
      };
    });
  }

  async revokeRefreshToken(rawToken?: string): Promise<void> {
    if (!rawToken) return;
    const tokenHash = this.hashOpaqueToken(rawToken);
    await this.databaseService.withSystemContext(async (client) => {
      await client.query(
        `UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [tokenHash],
      );
    });
  }

  async changePassword(
    userId: string,
    tenantId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ success: boolean }> {
    const strength = this.passwordService.validateStrength(newPassword);
    if (!strength.isValid) {
      throw new BadRequestException(strength.message);
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, password_hash FROM users WHERE id = $1 AND is_active = TRUE`,
        [userId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Utilisateur introuvable ou inactif.');
      }

      const validCurrent = await this.passwordService.verifyPassword(
        currentPassword,
        res.rows[0].password_hash,
      );
      if (!validCurrent) {
        throw new UnauthorizedException('Mot de passe actuel incorrect.');
      }

      const newHash = await this.passwordService.hashPassword(newPassword);
      await client.query(
        `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
        [newHash, userId],
      );
      await client.query(
        `UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId],
      );

      return { success: true };
    });
  }

  async requestPasswordReset(
    email: string,
    tenantSlug?: string,
  ): Promise<{ success: boolean; message: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const genericMessage =
      'Si un compte actif correspond à cette adresse, une procédure de réinitialisation a été initiée.';

    await this.databaseService.withSystemContext(async (client) => {
      let query = `
        SELECT u.id, u.tenant_id
        FROM users u
        JOIN tenants t ON t.id = u.tenant_id
        WHERE u.email = $1 AND u.is_active = TRUE
      `;
      const params: string[] = [normalizedEmail];
      if (tenantSlug?.trim()) {
        query += ` AND t.slug = $2`;
        params.push(tenantSlug.trim());
      }
      query += ` ORDER BY u.created_at DESC LIMIT 1`;

      const res = await client.query(query, params);
      if (res.rowCount === 0) {
        return;
      }

      const row = res.rows[0];
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = this.hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

      await client.query(
        `INSERT INTO password_reset_tokens (tenant_id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [row.tenant_id, row.id, tokenHash, expiresAt.toISOString()],
      );

      this.logger.log(
        `Jeton de réinitialisation généré pour user=${row.id} (expiration ${RESET_TTL_MINUTES} min).`,
      );
    });

    return { success: true, message: genericMessage };
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<{ success: boolean }> {
    const strength = this.passwordService.validateStrength(newPassword);
    if (!strength.isValid) {
      throw new BadRequestException(strength.message);
    }

    const tokenHash = this.hashOpaqueToken(rawToken);
    const newHash = await this.passwordService.hashPassword(newPassword);

    return this.databaseService.withSystemContext(async (client) => {
      const res = await client.query(
        `SELECT id, user_id
         FROM password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
        [tokenHash],
      );
      if (res.rowCount === 0) {
        throw new UnauthorizedException('Jeton de réinitialisation invalide ou expiré.');
      }

      const resetRow = res.rows[0];
      await client.query(
        `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
        [newHash, resetRow.user_id],
      );
      await client.query(
        `UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`,
        [resetRow.id],
      );
      await client.query(
        `UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [resetRow.user_id],
      );

      return { success: true };
    });
  }
}

