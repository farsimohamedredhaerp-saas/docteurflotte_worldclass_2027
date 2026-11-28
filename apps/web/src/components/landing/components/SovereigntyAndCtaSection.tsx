'use client';

import React from 'react';
import Link from 'next/link';
import { IconShieldCheck, IconCpu, IconNavigation, IconTruck } from '../../navigation/TechIcons';

export function SovereigntyAndCtaSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  return (
    <section id="souverainete" className="py-16 md:py-24 border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-xs font-mono font-bold tracking-widest text-purple-600 dark:text-purple-400 uppercase mb-2">
            {isAr ? 'الأمان والسيادة الرقمية التامة' : 'CONFORMITÉ RÉGLEMENTAIRE & SÉCURITÉ'}
          </h2>
          <h3
            className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
            style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
          >
            {isAr ? 'مطابقة صارمة للقانون 18-07 لحماية المعطيات' : 'Souveraineté Absolue & Conformité Loi 18-07'}
          </h3>
          <p className="text-sm leading-relaxed text-slate-500">
            {isAr
              ? 'بيانات أسطولكم لا تغادر التراب الوطني إطلاقاً. حماية البيانات الشخصية للسائقين عبر التجريد المادي، وعزل تام لقواعد البيانات بين المؤسسات.'
              : 'Aucune donnée sensible ne franchit les frontières nationales. Hébergement souverain local, anonymisation matérielle des chauffeurs et isolation stricte PostgreSQL Fail-Closed.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div
            className="p-6 rounded-xl border"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
              borderColor: isLight ? '#E2E8F0' : '#1E293B',
            }}
          >
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 mb-4">
              <IconShieldCheck size={20} strokeWidth={2.2} />
            </div>
            <h4 className="text-base font-bold mb-2">{isAr ? 'استضافة محلية 100% على التراب الوطني' : 'Hébergement Local Souverain'}</h4>
            <p className="text-xs leading-relaxed text-slate-500">
              {isAr
                ? 'قواعد البيانات ومحركات الذكاء الاصطناعي تعمل على بنية تحتية محلية دون أي اتصال بخوادم أجنبية.'
                : 'Bases de données hébergées sur le territoire national, garantissant l\'indépendance géopolitique totale.'}
            </p>
          </div>

          <div
            className="p-6 rounded-xl border"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
              borderColor: isLight ? '#E2E8F0' : '#1E293B',
            }}
          >
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 mb-4">
              <IconCpu size={20} strokeWidth={2.2} />
            </div>
            <h4 className="text-base font-bold mb-2">{isAr ? 'عزل تام للبيانات (Fail-Closed RLS)' : 'Isolation Multi-Tenant Étanche'}</h4>
            <p className="text-xs leading-relaxed text-slate-500">
              {isAr
                ? 'فصل مشفر ومحكم لكل مؤسسة. يستحيل الوصول إلى سجلات أي زبون من حساب آخر بفضل سياسات الصفوف الأمنية.'
                : 'Sécurité RLS (Row Level Security) native dans PostgreSQL. Cloisonnement étanche et infranchissable par organisation.'}
            </p>
          </div>

          <div
            className="p-6 rounded-xl border"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
              borderColor: isLight ? '#E2E8F0' : '#1E293B',
            }}
          >
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 mb-4">
              <IconNavigation size={20} strokeWidth={2.2} />
            </div>
            <h4 className="text-base font-bold mb-2">{isAr ? 'تطبيق ميداني يعمل في المناطق المعزولة' : 'PWA Mobile 100% Déconnectée'}</h4>
            <p className="text-xs leading-relaxed text-slate-500">
              {isAr
                ? 'عمل متواصل في الصحراء بدون شبكة إنترنت. تخزين محلي مشفر ومزامنة تلقائية بمجرد عودة التغطية.'
                : 'Application mobile d\'inspection DVIR Offline-First. Persistance locale sécurisée et synchronisation automatique au retour réseau.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FinalCtaAndFooter({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  return (
    <>
      <section className="py-16 md:py-20 relative overflow-hidden">
        <div
          className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 p-10 md:p-14 rounded-3xl text-center relative overflow-hidden shadow-2xl border"
          style={{
            background: isLight
              ? 'linear-gradient(135deg, #1E3A8A 0%, #0369A1 100%)'
              : 'linear-gradient(135deg, #0B1736 0%, #0C284A 100%)',
            borderColor: isLight ? '#3B82F6' : '#1E3A8A',
            color: '#FFFFFF',
          }}
        >
          <div className="relative z-10 max-w-2xl mx-auto">
            <span className="text-xs font-mono font-bold tracking-widest text-sky-300 uppercase block mb-3">
              {isAr ? 'جاهزية تشغيلية فورية' : 'TRANSITION VERS LA MAINTENANCE 5.0'}
            </span>
            <h3 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight mb-4">
              {isAr
                ? 'ابدأ في حماية أسطولك وتحقيق وفورات حقيقية اليوم'
                : 'Passez de la Télémétrie Passive à la Décision Économique 5.0'}
            </h3>
            <p className="text-sm text-sky-100 leading-relaxed mb-8">
              {isAr
                ? 'انضم إلى المؤسسات الصناعية الرائدة التي اختارت السيادة التكنولوجية والأرباح الصافية المضمونة.'
                : 'Activez votre organisation en Mode 0 dès aujourd\'hui, sans aucun investissement matériel préalable, ou intégrez votre flotte existante.'}
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 justify-center">
              <Link
                href="/register"
                className="px-6 py-3.5 rounded-lg text-sm font-bold bg-white text-blue-900 shadow-md hover:bg-slate-100 transition-all cursor-pointer text-decoration-none"
              >
                {isAr ? 'إنشاء حساب مؤسسة جديد' : 'Créer un Compte Entreprise'}
              </Link>
              <Link
                href="/live-cockpit"
                className="px-6 py-3.5 rounded-lg text-sm font-bold border border-white/30 text-white hover:bg-white/10 transition-all cursor-pointer text-decoration-none"
              >
                {isAr ? 'معاينة قمرة القيادة المباشرة' : 'Démonstration Live Cockpit'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer
        className="w-full py-12 border-t text-xs transition-colors"
        style={{
          backgroundColor: isLight ? '#FFFFFF' : '#05070B',
          borderColor: isLight ? '#E2E8F0' : '#1E293B',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <div
                  className="w-6 h-6 rounded flex items-center justify-center font-bold text-white text-xs"
                  style={{ background: 'linear-gradient(135deg, #1E40AF 0%, #0284C7 100%)' }}
                >
                  <IconTruck size={14} />
                </div>
                <span className="font-extrabold text-sm tracking-tight text-blue-600 dark:text-sky-400">
                  DOCTEUR<span style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}>FLOTTE</span>
                </span>
              </div>
              <p className="text-slate-500 leading-relaxed text-[11px] mb-3">
                {isAr
                  ? 'المنصة الوطنية الرائدة في تليماتيكس الأساطيل والصيانة التوجيهية الحتمية 5.0. مطابقة كاملة للتشريعات القانونية والجبائية الوطنية.'
                  : 'Plateforme souveraine de télémétrie, IoT multi-métiers et Maintenance 5.0 prescriptive. Conçue pour résister aux contraintes extrêmes du terrain national.'}
              </p>
              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                ✓ CONFORME LOI 18-07 (ANPDP) • HÉBERGEMENT NATIONAL
              </div>
            </div>

            <div>
              <span className="font-bold text-slate-700 dark:text-slate-200 block mb-3 uppercase tracking-wider text-[11px]">
                {isAr ? 'وحدات التحكم' : 'Cockpits & Modules'}
              </span>
              <ul className="space-y-2 text-slate-500">
                <li><Link href="/live-cockpit" className="hover:text-blue-500 transition-colors">Cockpit Temps Réel</Link></li>
                <li><Link href="/digital-twin" className="hover:text-blue-500 transition-colors">Jumeau Numérique 6 Organes</Link></li>
                <li><Link href="/decisions" className="hover:text-blue-500 transition-colors">Moteur d&apos;Arbitrage SAD → ADS</Link></li>
                <li><Link href="/assets" className="hover:text-blue-500 transition-colors">Inventaire des Actifs</Link></li>
                <li><Link href="/dvir" className="hover:text-blue-500 transition-colors">Inspections DVIR PWA</Link></li>
              </ul>
            </div>

            <div>
              <span className="font-bold text-slate-700 dark:text-slate-200 block mb-3 uppercase tracking-wider text-[11px]">
                {isAr ? 'الفيزياء والمعايير' : 'Physique & Normes'}
              </span>
              <ul className="space-y-2 text-slate-500">
                <li><span>Cinétique d&apos;Arrhenius Huile</span></li>
                <li><span>Santé Dynamique CVHI Batterie</span></li>
                <li><span>Usure Tribologique Archard</span></li>
                <li><span>Résidu Thermique Culasse EWMA</span></li>
                <li><span>Détection CUSUM &amp; Topographie</span></li>
              </ul>
            </div>

            <div>
              <span className="font-bold text-slate-700 dark:text-slate-200 block mb-3 uppercase tracking-wider text-[11px]">
                {isAr ? 'الحساب والأمان' : 'Espace & Accès'}
              </span>
              <ul className="space-y-2 text-slate-500">
                <li><Link href="/login" className="hover:text-blue-500 transition-colors">Connexion Organisation</Link></li>
                <li><Link href="/register" className="hover:text-blue-500 transition-colors">Créer un Compte</Link></li>
                <li><Link href="/guide" className="hover:text-blue-500 transition-colors">Documentation Technique</Link></li>
                <li><Link href="/admin" className="hover:text-blue-500 transition-colors">Console Administrateur</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 flex flex-col sm:flex-row justify-between items-center gap-3">
            <div>
              © 2026-2027 DOCTEURFLOTTE • Tous droits réservés. Plateforme de Télémétrie Souveraine.
            </div>
            <div className="flex gap-4 font-mono">
              <span>EPSG:3857 WEB MERCATOR</span>
              <span>SHA-256 INTEGRITY AUDITED</span>
              <span>100% ZERO CLOUD EXTERNE</span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

