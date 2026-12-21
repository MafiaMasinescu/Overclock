import { useMemo, useSyncExternalStore } from 'react';
import { getLocale, subscribeLocale, type Locale } from './locale';
import { translate, type MessageKey, type Params } from './translate';

export type TranslateFn = (key: MessageKey, params?: Params) => string;

/** The current locale. The component re-renders when it changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}

/** `t` bound to the current locale. The component re-renders when the locale changes. */
export function useT(): TranslateFn {
  const locale = useLocale();
  return useMemo<TranslateFn>(() => (key, params) => translate(locale, key, params), [locale]);
}
