import type { Locale } from '../locales/types';

/**
 * Résout le code de locale BCP 47 avec forçage strict des chiffres latins occidentaux (0-9).
 * L'extension '-u-nu-latn' neutralise les chiffres orientaux (٠, ١, ٢...) lors du rendu en arabe.
 */
export function getIntlLocale(locale: Locale): string {
  switch (locale) {
    case 'ar':
      return 'ar-DZ-u-nu-latn';
    case 'en':
      return 'en-US';
    case 'fr':
    default:
      return 'fr-DZ';
  }
}

/**
 * Formate un montant en Dinars Algériens (DZD) de manière déterministe.
 * Exemples :
 * - fr: "75 000 DZD"
 * - ar: "75 000 دج" (avec chiffres 0-9 et non ٠-٩)
 * - en: "75,000 DZD"
 */
export function formatDzd(amount: number, locale: Locale = 'fr'): string {
  const intlLocale = getIntlLocale(locale);
  const formattedNumber = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);

  const symbol = locale === 'ar' ? 'دج' : 'DZD';
  return `${formattedNumber} ${symbol}`;
}

/**
 * Formate un nombre général avec séparation des milliers et chiffres occidentaux garantis.
 */
export function formatNumber(
  value: number,
  locale: Locale = 'fr',
  options?: Intl.NumberFormatOptions
): string {
  const intlLocale = getIntlLocale(locale);
  return new Intl.NumberFormat(intlLocale, options).format(value);
}

/**
 * Formate une date du calendrier grégorien avec chiffres occidentaux garantis.
 */
export function formatGregorianDate(
  date: Date | string | number,
  locale: Locale = 'fr',
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';

  const intlLocale = getIntlLocale(locale);
  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...options,
  };

  return new Intl.DateTimeFormat(intlLocale, defaultOptions).format(d);
}

/**
 * Formate un pourcentage de manière déterministe.
 */
export function formatPercent(
  value: number,
  locale: Locale = 'fr',
  decimals: number = 0
): string {
  const intlLocale = getIntlLocale(locale);
  const formatted = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

  return `${formatted}%`;
}

