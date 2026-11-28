'use client';

import React from 'react';
import Link from 'next/link';
import { ThemeToggle } from '../../ThemeToggle';
import { IconActivity, IconTruck } from '../../navigation/TechIcons';
import type { Lang } from '../constants';

interface LandingNavbarProps {
  isAr: boolean;
  isLight: boolean;
  lang: Lang;
  onToggleLang: () => void;
  activeSession: { token: string | null; tenantName?: string } | null;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}

export function LandingNavbar({
  isAr,
  isLight,
  onToggleLang,
  activeSession,
  mobileMenuOpen,
  onOpenMobileMenu,
}: LandingNavbarProps) {
  return (
    <header
      className="sticky top-0 z-50 w-full backdrop-blur-md transition-colors"
      style={{
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(7, 10, 16, 0.88)',
        borderBottom: `1px solid ${isLight ? 'rgba(203, 213, 225, 0.8)' : 'rgba(30, 41, 59, 0.8)'}`,
        boxShadow: isLight ? '0 1px 3px rgba(0, 0, 0, 0.05)' : '0 4px 20px rgba(0, 0, 0, 0.5)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo & Emblème Souverain */}
        <Link href="/" className="flex items-center gap-2.5 text-decoration-none group" aria-label="DocteurFlotte Accueil">
          <div
            className="w-9 h-9 rounded-md flex items-center justify-center font-bold text-white shadow-md transition-transform group-hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, #1E40AF 0%, #0284C7 100%)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
            }}
          >
            <IconTruck size={20} strokeWidth={2.2} />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-base tracking-tight leading-none text-blue-600 dark:text-sky-400">
              DOCTEUR<span style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}>FLOTTE</span>
            </span>
            <span className="text-[9px] font-mono tracking-wider font-semibold text-slate-600 dark:text-slate-400 uppercase">
              {isAr ? 'المنصة السيادية • الصيانة 5.0' : 'SOUVERAINETÉ & MAINTENANCE 5.0'}
            </span>
          </div>
        </Link>

        {/* Navigation Liens Rapides (Desktop) */}
        <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold" aria-label="Navigation principale">
          <a
            href="#paliers"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'الهندسة المعمارية (3 أنماط)' : '3 Paliers OEM'}
          </a>
          <a
            href="#organes"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'التوأم الرقمي (6 أعضاء)' : 'Jumeau Numérique'}
          </a>
          <a
            href="#carburant"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'كشف السحب (CUSUM)' : 'Anti-Fraude CUSUM'}
          </a>
          <a
            href="#wilayas"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'معايرة 58 ولاية' : '58 Wilayas'}
          </a>
          <a
            href="#etapes"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'كيف تعمل' : 'Déploiement'}
          </a>
          <a
            href="#simulateur"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'حاسبة الأرباح (دج)' : 'Simulateur ROI (DZD)'}
          </a>
          <a
            href="#temoignages"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            {isAr ? 'شهادات' : 'Avis'}
          </a>
          <a
            href="#faq"
            className="hover:text-blue-600 dark:hover:text-sky-400 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            style={{ color: isLight ? '#475569' : '#94A3B8' }}
          >
            FAQ
          </a>
        </nav>

        {/* Actions & Sélecteurs */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-2.5 py-1 rounded text-[11px] font-mono font-bold border transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
            style={{
              backgroundColor: isLight ? '#F1F5F9' : '#1E293B',
              borderColor: isLight ? '#CBD5E1' : '#334155',
              color: isLight ? '#0F172A' : '#F8FAFC',
            }}
            title={isAr ? 'Passer en Français' : 'التحويل إلى اللغة العربية'}
            aria-label={isAr ? 'Passer en Français' : 'التحويل إلى العربية'}
          >
            {isAr ? 'FR' : 'العربية'}
          </button>

          <ThemeToggle />

          {activeSession?.token ? (
            <Link
              href="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 text-decoration-none"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>{activeSession.tenantName ? activeSession.tenantName : (isAr ? 'حسابي' : 'Mon Espace')}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex px-3 py-1.5 rounded text-xs font-semibold transition-colors text-decoration-none"
              style={{
                color: isLight ? '#334155' : '#CBD5E1',
              }}
            >
              {isAr ? 'تسجيل الدخول' : 'Connexion'}
            </Link>
          )}

          <Link
            href="/live-cockpit"
            className="hidden sm:inline-flex px-3.5 py-1.5 rounded text-xs font-bold text-white items-center gap-1.5 shadow-sm transition-transform hover:scale-102 cursor-pointer text-decoration-none"
            style={{
              background: 'linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)',
            }}
          >
            <IconActivity size={13} strokeWidth={2.5} />
            <span>{isAr ? 'قمرة القيادة' : 'Cockpit'}</span>
          </Link>

          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
            aria-label={isAr ? 'فتح القائمة' : 'Ouvrir le menu'}
            aria-expanded={mobileMenuOpen}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}

