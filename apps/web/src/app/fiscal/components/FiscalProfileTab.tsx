'use client';

import React, { useState } from 'react';
import type { TenantCnrcActivity, TenantFiscalProfile } from '@docteurflotte/contracts';
import type { CnrcFiscalSegment } from '../types';

interface FiscalProfileTabProps {
  profile: TenantFiscalProfile | null;
  cnrcActivities: TenantCnrcActivity[];
  onAddCnrc: (payload: { cnrcCode: string; activityLabel: string; fiscalSegment: CnrcFiscalSegment }) => Promise<boolean>;
  onDeleteCnrc: (id: string) => Promise<void>;
}

export function FiscalProfileTab({
  profile,
  cnrcActivities,
  onAddCnrc,
  onDeleteCnrc,
}: FiscalProfileTabProps) {
  const [isAddingCnrc, setIsAddingCnrc] = useState(false);
  const [newCnrcCode, setNewCnrcCode] = useState('');
  const [newCnrcLabel, setNewCnrcLabel] = useState('');
  const [newFiscalSegment, setNewFiscalSegment] = useState<CnrcFiscalSegment>('COMMERCE_SERVICES');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCnrcCode.trim() || !newCnrcLabel.trim()) return;
    const ok = await onAddCnrc({
      cnrcCode: newCnrcCode,
      activityLabel: newCnrcLabel,
      fiscalSegment: newFiscalSegment,
    });
    if (ok) {
      setNewCnrcCode('');
      setNewCnrcLabel('');
      setIsAddingCnrc(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-6">
        <h2 className="text-lg font-bold text-[var(--df-text-main)]">
          Profil Fiscal du Contribuable (Conformité DGI Algérie &amp; Multi-Régimes)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Raison Sociale</span>
            <p className="font-bold text-base text-[var(--df-text-main)]">
              {profile?.legalName || 'Non renseigné'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Forme Juridique</span>
            <p className="font-bold text-base text-[var(--df-text-main)]">
              {profile?.legalForm || 'SARL'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Impôt sur les Bénéfices</span>
            <p className="font-bold text-base text-[var(--df-brand-primary)]">
              {profile?.profitTaxType || 'IBS (19% / 23% / 26%)'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">NIF (15 à 20 chiffres)</span>
            <p className="font-mono font-bold text-base text-[var(--df-text-main)]">
              {profile?.nif || 'Non renseigné'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">NIS (Statistique)</span>
            <p className="font-mono font-bold text-base text-[var(--df-text-main)]">
              {profile?.nis || 'Non renseigné'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Registre du Commerce (RC)</span>
            <p className="font-mono font-bold text-base text-[var(--df-text-main)]">
              {profile?.rcNumber || 'Non renseigné'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Article d’Imposition (AI)</span>
            <p className="font-mono font-bold text-base text-[var(--df-text-main)]">
              {profile?.articleImposition || 'Non renseigné'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Régime Fiscal</span>
            <p className="font-bold text-[var(--df-text-main)]">
              {profile?.taxRegime || 'RÉEL NORMAL'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Prorata de Déduction TVA</span>
            <p className="font-bold text-[var(--df-text-main)]">
              {profile?.vatProrataPct ?? 100}% (Art. 38 TCA)
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Agrément AAPI / ANDI</span>
            <p className="font-bold text-[var(--df-text-main)]">
              {profile?.aapiExemptionActive ? 'Oui (Franchise F20/F21)' : 'Non (Régime Droit Commun)'}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--df-text-muted)]">Wilaya &amp; CDI de rattachement</span>
            <p className="font-bold text-[var(--df-text-main)]">
              Wilaya {profile?.wilayaCode ? profile.wilayaCode.toString().padStart(2, '0') : '16 (Alger)'} — CDI
            </p>
          </div>
        </div>
      </div>

      {/* SECTION ACTIVITÉS CNRC */}
      <div className="p-6 rounded-2xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--df-text-main)]">
              Activités Économiques CNRC &amp; Ventilation Fiscale (Art. 150 CIDTA)
            </h3>
            <p className="text-xs text-[var(--df-text-muted)]">
              Ventilation du chiffre d’affaires et du résultat fiscal selon les segments (Production 19%, BTPH 23%, Services 26%).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsAddingCnrc(!isAddingCnrc)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--df-brand-primary)] text-white hover:opacity-90 transition-all shrink-0 cursor-pointer"
          >
            {isAddingCnrc ? 'Annuler' : '+ Ajouter Activité CNRC'}
          </button>
        </div>

        {isAddingCnrc && (
          <form onSubmit={handleSubmit} className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--df-text-muted)] mb-1">
                  Code CNRC (ex: 406101)
                </label>
                <input
                  type="text"
                  value={newCnrcCode}
                  onChange={(e) => setNewCnrcCode(e.target.value)}
                  placeholder="Ex: 406101"
                  required
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] text-[var(--df-text-main)] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--df-text-muted)] mb-1">
                  Libellé de l’Activité
                </label>
                <input
                  type="text"
                  value={newCnrcLabel}
                  onChange={(e) => setNewCnrcLabel(e.target.value)}
                  placeholder="Ex: Transport public routier de marchandises"
                  required
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] text-[var(--df-text-main)] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--df-text-muted)] mb-1">
                  Segment Fiscal IBS
                </label>
                <select
                  value={newFiscalSegment}
                  onChange={(e) => setNewFiscalSegment(e.target.value as CnrcFiscalSegment)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-1)] text-[var(--df-text-main)] focus:outline-hidden"
                >
                  <option value="PRODUCTION">Production de biens (IBS 19%)</option>
                  <option value="BTPH_TOURISME">BTPH, Travaux Publics &amp; Tourisme (IBS 23%)</option>
                  <option value="COMMERCE_SERVICES">Commerce, Services &amp; Transport (IBS 26%)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--df-brand-primary)] text-white hover:opacity-90 transition-all cursor-pointer"
              >
                Enregistrer Activité
              </button>
            </div>
          </form>
        )}

        {cnrcActivities.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-[var(--df-border-subtle)] text-center text-xs text-[var(--df-text-muted)]">
            Aucune activité CNRC déclarée. Ajoutez vos codes pour ventiler automatiquement le chiffre d’affaires.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--df-border-subtle)] text-[var(--df-text-muted)]">
                  <th className="py-2 px-3">Code CNRC</th>
                  <th className="py-2 px-3">Libellé d’Activité</th>
                  <th className="py-2 px-3">Segment Fiscal (IBS)</th>
                  <th className="py-2 px-3 text-center">Taxe Locale Solidarité (TLS)</th>
                  <th className="py-2 px-3 text-center">Rôle</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--df-border-subtle)]">
                {cnrcActivities.map((act) => (
                  <tr key={act.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-[var(--df-text-main)]">{act.cnrcCode}</td>
                    <td className="py-2.5 px-3 font-medium text-[var(--df-text-main)]">{act.activityLabel}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        {act.fiscalSegment === 'PRODUCTION'
                          ? 'Production (19%)'
                          : act.fiscalSegment === 'BTPH_TOURISME'
                            ? 'BTPH (23%)'
                            : 'Commerce / Services (26%)'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {act.isSubjectToTls ? (
                        <span className="text-[10px] font-bold text-amber-600">Assujetti TLS</span>
                      ) : (
                        <span className="text-[10px] text-[var(--df-text-muted)]">Non (Exonéré)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {act.isPrimary ? (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
                          Principale
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--df-text-muted)]">Secondaire</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteCnrc(act.id)}
                        className="text-[11px] text-red-500 hover:text-red-700 font-semibold cursor-pointer"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

