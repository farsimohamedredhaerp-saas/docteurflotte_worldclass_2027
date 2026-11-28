'use client';

import React, { useState, useMemo } from 'react';
import { IconCheck, IconAlertTriangle, IconFileText, IconSearch } from '@/components/navigation/TechIcons';
import { formatCurrency } from '@/lib/currency-formatter';
import type { AccountingJournalCode, Asset, LedgerEntry, ScfTrialBalance } from '@docteurflotte/contracts';

interface FiscalLedgerTabProps {
  currentYear: number;
  trialBalance: ScfTrialBalance | null;
  ledgerEntries: LedgerEntry[];
  assetMap: Map<string, Asset>;
}

const JOURNALS: readonly (AccountingJournalCode | 'ALL')[] = ['ALL', 'ACH', 'VTE', 'BQ', 'CA', 'OD'];

export function FiscalLedgerTab({
  currentYear,
  trialBalance,
  ledgerEntries,
  assetMap,
}: FiscalLedgerTabProps) {
  const [selectedJournal, setSelectedJournal] = useState<AccountingJournalCode | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerEntries.filter((entry) => {
      if (selectedJournal !== 'ALL' && entry.journalCode !== selectedJournal) return false;
      if (!q) return true;
      return (
        entry.entryNumber.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.accountCode.includes(q) ||
        (entry.thirdPartyName && entry.thirdPartyName.toLowerCase().includes(q))
      );
    });
  }, [ledgerEntries, selectedJournal, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                SCF ALGÉRIE
              </span>
              <h2 className="text-lg font-bold text-[var(--df-text-main)]">
                Grand Livre &amp; Balance Générale des Comptes (Partie Double Stricte)
              </h2>
            </div>
            <p className="text-xs text-[var(--df-text-muted)] mt-1">
              Système Comptable Financier (Loi 07-11) — Chaque événement d’exploitation et facture est transformé en écritures équilibrées (Débit = Crédit) avec chaînage cryptographique SHA-256 infalsifiable.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                trialBalance?.isBalanced
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                  : 'border-red-500/30 bg-red-500/10 text-red-600'
              }`}
            >
              {trialBalance?.isBalanced ? (
                <>
                  <IconCheck size={14} />
                  ÉQUILIBRE VALIDÉ (Écart: 0 DZD)
                </>
              ) : (
                <>
                  <IconAlertTriangle size={14} />
                  DÉSÉQUILIBRE (Écart: {formatCurrency(trialBalance?.discrepancyDzd || 0)})
                </>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
            <span className="text-xs font-medium text-[var(--df-text-muted)] uppercase tracking-wider">
              Total Débits Cumulés
            </span>
            <div className="text-xl font-bold text-[var(--df-text-main)] mt-1">
              {formatCurrency(trialBalance?.totalDebitSumDzd || 0)}
            </div>
            <span className="text-[11px] text-[var(--df-text-muted)]">Comptes d’actif et de charges</span>
          </div>

          <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
            <span className="text-xs font-medium text-[var(--df-text-muted)] uppercase tracking-wider">
              Total Crédits Cumulés
            </span>
            <div className="text-xl font-bold text-[var(--df-text-main)] mt-1">
              {formatCurrency(trialBalance?.totalCreditSumDzd || 0)}
            </div>
            <span className="text-[11px] text-[var(--df-text-muted)]">Comptes de passif et de produits</span>
          </div>

          <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
            <span className="text-xs font-medium text-[var(--df-text-muted)] uppercase tracking-wider">
              Comptes SCF Mouvementés
            </span>
            <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              {trialBalance?.accounts.length || 0}
            </div>
            <span className="text-[11px] text-[var(--df-text-muted)]">Classes 2, 4, 5, 6 et 7</span>
          </div>

          <div className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
            <span className="text-xs font-medium text-[var(--df-text-muted)] uppercase tracking-wider">
              Écritures Journalisées
            </span>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {ledgerEntries.length}
            </div>
            <span className="text-[11px] text-[var(--df-text-muted)]">Chaînées sous SHA-256</span>
          </div>
        </div>
      </div>

      {/* Balance Générale */}
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <h3 className="text-sm font-bold text-[var(--df-text-main)] flex items-center gap-2">
          <IconFileText size={16} className="text-emerald-600" />
          Balance Générale des Comptes (Exercice {currentYear})
        </h3>

        <div className="overflow-x-auto rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--df-bg-surface-elevated)] border-b border-[var(--df-border-subtle)] text-xs text-[var(--df-text-muted)] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">N° Compte</th>
                <th className="py-3 px-4">Intitulé du Compte SCF</th>
                <th className="py-3 px-4 text-center">Classe</th>
                <th className="py-3 px-4 text-right">Total Débit (DZD)</th>
                <th className="py-3 px-4 text-right">Total Crédit (DZD)</th>
                <th className="py-3 px-4 text-right">Solde Débiteur</th>
                <th className="py-3 px-4 text-right">Solde Créditeur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border-subtle)]">
              {trialBalance && trialBalance.accounts.length > 0 ? (
                trialBalance.accounts.map((acc) => (
                  <tr key={acc.accountCode} className="hover:bg-[var(--df-bg-surface-hover)] transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-xs text-blue-600 dark:text-blue-400">
                      {acc.accountCode}
                    </td>
                    <td className="py-3 px-4 font-medium text-xs text-[var(--df-text-main)]">
                      {acc.accountLabel}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--df-bg-surface-elevated)] border border-[var(--df-border-subtle)]">
                        Cl. {acc.accountClass}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs">
                      {acc.totalDebitDzd > 0 ? formatCurrency(acc.totalDebitDzd) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs">
                      {acc.totalCreditDzd > 0 ? formatCurrency(acc.totalCreditDzd) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {acc.debitBalanceDzd > 0 ? formatCurrency(acc.debitBalanceDzd) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                      {acc.creditBalanceDzd > 0 ? formatCurrency(acc.creditBalanceDzd) : '—'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[var(--df-text-muted)]">
                    Aucun compte mouvementé sur cet exercice.
                  </td>
                </tr>
              )}
            </tbody>
            {trialBalance && trialBalance.accounts.length > 0 && (
              <tfoot className="bg-[var(--df-bg-surface-elevated)] border-t-2 border-[var(--df-border-subtle)] font-bold text-xs">
                <tr>
                  <td colSpan={3} className="py-3 px-4 text-[var(--df-text-main)] uppercase tracking-wider">
                    Totaux &amp; Équilibre Balance
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[var(--df-text-main)]">
                    {formatCurrency(trialBalance.totalDebitSumDzd)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[var(--df-text-main)]">
                    {formatCurrency(trialBalance.totalCreditSumDzd)}
                  </td>
                  <td colSpan={2} className="py-3 px-4 text-center text-emerald-600">
                    {trialBalance.isBalanced ? '✓ Partie double équilibrée' : '⚠️ Écart détecté'}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Journal des Écritures */}
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h3 className="text-sm font-bold text-[var(--df-text-main)] flex items-center gap-2">
            <IconFileText size={16} className="text-blue-600" />
            Journal des Écritures du Grand Livre
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <IconSearch size={14} className="absolute left-2.5 top-2 text-[var(--df-text-muted)]" />
              <input
                type="text"
                placeholder="Filtrer écritures..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1 text-xs rounded-lg border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] text-[var(--df-text-main)]"
              />
            </div>

            <div className="flex items-center gap-1 bg-[var(--df-bg-surface)] p-1 rounded-xl border border-[var(--df-border-subtle)] overflow-x-auto">
              {JOURNALS.map((jnl) => (
                <button
                  key={jnl}
                  type="button"
                  onClick={() => setSelectedJournal(jnl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    selectedJournal === jnl
                      ? 'bg-[var(--df-brand-primary)] text-white shadow-sm'
                      : 'text-[var(--df-text-muted)] hover:text-[var(--df-text-main)]'
                  }`}
                >
                  {jnl === 'ALL' ? 'Tous' : jnl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--df-bg-surface-elevated)] border-b border-[var(--df-border-subtle)] text-xs text-[var(--df-text-muted)] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">N° Écriture</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-center">Jnl</th>
                <th className="py-3 px-4">Compte SCF</th>
                <th className="py-3 px-4">Libellé &amp; Tiers</th>
                <th className="py-3 px-4">Actif Rattaché</th>
                <th className="py-3 px-4 text-right">Débit (DZD)</th>
                <th className="py-3 px-4 text-right">Crédit (DZD)</th>
                <th className="py-3 px-4 text-center">Scellé SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border-subtle)]">
              {filteredEntries.map((entry) => {
                const linkedAsset = entry.assetId ? assetMap.get(entry.assetId) : undefined;
                return (
                  <tr key={entry.id} className="hover:bg-[var(--df-bg-surface-hover)] transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-xs text-blue-600 dark:text-blue-400">
                      {entry.entryNumber}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[var(--df-text-muted)]">
                      {entry.entryDate}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20">
                        {entry.journalCode}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-[var(--df-text-main)]">
                        {entry.accountCode}
                      </div>
                      <div className="text-[11px] text-[var(--df-text-muted)] truncate max-w-xs">
                        {entry.accountLabel}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-[var(--df-text-main)]">{entry.description}</div>
                      {entry.thirdPartyName && (
                        <div className="text-[11px] text-[var(--df-text-muted)] flex items-center gap-1">
                          <span>{entry.thirdPartyName}</span>
                          {entry.thirdPartyNif && (
                            <span className="font-mono text-[10px] bg-[var(--df-bg-surface-elevated)] px-1 rounded">
                              NIF: {entry.thirdPartyNif}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {entry.assetId ? (
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[var(--df-bg-surface-elevated)] border border-[var(--df-border-subtle)]">
                          {linkedAsset?.code || entry.assetId}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--df-text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {entry.debitDzd > 0 ? formatCurrency(entry.debitDzd) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                      {entry.creditDzd > 0 ? formatCurrency(entry.creditDzd) : '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div
                        className="font-mono text-[10px] text-[var(--df-text-muted)] bg-[var(--df-bg-surface-elevated)] px-1.5 py-0.5 rounded border border-[var(--df-border-subtle)] inline-block cursor-help"
                        title={`Empreinte SHA-256 : ${entry.sha256Hash}\nPrécédent : ${entry.previousEntryHash || 'Racine'}`}
                      >
                        {entry.sha256Hash.substring(0, 8)}...
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-[var(--df-text-muted)]">
                    Aucune écriture comptable enregistrée.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

