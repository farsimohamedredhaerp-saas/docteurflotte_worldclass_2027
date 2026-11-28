'use client';

import { useState, useEffect, useCallback } from 'react';
import { AssetClient } from '../../../lib/api-assets';
import type { Asset } from '@docteurflotte/contracts';

interface UseFleetAssetsOptions {
  token: string | null;
  isDemoMode: boolean;
}

export function useFleetAssets({ token, isDemoMode }: UseFleetAssetsOptions) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState<boolean>(!isDemoMode && !!token);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (isDemoMode) {
      setAssets([]);
      setError(null);
      setIsLoadingAssets(false);
      return undefined;
    }

    if (!token) {
      setAssets([]);
      setError(null);
      setIsLoadingAssets(false);
      return undefined;
    }

    let active = true;
    setIsLoadingAssets(true);
    setError(null);

    AssetClient.listAssets(token)
      .then((realAssets) => {
        if (!active) return;
        setAssets(realAssets);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Erreur de chargement des actifs.';
        setError(msg);
        setAssets([]);
      })
      .finally(() => {
        if (active) {
          setIsLoadingAssets(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token, isDemoMode, reloadKey]);

  return { assets, isLoadingAssets, error, retry };
}

