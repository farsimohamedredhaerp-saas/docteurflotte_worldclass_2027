import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@docteurflotte/contracts';
import { UsersService } from './users.service';
import { PasswordService } from '../auth/password.service';

describe('UsersService (Multi-utilisateurs Tenant)', () => {
  const passwordService = new PasswordService();
  let mockDb: { withTenantContext: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    mockDb = { withTenantContext: jest.fn() };
    service = new UsersService(mockDb as any, passwordService);
  });

  it('interdit la création d’un utilisateur avec le rôle PLATFORM_ADMIN', async () => {
    await expect(
      service.createUser('tenant-1', {
        email: 'evil@tenant.dz',
        firstName: 'Test',
        lastName: 'User',
        role: UserRole.PLATFORM_ADMIN,
        temporaryPassword: 'Password2027!',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('empêche la désactivation de son propre compte ou du dernier TENANT_ADMIN actif', async () => {
    await expect(
      service.updateUserStatus('tenant-1', 'admin-1', 'admin-1', false),
    ).rejects.toBeInstanceOf(BadRequestException);

    const query = jest
      .fn()
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 'admin-2', role: UserRole.TENANT_ADMIN, is_active: true }],
      })
      .mockResolvedValueOnce({ rows: [{ cnt: 1 }] });
    mockDb.withTenantContext.mockImplementation((_t, cb) => cb({ query }));

    await expect(
      service.updateUserStatus('tenant-1', 'actor-other', 'admin-2', false),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('crée un collaborateur avec mot de passe haché dans le contexte tenant', async () => {
    const query = jest.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'u-new',
          tenant_id: 'tenant-1',
          email: 'atelier@flotte.dz',
          first_name: 'Mourad',
          last_name: 'Haddad',
          role: UserRole.TECHNICIAN,
          is_active: true,
          preferred_locale: 'fr',
          created_at: new Date('2026-11-26T08:00:00Z'),
        },
      ],
    });
    mockDb.withTenantContext.mockImplementation((_t, cb) => cb({ query }));

    const created = await service.createUser('tenant-1', {
      email: 'Atelier@Flotte.dz',
      firstName: 'Mourad',
      lastName: 'Haddad',
      role: UserRole.TECHNICIAN,
      temporaryPassword: 'Workshop2027!',
    });

    expect(created.email).toBe('atelier@flotte.dz');
    expect(created.role).toBe(UserRole.TECHNICIAN);
    const [, insertParams] = query.mock.calls[0];
    expect(insertParams[2]).toMatch(/^scrypt:/);
  });
});

