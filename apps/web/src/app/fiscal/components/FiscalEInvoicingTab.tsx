'use client';

import React from 'react';
import { formatCurrency } from '@/lib/currency-formatter';
import type { EInvoicingReadinessReport } from '@docteurflotte/contracts';

export function FiscalEInvoicingTab({ eInvoicingReport }: { eInvoicingReport: EInvoicingReadinessReport | null }) {
  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                DGI CTC 2027
              </span>
              <h2 className="text-lg font-bold text-[var(--df-text-main)]">
                Pack Préparation Facturation Électronique 2027
              </h2>
            </div>
            <p className="text-xs text-[var(--df-text-muted)] mt-1">
              Audit continu des transactions selon le standard DGI. Détection proactive des rejets fiscaux 18 mois avant l’obligation légale.
            </p>
          </div>

          {eInvoicingReport && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-[var(--df-text-muted)] font-medium">Score d&apos;Éligibilité DGI</div>
                <div className="text-2xl font-black text-[var(--df-text-main)]">
                  {eInvoicingReport.readinessScore}%
                </div>
              </div>
              <span
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  eInvoicingReport.status === 'PRET_E_FACTURATION_2027'
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                    : eInvoicingReport.status === 'A_RISQUE'
                    ? 'bg-amber-500/10 text-amber-600 border-amber-500/30'
                    : 'bg-red-500/10 text-red-600 border-red-500/30'
                }`}
              >
                {eInvoicingReport.status === 'PRET_E_FACTURATION_2027'
                  ? '✓ Conforme DGI 2027'
                  : eInvoicingReport.status === 'A_RISQUE'
                  ? '⚠ Attention Requise'
                  : '⛔ Rejet Probable à la Source'}
              </span>
            </div>
          )}
        </div>

        {eInvoicingReport && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[var(--df-border-subtle)]">
            <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
              <div className="text-xs text-[var(--df-text-muted)] uppercase tracking-wider font-medium">Pièces Audités</div>
              <div className="text-xl font-bold text-[var(--df-text-main)] mt-1">
                {eInvoicingReport.compliantDocumentsCount} / {eInvoicingReport.totalDocumentsAudited}
              </div>
              <div className="text-[11px] text-emerald-600 mt-0.5">
                {eInvoicingReport.anomaliesCount === 0 ? '100% de pièces conformes' : `${eInvoicingReport.anomaliesCount} anomalie(s)`}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
              <div className="text-xs text-[var(--df-text-muted)] uppercase tracking-wider font-medium">TVA à Risque de Rejet</div>
              <div className="text-xl font-bold text-red-600 mt-1">
                {formatCurrency(eInvoicingReport.totalVatAtRiskDzd)}
              </div>
              <div className="text-[11px] text-[var(--df-text-muted)] mt-0.5">Droit à déduction menacé</div>
            </div>

            <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
              <div className="text-xs text-[var(--df-text-muted)] uppercase tracking-wider font-medium">Espèces &gt; 1M DZD (Règle 5)</div>
              <div className="text-xl font-bold text-amber-600 mt-1">
                {formatCurrency(eInvoicingReport.totalCashOverCeilingDzd)}
              </div>
              <div className="text-[11px] text-[var(--df-text-muted)] mt-0.5">Dépassement du seuil légal</div>
            </div>

            <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
              <div className="text-xs text-[var(--df-text-muted)] uppercase tracking-wider font-medium">Fournisseurs NIF Valides</div>
              <div className="text-xl font-bold text-[var(--df-text-main)] mt-1">
                {eInvoicingReport.suppliersSummary.compliantNifCount} / {eInvoicingReport.suppliersSummary.totalSuppliers}
              </div>
              <div className="text-[11px] text-[var(--df-text-muted)] mt-0.5">
                {eInvoicingReport.suppliersSummary.invalidOrMissingNifCount} NIF à corriger (Art. 64 CPF)
              </div>
            </div>
          </div>
        )}
      </div>

      {eInvoicingReport && (
        <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
          <h3 className="text-sm font-bold text-[var(--df-text-main)] uppercase tracking-wider">
            Checklist Réglementaire &amp; Piste d’Audit Fiable (DG / DAF)
          </h3>
          <div className="space-y-3">
            {eInvoicingReport.executiveChecklist.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--df-text-main)]">{item.rule}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--df-border-subtle)] text-[var(--df-text-muted)]">
                      {item.legalReference}
                    </span>
                  </div>
                  <p className="text-[var(--df-text-muted)]">{item.details}</p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-bold text-[11px] self-start md:self-center shrink-0 ${
                    item.status === 'CONFORME'
                      ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                  }`}
                >
                  {item.status === 'CONFORME' ? '✓ Conforme' : '⚠ Action Requise'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {eInvoicingReport && (
        <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--df-text-main)] uppercase tracking-wider">
              Anomalies &amp; Actions Correctives Recommandées ({eInvoicingReport.anomalies.length})
            </h3>
          </div>

          {eInvoicingReport.anomalies.length === 0 ? (
            <div className="text-center py-8 text-emerald-600 text-sm">
              ✓ Aucune anomalie détectée. Vos données de facturation sont prêtes pour le contrôle continu DGI 2027.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--df-border-subtle)] text-[var(--df-text-muted)] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Sévérité</th>
                    <th className="py-2.5 px-3">Pièce &amp; Date</th>
                    <th className="py-2.5 px-3">Tiers &amp; NIF</th>
                    <th className="py-2.5 px-3">Description de l&apos;Anomalie</th>
                    <th className="py-2.5 px-3">Recommandation Immédiate</th>
                    <th className="py-2.5 px-3 text-right">Impact TVA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--df-border-subtle)]">
                  {eInvoicingReport.anomalies.map((ano, idx) => (
                    <tr key={idx} className="hover:bg-[var(--df-bg-surface-hover)]">
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ano.severity === 'BLOCKING_DGI'
                              ? 'bg-red-500/10 text-red-600 border border-red-500/20'
                              : ano.severity === 'HIGH_RISK'
                              ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                              : 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                          }`}
                        >
                          {ano.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--df-text-main)]">{ano.documentNumber || 'Non spécifié'}</div>
                        <div className="text-[10px] text-[var(--df-text-muted)]">{ano.documentDate}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[var(--df-text-main)]">{ano.thirdPartyName}</div>
                        <div className="text-[10px] font-mono text-[var(--df-text-muted)]">NIF: {ano.thirdPartyNif || 'Non renseigné'}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs text-[var(--df-text-muted)]">{ano.description}</td>
                      <td className="py-2.5 px-3 max-w-xs text-blue-600 dark:text-blue-400 font-medium">{ano.recommendation}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-red-600">
                        {ano.impactDzd > 0 ? formatCurrency(ano.impactDzd) : '0 DA'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

