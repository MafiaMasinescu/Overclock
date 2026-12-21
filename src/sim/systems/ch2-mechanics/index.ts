import type { ModuleDef, ResearchDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import { finite, integer, record, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { readResearchState } from '../research';
import { removeBlueprint, saveBlueprint, validateBlueprints } from './blueprints';
import { CH2_SYSTEM_ID, ensureCh2State, readCh2State, type Funding } from './state';

export { readCh2State, selectedIsa, selectDevResearch } from './state';
export { ch2HardwareStats, createCh2Workloads } from './workloads';

export const CH2_FUNDING_TERMS = {
  'external-investment': { cash: 12_000, minReputation: 5, installments: 4, dividend: 4_000 },
  ipo: { cash: 30_000, minReputation: 9, growth: 3, missedReputation: 2 },
  periodSec: 180,
} as const;

export function createCh2Mechanics(
  research: readonly ResearchDef[],
  modules: readonly ModuleDef[],
  earlyBlueprints?: (state: GameState) => boolean,
) {
  const featureSources = new Map<string, string[]>();
  const catalog = new Map(modules.map((def) => [def.id, def]));
  for (const def of research) {
    if (!def.id.startsWith('ch2-')) continue;
    for (const effect of def.effects) {
      if (effect.type !== 'unlockFeature') continue;
      const sources = featureSources.get(effect.feature) ?? [];
      sources.push(def.id);
      featureSources.set(effect.feature, sources);
    }
  }
  const hasFeature = (state: GameState, feature: string): boolean =>
    (feature === 'blueprint-library' && earlyBlueprints?.(state) === true) ||
      (featureSources.get(feature)?.some((id) => readResearchState(state).completed.includes(id)) ?? false);
  const gate = (feature: string, handler: CommandHandler): CommandHandler => (state, cmd, ctx) =>
    hasFeature(state, feature) ? handler(state, cmd, ctx) : { ok: false, error: 'ch2.mechanics.error.locked' };

  function toggle(feature: string, key: 'isaEmulation' | 'packetRouting' | 'virtualMemory'): CommandHandler {
    return gate(feature, (state, { enabled }) => {
      if (typeof enabled !== 'boolean') return { ok: false, error: 'ch2.mechanics.error.invalidToggle' };
      ensureCh2State(state)[key] = enabled;
      return { ok: true };
    });
  }

  function raiseCapital(kind: Funding['kind']): CommandHandler {
    return gate(kind, (state, _cmd, ctx) => {
      if (readCh2State(state)?.funding) return { ok: false, error: 'ch2.mechanics.error.fundingChosen' };
      const terms = CH2_FUNDING_TERMS[kind];
      if (state.resources.reputation < terms.minReputation) return { ok: false, error: 'ch2.mechanics.error.reputation' };
      const dueAt = state.simSeconds + CH2_FUNDING_TERMS.periodSec;
      ensureCh2State(state).funding = kind === 'ipo'
        ? { kind, dueAt, baselineReputation: state.resources.reputation }
        : { kind, dueAt, installments: CH2_FUNDING_TERMS['external-investment'].installments };
      state.resources.cash += terms.cash;
      ctx.recordCashFlow?.({ extraGrants: terms.cash });
      ctx.emit('ch2/funded', { kind, cash: terms.cash, dueAt });
      return { ok: true };
    });
  }

  const system: SimSystem = {
    id: CH2_SYSTEM_ID,
    commands: {
      'ch2/setIsaEmulation': toggle('isa-emulation', 'isaEmulation'),
      'ch2/setPacketRouting': toggle('packet-routing', 'packetRouting'),
      'ch2/setVirtualMemory': toggle('virtual-memory', 'virtualMemory'),
      'ch2/takeInvestment': raiseCapital('external-investment'),
      'ch2/goPublic': raiseCapital('ipo'),
      'ch2/saveBlueprint': gate('blueprint-library', saveBlueprint),
      'ch2/removeBlueprint': gate('blueprint-library', removeBlueprint),
    },
    step(state, ctx) {
      const funding = readCh2State(state)?.funding;
      if (!funding || state.simSeconds < funding.dueAt || !hasFeature(state, funding.kind)) return;
      if (funding.kind === 'external-investment') {
        if (funding.installments === 0) return;
        const { dividend } = CH2_FUNDING_TERMS[funding.kind];
        state.resources.cash -= dividend;
        ctx.recordCashFlow?.({ spent: dividend });
        funding.installments--;
        ctx.emit('ch2/dividend-paid', { cash: dividend, installments: funding.installments });
      } else {
        const { growth, missedReputation } = CH2_FUNDING_TERMS.ipo;
        if (state.resources.reputation < funding.baselineReputation + growth) {
          state.resources.reputation -= missedReputation;
          ctx.emit('ch2/ipo-target-missed', { reputation: missedReputation });
        }
        funding.baselineReputation = state.resources.reputation;
      }
      funding.dueAt = state.simSeconds + CH2_FUNDING_TERMS.periodSec;
    },
    validateSave(state) {
      const value = state.systems[CH2_SYSTEM_ID];
      if (value === undefined) return;
      const saved = record(value, CH2_SYSTEM_ID);
      for (const key of ['isaEmulation', 'packetRouting', 'virtualMemory']) {
        requireSave(typeof saved[key] === 'boolean', `ch2.${key}`);
      }
      validateBlueprints(saved.blueprints, catalog);
      if (saved.funding === null) return;
      const funding = record(saved.funding, 'ch2.funding');
      finite(funding.dueAt, 'ch2.funding.dueAt', 0);
      if (funding.kind === 'external-investment') {
        integer(funding.installments, 'ch2.funding.installments', 0, CH2_FUNDING_TERMS[funding.kind].installments);
      } else {
        requireSave(funding.kind === 'ipo', 'ch2.funding.kind');
        finite(funding.baselineReputation, 'ch2.funding.baselineReputation');
      }
    },
  };
  return {
    ...system,
    hasFeature,
    fundingResearchInUse(state: GameState, id: unknown): boolean {
      const funding = readCh2State(state)?.funding;
      return typeof id === 'string' && !!funding &&
        (funding.kind !== 'external-investment' || funding.installments > 0) &&
        (featureSources.get(funding.kind)?.includes(id) ?? false);
    },
  };
}
