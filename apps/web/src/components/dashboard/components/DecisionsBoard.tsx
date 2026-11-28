'use client';

import React from 'react';
import Link from 'next/link';
import { Badge } from '../../Badge';
import { Button } from '../../Button';
import { DecisionCard } from '../../DecisionCard';
import { IconShieldCheck, IconCheck, IconTruck, IconFuel } from '../../navigation/TechIcons';
import { DASHBOARD_FILTERS, DashboardFilterId } from '../../../lib/domain/fleet.constants';
import type { DecisionItem } from '../types';

interface DecisionsBoardProps {
  decisions: DecisionItem[];
  filteredDecisions: DecisionItem[];
  selectedFilter: DashboardFilterId;
  onSelectFilter: (filterId: DashboardFilterId) => void;
  isDemoMode: boolean;
  assetCount: number;
  onApprove: (decision: DecisionItem) => void;
  onDismiss: (decision: DecisionItem) => void;
  onResetDemo: () => void;
}

export function DecisionsBoard({
  decisions,
  filteredDecisions,
  selectedFilter,
  onSelectFilter,
  isDemoMode,
  assetCount,
  onApprove,
  onDismiss,
  onResetDemo,
}: DecisionsBoardProps) {
  return (
    <section className="mb-8" id="decisions-panel">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Arbitrages Décisionnels en Attente
            </h2>
            <Badge variant="warning">
              {decisions.length} Action{decisions.length > 1 ? 's' : ''}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Recommandations prescriptives explicables avec calcul formel du coût d&apos;action vs risque financier de casse.
          </p>
        </div>

        {/* Filtres par catégorie d'actifs avec accessibilité WCAG 2.2 AA */}
        <div
          role="tablist"
          aria-label="Filtres de catégories d'actifs"
          className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80"
        >
          {DASHBOARD_FILTERS.map((filter) => {
            const isSelected = selectedFilter === filter.id;
            return (
              <button
                key={filter.id}
                role="tab"
                id={`tab-${filter.id}`}
                aria-selected={isSelected}
                aria-controls="decisions-grid"
                onClick={() => onSelectFilter(filter.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:white'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {!isDemoMode && assetCount === 0 ? (
        <div className="p-8 text-center rounded-[var(--df-radius-xl,14px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)]">
          <div className="w-12 h-12 rounded-full bg-[var(--df-accent-blue-subtle)] text-[var(--df-accent-blue)] flex items-center justify-center mx-auto mb-3">
            <IconShieldCheck size={24} strokeWidth={2.5} />
          </div>
          <h3 className="text-sm font-bold text-[var(--df-text-main)] mb-1">
            Aucun arbitrage décisionnel requis pour le moment
          </h3>
          <p className="text-xs text-[var(--df-text-muted)] mb-4 max-w-md mx-auto">
            Votre organisation est prête. Les décisions prescriptives SAD ➔ ADS apparaîtront automatiquement dès l&apos;ingestion des premiers relevés odométriques ou signaux télématiques.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              href="/assets"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-accent-blue)] hover:bg-[var(--df-accent-blue-hover)] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <IconTruck size={14} />
              <span>Enregistrer un véhicule</span>
            </Link>
            <Link
              href="/fuel-scanner"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-semibold border border-[var(--df-border-subtle)] transition-colors"
            >
              <IconFuel size={14} />
              <span>Scanner un ticket Naftal</span>
            </Link>
          </div>
        </div>
      ) : filteredDecisions.length === 0 ? (
        <div className="p-8 text-center rounded-[var(--df-radius-xl,14px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)]">
          <div className="w-12 h-12 rounded-full bg-[var(--df-status-ok-bg)] text-[var(--df-status-ok)] flex items-center justify-center mx-auto mb-3">
            <IconCheck size={24} strokeWidth={2.5} />
          </div>
          <h3 className="text-sm font-bold text-[var(--df-text-main)] mb-1">
            Aucun arbitrage en attente pour cette sélection
          </h3>
          <p className="text-xs text-[var(--df-text-muted)] mb-4 max-w-md mx-auto">
            Toutes les recommandations ont été traitées ou les indicateurs d&apos;usure sont nominaux.
          </p>
          {isDemoMode && (
            <Button variant="secondary" size="sm" onClick={onResetDemo}>
              Recharger les Scénarios de Démonstration
            </Button>
          )}
        </div>
      ) : (
        <div
          id="decisions-grid"
          role="tabpanel"
          aria-labelledby={`tab-${selectedFilter}`}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {filteredDecisions.map((decision) => (
            <DecisionCard
              key={decision.id}
              assetId={decision.assetId}
              assetName={decision.assetName}
              assetCategory={decision.assetCategory}
              urgency={decision.urgency}
              anomalyTitle={decision.anomalyTitle}
              anomalyDescription={decision.anomalyDescription}
              costEstimate={decision.costEstimate}
              costInactionEstimate={decision.costInactionEstimate}
              confidenceScore={decision.confidenceScore}
              isDemo={decision.isDemo}
              telemetryDetails={decision.telemetryDetails}
              onApprove={() => onApprove(decision)}
              onDismiss={() => onDismiss(decision)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

