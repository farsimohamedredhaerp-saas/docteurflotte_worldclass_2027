'use client';

import React from 'react';
import Link from 'next/link';
import { IconLock, IconShieldCheck } from '@/components/navigation/TechIcons';
import { formatCurrency } from '@/lib/currency-formatter';
import type { FiscalDeclarationDraft } from '@docteurflotte/contracts';

interface FiscalOverviewTabProps {
  currentMonth: number;
  currentYear: number;
  draft: FiscalDeclarationDraft | null;
}

export function FiscalOverviewTab({ currentMonth, currentYear, draft }: FiscalOverviewTabProps) {
  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--df-text-main)]">
              Déclaration G50 — Période {currentMonth.toString().padStart(2, '0')}/{currentYear}
            </h2>
            <p className="text-xs text-[var(--df-text-muted)]">
              Échéance légale DGI : le 20 du mois M+1. Calculs déterminés par le moteur fiscal souverain.
            </p>
          </div>
          {draft?.status === 'SEALED' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              <IconLock size={12} />
              Scellé & Immuable
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 border border-blue-500/20">
              Brouillon Ouvert
            </span>
          )}
        </div>

        {draft && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[var(--df-border-subtle)]">
            <div>
              <span className="text-xs text-[var(--df-text-muted)]">TVA Déductible Validée</span>
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(draft.totalVatDeductibleDzd)}
              </p>
            </div>
            <div>
              <span className="text-xs text-[var(--df-text-muted)]">Pièces Manquantes</span>
              <p className={`text-lg font-bold ${draft.missingReceiptsCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                {draft.missingReceiptsCount} pièce(s)
              </p>
            </div>
            <div>
              <span className="text-xs text-[var(--df-text-muted)]">Actifs Concernés</span>
              <p className="text-lg font-bold text-[var(--df-text-main)]">
                {draft.breakdownByAsset ? Object.keys(draft.breakdownByAsset).length : 0} actif(s)
              </p>
            </div>
          </div>
        )}

        <div className="pt-2">
          <Link
            href="/fiscal/declarations"
            className="text-xs font-semibold text-[var(--df-brand-primary)] hover:underline inline-flex items-center gap-1"
          >
            Ouvrir la ventilation détaillée par actif et sceller la liasse →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--df-text-main)]">
            <IconShieldCheck size={16} className="text-blue-500" />
            <span>Règle d’Exclusion Art. 30 Code TCA</span>
          </div>
          <p className="text-xs text-[var(--df-text-muted)] leading-relaxed">
            Conformément à l’Art. 30 du Code des Taxes sur le Chiffre d’Affaires algérien, la TVA grevant les dépenses des véhicules de tourisme (catégorie <code>ROAD_VEHICLE</code>) n’ouvre pas droit à déduction. Le moteur qualifie automatiquement ces montants en charge déductible brute sans TVA récupérable.
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--df-text-main)]">
            <IconShieldCheck size={16} className="text-purple-500" />
            <span>Régularisation Quinquennale (Biens Amortissables)</span>
          </div>
          <p className="text-xs text-[var(--df-text-muted)] leading-relaxed">
            En vertu du Code TCA algérien, toute cession ou sortie d’actif immobilisé avant l’expiration du délai quinquennal (5 ans) entraîne le reversement d’une fraction de la TVA initialement déduite au prorata des années restantes.
          </p>
        </div>
      </div>
    </div>
  );
}

