/**
 * Romanian strings: the source language and the source of truth for keys.
 * Keys are dotted. A plural group is written as `key.one`, `key.few`, `key.other`
 * and requested with `t('key', { count })` (see translate.ts).
 */
export const ro = {
  'app.header': 'OVERCLOCK v2',
} as const;

export type TranslationKey = keyof typeof ro;
