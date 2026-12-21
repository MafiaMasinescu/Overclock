import type { TranslationKey } from './ro';

/**
 * English strings. Partial on purpose: EN may lag behind RO. A key missing here
 * falls back to the Romanian text. Keys that do not exist in RO are a type error.
 */
export const en: Partial<Record<TranslationKey, string>> = {
  'app.header': 'OVERCLOCK v2',
};
