import type { GameState } from './state';

/** Seeded mulberry32. The generator state lives in `GameState.rng` so it is saved with the game. */
export function seedToRngState(seed: number): number {
  return seed | 0;
}

/** Uniform float in [0, 1). Advances `state.rng`. */
export function nextFloat(state: Pick<GameState, 'rng'>): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Uniform integer in [min, max], both inclusive. */
export function nextInt(state: Pick<GameState, 'rng'>, min: number, max: number): number {
  return min + Math.floor(nextFloat(state) * (max - min + 1));
}
