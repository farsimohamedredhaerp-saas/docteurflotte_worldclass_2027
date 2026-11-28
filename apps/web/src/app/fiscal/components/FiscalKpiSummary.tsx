'use client';

import React from 'react';
import { formatCurrency } from '@/lib/currency-formatter';
import type { FiscalMetricsSummary } from '../types';

export function FiscalKpiSummary({ metrics }: { metrics: FiscalMetricsSummary }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
        <span className="text-xs font-medium text-[var(--df-text-muted)] uppercase tracking-wider">
          Total Dépenses & Charges
        </span>
        <div className="text-2xl font-bold text-[var(--df-text-main)]">
          {formatCurrency(metrics.totalDzd)}
        </div>
        <p className="text-xs text-[var(--df-text-muted)]">{metrics.totalCount} pièces enregistrées</p>
      </div>

      <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
        <span className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase tracking-wider">
          TVA Collectée (Facturations)
        </span>
        <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
          {formatCurrency(metrics.tvaCollecteeDzd)}
        </div>
        <p className="text-xs text-[var(--df-text-muted)]">Compte SCF 445700 • Travaux & Locations</p>
      </div>

      <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
          TVA Déductible (Art. 30 TCA)
        </span>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(metrics.tvaDeductibleDzd)}
        </div>
        <p className="text-xs text-[var(--df-text-muted)]">Compte SCF 445600 • Poids Lourds & Utilitaires</p>
      </div>

      <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
        <span className="text-xs font-medium text-red-600 dark:text-red-400 uppercase tracking-wider">
          Pièces Manquantes
        </span>
        <div className={`text-2xl font-bold ${metrics.missingPiecesCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
          {metrics.missingPiecesCount}
        </div>
        <p className="text-xs text-[var(--df-text-muted)]">Bloque le scellement officiel de la liasse</p>
      </div>
    </div>
  );
}

