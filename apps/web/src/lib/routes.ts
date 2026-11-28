/**
 * Routes centralisées pour l'application Web DocteurFlotte
 * Évite tout lien codé en dur dans les pages et composants.
 */

export const WORK_ORDER_SOURCE = { DIGITAL_TWIN: 'digital-twin' } as const;
export const WORK_ORDER_PRIORITY = { HIGH: 'HIGH' } as const;

export type WorkOrderParams = {
  assetId: string;
  source: (typeof WORK_ORDER_SOURCE)[keyof typeof WORK_ORDER_SOURCE];
  priority?: (typeof WORK_ORDER_PRIORITY)[keyof typeof WORK_ORDER_PRIORITY];
  organ?: string;
};

export const ROUTES = {
  HOME: '/',
  LANDING: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  SETUP: '/setup',
  DASHBOARD: '/dashboard',
  ASSETS: '/assets',
  LIVE_COCKPIT: '/live-cockpit',
  DIGITAL_TWIN: '/digital-twin',
  WORK_ORDERS: '/work-orders',
  DISPATCH: '/dispatch',
  COLD_CHAIN: '/cold-chain',
  DVIR: '/dvir',
  PREVENTIVE: '/preventive',
  DECISIONS: '/decisions',
  FUEL_SCANNER: '/fuel-scanner',
  COMPLIANCE: '/compliance',
  FISCAL: '/fiscal',
  TCO: '/tco',
  PARTS: '/parts',
  DRIVERS: '/drivers',
  TELEMATICS: '/telematics',
  TELEMATICS_HARDWARE: '/telematics/hardware',
  SETTINGS: '/settings',
  SETTINGS_USERS: '/settings/users',
  SETTINGS_SUBSCRIPTION: '/settings/subscription',
  COPILOT: '/copilot',
  ADMIN: '/admin',
  ADMIN_GATEWAYS: '/admin/gateways',
  workOrderForAsset: ({ assetId, source, priority, organ }: WorkOrderParams): string => {
    const params = new URLSearchParams({ assetId, source });
    if (priority) params.set('priority', priority);
    if (organ) params.set('organ', organ);
    return `/work-orders?${params.toString()}`;
  },
} as const;

export const PUBLIC_ROUTES = ['/', '/landing', '/login', '/register'] as const;

export function isPublicRoute(pathname: string): boolean {
  return (PUBLIC_ROUTES as readonly string[]).includes(pathname);
}

/**
 * Valide qu'un paramètre `next` reste strictement une route interne sûre (anti open-redirect).
 */
export function sanitizeNextPath(rawNext?: string | null): string | null {
  if (!rawNext || typeof rawNext !== 'string') return null;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
  if (trimmed.includes('://')) return null;
  const pathOnly = trimmed.split('?')[0];
  if (pathOnly === '/login' || pathOnly === '/register') return null;
  return trimmed;
}

/**
 * Résout la destination après connexion / inscription / onboarding selon le rôle et l'état du tenant.
 */
export function resolvePostAuthRedirect(
  params: { userRole?: string | null; isSetupCompleted?: boolean | null },
  requestedNext?: string | null,
): string {
  if (params.userRole !== 'PLATFORM_ADMIN' && params.isSetupCompleted === false) {
    return ROUTES.SETUP;
  }
  const safeNext = sanitizeNextPath(requestedNext);
  if (safeNext) {
    if (safeNext.startsWith('/admin') && params.userRole !== 'PLATFORM_ADMIN') {
      return ROUTES.DASHBOARD;
    }
    return safeNext;
  }
  if (params.userRole === 'PLATFORM_ADMIN') {
    return ROUTES.ADMIN;
  }
  return ROUTES.DASHBOARD;
}
