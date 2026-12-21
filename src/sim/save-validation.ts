import { findEra } from './clock';
import type { SimContent } from './content';
import type { GameState } from './state';
import type { SimSystem } from './systems';
import { SIM_VERSION } from './version';

export class LoadGameError extends Error {
  constructor(readonly code: 'invalid-json' | 'invalid-state' | 'unsupported-version', message: string) {
    super(message);
    this.name = 'LoadGameError';
  }
}

const corrupt = (detail: string) => new LoadGameError('invalid-state', `corrupt save: ${detail}`);

/** Every saved content id a system looks up must still exist in its catalog. */
export function knownIds(ids: readonly unknown[], catalog: { has(id: string): boolean }, field: string): void {
  for (const id of ids) {
    if (typeof id !== 'string' || !catalog.has(id)) throw corrupt(`unknown id in ${field}: ${String(id)}`);
  }
}

/** Version, basic shape and known ids. Anything that throws while reading the state means a corrupt save. */
export function validateSave(value: unknown, content: SimContent, systems: readonly SimSystem[]): GameState {
  try {
    const state = value as GameState;
    const { calendar, resources } = state;
    if (state.version !== SIM_VERSION && Number.isInteger(state.version)) {
      throw new LoadGameError('unsupported-version', `unsupported save version: ${state.version}`);
    }
    const numbers = [state.version, state.seed, state.rng, state.tick, state.simSeconds, state.speed, state.pendingMs ?? 0,
      calendar.year, calendar.dayOfYear, resources.cash, resources.researchData, resources.reputation];
    if (!numbers.every(Number.isFinite) || typeof state.paused !== 'boolean' || typeof state.flags.dev !== 'boolean' ||
        !Array.isArray(state.eventLog) || !state.systems || typeof state.systems !== 'object' || Array.isArray(state.systems) ||
        !findEra(content.eras, calendar.eraId)) {
      throw corrupt('invalid state shape');
    }
    for (const system of systems) {
      system.validateSave?.(state, (checkpoint) => validateSave(checkpoint, content, systems));
    }
    return state;
  } catch (error) {
    throw error instanceof LoadGameError ? error : corrupt(String(error));
  }
}
