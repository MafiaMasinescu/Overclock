import type { ModuleDef } from '../../../content/schema';
import type { GameState } from '../../state';

export const ID = 'ch6-mechanics';
export const ARCHITECTURES = {
  photonics: ['photonics', 'optical', 'conversion'],
  '3d-cim': ['3d', 'cim'],
  neuromorphic: ['neuromorphic'],
  'wafer-scale': ['wafer-scale'],
  superconducting: ['superconducting'],
} as const;
export type Architecture = keyof typeof ARCHITECTURES;
/** Switchable policies, keyed by the feature that unlocks them. */
export const POLICIES = [
  'ch6-cim-precision', 'ch6-site-energy-routing', 'architecture-scheduler', 'grid-flex-contracts',
] as const;
export type Policy = typeof POLICIES[number];
export type HasFeature = (state: GameState, feature: string) => boolean;

interface ChapterState {
  primary?: Architecture;
  supports: Architecture[];
  policies: Partial<Record<Policy, boolean>>;
  auditedEra?: string;
}

export const readChapter = (state: GameState) => state.systems[ID] as ChapterState | undefined;
export const chapter = (state: GameState) => (state.systems[ID] ??= { supports: [], policies: {} }) as ChapterState;

export function architectureOf(def: ModuleDef): Architecture | undefined {
  return (Object.keys(ARCHITECTURES) as Architecture[]).find((key) =>
    ARCHITECTURES[key].some((tag) => def.tags.includes(tag)));
}
