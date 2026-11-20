/**
 * Utilitaires de formatage monétaire et numérique configurables
 * Aucune locale ou devise n'est codée en dur.
 * Conforme à la règle algérienne : chiffres strictement occidentaux (0-9) via -u-nu-latn.
 */

function normalizeLocale(locale: string): string {
  if (locale === 'ar' || locale.startsWith('ar-')) return 'ar-DZ-u-nu-latn';
  if (locale === 'en' || locale.startsWith('en-')) return 'en-US';
  if (locale === 'fr' || locale.startsWith('fr-')) return 'fr-DZ';
  return locale;
}

export function formatCurrency(
  amount: number,
  currency: string = 'DZD',
  locale: string = 'fr-DZ'
): string {
  try {
    const intlLocale = normalizeLocale(locale);
    return new Intl.NumberFormat(intlLocale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    // Si la locale ou devise n'est pas reconnue par le runtime
    return `${amount.toLocaleString()} ${currency}`;
  }
}

export function formatNumber(
  value: number,
  locale: string = 'fr-DZ',
  maxDecimals: number = 0
): string {
  try {
    const intlLocale = normalizeLocale(locale);
    return new Intl.NumberFormat(intlLocale, {
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: maxDecimals,
    }).format(value);
  } catch {
    return value.toLocaleString();
  }
}

