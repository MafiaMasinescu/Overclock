import { getLocale, type Locale } from './locale';
import { translate, type MessageKey, type Params } from './translate';

/** Player-facing text for a key, in the current locale. Usable outside React. */
export function t(key: MessageKey, params?: Params): string {
  return translate(getLocale(), key, params);
}

export type { TranslationKey } from './ro';
export type { MessageKey, Params } from './translate';
export { DEFAULT_LOCALE, LOCALES, getLocale, setLocale, subscribeLocale, type Locale } from './locale';
export {
  formatDate,
  formatFlops,
  formatMoney,
  formatNumber,
  formatPower,
  formatTemp,
  type NumberOptions,
} from './format';
