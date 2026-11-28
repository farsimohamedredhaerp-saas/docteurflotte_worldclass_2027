'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { Navbar } from '../../components/navigation/Navbar';
import { IconCreditCard, IconCheck, IconAlertTriangle, IconRadio } from '../../components/navigation/TechIcons';
import { useDemoMode } from '@/context/DemoModeContext';
import { useTenantSettings } from './hooks/useTenantSettings';
import { OperationalSettingsTab } from './components/OperationalSettingsTab';
import type { SettingsTab } from './types';

// Lazy-loading des onglets secondaires via next/dynamic
const EconomicSettingsTab = dynamic(() =>
  import('./components/EconomicSettingsTab').then((m) => m.EconomicSettingsTab)
);
const RegionalSettingsTab = dynamic(() =>
  import('./components/RegionalSettingsTab').then((m) => m.RegionalSettingsTab)
);
const DataOriginSettingsTab = dynamic(() =>
  import('./components/DataOriginSettingsTab').then((m) => m.DataOriginSettingsTab)
);
const EngineRulesSettingsTab = dynamic(() =>
  import('./components/EngineRulesSettingsTab').then((m) => m.EngineRulesSettingsTab)
);

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTab; label: string }> = [
  { id: 'operational', label: '1. Métrologie & Intégrité' },
  { id: 'economic', label: '2. Barèmes Financiers' },
  { id: 'regional', label: '3. Régionalisation & Marque' },
  { id: 'data', label: '4. Données & Démo' },
  { id: 'engine-rules', label: '5. Moteurs Déterministes & Fiscalité' },
];

export default function SettingsPage() {
  const { isDemoMode } = useDemoMode();
  const [activeTab, setActiveTab] = useState<SettingsTab>('operational');

  const {
    tenantName,
    isLoading,
    isSaving,
    feedback,
    formState,
    updateField,
    dataOrigin,
    isPurging,
    rulesList,
    isUpdatingRule,
    saveSettings,
    saveRuleParam,
    resetRuleParam,
    purgeDemoData,
  } = useTenantSettings(isDemoMode);

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: 'var(--df-bg-base)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--df-text-muted)' }}>
        Chargement des paramètres de votre organisation...
      </div>
    );
  }

  return (
    <>
      <Navbar />
      <div style={{ minHeight: '100vh', backgroundColor: 'var(--df-bg-base)', padding: '24px 20px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ width: '100%', maxWidth: '1020px', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
            <Link href="/dashboard" style={{ textDecoration: 'none' }}>
              <Button variant="outline" size="sm">
                ← Retour au Tableau de Bord
              </Button>
            </Link>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Link href="/telematics" style={{ textDecoration: 'none' }}>
                <Button variant="secondary" size="sm">
                  <IconRadio size={14} className="inline mr-1" />
                  Boîtiers GPS &amp; Appairage IMEI
                </Button>
              </Link>
              <Link href="/settings/users" style={{ textDecoration: 'none' }}>
                <Button variant="secondary" size="sm">
                  Équipe &amp; Rôles
                </Button>
              </Link>
              <Link href="/settings/subscription" style={{ textDecoration: 'none' }}>
                <Button variant="secondary" size="sm" style={{ border: '1px solid rgba(16, 185, 129, 0.4)', color: '#34d399', background: 'rgba(16, 185, 129, 0.08)' }}>
                  <IconCreditCard size={14} className="inline mr-1" />
                  Mon Abonnement &amp; Factures DGI
                </Button>
              </Link>
              <Badge variant="ok">RLS Isolation Active</Badge>
              <span style={{ fontSize: '13px', color: 'var(--df-text-muted)' }}>
                Tenant : <strong>{tenantName}</strong>
              </span>
            </div>
          </div>

          <div style={{ marginBottom: '28px' }}>
            <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--df-text-main)', margin: '0 0 6px 0' }}>
              Configuration &amp; Personnalisation de l&apos;Organisation
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--df-text-muted)', margin: 0 }}>
              Conformément à la règle d&apos;or <em>« Zéro Constante en Dur »</em>, l&apos;ensemble des seuils, fréquences, barèmes et règles financières sont personnalisables par votre organisation.
            </p>
          </div>

          {feedback && (
            <div
              role="status"
              style={{
                padding: '14px 18px',
                borderRadius: '8px',
                backgroundColor: feedback.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: `1px solid ${feedback.type === 'success' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                color: feedback.type === 'success' ? '#86efac' : '#fca5a5',
                fontSize: '13px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {feedback.type === 'success' ? <IconCheck size={16} /> : <IconAlertTriangle size={16} />}
              <span>{feedback.message}</span>
            </div>
          )}

          <div role="tablist" aria-label="Onglets de configuration" style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--df-border-subtle)', marginBottom: '24px', overflowX: 'auto' }}>
            {SETTINGS_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    padding: '12px 18px',
                    fontSize: '14px',
                    fontWeight: isActive ? 700 : 500,
                    color: isActive ? 'var(--df-accent-cyan)' : 'var(--df-text-muted)',
                    border: 'none',
                    borderBottom: isActive ? '2px solid var(--df-accent-cyan)' : '2px solid transparent',
                    backgroundColor: 'transparent',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={saveSettings}>
            <div
              className="df-glass"
              style={{
                padding: '32px',
                borderRadius: '16px',
                border: '1px solid var(--df-border-subtle)',
                boxShadow: 'var(--df-shadow-lg)',
                marginBottom: '28px',
              }}
            >
              {activeTab === 'operational' && (
                <OperationalSettingsTab formState={formState} onUpdateField={updateField} />
              )}
              {activeTab === 'economic' && (
                <EconomicSettingsTab formState={formState} onUpdateField={updateField} />
              )}
              {activeTab === 'regional' && (
                <RegionalSettingsTab formState={formState} onUpdateField={updateField} />
              )}
              {activeTab === 'data' && (
                <DataOriginSettingsTab
                  dataOrigin={dataOrigin}
                  isPurging={isPurging}
                  onConfirmPurge={purgeDemoData}
                />
              )}
              {activeTab === 'engine-rules' && (
                <EngineRulesSettingsTab
                  rulesList={rulesList}
                  isUpdatingRule={isUpdatingRule}
                  onSaveRuleParam={saveRuleParam}
                  onResetRuleParam={resetRuleParam}
                />
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <Link href="/dashboard" style={{ textDecoration: 'none' }}>
                <Button type="button" variant="outline" size="lg">
                  Annuler
                </Button>
              </Link>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isSaving}
                style={{ minWidth: '180px', justifyContent: 'center' }}
              >
                {isSaving ? 'Enregistrement...' : 'Enregistrer les Paramètres'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
