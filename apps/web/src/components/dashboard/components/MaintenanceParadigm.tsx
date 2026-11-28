'use client';

import React from 'react';
import Link from 'next/link';
import { IconArrowUpRight } from '../../navigation/TechIcons';

export function MaintenanceParadigm() {
  return (
    <section className="mb-8 rounded-[var(--df-radius-xl,14px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] p-5 sm:p-6 shadow-[var(--df-shadow-sm)]">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[var(--df-radius-xs,4px)] bg-[var(--df-status-ok-bg)] text-[var(--df-status-ok-text)] border border-[var(--df-status-ok-border)]">
              Paradigme de Maintenance 5.0
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[var(--df-radius-xs,4px)] bg-[var(--df-status-info-bg)] text-[var(--df-status-info-text)] border border-[var(--df-status-info-border)]">
              Coût Matériel Zéro Capteur (0 DA)
            </span>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--df-text-main)] font-sans">
            Pourquoi DocteurFlotte surpasse la Maintenance 4.0 Traditionnelle
          </h2>
        </div>

        <Link
          href="/preventive"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--df-radius-sm,6px)] bg-[var(--df-bg-surface-2)] hover:bg-[var(--df-bg-surface-3)] text-[var(--df-text-main)] text-xs font-semibold border border-[var(--df-border-subtle)] transition-colors shrink-0"
        >
          <span>Explorer le Cockpit 5.0</span>
          <IconArrowUpRight size={13} />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* 1.0 */}
        <div className="p-3.5 rounded-[var(--df-radius-md,8px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] opacity-70">
          <div className="text-[10px] font-semibold text-[var(--df-text-muted)] uppercase tracking-wider font-mono">
            1.0 (1970 - 1990)
          </div>
          <div className="text-xs font-bold text-[var(--df-text-main)] mt-1 font-sans">
            Réactive &amp; Curative
          </div>
          <div className="text-[11px] text-[var(--df-status-danger-text)] font-medium mt-0.5 font-sans">
            « On répare quand ça casse »
          </div>
          <p className="text-[11px] text-[var(--df-text-secondary)] mt-2 leading-relaxed">
            Casse sur route, remorquage d&apos;urgence et immobilisation lourde non planifiée.
          </p>
        </div>

        {/* 2.0 */}
        <div className="p-3.5 rounded-[var(--df-radius-md,8px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] opacity-80">
          <div className="text-[10px] font-semibold text-[var(--df-text-muted)] uppercase tracking-wider font-mono">
            2.0 (1990 - 2010)
          </div>
          <div className="text-xs font-bold text-[var(--df-text-main)] mt-1 font-sans">
            Préventive Aveugle
          </div>
          <div className="text-[11px] text-[var(--df-status-warning-text)] font-medium mt-0.5 font-sans">
            « Vidange fixe à 10 000 km »
          </div>
          <p className="text-[11px] text-[var(--df-text-secondary)] mt-2 leading-relaxed">
            Intervalles calendaires rigides. 35% d&apos;huiles encore viables jetées prématurément.
          </p>
        </div>

        {/* 3.0 */}
        <div className="p-3.5 rounded-[var(--df-radius-md,8px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] opacity-85">
          <div className="text-[10px] font-semibold text-[var(--df-text-muted)] uppercase tracking-wider font-mono">
            3.0 (2010 - 2018)
          </div>
          <div className="text-xs font-bold text-[var(--df-text-main)] mt-1 font-sans">
            Conditionnelle Basique
          </div>
          <div className="text-[11px] text-[var(--df-accent-blue)] font-medium mt-0.5 font-sans">
            « Voyants et seuils simples »
          </div>
          <p className="text-[11px] text-[var(--df-text-secondary)] mt-2 leading-relaxed">
            Alerte voyant à &gt;95°C : l&apos;usure mécanique du moteur est déjà amorcée.
          </p>
        </div>

        {/* 4.0 */}
        <div className="p-3.5 rounded-[var(--df-radius-md,8px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)]">
          <div className="text-[10px] font-semibold text-[var(--df-chart-3)] uppercase tracking-wider font-mono">
            4.0 (2018 - 2024)
          </div>
          <div className="text-xs font-bold text-[var(--df-text-main)] mt-1 font-sans">
            Prédictive Statistique
          </div>
          <div className="text-[11px] text-[var(--df-chart-3)] font-medium mt-0.5 font-sans">
            « ML Boîte Noire »
          </div>
          <p className="text-[11px] text-[var(--df-text-secondary)] mt-2 leading-relaxed">
            Faux positifs fréquents, zéro formule physique, sans chiffrage de rentabilité en DZD.
          </p>
        </div>

        {/* 5.0 DOCTEURFLOTTE */}
        <div className="relative p-3.5 rounded-[var(--df-radius-md,8px)] border border-[var(--df-status-ok-border)] bg-[var(--df-status-ok-bg)]">
          <div className="text-[10px] font-bold text-[var(--df-status-ok-text)] uppercase tracking-wider flex items-center justify-between font-mono">
            <span>5.0 (2026 - 2030+)</span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-[var(--df-radius-xs,4px)] bg-[var(--df-status-ok)] text-white uppercase">
              Souverain
            </span>
          </div>
          <div className="text-xs font-bold text-[var(--df-text-main)] mt-1 font-sans">
            Prescriptive Déterministe
          </div>
          <div className="text-[11px] text-[var(--df-status-ok-text)] font-semibold mt-0.5 font-sans">
            « 0 DA Capteur • Arbitrage DZD »
          </div>
          <ul className="text-[11px] text-[var(--df-text-secondary)] mt-2 space-y-1 font-sans">
            <li>• <strong>Physique 6 organes :</strong> Arrhenius &amp; Archard</li>
            <li>• <strong>Arbitrage DZD :</strong> Action vs Inaction</li>
            <li>• <strong>Assistant Darja / FR :</strong> Déterministe</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

