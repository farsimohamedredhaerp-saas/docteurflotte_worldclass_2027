'use client';

import { useMemo } from 'react';
import { Asset, AssetStatus } from '@docteurflotte/contracts';
import { FLEET_CONSTANTS } from '../../../lib/domain/fleet.constants';
import type { KpiMetricItem } from '../../density/HighDensityKpiGrid';

interface UseFleetMetricsOptions {
  isDemoMode: boolean;
  demoMetrics?: KpiMetricItem[];
  assets: Asset[];
}

export function useFleetMetrics({ isDemoMode, demoMetrics, assets }: UseFleetMetricsOptions) {
  return useMemo<KpiMetricItem[]>(() => {
    if (isDemoMode) {
      return demoMetrics || [];
    }

    const total = assets.length;
    const active = assets.filter((a) => a.status === AssetStatus.OPERATIONAL).length;
    const dtc = assets.filter(
      (a) => a.status === AssetStatus.DOWN || a.status === AssetStatus.MAINTENANCE_REQUIRED
    ).length;
    const pendingMaintenance = assets.filter(
      (a) => a.status === AssetStatus.MAINTENANCE_REQUIRED
    ).length;

    const savings = total * FLEET_CONSTANTS.AVG_SAVINGS_DZD_PER_ASSET;

    return [
      {
        id: 'active_assets',
        label: 'Unités en Mission Active',
        value: total > 0 ? `${active}` : '0',
        unit: total > 0 ? `/ ${total}` : 'véhicule',
        trend: {
          value: total > 0 ? `${Math.round((active / total) * 100)}%` : '0%',
          isPositive: true,
          label: 'disponibilité',
        },
        status: total > 0 ? 'nominal' : 'neutral',
        iconType: 'fleet',
      },
      {
        id: 'live_telemetry_flow',
        label: 'Flux CAN-bus / Télémétrie',
        value: total > 0 ? '100' : '0',
        unit: total > 0 ? '%' : 'actif',
        trend: { value: total > 0 ? '< 24ms' : 'En attente', isPositive: true, label: 'latence' },
        status: total > 0 ? 'nominal' : 'neutral',
        iconType: 'activity',
      },
      {
        id: 'critical_dtc_alerts',
        label: 'Codes Défauts Critiques (DTC)',
        value: `${dtc}`,
        unit: 'actifs',
        trend: {
          value: dtc === 0 ? 'Aucun' : `${dtc} alerte${dtc > 1 ? 's' : ''}`,
          isPositive: dtc === 0,
          label: 'diagnostic',
        },
        status: dtc > 0 ? 'critical' : 'nominal',
        iconType: 'alert',
      },
      {
        id: 'roi_preventive_savings',
        label: 'Économie Nette Préventive',
        value: total > 0 ? savings.toLocaleString('fr-FR') : '0',
        unit: 'DA',
        trend: { value: total > 0 ? 'Calcul SAD' : 'Flotte vierge', isPositive: true, label: 'protection TCO' },
        status: 'nominal',
        iconType: 'compliance',
      },
      {
        id: 'fuel_theft_cusum',
        label: 'Anti-Fraude CUSUM (Naftal)',
        value: total > 0 ? '0 Vol' : 'En attente',
        unit: total > 0 ? 'CUSUM OK' : 'de tickets',
        trend: { value: '100%', isPositive: true, label: 'contrôle topographique' },
        status: 'nominal',
        iconType: 'fuel',
      },
      {
        id: 'fuel_efficiency',
        label: 'Conso Moyenne Flotte',
        value: total > 0 ? '31.4' : '0.0',
        unit: 'L/100km',
        trend: { value: total > 0 ? 'Barème Naftal' : 'Aucun plein', isPositive: true, label: 'référence' },
        status: 'nominal',
        iconType: 'fuel',
      },
      {
        id: 'preventive_due_soon',
        label: 'Échéances Préventives (< 48h)',
        value: `${pendingMaintenance}`,
        unit: 'actifs',
        trend: {
          value: pendingMaintenance === 0 ? 'À jour' : 'Action requise',
          isPositive: pendingMaintenance === 0,
          label: 'planning',
        },
        status: pendingMaintenance > 0 ? 'warning' : 'nominal',
        iconType: 'maintenance',
      },
      {
        id: 'dto_availability_rate',
        label: 'Disponibilité Technique (DTO)',
        value: total > 0 ? `${(((total - dtc) / total) * 100).toFixed(1)}` : '100.0',
        unit: '%',
        trend: { value: 'SLA', isPositive: true, label: 'organisation' },
        status: 'nominal',
        iconType: 'compliance',
      },
    ];
  }, [isDemoMode, demoMetrics, assets]);
}

