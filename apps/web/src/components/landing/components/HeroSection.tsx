'use client';

import React from 'react';
import Link from 'next/link';
import { IconActivity, IconArrowUpRight, IconBarChart3 } from '../../navigation/TechIcons';
import { CLIENT_LOGOS } from '../constants';

function KpiStrip({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  const items = [
    {
      value: '58 Wilayas',
      label: isAr ? 'تغطية بيومناخية شاملة' : 'Couverture Bioclimatique',
      color: 'text-blue-600 dark:text-sky-400',
    },
    {
      value: '0 DA',
      label: isAr ? 'أجهزة إضافية في النمط 0' : 'Boîtier Requis (Mode 0)',
      color: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      value: '-32 %',
      label: isAr ? 'تقليص أوقات التوقف والتعطل' : 'Coûts d\'Immobilisation',
      color: 'text-blue-600 dark:text-cyan-400',
    },
    {
      value: '6 Organes',
      label: isAr ? 'نمذجة فيزيائية حتمية' : 'Jumeau Numérique XAI',
      color: 'text-amber-600 dark:text-amber-400',
    },
    {
      value: '100 %',
      label: isAr ? 'سيادة وطنية ومطابقة القانون 18-07' : 'Souveraineté & Loi 18-07',
      color: 'text-purple-600 dark:text-purple-400',
    },
  ];

  return (
    <div
      className="w-full grid grid-cols-2 md:grid-cols-5 gap-3 p-3.5 rounded-xl border backdrop-blur-md shadow-sm"
      style={{
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.8)' : 'rgba(17, 24, 39, 0.75)',
        borderColor: isLight ? '#E2E8F0' : '#1E293B',
      }}
    >
      {items.map((it, i) => (
        <div
          key={i}
          className={`p-3 text-center border-r last:border-none border-slate-200 dark:border-slate-800 ${
            i === 4 ? 'col-span-2 md:col-span-1' : ''
          }`}
        >
          <div className={`text-xl md:text-2xl font-extrabold font-mono ${it.color}`}>{it.value}</div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-0.5">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

export function HeroSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  return (
    <>
      <section className="relative pt-12 pb-20 md:pt-20 md:pb-28 overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage: `radial-gradient(${isLight ? '#CBD5E1' : '#1E293B'} 1px, transparent 1px)`,
            backgroundSize: '28px 28px',
          }}
        />
        <div
          className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] rounded-full blur-[120px] pointer-events-none"
          style={{
            background: isLight
              ? 'radial-gradient(circle, rgba(37,99,235,0.12) 0%, transparent 70%)'
              : 'radial-gradient(circle, rgba(2,132,199,0.18) 0%, transparent 70%)',
          }}
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono font-bold tracking-wide uppercase mb-6 shadow-sm border"
            style={{
              backgroundColor: isLight ? '#EFF6FF' : 'rgba(2, 132, 199, 0.12)',
              borderColor: isLight ? '#BFDBFE' : 'rgba(2, 132, 199, 0.35)',
              color: isLight ? '#1D4ED8' : '#38BDF8',
            }}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              {isAr
                ? 'السيادة الوطنية الكاملة • الصيانة التوجيهية 5.0 • مطابقة القانون 18-07'
                : 'SOUVERAINETÉ NATIONALE • MAINTENANCE 5.0 • CONFORMITÉ LOI 18-07'}
            </span>
          </div>

          <h1
            className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-4xl leading-tight md:leading-[1.15] mb-6"
            style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
          >
            {isAr ? (
              <>
                منصة التيليماتيكس السيادية و
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-sky-400">
                  الصيانة التوجيهية الحتمية
                </span>{' '}
                للأساطيل الصناعية
              </>
            ) : (
              <>
                La Plateforme Souveraine de Télémétrie &amp;{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400">
                  Maintenance Prescriptive 5.0
                </span>{' '}
                des Flottes &amp; Engins
              </>
            )}
          </h1>

          <p
            className="text-base sm:text-lg md:text-xl max-w-3xl leading-relaxed mb-10"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr
              ? 'قطيعة جذرية مع التتبع السلبي. تحويل كل إشارة فيزيائية إلى قرار مالي ملزم مقوّم بالدينار الجزائري (دج). استقلالية تامة عن أي تبعية سحابية خارجية، نمذجة حتمية لـ 6 أعضاء ميكانيكية، ومعايرة مناخية دقيقة عبر 58 ولاية.'
              : 'Rupture radicale avec le simple pistage GPS passif. DocteurFlotte transforme chaque signal physique en arbitrage économique opposable en Dinars Algériens (DZD). Zéro dépendance externe, modélisation déterministe des 6 organes vitaux et calibrage bioclimatique sur les 58 Wilayas.'}
          </p>

          <div className="flex flex-col sm:flex-row gap-3.5 w-full sm:w-auto justify-center mb-16">
            <Link
              href="/live-cockpit"
              className="px-6 py-3.5 rounded-lg text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-all cursor-pointer text-decoration-none"
              style={{
                background: 'linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)',
              }}
            >
              <IconActivity size={16} strokeWidth={2.5} />
              <span>{isAr ? 'استكشاف قمرة القيادة المباشرة' : 'Explorer le Cockpit Décisionnel'}</span>
              <IconArrowUpRight size={15} />
            </Link>

            <a
              href="#simulateur"
              className="px-6 py-3.5 rounded-lg text-sm font-bold border transition-colors flex items-center justify-center gap-2 cursor-pointer text-decoration-none"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#111827',
                borderColor: isLight ? '#CBD5E1' : '#334155',
                color: isLight ? '#0F172A' : '#F8FAFC',
              }}
            >
              <IconBarChart3 size={16} strokeWidth={2.2} />
              <span>{isAr ? 'محاكاة العائد المالي الصافي (دج)' : 'Simuler mon Économie Nette (DZD)'}</span>
            </a>
          </div>

          <KpiStrip isAr={isAr} isLight={isLight} />
        </div>
      </section>

      <section className="py-8 border-t border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-center text-[11px] font-mono uppercase tracking-widest text-slate-500 mb-4 font-semibold">
            {isAr ? 'أساطيل صناعية منشورة وموثوقة عبر التراب الوطني' : 'Déjà déployé sur les corridors & parcs industriels majeurs'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-center">
            {CLIENT_LOGOS.map((n) => (
              <div
                key={n.label}
                className="py-3 px-2 rounded-lg border font-mono text-[10px] font-bold tracking-wider flex flex-col justify-center"
                style={{
                  backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
                  borderColor: isLight ? '#E2E8F0' : '#1E293B',
                  color: isLight ? '#475569' : '#94A3B8',
                }}
              >
                <span className="truncate">{n.label}</span>
                <span className="text-[9px] text-blue-500 font-sans mt-0.5">{n.sector}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

