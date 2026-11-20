import { masterFrSchema } from './fr';
import { masterArSchema } from './ar';
import { masterEnSchema } from './en';
import { VALID_LOCALES, DEFAULT_LOCALE, type Locale } from './constants';

export * from './constants';
export * from './types';
export { masterFrSchema, masterArSchema, masterEnSchema };

export type TranslationSchema = typeof masterFrSchema;

export const TRANSLATION_SCHEMAS: Record<Locale, TranslationSchema> = {
  fr: masterFrSchema,
  ar: masterArSchema,
  en: masterEnSchema,
};

