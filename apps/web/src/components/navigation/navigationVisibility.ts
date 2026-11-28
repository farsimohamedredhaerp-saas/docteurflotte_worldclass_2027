import { ActivityPack, UserRole } from '@docteurflotte/contracts';
import type { NavbarSession } from '../../lib/api-auth';

export interface NavVisibilityContext {
  userRole?: UserRole | string | null;
  activityPack?: ActivityPack | string | null;
  isDemoMode?: boolean;
}

const VERTICAL_PACK_MAP: Record<string, ActivityPack[]> = {
  '/chantiers': [ActivityPack.CONSTRUCTION, ActivityPack.CUSTOM],
  '/agriculture': [ActivityPack.CUSTOM],
  '/mining': [ActivityPack.CUSTOM],
  '/tmd': [ActivityPack.CUSTOM],
};

const FINANCE_ONLY_BLOCKED_ROLES = new Set<string>([UserRole.OPERATOR, UserRole.TECHNICIAN]);

export function buildNavVisibilityContext(
  session?: NavbarSession | null,
  isDemoMode = false,
): NavVisibilityContext {
  return {
    userRole: session?.user?.role ?? null,
    activityPack: session?.tenant?.activityPack ?? null,
    isDemoMode,
  };
}

export function isPlatformAdminRole(role?: UserRole | string | null): boolean {
  return role === UserRole.PLATFORM_ADMIN;
}

export function canAccessNavCategory(
  categoryId: string,
  ctx: NavVisibilityContext,
): boolean {
  if (categoryId === 'control-plane') {
    return isPlatformAdminRole(ctx.userRole);
  }
  if (categoryId === 'economics' && ctx.userRole && FINANCE_ONLY_BLOCKED_ROLES.has(ctx.userRole)) {
    return false;
  }
  if (
    categoryId === 'admin' &&
    ctx.userRole &&
    ctx.userRole !== UserRole.PLATFORM_ADMIN &&
    ctx.userRole !== UserRole.TENANT_ADMIN
  ) {
    return false;
  }
  return true;
}

export function canAccessNavHref(href: string, ctx: NavVisibilityContext): boolean {
  if (href.startsWith('/admin')) {
    return isPlatformAdminRole(ctx.userRole);
  }
  if (href === '/settings/users') {
    return (
      !ctx.userRole ||
      ctx.userRole === UserRole.PLATFORM_ADMIN ||
      ctx.userRole === UserRole.TENANT_ADMIN
    );
  }

  // En mode démo ou pour le SuperAdmin, les verticaux avancés restent explorables
  if (ctx.isDemoMode || isPlatformAdminRole(ctx.userRole)) {
    return true;
  }

  const allowedPacks = VERTICAL_PACK_MAP[href];
  if (!allowedPacks) {
    return true;
  }

  if (!ctx.activityPack) {
    return true;
  }

  return (allowedPacks as string[]).includes(ctx.activityPack);
}
