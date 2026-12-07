'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useI18n } from '../../lib/i18n';
import { AuthClient, NavbarSession } from '../../lib/api-auth';
import { useDemoMode } from '../../context/DemoModeContext';
import {
  buildNavVisibilityContext,
  canAccessNavCategory,
  canAccessNavHref,
} from './navigationVisibility';

import {
  IconTruck,
  IconWrench,
  IconBarChart3,
  IconActivity,
  IconSlidersHorizontal,
  IconShieldCheck,
  IconChevronDown,
  IconX,
} from './TechIcons';

interface SubFeature {
  title: string;
  desc: string;
  href: string;
  badge?: string;
  isExternal?: boolean;
  itemKey?: string;
}

interface FeatureCategory {
  id: string;
  label: string;
  shortLabel?: string;
  iconNode: React.ReactNode;
  subfeatures: SubFeature[];
}

const FEATURE_CATEGORIES: FeatureCategory[] = [
  {
    id: 'assets',
    label: 'Parc & Actifs',
    shortLabel: 'Parc',
    iconNode: <IconTruck size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Tableau de Bord Exécutif',
        desc: 'Vue de pilotage globale, KPIs flotte, alertes actives et arbitrage DZD.',
        href: '/dashboard',
        badge: 'PILOTAGE',
      },
      {
        title: 'Inventaire des Actifs',
        desc: 'Poids lourds, engins BTP, véhicules légers et équipements industriels.',
        href: '/assets',
        badge: 'ACTIF',
      },
      {
        title: 'Chantiers & Engins BTP',
        desc: 'Affectations, suivi horaire anti-dérive (CAN J1939) et rentabilité par site.',
        href: '/chantiers',
        badge: 'BTP & ENGINS',
      },
      {
        title: 'Agriculture Saharienne & Forages',
        desc: 'Pivots d’irrigation albiens (L/h), suivi déterministe et moisson à la tâche (CCLS).',
        href: '/agriculture',
        badge: 'AGRI SAHARA',
      },
      {
        title: 'Mines, Carrières & Pneus OTR',
        desc: 'Dumpers miniers 100T, calcul physique TKPH anti-éclatement et coût DZD/Tonne.',
        href: '/mining',
        badge: 'MINES OTR',
      },
      {
        title: 'Transport TMD & Hydrocarbures',
        desc: 'Citernes 36 000L Magyar, brevets TMD DTW, tests APAVE et vannes géofencées.',
        href: '/tmd',
        badge: 'TMD DÉCRET',
      },
      {
        title: 'Compteurs & Métrologie',
        desc: 'Suivi kilométrique, heures moteur et cycles sans saut négatif.',
        href: '/assets',
        badge: 'ACTIF',
      },
      {
        title: 'Jumeau Numérique & RUL',
        desc: 'Modélisation physique en continu des 5 organes d’usure et simulation What-If.',
        href: '/digital-twin',
        badge: 'PHYSIQUE IA',
      },
      {
        title: 'Conducteurs & Affectations',
        desc: 'Missions opérationnelles, validité permis et attribution des cartes/clés.',
        href: '/drivers',
        badge: 'RH & PERMIS',
      },
      {
        title: 'Dispatch & Ordres de Mission (OM)',
        desc: 'Machine à états Gate DZ, restrictions 58 Wilayas et jetons QR cryptographiques HMAC-256.',
        href: '/dispatch',
        badge: 'OFFICIEL DZ',
      },
      {
        title: 'Logistique & POD (LVE)',
        desc: 'Lettres de voiture Décret 03-223, preuves de livraison mobile et score OTIF.',
        href: '/logistics',
        badge: 'LVE DÉCRET',
      },
      {
        title: 'Référentiel & Scraper OEM RMI',
        desc: 'Extraction souveraine (Olyslager, AUTODOC, PDF) et décodage VIN Algérie.',
        href: '/oem-scraper',
        badge: 'OEM RMI',
      },
    ],
  },
  {
    id: 'maintenance',
    label: 'Maintenance 5.0',
    shortLabel: 'Maintenance',
    iconNode: <IconWrench size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Maintenance 5.0 Cognitive & RUL',
        desc: 'Physique déterministe 0 DA, J1939/OBD, arbitrage financier DZD (SAD -> ADS) et RUL sous-systèmes.',
        href: '/maintenance',
        badge: 'MONOPOLE 5.0',
      },
      {
        title: 'Cockpit Maintenance 5.0 & Plans OEM',
        desc: '5 innovations de rupture 0 DA, usure saharienne et arbitrage financier prescriptif.',
        href: '/preventive',
        badge: 'MAINTENANCE 5.0',
      },
      {
        title: 'Pièces & Magasins Atelier',
        desc: 'Inventaire des stocks PDR, seuils de réapprovisionnement et bons de commande fournisseurs.',
        href: '/parts',
        badge: 'STOCKS PDR',
      },
      {
        title: 'Ask DocteurFlotte (Copilote IA)',
        desc: 'Diagnostic conversationnel de panne, preuves physiques et arbitrage ADS.',
        href: '/copilot',
        badge: 'COPILOT IA',
      },
      {
        title: 'DVIR Inspection Numérique Mobile',
        desc: 'Contrôles avant départ et fin de tournée, conformité ENACTA et déclenchement d’OT.',
        href: '/dvir',
        badge: 'OFFLINE-FIRST',
      },
      {
        title: 'Ordres de Travail (OT)',
        desc: 'Gestion des interventions atelier, pièces et main d\'œuvre.',
        href: '/work-orders',
        badge: 'ACTIF',
      },
      {
        title: 'Conformité Réglementaire',
        desc: 'Contrôles techniques ENACTA, assurances et restrictions JORADP.',
        href: '/compliance',
        badge: 'ENACTA DZ',
      },
      {
        title: 'Tableau Décisionnel',
        desc: 'Arbitrages économiques explicables et boucle décision → action.',
        href: '/decisions',
        badge: 'ACTIF',
      },
      {
        title: 'Chaîne Opposable & TDOE (Gates 1-8)',
        desc: 'Preuves P1-P5, Rule Manifest, corrélations, cas de contrôle SLA, Outbox & apprentissage R18.',
        href: '/decisions?tab=CONTROL_CHAIN',
        badge: 'GATES 1-8',
      },
    ],
  },
  {
    id: 'telematics',
    label: 'Télématique & IoT',
    shortLabel: 'Télématique',
    iconNode: <IconActivity size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Live Cockpit & Télémétrie GIS',
        desc: 'Vue temps réel ultra-haute densité : carte vectorielle, double vitesse, jauges OBD-II/J1939 et console CAN brute.',
        href: '/live-cockpit',
        badge: 'COCKPIT GIS',
      },
      {
        title: 'Tactical HUD (Scanner Châssis)',
        desc: 'Inspection vectorielle Hard Sci-Fi : 6 gabarits (Tourisme à Articulé), 5 organes CAN/J1939 cliquables, VHI & RUL.',
        href: '/live-cockpit/hud',
        badge: 'TACTICAL HUD',
      },
      {
        title: 'Console Fleet Live & GPS',
        desc: 'Activer et enregistrer vos boîtiers GPS par IMEI, appairer aux véhicules et synchroniser Traccar / Flespi.',
        href: '/telematics',
        badge: 'BOÎTIERS & IMEI',
      },
      {
        title: 'Scanner Naftal & Anti-Fraude',
        desc: 'Extraction OCR des reçus de carburant et certification jauge Traccar.',
        href: '/fuel-scanner',
        badge: 'ANTI-FRAUDE',
      },
      {
        title: 'Éco-Conduite & Gaspillage Naftal',
        desc: 'Chasse au ralenti excessif, primes de conduite et valorisation financière selon le barème officiel.',
        href: '/eco-driving',
        badge: 'SAMSARA ECO',
      },
      {
        title: 'Chaîne du Froid & Groupes Frigo',
        desc: 'Télémétrie thermique Reefers (lait, viandes, vaccins) sous climat saharien.',
        href: '/cold-chain',
        badge: 'REEFER IOT',
      },
      {
        title: 'Matériels IoT & Protocoles',
        desc: 'Référentiel certifié des boîtiers Traccar & Flespi (Teltonika, Coban, Ruptela, Queclink, CAN J1939).',
        href: '/telematics/hardware',
        badge: 'CATALOGUE',
      },
    ],
  },
  {
    id: 'economics',
    label: 'Gestion & TCO',
    shortLabel: 'Gestion',
    iconNode: <IconBarChart3 size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Conformité Fiscale & G50',
        desc: 'Qualification déterministe Loi de Finances, Art. 30 TCA et scellement SHA-256.',
        href: '/fiscal',
        badge: 'SOUVERAIN DGI',
      },
      {
        title: 'Location & Rental Flotte',
        desc: 'Contrats, plannings, check-in/out numériques et facturation TVA 19%.',
        href: '/rental',
        badge: 'RENTAL DZD',
      },
      {
        title: 'TCO & Coût au km / h',
        desc: 'Décomposition des coûts directs de possession et d\'usage.',
        href: '/tco',
        badge: 'ANALYTIQUE',
      },
      {
        title: 'Sinistres, Amendes & Assurances',
        desc: 'Constats d\'accidents, suivi des contraventions de police et dossiers d\'indemnisation assurance.',
        href: '/claims-fines',
        badge: 'RISQUES DZ',
      },
      {
        title: 'Écarts Budgétaires',
        desc: 'Comparatif dépenses réelles vs budgets prévisionnels alloués.',
        href: '/decisions',
        badge: 'ACTIF',
      },
      {
        title: 'Coût du Risque d\'Inaction',
        desc: 'Calcul financier des pannes potentielles non traitées.',
        href: '/decisions',
        badge: 'ARBITRAGE ADS',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Paramètres',
    shortLabel: 'Paramètres',
    iconNode: <IconSlidersHorizontal size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Configuration Tenant',
        desc: 'Seuils opérationnels, barèmes financiers et devise sans valeur en dur.',
        href: '/settings',
        badge: 'ZÉRO HARDCODE',
      },
      {
        title: 'Équipe & Rôles',
        desc: 'Gestion des comptes gestionnaires, chefs d’atelier, chauffeurs et comptables.',
        href: '/settings/users',
        badge: 'RBAC',
      },
      {
        title: 'Données & Purge Démo',
        desc: 'Bascule propre vers les données réelles et purge synthétique.',
        href: '/settings',
        badge: 'SOUVERAINETÉ',
      },
      {
        title: 'Abonnement & Facturation DGI',
        desc: 'Plan actif, décompte des véhicules roulants et factures proformas.',
        href: '/settings/subscription',
        badge: 'DZD',
      },
      {
        title: 'Assistant d\'Onboarding',
        desc: 'Configuration initiale guidée par étape d\'activation.',
        href: '/setup',
      },
    ],
  },
  {
    id: 'control-plane',
    label: 'Administration',
    shortLabel: 'Admin',
    iconNode: <IconShieldCheck size={14} strokeWidth={1.75} />,
    subfeatures: [
      {
        title: 'Console SuperAdmin',
        desc: 'Pilotage global du SaaS, quotas tenants et métriques de la plateforme.',
        href: '/admin',
        badge: 'SUPERADMIN',
      },
      {
        title: 'Surveillance IA Souveraine (Ollama / Qwen)',
        desc: 'Console d’observabilité en temps réel, télémétrie GPU/CPU, buffer d’audit Loi 18-07 et test d’inférence.',
        href: '/admin/ai-observability',
        badge: 'QWEN 2.5 LIVE',
      },
      {
        title: 'Organisations & Tenants',
        desc: 'Gestion des quotas, statuts et attribution des modes d\'exploitation 0/1/2.',
        href: '/admin/tenants',
      },
      {
        title: 'Abonnements & Licences',
        desc: 'Plans tarifaires DZ, négociation contrats et facturation proforma.',
        href: '/admin/subscriptions',
      },
      {
        title: 'Moteur Décisionnel (6 Physiques)',
        desc: 'Gouvernance des 6 algorithmes physiques déterministes et rollbacks immuables.',
        href: '/admin/decision-engine',
        badge: 'v2.0 REVISED',
      },
      {
        title: 'Barèmes Fiscaux & Naftal',
        desc: 'Prix des carburants 2026, vignettes LF 2025 et périodicités ENACTA.',
        href: '/admin/fiscal',
      },
      {
        title: 'Passerelles Télématiques',
        desc: 'Supervision Traccar Souverain (port 8085) et bascule Flespi sans PII.',
        href: '/admin/gateways',
      },
      {
        title: 'Piste d’Audit Immuable',
        desc: 'Journal append-only avec chaînage SHA-256 et déclencheur anti-tampering.',
        href: '/admin/audit',
      },
      {
        title: 'Guide d’Architecture & Fonctionnement',
        desc: 'Documentation intégrale du SaaS : 3 modes, 6 algorithmes physiques, RLS et Loi 18-07.',
        href: '/guide',
        badge: 'GUIDE v2.0',
      },
    ],
  },
];

