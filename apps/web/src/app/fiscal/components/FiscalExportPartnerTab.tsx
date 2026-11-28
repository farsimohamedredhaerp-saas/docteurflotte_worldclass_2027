'use client';

import React, { useState } from 'react';
import { IconDownload, IconRefreshCw } from '@/components/navigation/TechIcons';
import type { PartnerAccountingExport } from '@docteurflotte/contracts';
import type { PartnerExportFormat } from '../types';

interface FiscalExportPartnerTabProps {
  defaultYear: number;
  defaultMonth: number;
  onGenerateExport: (
    format: PartnerExportFormat,
    year: number,
    month: number
  ) => Promise<PartnerAccountingExport | null>;
}

export function FiscalExportPartnerTab({
  defaultYear,
  defaultMonth,
  onGenerateExport,
}: FiscalExportPartnerTabProps) {
  const [exportFormat, setExportFormat] = useState<PartnerExportFormat>('PC_COMPTA_DGI');
  const [exportYear, setExportYear] = useState<number>(defaultYear);
  const [exportMonth, setExportMonth] = useState<number>(defaultMonth);
  const [isExporting, setIsExporting] = useState(false);
  const [partnerExport, setPartnerExport] = useState<PartnerAccountingExport | null>(null);

  const handleGenerate = async () => {
    setIsExporting(true);
    try {
      const res = await onGenerateExport(exportFormat, exportYear, exportMonth);
      if (res) setPartnerExport(res);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = () => {
    if (!partnerExport) return;
    const ext =
      partnerExport.format === 'ODOO_ALMAWARID_JSON'
        ? 'json'
        : partnerExport.format === 'PC_COMPTA_DGI'
        ? 'txt'
        : 'csv';
    const mime = partnerExport.format === 'ODOO_ALMAWARID_JSON' ? 'application/json' : 'text/plain';
    const blob = new Blob([partnerExport.rawContent], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DF_EXPORT_${partnerExport.format}_${partnerExport.periodYear}_${partnerExport.periodMonth || 'ALL'}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20">
            ALLIANCE ERP
          </span>
          <h2 className="text-lg font-bold text-[var(--df-text-main)]">
            Passerelle Universelle d’Export Comptable 1-Clic
          </h2>
        </div>
        <p className="text-xs text-[var(--df-text-muted)]">
          Exportez les écritures de la flotte directement vers le logiciel comptable de votre fiduciaire ou expert-comptable (PC Compta, Odoo, Almawarid, Sage) avec validation des comptes SCF et scellé d’intégrité SHA-256.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--df-border-subtle)]">
          <div>
            <label className="text-xs font-semibold text-[var(--df-text-muted)] block mb-1.5">
              Format Comptable Partenaire
            </label>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as PartnerExportFormat)}
              className="w-full text-xs p-2.5 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] text-[var(--df-text-main)] font-semibold"
            >
              <option value="PC_COMPTA_DGI">PC Compta DGI (Standard .txt/.csv)</option>
              <option value="ODOO_ALMAWARID_JSON">Odoo &amp; Almawarid DZ (JSON REST)</option>
              <option value="SAGE_CSV">Sage 100 Algérie (.csv)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--df-text-muted)] block mb-1.5">
              Année Fiscale
            </label>
            <input
              type="number"
              value={exportYear}
              onChange={(e) => setExportYear(parseInt(e.target.value, 10) || defaultYear)}
              className="w-full text-xs p-2.5 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] text-[var(--df-text-main)] font-semibold"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--df-text-muted)] block mb-1.5">
              Mois (Optionnel)
            </label>
            <select
              value={exportMonth}
              onChange={(e) => setExportMonth(parseInt(e.target.value, 10))}
              className="w-full text-xs p-2.5 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] text-[var(--df-text-main)] font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Mois {m.toString().padStart(2, '0')}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isExporting}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isExporting ? <IconRefreshCw size={14} className="animate-spin" /> : <IconDownload size={14} />}
              {isExporting ? 'Génération...' : 'Générer l’Export'}
            </button>
          </div>
        </div>
      </div>

      {partnerExport && (
        <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--df-text-main)]">
                Export {partnerExport.format} Prêt ({partnerExport.entriesCount} écritures)
              </h3>
              <div className="text-[11px] font-mono text-[var(--df-text-muted)] mt-0.5">
                Empreinte SHA-256 : {partnerExport.checksumSha256}
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="py-2 px-4 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all flex items-center gap-2 cursor-pointer"
            >
              <IconDownload size={14} />
              Télécharger le Fichier
            </button>
          </div>

          <div className="p-3 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface)] overflow-x-auto">
            <pre className="text-[11px] font-mono text-[var(--df-text-main)] max-h-72 overflow-y-auto whitespace-pre">
              {partnerExport.rawContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

