export const VALID_LOCALES = ['fr', 'ar', 'en'] as const;
export type Locale = (typeof VALID_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';

