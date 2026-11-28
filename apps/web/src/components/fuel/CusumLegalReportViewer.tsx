'use client';

import React, { useState } from 'react';
import {
  BilingualLegalAuditReport,
  PreComputedContextGraphPayload,
} from '@docteurflotte/contracts';
import { FuelScannerClient } from '../../lib/api-fuel-scanner';
import {
  IconFileText,
  IconX,
  IconAlertTriangle,
  IconActivity,
} from '../navigation/TechIcons';
import { CUSUM_PRESET_INCIDENTS } from './cusumPresets';
import { CusumReportBody } from './CusumReportBody';

interface CusumLegalReportViewerProps {
  initialReport?: BilingualLegalAuditReport | null;
  onClose?: () => void;
  token?: string;
}

export function CusumLegalReportViewer({
  initialReport,
  onClose,
  token,
}: CusumLegalReportViewerProps) {
  const [report, setReport] = useState<BilingualLegalAuditReport | null>(initialReport || null);
  const [activeLanguage, setActiveLanguage] = useState<'fr' | 'ar'>('fr');
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [copiedHmac, setCopiedHmac] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEvaluatePreset = async (index: number) => {
    setSelectedPresetIndex(index);
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      const preset = CUSUM_PRESET_INCIDENTS[index];
      const result = await FuelScannerClient.evaluateFuelIncident(preset.payload, token);
      setReport(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg || "Erreur lors de l'évaluation physique de l'incident.");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleCopyHmac = () => {
    if (!report) return;
    navigator.clipboard.writeText(report.hmacSignature);
    setCopiedHmac(true);
    setTimeout(() => setCopiedHmac(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  const g: PreComputedContextGraphPayload | undefined = report?.preComputedGraph;

  return (
    <div
      style={{
        background: 'var(--df-bg-surface-1)',
        border: '1px solid var(--df-border-subtle)',
        borderRadius: '16px',
        overflow: 'hidden',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          padding: '16px 20px',
          background: 'var(--df-bg-surface-2)',
          borderBottom: '1px solid var(--df-border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
            }}
          >
            <IconFileText size={18} className="text-white" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Greffier Juridique CUSUM &amp; Correction Pente Valhalla
              </h3>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: 'rgba(99, 102, 241, 0.15)',
                  color: '#818cf8',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                }}
              >
                PILIER 1 • PRE-COMPUTED GRAPH
              </span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--df-text-muted)', marginTop: '2px' }}>
              Procès-verbal contradictoire inattaquable • Conforme Code Pénal Art. 350 &amp; Barème Naftal JORADP
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              display: 'flex',
              background: '#F1F5F9',
              padding: '2px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              gap: '2px',
            }}
          >
            <button
              onClick={() => setActiveLanguage('fr')}
              style={{
                padding: '5px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                background: activeLanguage === 'fr' ? '#2563eb' : 'transparent',
                color: activeLanguage === 'fr' ? '#ffffff' : '#334155',
              }}
            >
              <span style={{ color: activeLanguage === 'fr' ? '#ffffff' : '#334155', fontWeight: 800 }}>
                🇫🇷 Français
              </span>
            </button>
            <button
              onClick={() => setActiveLanguage('ar')}
              style={{
                padding: '5px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                background: activeLanguage === 'ar' ? '#059669' : 'transparent',
                color: activeLanguage === 'ar' ? '#ffffff' : '#334155',
              }}
            >
              <span style={{ color: activeLanguage === 'ar' ? '#ffffff' : '#334155', fontWeight: 800 }}>
                🇩🇿 العربية
              </span>
            </button>
          </div>

          <button
            onClick={handlePrint}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              background: '#F1F5F9',
              color: '#0F172A',
              border: '1px solid #CBD5E1',
            }}
          >
            <span style={{ color: '#0F172A', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <IconFileText size={13} /> Imprimer PV
            </span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#64748B',
                cursor: 'pointer',
                padding: '4px',
              }}
            >
              <IconX size={16} />
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          padding: '12px 20px',
          background: '#F8FAFC',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
            Scénarios Réels :
          </span>
          {CUSUM_PRESET_INCIDENTS.map((_, idx) => (
            <button
              key={idx}
              onClick={() => handleEvaluatePreset(idx)}
              disabled={isEvaluating}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: isEvaluating ? 'not-allowed' : 'pointer',
                background: selectedPresetIndex === idx ? '#EFF6FF' : '#FFFFFF',
                color: selectedPresetIndex === idx ? '#1D4ED8' : '#0F172A',
                border: selectedPresetIndex === idx ? '2px solid #2563EB' : '1px solid #CBD5E1',
                boxShadow: selectedPresetIndex === idx ? '0 1px 3px rgba(37,99,235,0.1)' : 'none',
              }}
            >
              <span style={{ color: selectedPresetIndex === idx ? '#1D4ED8' : '#0F172A', fontWeight: 800 }}>
                {idx === 0 ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <IconAlertTriangle size={13} className="text-rose-500" /> Siphonnage Djelfa (RN1)
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <IconActivity size={13} className="text-indigo-500" /> Fausse Alerte Chiffa (Pente 11.5%)
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>

        {isEvaluating && (
          <div style={{ fontSize: '11px', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <IconActivity size={12} className="inline animate-spin mr-1" />
            <span>Calcul géométrique Valhalla &amp; CUSUM en cours (&lt; 20 ms)...</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div style={{ padding: '10px 20px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <IconAlertTriangle size={14} /> {errorMsg}
        </div>
      )}

      {report && g ? (
        <CusumReportBody
          report={report}
          graph={g}
          activeLanguage={activeLanguage}
          copiedHmac={copiedHmac}
          onCopyHmac={handleCopyHmac}
        />
      ) : (
        <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--df-text-muted)', fontSize: '13px' }}>
          Sélectionnez un scénario d&apos;incident ci-dessus pour générer instantanément le procès-verbal contradictoire scellé.
        </div>
      )}
    </div>
  );
}
