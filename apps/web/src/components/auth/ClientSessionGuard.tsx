'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AuthClient } from '../../lib/api-auth';
import { isPublicRoute, ROUTES } from '../../lib/routes';

const DEMO_ALLOWED =
  process.env.NODE_ENV !== 'production' ||
  process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

/**
 * Défense en profondeur côté client :
 * - Synchronise les cookies de routage si un token existe déjà dans localStorage.
 * - Redirige vers /login si la session est absente sur une route protégée (hors mode démo autorisé).
 * - Force le passage par /setup si le tenant n'a pas encore complété son onboarding.
 */
export function ClientSessionGuard() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!pathname || isPublicRoute(pathname)) {
      return;
    }

    const session = AuthClient.getSession();
    const isDemoActive =
      typeof window !== 'undefined' &&
      window.localStorage.getItem('df_demo_mode_active') === 'true';

    if (session.token && session.user && session.tenant) {
      // Assurer la présence des cookies si l'utilisateur s'était connecté avant l'ajout du middleware
      if (typeof document !== 'undefined' && !document.cookie.includes('df_session=1')) {
        const secureFlag = window.location?.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `df_session=1; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
        document.cookie = `df_role=${encodeURIComponent(session.user.role || '')}; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
        document.cookie = `df_setup_done=${session.tenant.isSetupCompleted ? '1' : '0'}; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
      }

      if (pathname.startsWith('/admin') && session.user.role !== 'PLATFORM_ADMIN') {
        router.replace(ROUTES.DASHBOARD);
        return;
      }

      if (
        session.user.role !== 'PLATFORM_ADMIN' &&
        session.tenant.isSetupCompleted === false &&
        !pathname.startsWith('/setup')
      ) {
        router.replace(ROUTES.SETUP);
      }
      return;
    }

    // Aucune session authentifiée
    if (pathname.startsWith('/admin') || pathname.startsWith('/setup') || !(DEMO_ALLOWED && isDemoActive)) {
      const nextParam = encodeURIComponent(pathname);
      router.replace(`${ROUTES.LOGIN}?next=${nextParam}`);
    }
  }, [pathname, router]);

  return null;
}
