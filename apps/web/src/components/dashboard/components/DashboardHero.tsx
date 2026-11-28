'use client';

import React from 'react';
import Link from 'next/link';
import { Badge } from '../../Badge';
import {
  IconActivity,
  IconWrench,
  IconFuel,
  IconCpu,
  IconZap,
} from '../../navigation/TechIcons';

interface DashboardHeroProps {
  isDemoMode: boolean;
  assetCount: number;
}

export function DashboardHero({ isDemoMode, assetCount }: DashboardHeroProps) {
  return (
    <section className="mb-6 rounded-[var(--df-radius-xl,14px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] p-5 sm:p-6 shadow-[var(--df-shadow-sm)] relative">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="max-w-3xl">
          {/* Eyebrow sémantique */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <Badge variant="ok" pulse>
              Maintenance 5.0 Prescriptive
            </Badge>
            <span className="text-[var(--df-border-subtle)]" aria-hidden="true">
              •
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-text-muted)]">
              Physique Déterministe 0 DA • Arbitrage DZD • Loi 18-07 ANPDP
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--df-text-main)] mb-2 font-sans">
            Supervision Télématique &amp; Arbitrage Financier de Flotte
          </h1>

          <p className="text-xs sm:text-sm text-[var(--df-text-secondary)] leading-relaxed mb-4">
            Chaque signal télématique est transformé en décision financière opposable en Dinars Algériens (DZD). Modélisation continue des 6 organes d&apos;usure sans capteur additionnel et réconciliation instantanée des pleins Naftal.
          </p>

          {/* Raccourcis rapides d'exploitation */}
          <div className="flex gap-2 flex-wrap items-center">
            <Link
              href="/preventive"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-accent-blue)] hover:bg-[var(--df-accent-blue-hover)] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <IconWrench size={13} />
              <span>Cockpit Maintenance</span>
            </Link>

            <Link
              href="/live-cockpit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-semibold border border-[var(--df-border-subtle)] transition-colors"
            >
              <IconActivity size={13} className="text-emerald-500" />
              <span>Télématique Temps Réel</span>
            </Link>

            <Link
              href="/fuel-scanner"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-medium border border-[var(--df-border-subtle)] transition-colors"
            >
              <IconFuel size={13} className="text-amber-500" />
              <span>Scanner Naftal</span>
            </Link>

            <Link
              href="/digital-twin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-medium border border-[var(--df-border-subtle)] transition-colors"
            >
              <IconCpu size={13} className="text-indigo-500" />
              <span>Jumeau Numérique</span>
            </Link>

            <Link
              href="/copilot"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-medium border border-[var(--df-border-subtle)] transition-colors"
            >
              <IconZap size={13} className="text-purple-500" />
              <span>Copilote IA</span>
            </Link>
          </div>
        </div>

        {/* Widget HUD Télématique Haute Densité */}
        <div className="w-full lg:w-auto min-w-[240px] p-4 rounded-[var(--df-radius-lg,10px)] bg-[var(--df-bg-surface-2)] border border-[var(--df-border-subtle)] flex flex-col gap-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--df-text-muted)] flex items-center justify-between">
            <span>Statut Flotte Temps Réel</span>
            <span className="relative flex h-2 w-2">
              <span className="df-point-nominal relative inline-flex rounded-full h-2 w-2 bg-[var(--df-status-ok)]" />
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--df-text-secondary)]">Actifs Supervisés</span>
            <strong className="font-mono font-bold text-[var(--df-text-main)]">
              {isDemoMode ? '52 Unités (Démo)' : `${assetCount} Unité${assetCount > 1 ? 's' : ''}`}
            </strong>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--df-text-secondary)]">Flux CAN / Traccar</span>
            <strong className="font-mono font-bold text-[var(--df-status-ok-text)]">
              {isDemoMode
                ? '100% Nominale (< 24ms)'
                : assetCount > 0
                ? `${assetCount} actif${assetCount > 1 ? 's' : ''} (< 24ms)`
                : 'En attente d’actifs'}
            </strong>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--df-text-secondary)]">Sécurité Multi-Tenant</span>
            <strong className="font-mono font-bold text-[var(--df-accent-blue)]">
              PostgreSQL RLS
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
}

