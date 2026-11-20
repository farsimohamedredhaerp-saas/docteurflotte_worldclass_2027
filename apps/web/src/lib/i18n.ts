'use client';

/**
 * Système d'internationalisation souverain pour DocteurFlotte
 * Support complet Français (FR), Arabe (AR) et Anglais (EN).
 * Zéro dépendance externe lourde, typage strict et performance optimale.
 */

import React, { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { VALID_LOCALES, DEFAULT_LOCALE, type Locale } from '../locales/constants';
import { masterFrSchema, masterArSchema, masterEnSchema } from '../locales';
import { formatDzd as formatDzdHelper, formatGregorianDate, formatNumber, formatPercent } from './formatters';
import { AuthClient } from './api-auth';

export type { Locale };
export { VALID_LOCALES, DEFAULT_LOCALE };

export interface I18nContextType {
  locale: Locale;
  setLocale: (newLocale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  formatCurrency: (amount: number) => string;
  formatDate: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (v: number, opt?: Intl.NumberFormatOptions) => string;
  formatPercent: (v: number, dec?: number) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const [currentLocale, setCurrentLocale] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('df_locale') as Locale;
        if (saved && VALID_LOCALES.includes(saved)) {
          return saved;
        }
      } catch {
        // Fallback
      }
    }
    return initialLocale;
  });

  const applyLocaleToDom = useCallback((loc: Locale) => {
    if (typeof document === 'undefined') return;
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
  }, []);

  const setLocale = useCallback(
    (newLocale: Locale) => {
      if (!VALID_LOCALES.includes(newLocale)) return;
      setCurrentLocale(newLocale);
      applyLocaleToDom(newLocale);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('df_locale', newLocale);
          document.cookie = `df_locale=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
          window.dispatchEvent(new CustomEvent('df:locale-changed', { detail: { locale: newLocale } }));
          AuthClient.updatePreferredLocale(newLocale);
        } catch {
          // Ignore
        }
      }
    },
    [applyLocaleToDom]
  );

  useEffect(() => {
    applyLocaleToDom(currentLocale);

    const handleLocaleChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ locale: Locale }>;
      if (customEvent.detail?.locale && VALID_LOCALES.includes(customEvent.detail.locale)) {
        setCurrentLocale((prev) => {
          if (prev !== customEvent.detail.locale) {
            applyLocaleToDom(customEvent.detail.locale);
            return customEvent.detail.locale;
          }
          return prev;
        });
      }
    };

    window.addEventListener('df:locale-changed', handleLocaleChange);
    return () => {
      window.removeEventListener('df:locale-changed', handleLocaleChange);
    };
  }, [currentLocale, applyLocaleToDom]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      return translate(currentLocale, key, params);
    },
    [currentLocale]
  );

  const formatCurrency = useCallback(
    (amount: number) => {
      return formatDzdHelper(amount, currentLocale);
    },
    [currentLocale]
  );

  const formatDate = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return formatGregorianDate(date, currentLocale, options);
    },
    [currentLocale]
  );

  const value: I18nContextType = {
    t,
    locale: currentLocale,
    setLocale,
    dir: (currentLocale === 'ar' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    isRtl: currentLocale === 'ar',
    formatCurrency,
    formatDate,
    formatNumber: (v: number, opt?: Intl.NumberFormatOptions) => formatNumber(v, currentLocale, opt),
    formatPercent: (v: number, dec?: number) => formatPercent(v, currentLocale, dec),
  };

  return React.createElement(I18nContext.Provider, { value }, children);
}

/**
 * Aplatit récursivement un objet de traductions en clés dot-notation (ex: 'common.actions.save')
 */
function flattenDictionary(obj: Record<string, any>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof val === 'string') {
      result[fullKey] = val;
    } else if (typeof val === 'object' && val !== null) {
      Object.assign(result, flattenDictionary(val, fullKey));
    }
  }
  return result;
}

// Construction des dictionnaires aplatis consolidés
const flatFr = {
  ...masterFrSchema.digitalTwin, // préserve la compatibilité directe avec digitalTwin.*
  ...flattenDictionary(masterFrSchema),
};

const flatAr = {
  ...masterArSchema.digitalTwin,
  ...flattenDictionary(masterArSchema),
};

const flatEn = {
  ...masterEnSchema.digitalTwin,
  ...flattenDictionary(masterEnSchema),
};

export const TRANSLATIONS: Record<Locale, Record<string, string>> = {
  fr: flatFr,
  ar: flatAr,
  en: flatEn,
};

/**
 * Traduit une clé avec interpolation déterministe de paramètres
 */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[locale] || TRANSLATIONS[DEFAULT_LOCALE];
  let text = dict[key] || TRANSLATIONS[DEFAULT_LOCALE][key] || key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

/**
 * Hook utilitaire réactif pour les composants React 19.
 * Se synchronise automatiquement avec les événements 'df:locale-changed' et le cookie / localStorage.
 */
export function useI18n(initialPreferredLocale?: string): I18nContextType {
  const context = useContext(I18nContext);
  if (context) {
    return context;
  }

  // Fallback réactif autonome (utile hors Provider, dans les tests unitaires ou contextes isolés)
  const [currentLocale, setCurrentLocale] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('df_locale') as Locale;
        if (saved && VALID_LOCALES.includes(saved)) {
          return saved;
        }
      } catch {
        // Fallback silencieux
      }
    }
    if (initialPreferredLocale) {
      const norm = initialPreferredLocale.toLowerCase();
      if (norm.startsWith('ar')) return 'ar';
      if (norm.startsWith('en')) return 'en';
    }
    return DEFAULT_LOCALE;
  });

  const setLocale = useCallback((newLocale: Locale) => {
    if (!VALID_LOCALES.includes(newLocale)) return;
    setCurrentLocale(newLocale);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('df_locale', newLocale);
        document.cookie = `df_locale=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
        window.dispatchEvent(new CustomEvent('df:locale-changed', { detail: { locale: newLocale } }));
        AuthClient.updatePreferredLocale(newLocale);
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    const handleLocaleChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ locale: Locale }>;
      if (customEvent.detail?.locale && VALID_LOCALES.includes(customEvent.detail.locale)) {
        setCurrentLocale(customEvent.detail.locale);
      }
    };

    window.addEventListener('df:locale-changed', handleLocaleChange);
    return () => {
      window.removeEventListener('df:locale-changed', handleLocaleChange);
    };
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      return translate(currentLocale, key, params);
    },
    [currentLocale]
  );

  const formatCurrency = useCallback(
    (amount: number) => {
      return formatDzdHelper(amount, currentLocale);
    },
    [currentLocale]
  );

  const formatDate = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return formatGregorianDate(date, currentLocale, options);
    },
    [currentLocale]
  );

  return {
    t,
    locale: currentLocale,
    setLocale,
    dir: (currentLocale === 'ar' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    isRtl: currentLocale === 'ar',
    formatCurrency,
    formatDate,
    formatNumber: (v: number, opt?: Intl.NumberFormatOptions) => formatNumber(v, currentLocale, opt),
    formatPercent: (v: number, dec?: number) => formatPercent(v, currentLocale, dec),
  };
}
