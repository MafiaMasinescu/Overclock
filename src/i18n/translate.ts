import { en } from './en';
import { formatNumber } from './format';
import { type Locale } from './locale';
import { ro, type TranslationKey } from './ro';

export type Params = Readonly<Record<string, string | number>>;
export type Catalog = Readonly<Partial<Record<string, string>>>;
export type Catalogs = Readonly<Record<Locale, Catalog>>;

type PluralForm = 'one' | 'few' | 'other';
/** `'x.one' | 'x.few' | 'x.other'` in a dictionary is requested as `'x'`. */
type PluralBaseKey<K extends string> = K extends `${infer Base}.${PluralForm}` ? Base : never;

/** Keys accepted by `t()`: every dictionary key, plus the base of each plural group. */
export type MessageKey = TranslationKey | PluralBaseKey<TranslationKey>;

export const CATALOGS: Catalogs = { ro, en };

/** Lookup order per locale. EN falls back to RO for anything it has not translated yet. */
const FALLBACK: Record<Locale, readonly Locale[]> = {
  ro: ['ro'],
  en: ['en', 'ro'],
};

const PLURAL_RULES: Record<Locale, Intl.PluralRules> = {
  ro: new Intl.PluralRules('ro-RO'),
  en: new Intl.PluralRules('en-US'),
};

const PLACEHOLDER = /\{(\w+)\}/g;

const warnedKeys = new Set<string>();

function warnMissing(key: string, locale: Locale): void {
  if (!import.meta.env.DEV || warnedKeys.has(key)) {
    return;
  }
  warnedKeys.add(key);
  console.warn(`[i18n] missing key "${key}" (${locale})`);
}

function lookup(catalog: Catalog, key: string): string | undefined {
  return Object.hasOwn(catalog, key) ? catalog[key] : undefined;
}

/**
 * Candidate keys in priority order. With `count`, the plural form comes first, then `.other`, then the plain key.
 * The plural form is chosen with the rules of `language`, the catalog the keys are looked up in.
 */
function candidateKeys(key: string, language: Locale, count: number | undefined): string[] {
  if (count === undefined) {
    return [key, `${key}.other`];
  }
  return [`${key}.${PLURAL_RULES[language].select(count)}`, `${key}.other`, key];
}

/**
 * Walks the fallback chain. Each catalog is searched with its own plural rules, so a string taken from the
 * RO catalog (shown in EN) is pluralised by Romanian rules, not English ones.
 */
function findTemplate(locale: Locale, key: string, count: number | undefined, catalogs: Catalogs): string | undefined {
  for (const language of FALLBACK[locale]) {
    for (const candidate of candidateKeys(key, language, count)) {
      const template = lookup(catalogs[language], candidate);
      if (template !== undefined) {
        return template;
      }
    }
  }
  return undefined;
}

/** Replaces `{name}` with the param. Numbers are formatted for the locale. Unknown names stay as written. */
function interpolate(template: string, params: Params | undefined, locale: Locale): string {
  if (!params) {
    return template;
  }
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    if (!Object.hasOwn(params, name)) {
      return placeholder;
    }
    const value = params[name];
    if (value === undefined) {
      return placeholder;
    }
    return typeof value === 'number' ? formatNumber(value, {}, locale) : value;
  });
}

/**
 * Core lookup. Pure apart from the dev-only missing-key warning.
 * An unknown key is returned as-is and warned once per key in dev builds.
 */
export function translate(locale: Locale, key: string, params?: Params, catalogs: Catalogs = CATALOGS): string {
  const count = typeof params?.count === 'number' ? params.count : undefined;
  const template = findTemplate(locale, key, count, catalogs);
  if (template === undefined) {
    warnMissing(key, locale);
    return key;
  }
  return interpolate(template, params, locale);
}
