'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { AuthClient } from '../../../lib/api-auth';
import { AssetClient } from '../../../lib/api-assets';
import { TelematicsClient } from '../../../lib/api-telematics';
import { BindingApprovalStatus } from '@docteurflotte/contracts';
import type {
  Asset,
  AssetDeviceBinding,
  FleetLiveAsset,
  TelematicsDevice,
  TraccarGatewayHealth,
} from '@docteurflotte/contracts';

export function useTelematicsData(isDemoMode: boolean) {
  const [token, setToken] = useState<string | null>(null);
  const [fleetLive, setFleetLive] = useState<FleetLiveAsset[]>([]);
  const [devices, setDevices] = useState<TelematicsDevice[]>([]);
  const [bindings, setBindings] = useState<AssetDeviceBinding[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [gatewayHealth, setGatewayHealth] = useState<TraccarGatewayHealth | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);

  const loadData = useCallback(async (authToken: string, isActive: () => boolean = () => true) => {
    setIsLoading(true);
    try {
      const [fleetRes, devRes, bindRes, assetRes, healthRes] = await Promise.all([
        TelematicsClient.getFleetLive(authToken),
        TelematicsClient.listDevices(authToken),
        TelematicsClient.listBindings(authToken),
        AssetClient.listAssets(authToken),
        TelematicsClient.getHealth(authToken).catch(() => null),
      ]);

      if (!isActive()) return;
      setFleetLive(fleetRes);
      setDevices(devRes);
      setBindings(bindRes);
      setAssets(assetRes);
      setGatewayHealth(healthRes);
    } catch (err: unknown) {
      if (!isActive()) return;
      const msg = err instanceof Error ? err.message : 'Erreur de chargement des flux télématiques.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      if (isActive()) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const session = AuthClient.getSession();
    setToken(session.token);

    if (isDemoMode) {
      setIsLoading(true);
      import('@/lib/simulation-sandbox')
        .then((sandbox) => {
          if (!active) return;
          setGatewayHealth(sandbox.MOCK_SANDBOX_GATEWAY_HEALTH);
          setDevices(sandbox.MOCK_SANDBOX_TELEMATICS_DEVICES);
          setFleetLive(sandbox.MOCK_SANDBOX_FLEET_LIVE);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    } else if (session.token) {
      loadData(session.token, () => active);
    } else {
      setDevices([]);
      setFleetLive([]);
      setBindings([]);
      setAssets([]);
      setGatewayHealth(null);
      setIsLoading(false);
    }

    return () => {
      active = false;
    };
  }, [isDemoMode, loadData]);

  const registerDevice = useCallback(
    async (dto: {
      uniqueId: string;
      name: string;
      model: string;
      syncToGateways?: boolean;
    }): Promise<boolean> => {
      if (!token) return false;
      setFeedback(null);
      try {
        const created = await TelematicsClient.registerDevice(dto, token);
        const pushed = Array.isArray(created.attributes?.gatewayPushProviders)
          ? (created.attributes.gatewayPushProviders as string[])
          : [];
        const warnings = Array.isArray(created.attributes?.gatewayPushWarnings)
          ? (created.attributes.gatewayPushWarnings as string[])
          : [];

        const syncNote =
          pushed.length > 0
            ? ` (synchronisé vers ${pushed.join(' + ')})`
            : warnings.length > 0
              ? ` (avertissement synchro : ${warnings.join('; ')})`
              : '';
        setFeedback({
          type: warnings.length > 0 && pushed.length === 0 ? 'warning' : 'success',
          message: `Boîtier GPS « ${dto.name} » (${dto.uniqueId}) enregistré${syncNote}.`,
        });
        await loadData(token);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de l’enregistrement du boîtier.';
        setFeedback({ type: 'error', message: msg });
        return false;
      }
    },
    [token, loadData]
  );

  const syncGateways = useCallback(async () => {
    if (!token) return;
    setIsSyncing(true);
    setFeedback(null);
    try {
      const report = await TelematicsClient.syncDevices(token);
      const activeReports = report.providers.filter((p) => p.enabled && p.configured);
      if (activeReports.length === 0) {
        setFeedback({
          type: 'warning',
          message:
            'Aucune passerelle REST (Traccar / Flespi) activée. Activez « Synchronisation API des boîtiers » dans Admin → Passerelles.',
        });
        return;
      }
      const errors = activeReports.flatMap((p) => p.errors);
      const created = activeReports.reduce((acc, p) => acc + p.createdInDbCount, 0);
      const updated = activeReports.reduce((acc, p) => acc + p.updatedInDbCount, 0);
      const skipped = activeReports.reduce((acc, p) => acc + p.skippedCrossTenantCount, 0);
      const summary = `Synchro Traccar/Flespi terminée : ${created} importé(s), ${updated} mis à jour${skipped > 0 ? `, ${skipped} ignoré(s) (autre organisation)` : ''}.`;

      setFeedback({
        type: errors.length > 0 ? 'warning' : 'success',
        message: errors.length > 0 ? `${summary} Alertes : ${errors.join(' | ')}` : summary,
      });
      await loadData(token);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Échec de la synchronisation REST.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsSyncing(false);
    }
  }, [token, loadData]);

  const bindDevice = useCallback(
    async (dto: { assetId: string; deviceId: string }): Promise<boolean> => {
      if (!token) {
        setFeedback({
          type: 'error',
          message: 'Session expirée ou non authentifiée. Reconnectez-vous pour valider un appairage.',
        });
        return false;
      }
      setFeedback(null);
      try {
        await TelematicsClient.bindDevice(dto, token);
        setFeedback({
          type: 'success',
          message:
            'Demande d’appairage enregistrée (statut : En attente de validation réglementaire Admin SaaS). Le flux GPS s’activera après approbation.',
        });
        await loadData(token);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de l’appairage.';
        setFeedback({ type: 'error', message: msg });
        return false;
      }
    },
    [token, loadData]
  );

  const unbindDevice = useCallback(
    async (bindingId: string) => {
      if (!token) return;
      try {
        await TelematicsClient.unbindDevice(bindingId, token);
        setFeedback({ type: 'success', message: 'Appairage ou demande annulée et dissociée avec succès.' });
        await loadData(token);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Échec de la dissociation.';
        setFeedback({ type: 'error', message: msg });
      }
    },
    [token, loadData]
  );

  const activeBindingByDeviceId = useMemo(() => {
    const map = new Map<string, AssetDeviceBinding>();
    for (const b of bindings) {
      if (b.isActive && b.approvalStatus === BindingApprovalStatus.APPROVED) {
        map.set(b.deviceId, b);
      }
    }
    return map;
  }, [bindings]);

  const latestBindingByDeviceId = useMemo(() => {
    const map = new Map<string, AssetDeviceBinding>();
    for (const b of bindings) {
      if (b.isActive && b.approvalStatus === BindingApprovalStatus.APPROVED) {
        map.set(b.deviceId, b);
      }
    }
    for (const b of bindings) {
      if (!map.has(b.deviceId) && b.approvalStatus === BindingApprovalStatus.PENDING_ADMIN_APPROVAL) {
        map.set(b.deviceId, b);
      }
    }
    for (const b of bindings) {
      if (!map.has(b.deviceId)) {
        map.set(b.deviceId, b);
      }
    }
    return map;
  }, [bindings]);

  const stats = useMemo(() => {
    const movingCount = fleetLive.filter((a) => a.speed > 0).length;
    const boundDevicesCount = activeBindingByDeviceId.size;
    const maintenanceDueCount = fleetLive.filter((a) => a.maintenanceDue).length;
    return { movingCount, boundDevicesCount, maintenanceDueCount };
  }, [fleetLive, activeBindingByDeviceId]);

  return {
    fleetLive,
    devices,
    bindings,
    assets,
    gatewayHealth,
    isLoading,
    isSyncing,
    feedback,
    clearFeedback: () => setFeedback(null),
    activeBindingByDeviceId,
    latestBindingByDeviceId,
    stats,
    registerDevice,
    syncGateways,
    bindDevice,
    unbindDevice,
  };
}

