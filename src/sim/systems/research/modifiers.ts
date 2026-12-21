import type { ModuleStatName, ResearchDef } from '../../../content/schema';
import type { GameState } from '../../state';
import { readResearchState } from './state';

export interface CollectedModifiers {
  /**
   * Keyed by the raw effect target: a module id, `tag:<name>` or `*`. The resolving to concrete
   * modules is up to the hardware system. A stat missing from a target means multiplier 1.
   * Multipliers from several completed nodes multiply together.
   */
  statMultipliers: Record<string, Partial<Record<ModuleStatName, number>>>;
  /** Unique module ids unlocked by completed research. */
  unlockedModules: string[];
  /** Unique feature keys unlocked by completed research. */
  features: string[];
}

/** Pure aggregation of the effects of every completed research node. Does not modify state. */
export function collectModifiers(state: GameState, defs: readonly ResearchDef[]): CollectedModifiers {
  const done = new Set(readResearchState(state).completed);
  const statMultipliers: CollectedModifiers['statMultipliers'] = {};
  const unlockedModules: string[] = [];
  const features: string[] = [];

  for (const def of defs) {
    if (!done.has(def.id)) continue;
    for (const effect of def.effects) {
      switch (effect.type) {
        case 'modStat': {
          const perStat = (statMultipliers[effect.target] ??= {});
          perStat[effect.stat] = (perStat[effect.stat] ?? 1) * effect.mul;
          break;
        }
        case 'unlockModule':
          if (!unlockedModules.includes(effect.id)) unlockedModules.push(effect.id);
          break;
        case 'unlockFeature':
          if (!features.includes(effect.feature)) features.push(effect.feature);
          break;
      }
    }
  }

  return { statMultipliers, unlockedModules, features };
}
