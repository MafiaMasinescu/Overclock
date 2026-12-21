import { ro } from './ro';

export type TranslationKey = keyof typeof ro;

/** Returns the player-facing text for a key. Only Romanian exists for now. */
export function t(key: TranslationKey): string {
  return ro[key];
}
