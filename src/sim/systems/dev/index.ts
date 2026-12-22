import type { CommandHandler, CommandResult, CoreCommand } from '../../commands';
import type { SimContent } from '../../content';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { playerEraId } from '../campaign/state';
import { ensureHardwareState, markHardwareDirty } from '../hardware';
import { resetBreakdown, resetHeat } from './integration';
import { grantEvidence } from '../tasks';
import { completeResearch, fail, jumpToEra, OK, selectResearch, skipPrologue } from './progress';
import type { AllowResearch } from './progress';
import { ensureDevState, validateDevSave } from './state';

export { resetBreakdown, resetHeat, withInfiniteMoney } from './integration';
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
  triggerEvent: CommandHandler;
  allowResearch?: AllowResearch;
  completeTask?: (state: GameState, id: string, ctx: SimContext) => CommandResult;
  onEraJump?: (state: GameState, ctx: SimContext) => void;
}

export function createDevSystem(content: SimContent, options: DevOptions): SimSystem {
  const evidence = new Set(content.tasks?.flatMap((task) => task.grantsEvidence ?? []));
  const handlers: Record<string, CommandHandler> = {
    'dev/grantEvidence': (state, { id }) => {
      if (!evidence.has(id)) return fail('unknown evidence');
      grantEvidence(state, [id]);
      return OK;
    },
    'dev/completeResearch': (state, { id }, ctx) => {
      const all = id === 'all';
      const defs = ctx.content.research.filter((def) => all ? def.era === playerEraId(state) : def.id === id);
      if (!all && defs.length === 0) return fail('unknown research');
      const selected = selectResearch(state, ctx.content.research, defs, false, options.allowResearch);
      if (!all && selected.length === 0) return fail('research.error.branchConflict');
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
      const result = jumpToEra(state, eraId, ctx, options.allowResearch);
      if (result.ok) options.onEraJump?.(state, ctx);
      return result;
    },
    'dev/freezeHeat': toggle('freezeHeat'),
    'dev/disableBreakdowns': toggle('disableBreakdowns'),
    'dev/infiniteMoney': toggle('infiniteMoney'),
    'dev/triggerEvent': options.triggerEvent,
  };

  return {
    id: 'dev',
    commands: handlers,
    step() {},
    validateSave: (state) => validateDevSave(state, content),
  };
}