const SUBFEATURE_KEYS: Record<string, string> = {
  'Tableau de Bord Exécutif': 'navigation.items.dashboard',
  'Inventaire des Actifs': 'navigation.items.assetsInventory',
  'Chantiers & Engins BTP': 'navigation.items.chantiers',
  'Agriculture Saharienne & Forages': 'navigation.items.agriculture',
  'Mines, Carrières & Pneus OTR': 'navigation.items.mining',
  'Transport TMD & Hydrocarbures': 'navigation.items.tmd',
  'Compteurs & Métrologie': 'navigation.items.meters',
  'Jumeau Numérique & RUL': 'navigation.items.digitalTwin',
  'Conducteurs & Affectations': 'navigation.items.drivers',
  'Dispatch & Ordres de Mission (OM)': 'navigation.items.dispatch',
  'Logistique & POD (LVE)': 'navigation.items.logistics',
  'Référentiel & Scraper OEM RMI': 'navigation.items.oemScraper',
  'Maintenance 5.0 Cognitive & RUL': 'navigation.items.maintenanceCognitive',
  'Cockpit Maintenance 5.0 & Plans OEM': 'navigation.items.maintenanceCockpit',
  'Pièces & Magasins Atelier': 'navigation.items.parts',
  'Ask DocteurFlotte (Copilote IA)': 'navigation.items.copilot',
  'DVIR Inspection Numérique Mobile': 'navigation.items.dvir',
  'Ordres de Travail (OT)': 'navigation.items.workOrders',
  'Conformité Réglementaire': 'navigation.items.compliance',
  'Tableau Décisionnel': 'navigation.items.decisions',
  'Live Cockpit & Télémétrie GIS': 'navigation.items.liveCockpit',
  'Tactical HUD (Scanner Châssis)': 'navigation.items.tacticalHud',
  'Console Fleet Live & GPS': 'navigation.items.fleetLive',
  'Scanner Naftal & Anti-Fraude': 'navigation.items.fuelScanner',
  'Éco-Conduite & Gaspillage Naftal': 'navigation.items.ecoDriving',
  'Chaîne du Froid & Groupes Frigo': 'navigation.items.coldChain',
  'Matériels IoT & Protocoles': 'navigation.items.hardware',
  'Conformité Fiscale & G50': 'navigation.items.fiscal',
  'Location & Rental Flotte': 'navigation.items.rental',
  'TCO & Coût au km / h': 'navigation.items.tco',
  'Sinistres, Amendes & Assurances': 'navigation.items.claims',
  'Écarts Budgétaires': 'navigation.items.budgetVariances',
  'Coût du Risque d\'Inaction': 'navigation.items.inactionRisk',
  'Configuration Tenant': 'navigation.items.tenantConfig',
  'Équipe & Rôles': 'navigation.items.teamUsers',
  'Données & Purge Démo': 'navigation.items.demoPurge',
  'Abonnement & Facturation DGI': 'navigation.items.dgiSubscription',
  'Assistant d\'Onboarding': 'navigation.items.onboardingWizard',
  'Console SuperAdmin': 'navigation.items.superadminConsole',
  'Surveillance IA Souveraine (Ollama / Qwen)': 'navigation.items.aiObservability',
  'Organisations & Tenants': 'navigation.items.tenants',
  'Abonnements & Licences': 'navigation.items.subscriptions',
  'Moteur Décisionnel (6 Physiques)': 'navigation.items.decisionEngineAdmin',
  'Barèmes Fiscaux & Naftal': 'navigation.items.fiscalRatesAdmin',
  'Passerelles Télématiques': 'navigation.items.telematicsGateways',
  'Piste d’Audit Immuable': 'navigation.items.auditTrail',
  'Guide d’Architecture & Fonctionnement': 'navigation.items.architectureGuide',
};

