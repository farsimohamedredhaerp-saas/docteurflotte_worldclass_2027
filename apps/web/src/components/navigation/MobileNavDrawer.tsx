'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { UserRole } from '@docteurflotte/contracts';
import { NavbarSession } from '../../lib/api-auth';
import { useI18n } from '../../lib/i18n';
import { useDemoMode } from '../../context/DemoModeContext';
import {
  buildNavVisibilityContext,
  canAccessNavCategory,
  canAccessNavHref,
} from './navigationVisibility';
import {
  IconTruck,
  IconWrench,
  IconActivity,
  IconBarChart3,
  IconSlidersHorizontal,
  IconShieldCheck,
  IconChevronDown,
  IconNavigation,
  IconX,
} from './TechIcons';

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  session: NavbarSession | null;
}

interface MobileCategory {
  id: string;
  label: string;
  icon: React.ReactNode;
  requiresAdmin?: boolean;
  items: { title: string; href: string; badge?: string }[];
}

const MOBILE_CATEGORIES: MobileCategory[] = [
  {
    id: 'assets',
    label: 'Parc & Actifs',
    icon: <IconTruck size={16} strokeWidth={1.75} />,
    items: [
      { title: 'Tableau de Bord Exécutif', href: '/dashboard', badge: 'PILOTAGE' },
      { title: 'Inventaire des Actifs', href: '/assets', badge: 'ACTIF' },
      { title: 'Chantiers & Engins BTP', href: '/chantiers', badge: 'BTP & ENGINS' },
      { title: 'Agriculture Saharienne & Forages', href: '/agriculture', badge: 'AGRI SAHARA' },
      { title: 'Mines, Carrières & Pneus OTR', href: '/mining', badge: 'MINES OTR' },
      { title: 'Transport TMD & Hydrocarbures', href: '/tmd', badge: 'TMD DÉCRET' },
      { title: 'Location & Rental Flotte', href: '/rental', badge: 'RENTAL DZD' },
      { title: 'Logistique & POD (LVE)', href: '/logistics', badge: 'LVE DÉCRET' },
      { title: 'Compteurs & Métrologie', href: '/assets', badge: 'MÉTROLOGIE' },
      { title: 'Jumeau Numérique & RUL', href: '/digital-twin', badge: 'PHYSIQUE IA' },
      { title: 'Conducteurs & Affectations', href: '/drivers', badge: 'RH' },
      { title: 'Dispatch & Ordres de Mission', href: '/dispatch', badge: 'OFFICIEL DZ' },
      { title: 'Référentiel OEM RMI', href: '/oem-scraper', badge: 'OEM RMI' },
    ],
  },
  {
    id: 'maintenance',
    label: 'Maintenance 5.0',
    icon: <IconWrench size={16} strokeWidth={1.75} />,
    items: [
      { title: 'Cockpit Maintenance 5.0', href: '/preventive', badge: 'MAINTENANCE 5.0' },
      { title: 'Maintenance 5.0 Cognitive', href: '/maintenance', badge: 'MONOPOLE' },
      { title: 'Pièces & Magasins Atelier', href: '/parts', badge: 'STOCKS PDR' },
      { title: 'Ask DocteurFlotte (Copilote)', href: '/copilot', badge: 'COPILOT IA' },
      { title: 'DVIR Inspection Numérique', href: '/dvir', badge: 'OFFLINE-FIRST' },
      { title: 'Ordres de Travail (OT)', href: '/work-orders', badge: 'ACTIF' },
      { title: 'Conformité ENACTA', href: '/compliance', badge: 'ENACTA DZ' },
      { title: 'Tableau Décisionnel (ADS)', href: '/decisions', badge: 'ARBITRAGE' },
    ],
  },
  {
    id: 'telematics',
    label: 'Télématique & IoT',
    icon: <IconActivity size={16} strokeWidth={1.75} />,
    items: [
      { title: 'Live Cockpit GIS', href: '/live-cockpit', badge: 'COCKPIT GIS' },
      { title: 'Tactical HUD Châssis', href: '/live-cockpit/hud', badge: 'TACTICAL HUD' },
      { title: 'Console Traccar Live', href: '/telematics', badge: 'TRACCAR LIVE' },
      { title: 'Scanner Carburant Naftal', href: '/fuel-scanner', badge: 'ANTI-FRAUDE' },
      { title: 'Éco-Conduite & Gaspillage', href: '/eco-driving', badge: 'SAMSARA ECO' },
      { title: 'Chaîne du Froid & Reefers', href: '/cold-chain', badge: 'REEFER IOT' },
      { title: 'Matériels & Protocoles', href: '/telematics/hardware', badge: 'CATALOGUE' },
    ],
  },
  {
    id: 'economics',
    label: 'Gestion & TCO',
    icon: <IconBarChart3 size={16} strokeWidth={1.75} />,
    items: [
      { title: 'Conformité Fiscale & G50', href: '/fiscal', badge: 'SOUVERAIN DGI' },
      { title: 'TCO & Coût au km / h', href: '/tco', badge: 'ANALYTIQUE' },
      { title: 'Sinistres, Amendes & Assurances', href: '/claims-fines', badge: 'RISQUES DZ' },
      { title: 'Location & Rental Flotte', href: '/rental', badge: 'RENTAL DZD' },
      { title: 'Écarts Budgétaires', href: '/decisions', badge: 'ACTIF' },
      { title: 'Coût du Risque d’Inaction', href: '/decisions', badge: 'ARBITRAGE ADS' },
    ],
  },
  {
    id: 'admin',
    label: 'Paramètres',
    icon: <IconSlidersHorizontal size={16} strokeWidth={1.75} />,
    items: [
      { title: 'Configuration Tenant', href: '/settings', badge: 'ZÉRO HARDCODE' },
      { title: 'Équipe & Rôles', href: '/settings/users', badge: 'RBAC' },
      { title: 'Données & Purge Démo', href: '/settings', badge: 'SOUVERAINETÉ' },
      { title: 'Assistant d’Onboarding', href: '/setup' },
    ],
  },
  {
    id: 'control-plane',
    label: 'Administration SaaS',
    icon: <IconShieldCheck size={16} strokeWidth={1.75} />,
    requiresAdmin: true,
    items: [
      { title: 'Console SuperAdmin', href: '/admin', badge: 'SUPERADMIN' },
      { title: 'Surveillance IA Ollama', href: '/admin/ai-observability', badge: 'QWEN 2.5' },
      { title: 'Organisations & Tenants', href: '/admin/tenants' },
      { title: 'Moteur Décisionnel', href: '/admin/decision-engine', badge: 'v2.0' },
      { title: 'Barèmes Fiscaux & Naftal', href: '/admin/fiscal' },
      { title: 'Passerelles Télématiques', href: '/admin/gateways' },
      { title: 'Piste d’Audit Immuable', href: '/admin/audit' },
      { title: 'Guide d’Architecture', href: '/guide', badge: 'GUIDE v2.0' },
    ],
  },
];

