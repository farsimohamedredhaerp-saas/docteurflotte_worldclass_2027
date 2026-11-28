'use client';

import { useState, useEffect } from 'react';
import { AuthClient } from '../../../lib/api-auth';
import type { DashboardSessionState } from '../types';

export function useDashboardSession() {
  const [session, setSession] = useState<DashboardSessionState>({ token: null });

  useEffect(() => {
    const updateSession = () => {
      const s = AuthClient.getSession();
      setSession({
        token: s.token,
        tenantName: s.tenant?.name,
        userId: s.user?.id,
        userEmail: s.user?.email,
      });
    };

    updateSession();

    if (typeof window !== 'undefined') {
      window.addEventListener('auth:session-changed', updateSession);
      window.addEventListener('storage', updateSession);
      return () => {
        window.removeEventListener('auth:session-changed', updateSession);
        window.removeEventListener('storage', updateSession);
      };
    }
    return undefined;
  }, []);

  return { session, isAuthenticated: !!session.token };
}