export function NavFeaturesMenu({ session }: { session?: NavbarSession | null }) {
  const { t, isRtl } = useI18n();
  const { isDemoMode } = useDemoMode();
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const resolvedSession = session ?? AuthClient.getSession();
  const visibilityCtx = buildNavVisibilityContext(resolvedSession, isDemoMode);
  const visibleCategories = FEATURE_CATEGORIES.map((cat) => ({
    ...cat,
    subfeatures: cat.subfeatures.filter((sub) => canAccessNavHref(sub.href, visibilityCtx)),
  })).filter((cat) => canAccessNavCategory(cat.id, visibilityCtx) && cat.subfeatures.length > 0);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <nav ref={menuRef} style={{ position: 'relative', maxWidth: '100%', width: '100%', display: 'flex', justifyContent: 'center' }} aria-label="Navigation principale">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '0.28rem',
          background: 'var(--df-bg-surface-2)',
          padding: '0.22rem 0.45rem',
          borderRadius: 'var(--df-radius-md)',
          border: '1px solid var(--df-border-subtle)',
          maxWidth: '100%',
          overflow: 'visible',
        }}
      >
        <Link
          href="/dashboard"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.26rem 0.65rem',
            borderRadius: 'var(--df-radius-sm)',
            background: 'var(--df-accent-blue-subtle)',
            color: 'var(--df-accent-blue)',
            fontSize: '0.78rem',
            fontWeight: 700,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <span>{t('navigation.items.dashboard')}</span>
        </Link>
        {visibleCategories.map((cat) => {
          const isOpen = activeMenu === cat.id;
          const catKey = cat.id === 'control-plane' ? 'controlPlane' : cat.id;
          const catLabel = t(`navigation.categories.${catKey}.label`);

          return (
            <button
              key={cat.id}
              onClick={() => setActiveMenu(isOpen ? null : cat.id)}
              type="button"
              aria-expanded={isOpen}
              title={catLabel}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.26rem 0.6rem',
                borderRadius: 'var(--df-radius-sm)',
                background: isOpen ? 'var(--df-bg-surface-3)' : 'transparent',
                color: isOpen ? 'var(--df-text-main)' : 'var(--df-text-secondary)',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: isOpen ? 700 : 600,
                transition: 'all var(--df-transition-fast)',
                outline: 'none',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                if (!isOpen) {
                  e.currentTarget.style.color = 'var(--df-text-main)';
                  e.currentTarget.style.background = 'var(--df-bg-surface-3)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isOpen) {
                  e.currentTarget.style.color = 'var(--df-text-secondary)';
                  e.currentTarget.style.background = 'transparent';
                }
              }}
            >
              <span style={{ display: 'flex', color: 'var(--df-accent-blue)' }}>{cat.iconNode}</span>
              <span>{catLabel}</span>
              <span
                style={{
                  display: 'flex',
                  transition: 'transform var(--df-transition-fast)',
                  transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  opacity: 0.6,
                }}
              >
                <IconChevronDown size={11} strokeWidth={2} />
              </span>
            </button>
          );
        })}
      </div>

      {/* PANNEAU DÉROULANT (MEGAMENU CONTEXTUEL LARGE À 2 COLONNES) */}
      {activeMenu && (
        <div
          role="region"
          aria-label="Sous-menu détaillé"
          style={{
            position: 'absolute',
            top: 'calc(100% + 0.5rem)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1200,
            width: 'min(680px, calc(100vw - 1.5rem))',
            background: 'var(--df-bg-surface-1)',
            border: '1px solid var(--df-border-focus)',
            borderRadius: 'var(--df-radius-lg)',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--df-border-subtle)',
            padding: '1.25rem',
            animation: 'fadeIn 150ms ease-out',
          }}
        >
          {(() => {
            const cat = visibleCategories.find((c) => c.id === activeMenu);
            if (!cat) return null;
            const catKey = cat.id === 'control-plane' ? 'controlPlane' : cat.id;
            const catLabel = t(`navigation.categories.${catKey}.label`);

            return (
              <div dir={isRtl ? 'rtl' : 'ltr'}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid var(--df-border-subtle)',
                    marginBottom: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ display: 'flex', color: 'var(--df-accent-blue)' }}>{cat.iconNode}</span>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--df-text-main)' }}>
                      {catLabel}
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveMenu(null)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--df-text-muted)',
                      cursor: 'pointer',
                      padding: '2px',
                    }}
                  >
                    <IconX size={14} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: cat.subfeatures.length > 2 ? 'repeat(auto-fit, minmax(260px, 1fr))' : '1fr',
                    gap: '0.5rem',
                    maxHeight: 'min(500px, calc(100vh - 120px))',
                    overflowY: 'auto',
                    paddingRight: isRtl ? 0 : '0.2rem',
                    paddingLeft: isRtl ? '0.2rem' : 0,
                  }}
                >
                  {cat.subfeatures.map((item, idx) => {
                    const itemTitleKey = SUBFEATURE_KEYS[item.title];
                    const itemTitle = itemTitleKey ? t(itemTitleKey) : item.title;

                    return (
                      <Link
                        key={idx}
                        href={item.href}
                        onClick={() => setActiveMenu(null)}
                        style={{
                          display: 'block',
                          padding: '0.65rem 0.85rem',
                          borderRadius: 'var(--df-radius-md)',
                          background: 'var(--df-bg-surface-2)',
                          border: '1px solid transparent',
                          textDecoration: 'none',
                          transition: 'all var(--df-transition-fast)',
                          textAlign: isRtl ? 'right' : 'left',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = 'var(--df-border-focus)';
                          e.currentTarget.style.transform = isRtl ? 'translateX(-3px)' : 'translateX(3px)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = 'transparent';
                          e.currentTarget.style.transform = 'none';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--df-text-main)' }}>
                            {itemTitle}
                          </span>
                          {item.badge && (
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: 'var(--df-radius-full)',
                                background: 'var(--df-accent-blue-subtle)',
                                color: 'var(--df-accent-blue)',
                                border: '1px solid var(--df-border-subtle)',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p style={{ fontSize: '0.75rem', color: 'var(--df-text-muted)', margin: 0, lineHeight: 1.4 }}>
                          {item.desc}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </nav>
  );
}