const MOBILE_ITEM_KEYS: Record<string, string> = {
  'Tableau de Bord Exécutif': 'navigation.items.dashboard',
  'Inventaire des Actifs': 'navigation.items.assetsInventory',
  'Chantiers & Engins BTP': 'navigation.items.chantiers',
  'Agriculture Saharienne & Forages': 'navigation.items.agriculture',
  'Mines, Carrières & Pneus OTR': 'navigation.items.mining',
  'Transport TMD & Hydrocarbures': 'navigation.items.tmd',
  'Location & Rental Flotte': 'navigation.items.rental',
  'Logistique & POD (LVE)': 'navigation.items.logistics',
  'Compteurs & Métrologie': 'navigation.items.meters',
  'Jumeau Numérique & RUL': 'navigation.items.digitalTwin',
  'Conducteurs & Affectations': 'navigation.items.drivers',
  'Dispatch & Ordres de Mission': 'navigation.items.dispatch',
  'Référentiel OEM RMI': 'navigation.items.oemScraper',
  'Cockpit Maintenance 5.0': 'navigation.items.maintenanceCockpit',
  'Maintenance 5.0 Cognitive': 'navigation.items.maintenanceCognitive',
  'Pièces & Magasins Atelier': 'navigation.items.parts',
  'Ask DocteurFlotte (Copilote)': 'navigation.items.copilot',
  'DVIR Inspection Numérique': 'navigation.items.dvir',
  'Ordres de Travail (OT)': 'navigation.items.workOrders',
  'Conformité ENACTA': 'navigation.items.compliance',
  'Tableau Décisionnel (ADS)': 'navigation.items.decisions',
  'Live Cockpit GIS': 'navigation.items.liveCockpit',
  'Tactical HUD Châssis': 'navigation.items.tacticalHud',
  'Console Traccar Live': 'navigation.items.fleetLive',
  'Scanner Carburant Naftal': 'navigation.items.fuelScanner',
  'Éco-Conduite & Gaspillage': 'navigation.items.ecoDriving',
  'Chaîne du Froid & Reefers': 'navigation.items.coldChain',
  'Matériels & Protocoles': 'navigation.items.hardware',
  'Conformité Fiscale & G50': 'navigation.items.fiscal',
  'TCO & Coût au km / h': 'navigation.items.tco',
  'Sinistres, Amendes & Assurances': 'navigation.items.claims',
  'Écarts Budgétaires': 'navigation.items.budgetVariances',
  'Coût du Risque d’Inaction': 'navigation.items.inactionRisk',
  'Configuration Tenant': 'navigation.items.tenantConfig',
  'Équipe & Rôles': 'navigation.items.teamUsers',
  'Données & Purge Démo': 'navigation.items.demoPurge',
  'Assistant d’Onboarding': 'navigation.items.onboardingWizard',
  'Console SuperAdmin': 'navigation.items.superadminConsole',
  'Surveillance IA Ollama': 'navigation.items.aiObservability',
  'Organisations & Tenants': 'navigation.items.tenants',
  'Moteur Décisionnel': 'navigation.items.decisionEngineAdmin',
  'Barèmes Fiscaux & Naftal': 'navigation.items.fiscalRatesAdmin',
  'Passerelles Télématiques': 'navigation.items.telematicsGateways',
  'Piste d’Audit Immuable': 'navigation.items.auditTrail',
  'Guide d’Architecture': 'navigation.items.architectureGuide',
};

