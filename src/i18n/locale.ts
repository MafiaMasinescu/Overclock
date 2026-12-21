export const LOCALES = ['ro', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'ro';
export const LOCALE_STORAGE_KEY = 'overclock.locale';

/** BCP 47 tags handed to Intl. */
export const INTL_TAG: Record<Locale, string> = {
  ro: 'ro-RO',
  en: 'en-US',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

function readStoredLocale(): Locale {
  try {
    const stored = globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    // Storage can be blocked (privacy mode, sandboxed frame): play in the default locale.
    return DEFAULT_LOCALE;
  }
}

function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

let current: Locale = readStoredLocale();
const listeners = new Set<() => void>();
syncDocumentLang(current);

export function getLocale(): Locale {
  return current;
}

/** Switches the locale, persists it and notifies subscribers when it actually changed. */
export function setLocale(next: Locale): void {
  if (!isLocale(next)) {
    throw new RangeError(`Unknown locale: ${String(next)}`);
  }
  try {
    globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Not persisted; the switch still applies for this session.
  }
  if (next === current) {
    return;
  }
  current = next;
  syncDocumentLang(next);
  listeners.forEach((listener) => listener());
}

/** Registers a listener for locale changes. Returns the unsubscribe function. */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
