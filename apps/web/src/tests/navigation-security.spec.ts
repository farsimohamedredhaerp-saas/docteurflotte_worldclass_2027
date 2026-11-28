import { describe, it, expect } from 'vitest';
import { ActivityPack, UserRole } from '@docteurflotte/contracts';
import {
  buildNavVisibilityContext,
  canAccessNavCategory,
  canAccessNavHref,
} from '../components/navigation/navigationVisibility';

describe('Navigation Security & Vertical Filtering (P0)', () => {
  it('masque strictement control-plane et /admin* pour TENANT_ADMIN et les rôles métier', () => {
    const tenantAdminCtx = buildNavVisibilityContext(
      {
        token: 'tok',
        user: {
          id: 'u-1',
          tenantId: 't-1',
          email: 'dir@flotte.dz',
          firstName: 'Ali',
          lastName: 'Ben',
          role: UserRole.TENANT_ADMIN,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
        tenant: {
          id: 't-1',
          name: 'Transport Alger',
          slug: 'transport-alger',
          status: 'ACTIVE' as any,
          activityPack: ActivityPack.TRANSPORT,
          isSetupCompleted: true,
        },
      },
      false,
    );

    expect(canAccessNavCategory('control-plane', tenantAdminCtx)).toBe(false);
    expect(canAccessNavHref('/admin', tenantAdminCtx)).toBe(false);
    expect(canAccessNavHref('/admin/ai-observability', tenantAdminCtx)).toBe(false);
    expect(canAccessNavCategory('assets', tenantAdminCtx)).toBe(true);
    expect(canAccessNavHref('/dashboard', tenantAdminCtx)).toBe(true);
  });

  it('autorise control-plane et /admin* uniquement pour PLATFORM_ADMIN', () => {
    const superAdminCtx = buildNavVisibilityContext(
      {
        token: 'tok',
        user: {
          id: 'sa-1',
          tenantId: 'platform',
          email: 'sa@docteurflotte.dz',
          firstName: 'Super',
          lastName: 'Admin',
          role: UserRole.PLATFORM_ADMIN,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
        tenant: null,
      },
      false,
    );

    expect(canAccessNavCategory('control-plane', superAdminCtx)).toBe(true);
    expect(canAccessNavHref('/admin', superAdminCtx)).toBe(true);
    expect(canAccessNavHref('/admin/ai-observability', superAdminCtx)).toBe(true);
  });

  it('filtre les verticaux Phase 4 (agriculture, mining, tmd, chantiers) pour un tenant TRANSPORT réel', () => {
    const transportCtx = buildNavVisibilityContext(
      {
        token: 'tok',
        user: {
          id: 'u-2',
          tenantId: 't-2',
          email: 'fleet@pl.dz',
          firstName: 'Karim',
          lastName: 'Mansouri',
          role: UserRole.FLEET_MANAGER,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
        tenant: {
          id: 't-2',
          name: 'PL Trans',
          slug: 'pl-trans',
          status: 'ACTIVE' as any,
          activityPack: ActivityPack.TRANSPORT,
          isSetupCompleted: true,
        },
      },
      false,
    );

    expect(canAccessNavHref('/assets', transportCtx)).toBe(true);
    expect(canAccessNavHref('/work-orders', transportCtx)).toBe(true);
    expect(canAccessNavHref('/agriculture', transportCtx)).toBe(false);
    expect(canAccessNavHref('/mining', transportCtx)).toBe(false);
    expect(canAccessNavHref('/tmd', transportCtx)).toBe(false);
    expect(canAccessNavHref('/chantiers', transportCtx)).toBe(false);
    // FLEET_MANAGER ne doit pas accéder au menu Paramètres tenant réservé à TENANT_ADMIN
    expect(canAccessNavCategory('admin', transportCtx)).toBe(false);
    expect(canAccessNavHref('/settings/users', transportCtx)).toBe(false);
  });

  it('masque les menus finance et paramètres aux opérateurs et techniciens', () => {
    const techCtx = buildNavVisibilityContext(
      {
        token: 'tok',
        user: {
          id: 'u-3',
          tenantId: 't-2',
          email: 'atelier@pl.dz',
          firstName: 'Sofiane',
          lastName: 'Khelifi',
          role: UserRole.TECHNICIAN,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
        tenant: {
          id: 't-2',
          name: 'PL Trans',
          slug: 'pl-trans',
          status: 'ACTIVE' as any,
          activityPack: ActivityPack.TRANSPORT,
          isSetupCompleted: true,
        },
      },
      false,
    );

    expect(canAccessNavCategory('maintenance', techCtx)).toBe(true);
    expect(canAccessNavCategory('economics', techCtx)).toBe(false);
    expect(canAccessNavCategory('admin', techCtx)).toBe(false);
    expect(canAccessNavCategory('control-plane', techCtx)).toBe(false);
  });
});