export function MobileNavDrawer({ isOpen, onClose, session }: MobileNavDrawerProps) {
  const { t, isRtl } = useI18n();
  const { isDemoMode } = useDemoMode();
  const [expandedId, setExpandedId] = useState<string | null>('assets');

  const visibilityCtx = buildNavVisibilityContext(session, isDemoMode);
  const visibleCategories = MOBILE_CATEGORIES.map((cat) => ({
    ...cat,
    items: cat.items.filter((item) => canAccessNavHref(item.href, visibilityCtx)),
  })).filter(
    (cat) =>
      (!cat.requiresAdmin || session?.user?.role === UserRole.PLATFORM_ADMIN) &&
      canAccessNavCategory(cat.id, visibilityCtx) &&
      cat.items.length > 0,
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Navigation principale mobile"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 2000,
        display: 'flex',
        flexDirection: isRtl ? 'row-reverse' : 'row',
      }}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* FOND GRISÉ / BACKDROP */}
      <div
        onClick={onClose}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
        }}
        aria-hidden="true"
      />

      {/* PANNEAU LATÉRAL MOBILE */}
      <div
        style={{
          position: 'relative',
          width: 'min(340px, 85vw)',
          height: '100%',
          background: 'var(--df-bg-surface-1)',
          borderRight: isRtl ? 'none' : '1px solid var(--df-border-focus)',
          borderLeft: isRtl ? '1px solid var(--df-border-focus)' : 'none',
          boxShadow: isRtl ? '-4px 0 24px rgba(0, 0, 0, 0.4)' : '4px 0 24px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 2001,
          textAlign: isRtl ? 'right' : 'left',
        }}
      >
        {/* EN-TÊTE DU TIROIR */}
        <div
          style={{
            padding: '1rem',
            borderBottom: '1px solid var(--df-border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              style={{
                background: 'var(--df-gradient-primary)',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.9rem',
                padding: '0.2rem 0.5rem',
                borderRadius: 'var(--df-radius-md)',
              }}
            >
              DF
            </span>
            <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--df-text-main)' }}>
              DocteurFlotte DZ
            </span>
          </div>

          <button
            onClick={onClose}
            aria-label="Fermer le menu de navigation"
            type="button"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--df-text-muted)',
              cursor: 'pointer',
              padding: '0.25rem 0.5rem',
            }}
          >
            <IconX size={18} />
          </button>
        </div>

        {/* ACCÈS RAPIDE DASHBOARD & COCKPIT */}
        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--df-border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <Link
            href="/dashboard"
            onClick={onClose}
            style={{
              textDecoration: 'none',
              background: 'var(--df-accent-blue-subtle)',
              border: '1px solid var(--df-border-focus)',
              color: 'var(--df-accent-blue)',
              padding: '0.5rem 0.75rem',
              borderRadius: 'var(--df-radius-sm)',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
            }}
          >
            <span>{t('navigation.items.dashboard')}</span>
          </Link>
          <Link
            href="/live-cockpit"
            onClick={onClose}
            style={{
              textDecoration: 'none',
              background: 'var(--df-status-ok-bg)',
              border: '1px solid var(--df-status-ok)',
              color: 'var(--df-status-ok-text)',
              padding: '0.5rem 0.75rem',
              borderRadius: 'var(--df-radius-sm)',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
            }}
          >
            <IconNavigation size={14} strokeWidth={2} style={{ color: 'var(--df-status-ok)' }} />
            <span>{t('navigation.liveCockpitBtn')}</span>
          </Link>
        </div>

        {/* ACCORDION DE CATÉGORIES */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0.75rem 1rem' }}>
          {visibleCategories.map((cat) => {
            const isExpanded = expandedId === cat.id;
            const catKey = cat.id === 'control-plane' ? 'controlPlane' : cat.id;
            const catLabel = t(`navigation.categories.${catKey}.label`);

            return (
              <div key={cat.id} style={{ marginBottom: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : cat.id)}
                  aria-expanded={isExpanded}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 0.65rem',
                    background: isExpanded ? 'var(--df-bg-surface-2)' : 'transparent',
                    border: '1px solid var(--df-border-subtle)',
                    borderRadius: 'var(--df-radius-sm)',
                    color: 'var(--df-text-main)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: isRtl ? 'right' : 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ color: 'var(--df-accent-blue)' }}>{cat.icon}</span>
                    <span>{catLabel}</span>
                  </div>
                  <span
                    style={{
                      transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform var(--df-transition-fast)',
                    }}
                  >
                    <IconChevronDown size={14} />
                  </span>
                </button>

                {isExpanded && (
                  <div
                    style={{
                      padding: isRtl ? '0.4rem 1rem 0.4rem 0' : '0.4rem 0 0.4rem 1rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    {cat.items.map((item, idx) => {
                      const itemTitleKey = MOBILE_ITEM_KEYS[item.title];
                      const itemTitle = itemTitleKey ? t(itemTitleKey) : item.title;

                      return (
                        <Link
                          key={idx}
                          href={item.href}
                          onClick={onClose}
                          style={{
                            textDecoration: 'none',
                            padding: '0.4rem 0.5rem',
                            borderRadius: 'var(--df-radius-xs)',
                            fontSize: '0.80rem',
                            color: 'var(--df-text-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'var(--df-bg-surface-2)',
                            textAlign: isRtl ? 'right' : 'left',
                          }}
                        >
                          <span>{itemTitle}</span>
                          {item.badge && (
                            <span
                              style={{
                                fontSize: '0.62rem',
                                fontWeight: 700,
                                padding: '1px 5px',
                                borderRadius: 'var(--df-radius-full)',
                                background: 'var(--df-accent-blue-subtle)',
                                color: 'var(--df-accent-blue)',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* PIED DU TIROIR */}
        <div
          style={{
            padding: '1rem',
            borderTop: '1px solid var(--df-border-subtle)',
            fontSize: '0.75rem',
            color: 'var(--df-text-muted)',
            textAlign: 'center',
          }}
        >
          DocteurFlotte v3.1 • Souveraineté ANPDP (Loi 18-07)
        </div>
      </div>
    </div>
  );
}

