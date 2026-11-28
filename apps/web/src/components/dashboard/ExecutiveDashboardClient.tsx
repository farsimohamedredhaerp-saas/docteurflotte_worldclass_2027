'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Navbar } from '../navigation/Navbar';
import { HighDensityKpiGrid } from '../density/HighDensityKpiGrid';
import { FleetHighDensityTable, FleetUnitRecord } from '../density/FleetHighDensityTable';
import { ApiStatusPanel } from '../ApiStatusPanel';
import { useDemoMode } from '../../context/DemoModeContext';
import { useDashboardSession } from './hooks/useDashboardSession';
import { useFleetAssets } from './hooks/useFleetAssets';
import { useDashboardDemoData } from './hooks/useDashboardDemoData';
import { useExecutiveDecisions } from './hooks/useExecutiveDecisions';
import { useFleetMetrics } from './hooks/useFleetMetrics';
import { mapAssetToFleetUnit } from './mappers/assetToFleetUnit';
import { DashboardHero } from './components/DashboardHero';
import { DemoBanner } from './components/DemoBanner';
import { NotificationBanner } from './components/NotificationBanner';
import { EmptyFleetPrompt } from './components/EmptyFleetPrompt';
import { MaintenanceParadigm } from './components/MaintenanceParadigm';
import { DecisionsBoard } from './components/DecisionsBoard';
import { DashboardFooter } from './components/DashboardFooter';
import type { DecisionItem } from './types';

export type { DecisionItem };

const DemoChartsSection = dynamic(() =>
  import('./components/DemoChartsSection').then((m) => m.DemoChartsSection)
);
const DismissDecisionModal = dynamic(
  () => import('./components/DismissDecisionModal').then((m) => m.DismissDecisionModal),
  { ssr: false }
);

export function ExecutiveDashboardClient() {
  const { isDemoMode, toggleDemoMode } = useDemoMode();
  const { session } = useDashboardSession();
  const { assets, isLoadingAssets, error: assetsError, retry: retryAssets } = useFleetAssets({
    token: session.token,
    isDemoMode,
  });
  const { demoData } = useDashboardDemoData(isDemoMode);

  const {
    decisions,
    filteredDecisions,
    selectedFilter,
    setSelectedFilter,
    notification,
    clearNotification,
    handleApprove,
    openDismissModal,
    closeDismissModal,
    handleDismissConfirm,
    handleResetDemo,
    isDismissModalOpen,
    dismissModalDecision,
  } = useExecutiveDecisions({
    token: session.token,
    isDemoMode,
    demoDecisions: demoData?.decisions,
  });

  const metrics = useFleetMetrics({
    isDemoMode,
    demoMetrics: demoData?.metrics,
    assets,
  });

  const tableUnits = useMemo<FleetUnitRecord[]>(() => {
    if (isDemoMode) return demoData ? demoData.fleetUnits : [];
    return assets.map((a, idx) => mapAssetToFleetUnit(a, idx));
  }, [isDemoMode, assets, demoData]);

  const demoEnabled =
    process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  return (
    <div className="min-h-screen bg-[var(--df-bg-canvas)] text-[var(--df-text-main)] transition-colors duration-[var(--df-dur-base,200ms)]">
      <Navbar onResetDemo={handleResetDemo} />

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-16">
        {isDemoMode && (
          <DemoBanner
            hasToken={!!session.token}
            onExitDemo={() => toggleDemoMode(false)}
          />
        )}

        <NotificationBanner message={notification} onClose={clearNotification} />

        {assetsError && !isDemoMode && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200 text-xs font-medium"
          >
            <span>{assetsError}</span>
            <button
              onClick={retryAssets}
              className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-800 dark:text-rose-100 text-[11px] font-bold cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        )}

        <DashboardHero isDemoMode={isDemoMode} assetCount={assets.length} />

        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Métrologie de Flotte &amp; Performance Opérationnelle
            </h2>
            <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
              Rafraîchissement &lt; 5s • Référentiel JORADP / ENACTA
            </span>
          </div>
          <HighDensityKpiGrid metrics={metrics} isLoading={isLoadingAssets} />
        </section>

        {!isDemoMode && assets.length === 0 && !isLoadingAssets ? (
          <EmptyFleetPrompt
            tenantName={session.tenantName}
            demoEnabled={demoEnabled}
            onExploreDemo={() => toggleDemoMode(true)}
          />
        ) : isDemoMode && demoData ? (
          <DemoChartsSection demoData={demoData} />
        ) : null}

        <MaintenanceParadigm />

        <section className="mb-8">
          <FleetHighDensityTable units={tableUnits} isLoading={isLoadingAssets} />
        </section>

        <DecisionsBoard
          decisions={decisions}
          filteredDecisions={filteredDecisions}
          selectedFilter={selectedFilter}
          onSelectFilter={setSelectedFilter}
          isDemoMode={isDemoMode}
          assetCount={assets.length}
          onApprove={handleApprove}
          onDismiss={openDismissModal}
          onResetDemo={handleResetDemo}
        />

        {isDismissModalOpen && (
          <DismissDecisionModal
            isOpen={isDismissModalOpen}
            decision={dismissModalDecision}
            onClose={closeDismissModal}
            onConfirm={handleDismissConfirm}
          />
        )}

        <section className="mb-8">
          <ApiStatusPanel />
        </section>

        <DashboardFooter />
      </main>
    </div>
  );
}

