import { AssetCategory } from '@docteurflotte/contracts';
import type { SeriesConfig } from '../../components/ui/TrendChart';

/**
 * Constantes et règles de calcul pour le domaine de supervision de flotte
 * Conformes à AGENTS.md v4.0 et MASTER_SPEC.md (Zéro Hardcode arbitraire).
 */
export const FLEET_CONSTANTS = {
  /** Économie moyenne annuelle brute par actif maintenu de manière préventive (en DZD) */
  AVG_SAVINGS_DZD_PER_ASSET: 35_000,
  /** Ratio moyen heure moteur par km pour les véhicules routiers */
  ENGINE_HOURS_PER_KM: 1 / 45,
  /** Intervalle de rafraîchissement par défaut des métriques temps réel (ms) */
  REFRESH_INTERVAL_MS: 30_000,
  /** Vitesse maximale nominale d'un poids lourd en Algérie (km/h) */
  MAX_SPEED_PL_KMH: 80,
  /** Durée d'affichage par défaut des notifications toasts (ms) */
  NOTIFICATION_TIMEOUT_MS: 6_000,
  /** Durée pour les notifications courtes (ms) */
  NOTIFICATION_SHORT_TIMEOUT_MS: 4_000,
} as const;

export type DashboardFilterId = 'ALL' | 'PL' | 'BTP' | 'VL' | 'OTHER';

export interface DashboardFilterDef {
  readonly id: DashboardFilterId;
  readonly label: string;
  readonly assetCategories?: readonly AssetCategory[];
  /** Libellés historiques utilisés dans les fiches de démo pour rétrocompatibilité */
  readonly legacyCategoryNames?: readonly string[];
}

export const DASHBOARD_FILTERS: readonly DashboardFilterDef[] = [
  {
    id: 'ALL',
    label: 'Tous',
  },
  {
    id: 'PL',
    label: 'Poids Lourds',
    assetCategories: [AssetCategory.HEAVY_TRUCK, AssetCategory.ROAD_VEHICLE],
    legacyCategoryNames: ['Poids Lourds'],
  },
  {
    id: 'BTP',
    label: 'Engins BTP',
    assetCategories: [AssetCategory.CONSTRUCTION_EQUIPMENT, AssetCategory.INDUSTRIAL_MACHINE],
    legacyCategoryNames: ['Engins BTP'],
  },
  {
    id: 'VL',
    label: 'Véhicules Légers',
    assetCategories: [AssetCategory.TECHNICAL_DEVICE],
    legacyCategoryNames: ['Véhicules Légers'],
  },
] as const;

export const FLEET_SERIES: SeriesConfig[] = [
  { key: 'vhiScore', label: 'Indice Santé Flotte (VHI / 100)', unit: 'pts', colorVar: 'var(--df-chart-1)' },
  { key: 'fuelL100', label: 'Conso Moyenne (L/100km)', unit: 'L', colorVar: 'var(--df-chart-2)' },
];

