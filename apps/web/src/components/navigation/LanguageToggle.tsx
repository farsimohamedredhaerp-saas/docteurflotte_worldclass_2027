'use client';

import React, { useState, useEffect } from 'react';
import { VALID_LOCALES, DEFAULT_LOCALE, type Locale } from '../../locales/constants';
import { AuthClient } from '../../lib/api-auth';

export function LanguageToggle() {
  const [currentLocale, setCurrentLocale] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('df_locale') as Locale;
      if (saved && VALID_LOCALES.includes(saved)) {
        setCurrentLocale(saved);
        applyLocale(saved, false);
      }
    } catch {
      // LocalStorage non accessible (SSR / sandbox)
    }
  }, []);

  const applyLocale = (loc: Locale, shouldDispatch = true) => {
    const isRtl = loc === 'ar';
    const root = document.documentElement;

    root.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
    root.setAttribute('lang', loc);

    if (isRtl) {
      root.classList.add('font-arabic');
      root.classList.remove('font-sans');
    } else {
      root.classList.add('font-sans');
      root.classList.remove('font-arabic');
    }

    try {
      localStorage.setItem('df_locale', loc);
      // Persistance par Cookie pour SSR Next.js 15 (zéro flash, zéro hydration mismatch)
      document.cookie = `df_locale=${loc}; path=/; max-age=31536000; SameSite=Lax`;
      if (shouldDispatch) {
        window.dispatchEvent(new CustomEvent('df:locale-changed', { detail: { locale: loc } }));
        AuthClient.updatePreferredLocale(loc);
      }
    } catch {
      // Ignore
    }
  };

  const handleSelect = (loc: Locale) => {
    if (loc === currentLocale) return;
    setCurrentLocale(loc);
    applyLocale(loc, true);
  };

  return (
    <div
      role="group"
      aria-label="Sélection de la langue"
      className="inline-flex items-center rounded-[var(--df-radius-sm,6px)] border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-2)] p-0.5 text-[11px] font-mono select-none"
    >
      <button
        type="button"
        onClick={() => handleSelect('fr')}
        className={`px-1.5 py-0.5 rounded-[var(--df-radius-xs,4px)] font-bold transition-colors ${
          currentLocale === 'fr'
            ? 'bg-[var(--df-accent-blue)] text-white shadow-2xs'
            : 'text-[var(--df-text-muted)] hover:text-[var(--df-text-main)]'
        }`}
        title="Français (Officiel Technique)"
        aria-pressed={currentLocale === 'fr'}
      >
        FR
      </button>

      <button
        type="button"
        onClick={() => handleSelect('ar')}
        className={`px-1.5 py-0.5 rounded-[var(--df-radius-xs,4px)] font-bold transition-colors ${
          currentLocale === 'ar'
            ? 'bg-[var(--df-accent-blue)] text-white shadow-2xs'
            : 'text-[var(--df-text-muted)] hover:text-[var(--df-text-main)]'
        }`}
        title="العربية (RTL - الجزائر)"
        aria-pressed={currentLocale === 'ar'}
      >
        عر
      </button>

      <button
        type="button"
        onClick={() => handleSelect('en')}
        className={`px-1.5 py-0.5 rounded-[var(--df-radius-xs,4px)] font-bold transition-colors ${
          currentLocale === 'en'
            ? 'bg-[var(--df-accent-blue)] text-white shadow-2xs'
            : 'text-[var(--df-text-muted)] hover:text-[var(--df-text-main)]'
        }`}
        title="English"
        aria-pressed={currentLocale === 'en'}
      >
        EN
      </button>
    </div>
  );
}
