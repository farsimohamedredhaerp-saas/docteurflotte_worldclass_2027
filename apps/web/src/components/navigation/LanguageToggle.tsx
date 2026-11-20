'use client';

import React from 'react';
import { useI18n, type Locale } from '../../lib/i18n';

export function LanguageToggle() {
  const { locale: currentLocale, setLocale } = useI18n();

  const handleSelect = (loc: Locale) => {
    if (loc === currentLocale) return;
    setLocale(loc);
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
