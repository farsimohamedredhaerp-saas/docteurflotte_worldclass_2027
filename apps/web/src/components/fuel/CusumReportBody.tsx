'use client';

import React from 'react';
import {
  BilingualLegalAuditReport,
  PreComputedContextGraphPayload,
} from '@docteurflotte/contracts';
import {
  IconCheck,
  IconShieldCheck,
  IconAlertTriangle,
  IconLock,
} from '../navigation/TechIcons';

interface CusumReportBodyProps {
  report: BilingualLegalAuditReport;
  graph: PreComputedContextGraphPayload;
  activeLanguage: 'fr' | 'ar';
  copiedHmac: boolean;
  onCopyHmac: () => void;
}

export function CusumReportBody({
  report,
  graph: g,
  activeLanguage,
  copiedHmac,
  onCopyHmac,
}: CusumReportBodyProps) {
  const sections =
    activeLanguage === 'fr'
      ? [
          { title: "I. Préambule Légal & Désignation de l'Équipage", body: report.frenchReport.preambule },
          { title: 'II. Constatations Techniques Télématiques', body: report.frenchReport.constatationsTechniques },
          { title: 'III. Analyse Physique Déterministe & Correction de Dévers Valhalla', body: report.frenchReport.analysePhysiqueEtPente },
          { title: 'IV. Évaluation du Préjudice Financier', body: report.frenchReport.prejudiceFinancierDzd, highlight: true },
          { title: 'V. Qualification Juridique Contradictoire', body: report.frenchReport.qualificationJuridique },
        ]
      : [
          { title: 'أولاً : الديباجة القانونية وتحديد المركبة والسائق', body: report.arabicReport.preambule },
          { title: 'ثانياً : المعاينة التقنية الميدانية لبيانات التتبع', body: report.arabicReport.constatationsTechniques },
          { title: 'ثالثاً : التحليل الطبوغرافي وتصحيح ميلان المسار', body: report.arabicReport.analysePhysiqueEtPente },
          { title: 'رابعاً : تقدير الضرر المالي بالدينار الجزائري', body: report.arabicReport.prejudiceFinancierDzd, highlight: true },
          { title: 'خامساً : التوصيف القانوني والإداري', body: report.arabicReport.qualificationJuridique },
        ];

  return (
    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
        }}
      >
        <div
          style={{
            background: 'var(--df-bg-base)',
            border: `1px solid ${report.status === 'OPPOSABLE_DISCIPLINAIRE' ? 'rgba(239, 68, 68, 0.5)' : 'rgba(16, 185, 129, 0.5)'}`,
            borderRadius: '10px',
            padding: '12px',
          }}
        >
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Qualification Juridique
          </div>
          <div
            style={{
              fontSize: '13px',
              fontWeight: 800,
              marginTop: '4px',
              color: report.status === 'OPPOSABLE_DISCIPLINAIRE' ? '#ef4444' : '#10b981',
            }}
          >
            {report.status === 'OPPOSABLE_DISCIPLINAIRE' ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <IconAlertTriangle size={14} className="text-rose-500" /> OPPOSABLE DISCIPLINAIRE
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <IconShieldCheck size={14} className="text-emerald-500" /> CLASSEMENT SANS SUITE
              </span>
            )}
          </div>
          <div style={{ fontSize: '10px', color: 'var(--df-text-secondary)', marginTop: '4px' }}>
            Certitude Physique : {(report.confidenceScore * 100).toFixed(1)}%
          </div>
        </div>

        <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '10px', padding: '12px' }}>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Baisse Brute Mesurée
          </div>
          <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '4px', fontFamily: 'monospace' }}>
            {g.fuelData.rawDropLiters.toFixed(1)} <span style={{ fontSize: '11px', fontWeight: 600 }}>L</span>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--df-text-muted)', marginTop: '4px' }}>
            Capacité réservoir : {g.fuelData.tankCapacityLiters} L
          </div>
        </div>

        <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '10px', padding: '12px' }}>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Pente Valhalla &amp; Dévers
          </div>
          <div
            style={{
              fontSize: '16px',
              fontWeight: 800,
              marginTop: '4px',
              fontFamily: 'monospace',
              color: Math.abs(g.location.roadGradePercent) > 5 ? '#f59e0b' : '#38bdf8',
            }}
          >
            {g.location.roadGradePercent.toFixed(1)}%
          </div>
          <div style={{ fontSize: '10px', color: 'var(--df-text-muted)', marginTop: '4px' }}>
            Correction géom. : -{g.fuelData.slopeCorrectionLiters.toFixed(1)} L
          </div>
        </div>

        <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '10px', padding: '12px' }}>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Volume Net Dérobé
          </div>
          <div
            style={{
              fontSize: '16px',
              fontWeight: 800,
              marginTop: '4px',
              fontFamily: 'monospace',
              color: g.fuelData.correctedNetDropLiters > 0 ? '#ef4444' : '#10b981',
            }}
          >
            {g.fuelData.correctedNetDropLiters.toFixed(2)} <span style={{ fontSize: '11px', fontWeight: 600 }}>L</span>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--df-text-muted)', marginTop: '4px' }}>
            Après compensation inattaquable
          </div>
        </div>

        <div style={{ background: 'var(--df-bg-base)', border: '1px solid var(--df-border-subtle)', borderRadius: '10px', padding: '12px' }}>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--df-text-muted)', textTransform: 'uppercase' }}>
            Préjudice Financier DZD
          </div>
          <div
            style={{
              fontSize: '16px',
              fontWeight: 800,
              marginTop: '4px',
              fontFamily: 'monospace',
              color: g.fuelData.directLossDzd > 0 ? '#ef4444' : '#10b981',
            }}
          >
            {g.fuelData.directLossDzd.toLocaleString('fr-DZ')} <span style={{ fontSize: '11px', fontWeight: 600 }}>DZD</span>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--df-text-muted)', marginTop: '4px' }}>
            Tarif Gasoil Naftal : {g.fuelData.fuelPriceDzdPerLiter.toFixed(2)} DA/L
          </div>
        </div>
      </div>

      <div
        style={{
          padding: '10px 14px',
          background: '#090d16',
          border: '1px solid #1e293b',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <IconLock size={14} className="text-cyan-400" />
          <div>
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
              Scellé Numérique HMAC-SHA256 (Inaltérabilité Opposable) :
            </span>
            <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#38bdf8', marginLeft: '8px', wordBreak: 'break-all' }}>
              {report.hmacSignature}
            </span>
          </div>
        </div>

        <button
          onClick={onCopyHmac}
          style={{
            fontSize: '11px',
            fontWeight: 700,
            padding: '4px 10px',
            borderRadius: '6px',
            background: '#F1F5F9',
            color: '#0F172A',
            border: '1px solid #CBD5E1',
            cursor: 'pointer',
          }}
        >
          {copiedHmac ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <IconCheck size={12} className="text-emerald-600" /> Hash Copié
            </span>
          ) : (
            'Copier Sceau'
          )}
        </button>
      </div>

      <div
        dir={activeLanguage === 'ar' ? 'rtl' : 'ltr'}
        style={{
          background: 'var(--df-bg-base)',
          border: '1px solid var(--df-border-subtle)',
          borderRadius: '12px',
          padding: '24px',
          fontFamily: activeLanguage === 'ar' ? 'Tahoma, Arial, sans-serif' : 'inherit',
          lineHeight: 1.7,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ borderBottom: '2px solid #334155', paddingBottom: '12px' }}>
            <h2 style={{ fontSize: activeLanguage === 'ar' ? '17px' : '16px', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
              {activeLanguage === 'fr' ? report.frenchReport.titre : report.arabicReport.titre}
            </h2>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
              {activeLanguage === 'fr'
                ? `Identifiant Dossier : ${report.reportId} • Émis le ${new Date(report.generatedAt).toLocaleString('fr-DZ')}`
                : `المرجع الإثباتي : ${report.reportId} • حرر بتاريخ ${new Date(report.generatedAt).toLocaleDateString('ar-DZ')}`}
            </div>
          </div>

          {sections.map((sec) => (
            <div key={sec.title}>
              <h4
                style={{
                  fontSize: activeLanguage === 'ar' ? '13px' : '12px',
                  fontWeight: 700,
                  color: '#38bdf8',
                  textTransform: activeLanguage === 'fr' ? 'uppercase' : 'none',
                  margin: '0 0 6px 0',
                }}
              >
                {sec.title}
              </h4>
              <p
                style={{
                  fontSize: '13px',
                  color: sec.highlight ? '#f59e0b' : '#cbd5e1',
                  fontWeight: sec.highlight ? 600 : 400,
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {sec.body}
              </p>
            </div>
          ))}

          <div
            style={{
              background: 'rgba(30, 41, 59, 0.6)',
              border: '1px solid #334155',
              borderRadius: '8px',
              padding: '14px',
            }}
          >
            <h4 style={{ fontSize: activeLanguage === 'ar' ? '13px' : '12px', fontWeight: 700, color: '#10b981', margin: '0 0 6px 0' }}>
              {activeLanguage === 'fr'
                ? 'VI. Recommandations Décisionnelles (Arbitrage SAD → ADS)'
                : 'سادساً : القرارات الانضباطية والتوصيات التنفيذية'}
            </h4>
            <p style={{ fontSize: '13px', color: '#e2e8f0', margin: 0, whiteSpace: 'pre-wrap' }}>
              {activeLanguage === 'fr'
                ? report.frenchReport.recommandationDecisionnelle
                : report.arabicReport.recommandationDecisionnelle}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

