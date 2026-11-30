'use client';

import React, { useEffect, useState } from 'react';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useDemoMode } from '@/context/DemoModeContext';
import { AuthClient } from '@/lib/api-auth';
import { IconShieldCheck } from '@/components/navigation/TechIcons';

interface VehicleEnterpriseImpactItem {
  assetId: string;
  registrationNumber: string;
  makeModel: string;
  status: string;
  preventiveSpentDzd: number;
  inactionRiskDzd: number;
  expectedSavingsDzd: number;
  verifiedSavingsDzd: number;
  roiRatio: number;
  downtimeHours: number;
  valueBasis: 'VERIFIED' | 'ESTIMATED' | 'NO_DATA';
}

interface EnterpriseImpactResponse {
  currency: string;
  summary: {
    assetCount: number;
    fleetAvailabilityPct: number;
    totalPreventiveSpentDzd: number;
    expectedSavingsDzd: number;
    verifiedSavingsDzd: number;
    inventoryCapitalDzd: number;
    activeSkuCount: number;
    totalDowntimeHours: number;
    annualBudgetDzd: number;
  };
  vehicles: VehicleEnterpriseImpactItem[];
}

export function SadAdsArbitrageGrid() {
  const { fleet, setSelectedProofAsset, setSelectedProofSubsystem } = useMaintenance();
  const { isDemoMode } = useDemoMode();
  const [impact, setImpact] = useState<EnterpriseImpactResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isDemoMode) {
      setImpact(null);
      return;
    }
    const token = AuthClient.getSession().token;
    if (!token) return;
    setIsLoading(true);
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    fetch(apiUrl + '/maintenance/enterprise-impact', {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setImpact(d))
      .catch(() => setImpact(null))
      .finally(() => setIsLoading(false));
  }, [isDemoMode]);

  const currency = impact?.currency || 'DZD';

  return (
    <div style={{ background: 'var(--df-bg-surface-1)', border: '1px solid var(--df-border-subtle)', borderRadius: 'var(--df-radius-lg)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <IconShieldCheck size={18} style={{ color: 'var(--df-status-ok)' }} />
            Incidence Entreprise &amp; Arbitrage Financier ({currency})
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: '3px 0 0 0' }}>
            Données réelles PostgreSQL : séparation stricte entre économies estimées (Décisions) et économies vérifiées par preuves (Gate 7).
          </p>
        </div>
        <span style={{ fontSize: '11px', background: 'var(--df-status-ok-bg)', color: 'var(--df-status-ok)', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
          {isDemoMode ? 'Mode Simulation' : 'Données Réelles API'}
        </span>
      </div>

      {!isDemoMode && impact && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Dépenses Préventives Réelles</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', fontWeight: 800, color: 'var(--df-text-main)', fontVariantNumeric: 'tabular-nums' }}>
              {impact.summary.totalPreventiveSpentDzd.toLocaleString('fr-FR')} {currency}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Immobilisation : {impact.summary.totalDowntimeHours} h</div>
          </div>
          <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Économies Vérifiées (Gate 7)</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', fontWeight: 800, color: 'var(--df-status-ok)', fontVariantNumeric: 'tabular-nums' }}>
              {impact.summary.verifiedSavingsDzd.toLocaleString('fr-FR')} {currency}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Estimées en attente : {impact.summary.expectedSavingsDzd.toLocaleString('fr-FR')} {currency}</div>
          </div>
          <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Capital Immobilisé Stock (CUMP)</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', fontWeight: 800, color: 'var(--df-brand-primary)', fontVariantNumeric: 'tabular-nums' }}>
              {impact.summary.inventoryCapitalDzd.toLocaleString('fr-FR')} {currency}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>{impact.summary.activeSkuCount} référence(s) active(s)</div>
          </div>
          <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>Disponibilité Opérationnelle</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', fontWeight: 800, color: impact.summary.fleetAvailabilityPct >= 80 ? 'var(--df-status-ok)' : 'var(--df-status-warning)', fontVariantNumeric: 'tabular-nums' }}>
              {impact.summary.fleetAvailabilityPct}%
            </div>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>{impact.summary.assetCount} actif(s) · Budget : {impact.summary.annualBudgetDzd.toLocaleString('fr-FR')} {currency}</div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--df-text-muted)', fontSize: '13px' }}>
          Calcul de l’incidence entreprise en cours...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
          {(impact?.vehicles || []).map((item) => {
            const linkedAsset = fleet.find((v) => v.id === item.assetId);
            return (
              <div key={item.assetId} style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '10px', padding: '14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 800, color: 'var(--df-text-main)', fontSize: '13px' }}>
                      {item.registrationNumber}
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: item.valueBasis === 'VERIFIED' ? 'var(--df-status-ok-bg)' : 'var(--df-bg-surface-2)', color: item.valueBasis === 'VERIFIED' ? 'var(--df-status-ok)' : 'var(--df-text-secondary)', border: '1px solid var(--df-border-subtle)' }}>
                      {item.valueBasis === 'VERIFIED' ? 'VÉRIFIÉ (Gate 7)' : item.valueBasis === 'ESTIMATED' ? 'ESTIMÉ' : 'SANS HISTORIQUE OT'}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--df-text-muted)', marginTop: '2px' }}>
                    {item.makeModel} · {item.status}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: 'var(--df-bg-surface-1)', padding: '10px', borderRadius: '8px', fontFamily: "'JetBrains Mono', monospace", fontSize: '11px', fontVariantNumeric: 'tabular-nums' }}>
                  <div>
                    <span style={{ fontSize: '9.5px', color: 'var(--df-text-muted)', display: 'block' }}>Coût Préventif Réel :</span>
                    <strong style={{ color: 'var(--df-brand-primary)' }}>{item.preventiveSpentDzd.toLocaleString('fr-FR')} {currency}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '9.5px', color: 'var(--df-text-muted)', display: 'block' }}>Risque Inaction Estimé :</span>
                    <strong style={{ color: 'var(--df-status-critical)' }}>{item.inactionRiskDzd.toLocaleString('fr-FR')} {currency}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '9.5px', color: 'var(--df-text-muted)', display: 'block' }}>{item.verifiedSavingsDzd > 0 ? 'Économie Vérifiée :' : 'Économie Estimée :'}</span>
                    <strong style={{ color: 'var(--df-status-ok)' }}>
                      {(item.verifiedSavingsDzd > 0 ? item.verifiedSavingsDzd : item.expectedSavingsDzd).toLocaleString('fr-FR')} {currency}
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '9.5px', color: 'var(--df-text-muted)', display: 'block' }}>Ratio ROI :</span>
                    <strong style={{ color: 'var(--df-text-main)' }}>{item.roiRatio} &times;</strong>
                  </div>
                </div>

                {linkedAsset && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProofSubsystem('ENGINE');
                      setSelectedProofAsset(linkedAsset);
                    }}
                    style={{ width: '100%', background: 'var(--df-brand-glow)', border: '1px solid var(--df-border-medium)', color: 'var(--df-brand-primary)', borderRadius: '6px', padding: '6px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}
                  >
                    Consulter la Preuve Mathématique Complète
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
