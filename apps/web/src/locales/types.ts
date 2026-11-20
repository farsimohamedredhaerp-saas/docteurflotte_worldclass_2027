import type { Locale } from './constants';

export type { Locale };

export interface I18nTranslateOptions {
  locale?: Locale;
  params?: Record<string, string | number>;
}

