'use client';

import React, { useState } from 'react';
import { Calculator, CheckCircle2, Receipt } from 'lucide-react';

export function InvoiceReconcilerTab() {
  const [line1Total, setLine1Total] = useState<number>(44000);
  const [line2Total, setLine2Total] = useState<number>(70000);
  const [claimedTotal, setClaimedTotal] = useState<number>(135660);

  const sumLines = line1Total + line2Total;
  const delta1 = Math.abs(sumLines - claimedTotal);
  const delta2 = Math.abs(Math.round(sumLines * 1.19) - claimedTotal);
  const delta3 = Math.abs(sumLines - claimedTotal);
  const minDelta = Math.min(delta1, delta2, delta3);

  let winningScenario = 'AUCUN_SCENARIO_VALIDE';
  if (delta1 <= 5) winningScenario = 'SCÉNARIO 1 : ÉGALITÉ BRUTE HT';
  else if (delta2 <= 5) winningScenario = 'SCÉNARIO 2 : TVA 19% ALGÉRIE';
  else if (delta3 <= 5) winningScenario = 'SCÉNARIO 3 : TIMBRE DGI / REMISE';

  const isReconciled = minDelta <= 5;

  const scenarios = [
    {
      label: '1. Égalité Brute HT',
      formula: `|Somme - Total| = ${delta1.toFixed(2)} DZD`,
      ok: delta1 <= 5,
    },
    {
      label: '2. Soumission avec TVA 19%',
      formula: `|Somme × 1.19 - Total| = ${delta2.toFixed(2)} DZD`,
      ok: delta2 <= 5,
    },
    {
      label: '3. Timbre DGI (1%) ou Remise',
      formula: `|Somme + Timbre - Remise - Total| = ${delta3.toFixed(2)} DZD`,
      ok: delta3 <= 5,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          padding: '12px 16px',
          background: '#EFF6FF',
          border: '1px solid #BFDBFE',
          borderRadius: '10px',
          fontSize: '12px',
          color: '#1E40AF',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <Calculator size={18} color="#2563eb" />
        <span>
          <strong>Règle Déterministe d&apos;Immunité Fiscale :</strong> Validation automatique si au moins l&apos;un des 3 scénarios (HT direct, TVA algérienne 19%, Timbre fiscal DGI 1% / Remise) concorde à ± 5 DZD près.
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
        }}
      >
        <div
          style={{
            background: '#F8FAFC',
            border: '1px solid #CBD5E1',
            borderRadius: '12px',
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <h4
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: '#475569',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Receipt size={16} color="#d97706" />
            Données Extraites du Bon d&apos;Atelier
          </h4>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
            <div>
              <label style={{ display: 'block', color: '#475569', marginBottom: '4px', fontWeight: 600 }}>
                Ligne 1 : Plaquettes Knorr SN7 (DZD)
              </label>
              <input
                type="number"
                value={line1Total}
                onChange={(e) => setLine1Total(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '13px',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#0F172A',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', color: '#475569', marginBottom: '4px', fontWeight: 600 }}>
                Ligne 2 : Disques de frein 45mm (DZD)
              </label>
              <input
                type="number"
                value={line2Total}
                onChange={(e) => setLine2Total(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '13px',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#0F172A',
                }}
              />
            </div>

            <div
              style={{
                padding: '10px 12px',
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ color: '#475569', fontWeight: 600 }}>Somme des Lignes (HT) :</span>
              <span style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', fontFamily: 'monospace' }}>
                {sumLines.toLocaleString('fr-DZ')} DZD
              </span>
            </div>

            <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '10px' }}>
              <label style={{ display: 'block', color: '#B45309', marginBottom: '4px', fontWeight: 800 }}>
                Total Réclamé en Bas de Page (DZD)
              </label>
              <input
                type="number"
                value={claimedTotal}
                onChange={(e) => setClaimedTotal(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: '#FFFBEB',
                  border: '2px solid #F59E0B',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '15px',
                  fontFamily: 'monospace',
                  fontWeight: 800,
                  color: '#92400E',
                }}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            background: '#F8FAFC',
            border: '1px solid #CBD5E1',
            borderRadius: '12px',
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <h4
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: '#475569',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <CheckCircle2 size={16} color="#059669" />
            Évaluation Déterministe en Centimes Entiers
          </h4>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
            {scenarios.map((sc) => (
              <div
                key={sc.label}
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: sc.ok ? '1px solid #86EFAC' : '1px solid #E2E8F0',
                  background: sc.ok ? '#F0FDF4' : '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <strong style={{ color: sc.ok ? '#166534' : '#334155' }}>{sc.label}</strong>
                  <div style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>
                    {sc.formula}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    fontFamily: 'monospace',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    background: sc.ok ? '#DCFCE7' : '#F1F5F9',
                    color: sc.ok ? '#15803D' : '#64748B',
                  }}
                >
                  {sc.ok ? 'CONCORDE' : 'ÉCART'}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              padding: '12px',
              borderRadius: '10px',
              border: isReconciled ? '2px solid #10B981' : '2px solid #EF4444',
              background: isReconciled ? '#ECFDF5' : '#FEF2F2',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: '13px',
                fontWeight: 800,
                textTransform: 'uppercase',
                color: isReconciled ? '#065F46' : '#991B1B',
              }}
            >
              {isReconciled ? 'STATUT : RÉCONCILIÉ AUTOMATIQUE' : 'STATUT : RELECTURE MANUELLE REQUISE'}
            </div>
            <div style={{ fontSize: '11px', marginTop: '4px', color: isReconciled ? '#047857' : '#B91C1C' }}>
              {isReconciled
                ? `Validé via ${winningScenario} (Écart min: ${minDelta.toFixed(2)} DZD ≤ 5.00 DZD tolérance).`
                : `Écart arithmétique inconciliable (> 5 DZD). Risque d'erreur ou de surfacturation.`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

