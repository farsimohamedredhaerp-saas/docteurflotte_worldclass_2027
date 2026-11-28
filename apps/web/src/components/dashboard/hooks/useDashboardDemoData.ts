'use client';

import { useState, useEffect } from 'react';
import type { ExecutiveDashboardDemoData } from '../../../lib/simulation-sandbox/executive-dashboard.mock';

export function useDashboardDemoData(isDemoMode: boolean) {
  const [demoData, setDemoData] = useState<ExecutiveDashboardDemoData | null>(null);
  const [isDemoLoading, setIsDemoLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isDemoMode) {
      setDemoData(null);
      setIsDemoLoading(false);
      return undefined;
    }

    let cancelled = false;
    setIsDemoLoading(true);

    import('../../../lib/simulation-sandbox/executive-dashboard.mock')
      .then((mod) => {
        if (cancelled) return;
        setDemoData(mod.EXECUTIVE_DEMO_DATA);
      })
      .catch((err) => {
        console.error('Erreur chargement mock démo:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setIsDemoLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isDemoMode]);

  return { demoData, isDemoLoading };
}

