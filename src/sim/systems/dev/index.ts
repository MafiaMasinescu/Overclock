import { MAX_FREE_SPEED } from '../../commands';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { ensureHardwareState, markHardwareDirty } from '../hardware';
import { logDevUse, resetHeat } from './integration';
import { completeResearch, completeTask, fail, grantEvidence, jumpingOutOfTutorial, jumpToEra, OK, skipPrologue } from './progress';
import { ensureDevState, validateDevSave } from './state';
import type { DevContent } from './state';

export { withDevSupport } from './integration';
export { readDevState } from './state';
export type { DevFlags } from './state';

export type DevCommand =
  | { type: 'dev/enable' }
  | { type: 'dev/addCash' | 'dev/addResearchData' | 'dev/addReputation'; amount: number }
  | { type: 'dev/grantEvidence' | 'dev/completeResearch' | 'dev/unlockModule' | 'dev/completeTask' | 'dev/triggerEvent'; id: string }
  | { type: 'dev/skipPrologue' }
  | { type: 'dev/jumpToEra'; eraId: string }
  | { type: 'dev/setSpeed'; speed: number }
  | { type: 'dev/freezeHeat' | 'dev/infiniteMoney'; enabled?: boolean };

function addResource(key: keyof GameState['resources']): CommandHandler {
  return (state, { amount }) => {
    if (typeof amount !== 'number' || !Number.isFinite(amount) ||
      !Number.isFinite(state.resources[key] + amount)) return fail('invalid amount');
    state.resources[key] += amount;
    return OK;
  };
}

function toggle(key: 'freezeHeat' | 'infiniteMoney'): CommandHandler {
  return (state, { enabled }) => {
    if (enabled !== undefined && typeof enabled !== 'boolean') return fail('enabled must be a boolean');
    const dev = ensureDevState(state);
    const value = enabled ?? !dev[key];
    if (key === 'freezeHeat' && value !== dev.freezeHeat && state.systems.hardware) {
      if (value) resetHeat(ensureHardwareState(state));
      markHardwareDirty(state);
    }
    dev[key] = value;
    return OK;
  };
}

export function createDevSystem(content: DevContent, offCalendar: (state: GameState) => boolean): SimSystem {
  const events = new Map(content.events?.map((event) => [event.id, event]));
  const evidence = new Set(content.tasks?.flatMap((task) => task.grantsEvidence ?? []));
  const handlers: Record<string, CommandHandler> = {
    'dev/addCash': addResource('cash'),
    'dev/addResearchData': addResource('researchData'),
    'dev/addReputation': addResource('reputation'),
    'dev/grantEvidence': (state, { id }) => {
      if (!evidence.has(id)) return fail('unknown evidence');
      grantEvidence(state, [id]);
      return OK;
    },
    'dev/completeResearch': (state, { id }, ctx) => {
      const all = id === 'all';
      const defs = ctx.content.research.filter((def) => all ? def.era === state.calendar.eraId : def.id === id);
      if (!all && defs.length === 0) return fail('unknown research');
      completeResearch(state, defs, ctx);
      return OK;
    },
    'dev/unlockModule': (state, { id }, ctx) => {
      if (!ctx.content.modules.some((def) => def.id === id)) return fail('unknown module');
      const modules = ensureDevState(state).unlockedModules;
      if (!modules.includes(id)) modules.push(id);
      return OK;
    },
    'dev/completeTask': (state, { id }, ctx) => completeTask(state, id, ctx),
    'dev/skipPrologue': (state, _cmd, ctx) => skipPrologue(state, ctx),
    'dev/jumpToEra': (state, { eraId }, ctx) => {
      const leavingTutorial = offCalendar(state);
      const result = jumpToEra(state, eraId, ctx);
      if (result.ok && leavingTutorial) jumpingOutOfTutorial.add(state);
      return result;
    },
    'dev/setSpeed': (state, { speed }) => {
      if (typeof speed !== 'number' || !Number.isFinite(speed) || speed < 1 || speed > MAX_FREE_SPEED) {
        return fail('speed out of range');
      }
      state.speed = speed;
      return OK;
    },
    'dev/freezeHeat': toggle('freezeHeat'),
    'dev/infiniteMoney': toggle('infiniteMoney'),
    'dev/triggerEvent': (state, { id }, ctx) => {
      const event = events.get(id);
      if (!event) return fail('unknown event');
      const resources = { ...state.resources };
      for (const effect of event.effects) {
        if ('amount' in effect) resources[effect.type] += effect.amount;
      }
      if (Object.values(resources).some((value) => !Number.isFinite(value))) return fail('invalid event rewards');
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
    commands: Object.fromEntries(Object.entries(handlers).map(([type, handler]) => [type, logDevUse(type, handler)])),
    step() {},
    validateSave: (state) => validateDevSave(state, content),
  };
}
