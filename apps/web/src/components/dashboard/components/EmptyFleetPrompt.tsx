'use client';

import React from 'react';
import Link from 'next/link';
import { Badge } from '../../Badge';
import { IconTruck, IconFuel } from '../../navigation/TechIcons';

interface EmptyFleetPromptProps {
  tenantName?: string;
  demoEnabled: boolean;
  onExploreDemo: () => void;
}

export function EmptyFleetPrompt({ tenantName, demoEnabled, onExploreDemo }: EmptyFleetPromptProps) {
  return (
    <section className="mb-8 rounded-[var(--df-radius-xl,14px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] p-6 shadow-[var(--df-shadow-sm)]">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="ok">ESPACE CERTIFIÉ LOI 18-07</Badge>
            <span className="text-xs text-[var(--df-text-muted)]">
              Données souveraines &amp; isolées (PostgreSQL RLS)
            </span>
          </div>
          <h3 className="text-lg font-bold text-[var(--df-text-main)] mb-1">
            Bienvenue sur votre Espace Flotte {tenantName ? `« ${tenantName} »` : ''}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--df-text-secondary)] leading-relaxed">
            Votre parc de véhicules est actuellement vierge. Dès l&apos;ajout de votre premier véhicule ou l&apos;importation d&apos;un premier relevé carburant Naftal, le jumeau numérique calculera votre retour sur investissement préventif en Dinars Algériens (DZD).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/assets"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-accent-blue)] hover:bg-[var(--df-accent-blue-hover)] text-white text-xs font-bold shadow-sm transition-colors"
          >
            <IconTruck size={15} />
            <span>Ajouter un premier véhicule</span>
          </Link>
          <Link
            href="/fuel-scanner"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] text-[var(--df-text-main)] text-xs font-semibold border border-[var(--df-border-subtle)] transition-colors"
          >
            <IconFuel size={15} className="text-amber-500" />
            <span>Scanner Reçu Naftal (Mode 0)</span>
          </Link>
          {demoEnabled && (
            <button
              onClick={onExploreDemo}
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-status-warning-bg)] text-[var(--df-status-warning-text)] text-xs font-semibold border border-[var(--df-status-warning-border)] transition-colors cursor-pointer"
            >
              <span>Explorer la Démo 58 Wilayas</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

