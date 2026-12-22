import type { ResearchDef, ResearchId } from '../../../content/schema';
import type { CommandHandler, CommandResult } from '../../commands';
import type { GameState } from '../../state';
import {
  ensureResearchState,
  half,
  RESEARCH_SLOTS,
  RESPEC_DELAY_SEC,
  type ResearchState,
} from './state';

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

interface IdCommand {
  readonly id?: unknown;
}

/** Evidence ids from `state.systems.evidence.owned`. Missing or malformed means no evidence. */
function ownedEvidence(state: GameState): readonly unknown[] {
  const evidence = state.systems.evidence as { owned?: unknown } | undefined;
  const owned = evidence?.owned;
  return Array.isArray(owned) ? owned : [];
}

/** Ids of completed and running research (the nodes that count as "taken" or "depended on"). */
function claimedIds(rs: ResearchState): ResearchId[] {
  return [...rs.completed, ...rs.active.map((job) => job.id)];
}

export function makeResearchCommands(
  defs: ReadonlyMap<ResearchId, ResearchDef>,
  options: {
    startError?: (state: GameState, id: string) => string | undefined;
    respecError?: (state: GameState, id: string) => string | undefined;
    onModifiersChanged?: (state: GameState) => void;
  },
): Record<string, CommandHandler> {
  const start: CommandHandler = (state: GameState, cmd: IdCommand, ctx) => {
    if (typeof cmd.id !== 'string') return fail('id must be a string');
    const error = options.startError?.(state, cmd.id);
    if (error) return fail(error);
    const def = defs.get(cmd.id);
    if (!def) return fail(`unknown research: ${cmd.id}`);
    const rs = ensureResearchState(state);

    if (rs.completed.includes(def.id)) return fail(`already completed: ${def.id}`);
    if (rs.active.some((job) => job.id === def.id)) return fail(`already running: ${def.id}`);
    if (rs.respec?.id === def.id) return fail(`being respecced: ${def.id}`);
    if (rs.active.length >= RESEARCH_SLOTS) return fail('no free research slot');

    const missing = def.prerequisites.filter((pre) => !rs.completed.includes(pre));
    if (missing.length > 0) return fail(`missing prerequisites: ${missing.join(', ')}`);

    if (def.exclusiveGroup !== undefined) {
      const group = def.exclusiveGroup;
      const taken = claimedIds(rs).find(
        (other) => other !== def.id && defs.get(other)?.exclusiveGroup === group,
      );
      if (taken !== undefined) return fail(`exclusive group ${group} already taken by ${taken}`);
    }

    const evidence = ownedEvidence(state);
    const missingEvidence = (def.requiresEvidence ?? []).filter((ev) => !evidence.includes(ev));
    if (missingEvidence.length > 0) return fail(`missing evidence: ${missingEvidence.join(', ')}`);

    if (state.resources.researchData < def.costRD) return fail(`not enough research data: need ${def.costRD}`);
    if (state.resources.cash < def.costCash) return fail(`not enough cash: need ${def.costCash}`);

    state.resources.researchData -= def.costRD;
    state.resources.cash -= def.costCash;
    ctx.recordCashFlow?.({ spent: def.costCash });
    rs.active.push({ id: def.id, progressSec: 0 });
    ctx.emit('research/started', { id: def.id, timeSec: def.timeSec });
    return OK;
  };

  const cancel: CommandHandler = (state: GameState, cmd: IdCommand, ctx) => {
    if (typeof cmd.id !== 'string') return fail('id must be a string');
    const rs = ensureResearchState(state);
    const index = rs.active.findIndex((job) => job.id === cmd.id);
    if (index < 0) return fail(`not running: ${cmd.id}`);
    const def = defs.get(cmd.id);
    if (!def) return fail(`unknown research: ${cmd.id}`);

    rs.active.splice(index, 1);
    const refundRD = half(def.costRD);
    const refundCash = half(def.costCash);
    state.resources.researchData += refundRD;
    state.resources.cash += refundCash;
    ctx.emit('research/cancelled', { id: def.id, refundRD, refundCash });
    return OK;
  };

  const respec: CommandHandler = (state: GameState, cmd: IdCommand, ctx) => {
    if (typeof cmd.id !== 'string') return fail('id must be a string');
    const error = options.respecError?.(state, cmd.id);
    if (error) return fail(error);
    const def = defs.get(cmd.id);
    if (!def) return fail(`unknown research: ${cmd.id}`);
    const rs = ensureResearchState(state);

    if (!rs.completed.includes(def.id)) return fail(`not completed: ${def.id}`);
    if (rs.respec !== null) return fail(`respec already running: ${rs.respec.id}`);

    const dependents = claimedIds(rs).filter((other) => defs.get(other)?.prerequisites.includes(def.id) === true);
    if (dependents.length > 0) return fail(`needed by: ${dependents.join(', ')}`);

    const cashCost = half(def.costCash);
    if (state.resources.cash < cashCost) return fail(`not enough cash: need ${cashCost}`);

    state.resources.cash -= cashCost;
    ctx.recordCashFlow?.({ spent: cashCost });
    rs.completed = rs.completed.filter((done) => done !== def.id);
    rs.respec = { id: def.id, remainingSec: RESPEC_DELAY_SEC };
    rs.respecHistory.push({ id: def.id, tick: state.tick });
    options.onModifiersChanged?.(state);
    ctx.emit('research/respec-started', { id: def.id, cashCost, delaySec: RESPEC_DELAY_SEC });
    return OK;
  };

  return { 'research/start': start, 'research/cancel': cancel, 'research/respec': respec };
}
