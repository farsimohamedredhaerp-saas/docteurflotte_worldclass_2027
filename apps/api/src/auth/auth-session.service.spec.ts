import { UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';
import { AuthSessionService } from './auth-session.service';
import { PasswordService } from './password.service';

describe('AuthSessionService', () => {
  const passwordService = new PasswordService();
  let mockDb: { withTenantContext: jest.Mock; withSystemContext: jest.Mock };
  let mockTokenService: { sign: jest.Mock };
  let service: AuthSessionService;

  beforeEach(() => {
    mockDb = {
      withTenantContext: jest.fn(),
      withSystemContext: jest.fn(),
    };
    mockTokenService = {
      sign: jest.fn().mockReturnValue('new.jwt.access'),
    };
    service = new AuthSessionService(mockDb as any, passwordService, mockTokenService as any);
  });

  it('effectue la rotation du refresh token et invalide l’ancien jeton', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            token_id: 'rt-1',
            tenant_id: 't-1',
            user_id: 'u-1',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            revoked_at: null,
            email: 'chef@flotte.dz',
            first_name: 'Karim',
            last_name: 'Boudiaf',
            role: UserRole.FLEET_MANAGER,
            is_active: true,
            preferred_locale: 'fr',
            created_at: new Date().toISOString(),
            tenant_name: 'Trans Algérie',
            tenant_slug: 'trans-algerie',
            tenant_status: 'ACTIVE',
            activity_pack: 'TRANSPORT',
            is_setup_completed: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({ rowCount: 1 });

    mockDb.withSystemContext.mockImplementation((cb) => cb({ query }));

    const result = await service.rotateRefreshToken('raw-refresh-token-valid');

    expect(result.accessToken).toBe('new.jwt.access');
    expect(result.refreshToken).toBeDefined();
    expect(result.refreshToken).not.toBe('raw-refresh-token-valid');
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('révoque toutes les sessions utilisateur si un refresh token déjà révoqué est rejoué', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            token_id: 'rt-old',
            tenant_id: 't-1',
            user_id: 'u-victim',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            revoked_at: new Date(Date.now() - 10_000).toISOString(),
            is_active: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 2 });

    mockDb.withSystemContext.mockImplementation((cb) => cb({ query }));

    await expect(service.rotateRefreshToken('stolen-old-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('UPDATE auth_refresh_tokens SET revoked_at = NOW()'),
      ['u-victim'],
    );
  });
});

