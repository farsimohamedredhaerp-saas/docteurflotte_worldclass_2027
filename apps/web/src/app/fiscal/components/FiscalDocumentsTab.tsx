'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { IconSearch, IconFileText, IconTruck, IconShieldCheck, IconCheck } from '@/components/navigation/TechIcons';
import { formatCurrency } from '@/lib/currency-formatter';
import type { Asset, FiscalDocument } from '@docteurflotte/contracts';

interface FiscalDocumentsTabProps {
  documents: FiscalDocument[];
  assetMap: Map<string, Asset>;
}

export function FiscalDocumentsTab({ documents, assetMap }: FiscalDocumentsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredDocuments = useMemo(() => {
    if (!searchQuery.trim()) return documents;
    const q = searchQuery.toLowerCase();
    return documents.filter((doc) => {
      const asset = doc.assetId ? assetMap.get(doc.assetId) : null;
      return (
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q) ||
        (asset?.name && asset.name.toLowerCase().includes(q)) ||
        (asset?.code && asset.code.toLowerCase().includes(q))
      );
    });
  }, [documents, searchQuery, assetMap]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <IconSearch size={16} className="absolute left-3 top-3 text-[var(--df-text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher par référence, actif ou type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] text-[var(--df-text-main)] focus:outline-none focus:ring-1 focus:ring-[var(--df-brand-primary)]"
          />
        </div>
      </div>

      {filteredDocuments.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-[var(--df-border-subtle)] rounded-2xl space-y-3">
          <IconFileText size={36} className="mx-auto text-[var(--df-text-muted)] opacity-60" />
          <p className="text-base font-semibold text-[var(--df-text-main)]">Aucune pièce fiscale trouvée</p>
          <p className="text-xs text-[var(--df-text-muted)] max-w-md mx-auto">
            Les factures de carburant Naftal, ordres de réparation et primes d’assurance rattachés à un actif apparaîtront ici.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--df-border-subtle)] text-xs uppercase text-[var(--df-text-muted)] font-semibold bg-[var(--df-bg-base)]">
              <tr>
                <th className="py-3 px-4">Date & Réf</th>
                <th className="py-3 px-4">Actif Lié</th>
                <th className="py-3 px-4">Type Pièce</th>
                <th className="py-3 px-4 text-right">Montant HT</th>
                <th className="py-3 px-4 text-right">TVA</th>
                <th className="py-3 px-4">Statut TVA</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border-subtle)]">
              {filteredDocuments.map((doc) => {
                const asset = doc.assetId ? assetMap.get(doc.assetId) : null;
                return (
                  <tr key={doc.id} className="hover:bg-[var(--df-bg-surface)] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--df-text-main)]">{doc.documentNumber}</div>
                      <div className="text-xs text-[var(--df-text-muted)]">{doc.documentDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <IconTruck size={14} className="text-[var(--df-text-muted)]" />
                        <span className="font-medium text-[var(--df-text-main)]">
                          {asset ? `${asset.code} — ${asset.name}` : (doc.assetId ? doc.assetId.slice(0, 8) : 'Général')}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--df-text-muted)]">
                        {asset?.category || 'Non renseigné'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-mono bg-[var(--df-bg-base)] border border-[var(--df-border-subtle)]">
                        {doc.documentType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-[var(--df-text-main)]">
                      {formatCurrency(Number(doc.amountHtDzd))}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-[var(--df-text-main)]">
                      {formatCurrency(Number(doc.vatAmountDzd))}
                    </td>
                    <td className="py-3 px-4">
                      {doc.documentType === 'CONTRAT_LOCATION' ||
                        doc.documentType === 'FACTURE_CLIENT' ||
                        doc.documentType === 'SITUATION_TRAVAUX' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                          <IconShieldCheck size={12} /> TVA Collectée (445700)
                        </span>
                      ) : doc.isVatDeductible ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <IconCheck size={12} /> Déductible (445600)
                        </span>
                      ) : doc.isVatExemptF20 ? (
                        <span className="text-xs font-medium text-purple-600 dark:text-purple-400">
                          Franchise F20/AAPI
                        </span>
                      ) : (
                        <span
                          className="text-xs font-medium text-amber-600 dark:text-amber-400"
                          title={doc.deductibilityRationale || undefined}
                        >
                          {doc.documentType === 'AMENDE' ? 'Non déductible (Art. 169)' : 'Exclue (Art. 30)'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {doc.assetId ? (
                        <Link
                          href={`/fiscal/assets/${doc.assetId}`}
                          className="text-xs font-semibold text-[var(--df-brand-primary)] hover:underline"
                        >
                          Fiche Fiscale →
                        </Link>
                      ) : (
                        <span className="text-xs text-[var(--df-text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

