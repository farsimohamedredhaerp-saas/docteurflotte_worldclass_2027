// apps/web/src/components/landing/LandingPageClient.tsx
'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from '../../context/ThemeContext';
import { AuthClient } from '../../lib/api-auth';
import { usePersistedLang } from './hooks';
import { LandingNavbar } from './components/LandingNavbar';
import { HeroSection } from './components/HeroSection';
import { JsonLd } from './components/JsonLd';

// Lazy-loading des sections interactives & bas de page via next/dynamic (code-splitting optimal)
const MobileMenu = dynamic(
  () => import('./components/MobileMenu').then((m) => m.MobileMenu),
  { ssr: false }
);
const ParadigmAndTiersSection = dynamic(
  () => import('./components/ParadigmAndTiersSection').then((m) => m.ParadigmAndTiersSection)
);
const DigitalTwinSection = dynamic(
  () => import('./components/DigitalTwinSection').then((m) => m.DigitalTwinSection)
);
const CusumAndWilayasSection = dynamic(
  () => import('./components/CusumAndWilayasSection').then((m) => m.CusumAndWilayasSection)
);
const TerminalSimulatorSection = dynamic(
  () => import('./components/TerminalSimulatorSection').then((m) => m.TerminalSimulatorSection)
);
const HowItWorksSection = dynamic(
  () => import('./components/HowItWorksSection').then((m) => m.HowItWorksSection)
);
const IntegrationsSection = dynamic(
  () => import('./components/IntegrationsSection').then((m) => m.IntegrationsSection)
);
const RoiCalculatorSection = dynamic(
  () => import('./components/RoiCalculatorSection').then((m) => m.RoiCalculatorSection)
);
const SovereigntyAndCtaSection = dynamic(
  () => import('./components/SovereigntyAndCtaSection').then((m) => m.SovereigntyAndCtaSection)
);
const TestimonialsSection = dynamic(
  () => import('./components/TestimonialsSection').then((m) => m.TestimonialsSection)
);
const FaqSection = dynamic(
  () => import('./components/FaqSection').then((m) => m.FaqSection)
);
const FinalCtaAndFooter = dynamic(
  () => import('./components/SovereigntyAndCtaSection').then((m) => m.FinalCtaAndFooter)
);

export function LandingPageClient() {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [lang, setLang] = usePersistedLang();
  const isAr = lang === 'AR';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeSession, setActiveSession] = useState<{
    token: string | null;
    tenantName?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const sess = AuthClient.getSession();
      if (sess.token) {
        setActiveSession({
          token: sess.token,
          tenantName: sess.tenant?.name || sess.user?.email || undefined,
        });
      }
    } catch {
      // Ignorer si non disponible en SSR
    }
  }, []);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      lang={isAr ? 'ar' : 'fr'}
      className={`min-h-screen w-full flex flex-col transition-colors duration-200 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden ${
        isAr ? 'font-arabic' : 'font-sans'
      }`}
      style={{
        fontFamily: isAr ? 'var(--df-font-arabic)' : 'var(--df-font-sans)',
      }}
      suppressHydrationWarning
    >
      <JsonLd />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-3 focus:py-2 focus:rounded focus:bg-blue-600 focus:text-white focus:text-xs focus:font-bold"
      >
        {isAr ? 'تخطي إلى المحتوى الرئيسي' : 'Aller au contenu principal'}
      </a>

      {mobileMenuOpen && (
        <MobileMenu
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          isAr={isAr}
          isLight={isLight}
        />
      )}

      <LandingNavbar
        isAr={isAr}
        isLight={isLight}
        lang={lang}
        onToggleLang={() => setLang(isAr ? 'FR' : 'AR')}
        activeSession={activeSession}
        mobileMenuOpen={mobileMenuOpen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <main id="main-content">
        {/* Au-dessus de la ligne de flottaison : chargement immédiat pour LCP optimal */}
        <HeroSection isAr={isAr} isLight={isLight} />

        {/* Sections en dessous de la ligne de flottaison : chunks JS séparés */}
        <ParadigmAndTiersSection isAr={isAr} isLight={isLight} />
        <DigitalTwinSection isAr={isAr} isLight={isLight} />
        <CusumAndWilayasSection isAr={isAr} isLight={isLight} />
        <TerminalSimulatorSection isAr={isAr} isLight={isLight} />
        <HowItWorksSection isAr={isAr} isLight={isLight} />
        <IntegrationsSection isAr={isAr} isLight={isLight} />
        <RoiCalculatorSection isAr={isAr} isLight={isLight} />
        <SovereigntyAndCtaSection isAr={isAr} isLight={isLight} />
        <TestimonialsSection isAr={isAr} isLight={isLight} />
        <FaqSection isAr={isAr} isLight={isLight} />
      </main>

      <FinalCtaAndFooter isAr={isAr} isLight={isLight} />
    </div>
  );
}
