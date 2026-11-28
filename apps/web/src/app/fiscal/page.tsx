'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Navbar } from '@/components/navigation/Navbar';
import { useDemoMode } from '@/context/DemoModeContext';
import { IconShieldCheck, IconAlertTriangle, IconFileText, IconRefreshCw } from '@/components/navigation/TechIcons';
import { useFiscalComplianceData } from './hooks/useFiscalComplianceData';
import { FiscalKpiSummary } from './components/FiscalKpiSummary';
import { FiscalOverviewTab } from './components/FiscalOverviewTab';
import type { FiscalTabId } from './types';

// Lazy-loading des onglets secondaires pour réduire drastiquement le bundle initial
const FiscalDocumentsTab = dynamic(() =>
  import('./components/FiscalDocumentsTab').then((m) => m.FiscalDocumentsTab)
);
const FiscalLedgerTab = dynamic(() =>
  import('./components/FiscalLedgerTab').then((m) => m.FiscalLedgerTab)
);
const FiscalProfileTab = dynamic(() =>
  import('./components/FiscalProfileTab').then((m) => m.FiscalProfileTab)
);
const FiscalSealsTab = dynamic(() =>
  import('./components/FiscalSealsTab').then((m) => m.FiscalSealsTab)
);
const FiscalEInvoicingTab = dynamic(() =>
  import('./components/FiscalEInvoicingTab').then((m) => m.FiscalEInvoicingTab)
);
const FiscalExportPartnerTab = dynamic(() =>
  import('./components/FiscalExportPartnerTab').then((m) => m.FiscalExportPartnerTab)
);

export default function FiscalCompliancePage() {
  const { isDemoMode } = useDemoMode();
  const [activeTab, setActiveTab] = useState<FiscalTabId>('overview');

  const {
    loading,
    profile,
    cnrcActivities,
    documents,
    assetMap,
    draft,
    seals,
    eInvoicingReport,
    trialBalance,
    ledgerEntries,
    metrics,
    errorMsg,
    currentYear,
    currentMonth,
    refresh,
    addCnrcActivity,
    deleteCnrcActivity,
    exportPartnerAccounting,
  } = useFiscalComplianceData(isDemoMode);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--df-bg-base)', color: 'var(--df-text-main)' }}>
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* EN-TÊTE PRINCIPAL */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[var(--df-border-subtle)] pb-6">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-[var(--df-brand-primary-alpha)] text-[var(--df-brand-primary)]">
              <IconShieldCheck size={26} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--df-text-main)]">
                Conformité Fiscale &amp; Registre G50 (Algérie)
              </h1>
              <p className="text-sm text-[var(--df-text-muted)]">
                Qualification déterministe Loi de Finances, CIDTA &amp; Code TCA. Zéro taux codé en dur. Scellements immuables SHA-256.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/fiscal/declarations"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--df-brand-primary)] text-white hover:opacity-90 shadow-sm transition-all"
            >
              <IconFileText size={16} />
              <span>Brouillon G50 &amp; Scellement</span>
            </Link>
            <button
              onClick={refresh}
              disabled={loading}
              className="p-2 rounded-lg border border-[var(--df-border-subtle)] text-[var(--df-text-muted)] hover:text-[var(--df-text-main)] hover:bg-[var(--df-bg-surface-elevated)] transition-all cursor-pointer"
              title="Rafraîchir"
              aria-label="Rafraîchir les données fiscales"
            >
              <IconRefreshCw size={18} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* MESSAGES D'ALERTE */}
        {errorMsg && (
          <div role="alert" className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400 text-sm flex items-center gap-3">
            <IconAlertTriangle size={18} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!loading && !profile && (
          <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <IconAlertTriangle size={20} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold">Profil fiscal non configuré (Mode Lecture Seule)</p>
                <p className="text-xs opacity-90 mt-1">
                  Veuillez renseigner votre NIF, NIS, RC et régime fiscal pour activer l’ingestion et le scellement opposable des déclarations G50.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('profile')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-all shrink-0 cursor-pointer"
            >
              Configurer le NIF
            </button>
          </div>
        )}

        <FiscalKpiSummary metrics={metrics} />

        {/* ONGLETS */}
        <div role="tablist" aria-label="Sections conformité fiscale" className="flex border-b border-[var(--df-border-subtle)] gap-2 overflow-x-auto scrollbar-none max-w-full whitespace-nowrap">
          {(
            [
              { id: 'overview', label: 'Vue d’Ensemble & Échéances' },
              { id: 'documents', label: `Pièces Comptables par Actif (${documents.length})` },
              {
                id: 'ledger',
                label: `Grand Livre & Balance (${ledgerEntries.length})`,
                badge: 'SCF',
                badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
              },
              { id: 'profile', label: 'Profil Fiscal & NIF' },
              { id: 'seals', label: `Journal des Scellés SHA-256 (${seals.length})` },
              {
                id: 'e-invoicing',
                label: 'Pack Préparation e-Facturation DGI',
                badge: '2027',
                badgeClass: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
              },
              {
                id: 'export-partner',
                label: 'Export ERP Partenaire (PC Compta / Odoo)',
                badge: '1-CLIC',
                badgeClass: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
              },
            ] as const
          ).map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-semibold border-b-2 transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
                  isSelected
                    ? 'border-[var(--df-brand-primary)] text-[var(--df-brand-primary)]'
                    : 'border-transparent text-[var(--df-text-muted)] hover:text-[var(--df-text-main)]'
                }`}
              >
                {'badge' in tab && tab.badge && (
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${tab.badgeClass}`}>
                    {tab.badge}
                  </span>
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* CONTENU DYNAMIQUE DES ONGLETS */}
        {activeTab === 'overview' && (
          <FiscalOverviewTab currentMonth={currentMonth} currentYear={currentYear} draft={draft} />
        )}
        {activeTab === 'documents' && (
          <FiscalDocumentsTab documents={documents} assetMap={assetMap} />
        )}
        {activeTab === 'ledger' && (
          <FiscalLedgerTab
            currentYear={currentYear}
            trialBalance={trialBalance}
            ledgerEntries={ledgerEntries}
            assetMap={assetMap}
          />
        )}
        {activeTab === 'profile' && (
          <FiscalProfileTab
            profile={profile}
            cnrcActivities={cnrcActivities}
            onAddCnrc={addCnrcActivity}
            onDeleteCnrc={deleteCnrcActivity}
          />
        )}
        {activeTab === 'seals' && <FiscalSealsTab seals={seals} />}
        {activeTab === 'e-invoicing' && <FiscalEInvoicingTab eInvoicingReport={eInvoicingReport} />}
        {activeTab === 'export-partner' && (
          <FiscalExportPartnerTab
            defaultYear={currentYear}
            defaultMonth={currentMonth}
            onGenerateExport={exportPartnerAccounting}
          />
        )}
      </main>
    </div>
  );
}
