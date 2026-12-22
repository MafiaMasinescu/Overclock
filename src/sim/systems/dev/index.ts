import { validDevBalances } from '../../commands';
import type { CommandHandler, CommandResult, CoreCommand } from '../../commands';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { ensureHardwareState, markHardwareDirty } from '../hardware';
import { resetBreakdown, resetHeat } from './integration';
import { grantEvidence } from '../tasks';
import { completeResearch, fail, jumpToEra, OK, skipPrologue } from './progress';
import type { SelectResearch } from './progress';
import { ensureDevState, validateDevSave } from './state';
import type { DevContent } from './state';

export { createDevHardware, withInfiniteMoney } from './integration';
export { readDevState } from './state';
export type { DevFlags } from './state';

export type DevCommand =
  | Extract<CoreCommand, { type: `dev/${string}` }>
  | { type: 'dev/grantEvidence' | 'dev/completeResearch' | 'dev/unlockModule' | 'dev/completeTask' | 'dev/triggerEvent'; id: string }
  | { type: 'dev/skipPrologue' | 'dev/unlockAll' }
  | { type: 'dev/jumpToEra'; eraId: string }
  | { type: 'dev/freezeHeat' | 'dev/disableBreakdowns' | 'dev/infiniteMoney'; enabled?: boolean };

function toggle(key: 'freezeHeat' | 'disableBreakdowns' | 'infiniteMoney'): CommandHandler {
  return (state, { enabled }) => {
    if (enabled !== undefined && typeof enabled !== 'boolean') return fail('enabled must be a boolean');
    const dev = ensureDevState(state);
    const value = enabled ?? !dev[key];
    if (key === 'freezeHeat' && value !== dev.freezeHeat && state.systems.hardware) {
      if (value) resetHeat(ensureHardwareState(state));
      markHardwareDirty(state);
    }
    if (key === 'disableBreakdowns' && value && state.systems.hardware) resetBreakdown(ensureHardwareState(state));
    dev[key] = value;
    return OK;
  };
}

interface DevOptions {
  selectResearch?: SelectResearch;
  completeTask?: (state: GameState, id: string, ctx: SimContext) => CommandResult;
  onEraJump?: (state: GameState, ctx: SimContext) => void;
}

export function createDevSystem(content: DevContent, options: DevOptions = {}): SimSystem {
  const events = new Map(content.events?.map((event) => [event.id, event]));
  const evidence = new Set(content.tasks?.flatMap((task) => task.grantsEvidence ?? []));
  const handlers: Record<string, CommandHandler> = {
    'dev/grantEvidence': (state, { id }) => {
      if (!evidence.has(id)) return fail('unknown evidence');
      grantEvidence(state, [id]);
      return OK;
    },
    'dev/completeResearch': (state, { id }, ctx) => {
      const all = id === 'all';
      const defs = ctx.content.research.filter((def) => all ? def.era === state.calendar.eraId : def.id === id);
      if (!all && defs.length === 0) return fail('unknown research');
      const selected = options.selectResearch?.(state, defs, false) ?? defs;
      if (!all && selected.length === 0) return fail('ch2.mechanics.error.isaConflict');
      completeResearch(state, selected, ctx);
      return OK;
    },
    'dev/unlockModule': (state, { id }, ctx) => {
      if (!ctx.content.modules.some((def) => def.id === id)) return fail('unknown module');
      const modules = ensureDevState(state).unlockedModules;
      if (!modules.includes(id)) modules.push(id);
      return OK;
    },
    'dev/unlockAll': (state) => {
      ensureDevState(state).unlockAll = true;
      return OK;
    },
    'dev/completeTask': (state, { id }, ctx) => options.completeTask?.(state, id, ctx) ?? fail('task is not active'),
    'dev/skipPrologue': (state, _cmd, ctx) => skipPrologue(state, ctx),
    'dev/jumpToEra': (state, { eraId }, ctx) => {
      const result = jumpToEra(state, eraId, ctx, options.selectResearch);
      if (result.ok) options.onEraJump?.(state, ctx);
      return result;
    },
    'dev/freezeHeat': toggle('freezeHeat'),
    'dev/disableBreakdowns': toggle('disableBreakdowns'),
    'dev/infiniteMoney': toggle('infiniteMoney'),
    'dev/triggerEvent': (state, { id }, ctx) => {
      const event = events.get(id);
      if (!event) return fail('unknown event');
      const resources = { ...state.resources };
      for (const effect of event.effects) {
        if ('amount' in effect) resources[effect.type] += effect.amount;
      }
      if (!validDevBalances(resources)) return fail('invalid event rewards');
      Object.assign(state.resources, resources);
      if (event.effects.some((effect) => 'durationSec' in effect)) {
        const dev = ensureDevState(state);
        dev.events = dev.events.filter((entry) => entry.id !== id);
        dev.events.push({ id, startedTick: state.tick });
        if (state.systems.hardware && event.effects.some((effect) => effect.type === 'tempModStat')) markHardwareDirty(state);
      }
      ctx.emit('event/triggered', { id });
      return OK;
    },
  };

  return {
    id: 'dev',
    commands: handlers,
    step() {},
    validateSave: (state) => validateDevSave(state, content),
  };
}
