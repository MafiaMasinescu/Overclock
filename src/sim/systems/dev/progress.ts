import type { ResearchDef } from '../../../content/schema';
import { type CommandResult } from '../../commands';
import type { GameState } from '../../state';
import type { SimContext } from '../../systems';
import { markHardwareDirty } from '../hardware';
import { plugboardSystem, puzzles } from '../plugboard';
import type { PlugboardState } from '../plugboard';
import { getPrologue, prologueCommands } from '../prologue';
import { ensureResearchState } from '../research/state';
import type { TasksState } from '../tasks';
import { isValidInEra } from '../tasks/offers';
import type { BenchmarkState } from '../benchmark';
import { STARTER_CASH } from './starter-cash';

export const OK: CommandResult = { ok: true };
export const fail = (error: string): CommandResult => ({ ok: false, error });

export type AllowResearch = (state: GameState, id: string) => boolean;

/** Keeps one branch per exclusive group (running, then completed, then first in the catalog) and what depends on it. */
export function selectResearch(state: GameState, all: readonly ResearchDef[], defs: readonly ResearchDef[],
  replacing: boolean, allow: AllowResearch = () => true): readonly ResearchDef[] {
  const research = ensureResearchState(state);
  const running = research.active.map(({ id }) => id);
  const allowed = defs.filter(({ id }) => allow(state, id));
  const kept = replacing ? allowed.filter(({ id }) => research.completed.includes(id))
    : [...all.filter(({ id }) => running.includes(id)), ...all.filter(({ id }) => research.completed.includes(id))];
  const picked = new Map<string, string>();
  for (const { id, exclusiveGroup } of [...kept, ...allowed]) {
    if (exclusiveGroup && !picked.has(exclusiveGroup)) picked.set(exclusiveGroup, id);
  }
  const chosen = new Set(picked.values());
  const rejected = new Set<string>();
  // The catalog lists prerequisites first, so one pass rejects whole chains.
  for (const { id, exclusiveGroup, prerequisites } of all) {
    if ((exclusiveGroup && !chosen.has(id)) || prerequisites.some((pre) => rejected.has(pre))) rejected.add(id);
  }
  return allowed.filter(({ id }) => !rejected.has(id));
}

export function completeResearch(state: GameState, defs: readonly ResearchDef[], ctx: SimContext): void {
  const research = ensureResearchState(state);
  const ids = new Set(defs.map(({ id }) => id));
  research.active = research.active.filter(({ id }) => !ids.has(id));
  if (research.respec && ids.has(research.respec.id)) research.respec = null;
  for (const { id } of defs) {
    if (research.completed.includes(id)) continue;
    research.completed.push(id);
    ctx.emit('research/completed', { id });
  }
  if (state.systems.hardware) markHardwareDirty(state);
}

/** Skip the room or, after machine arrival, bypass the remaining plugboard puzzles. */
export function skipPrologue(state: GameState, ctx: SimContext): CommandResult {
  const phase = getPrologue(state)?.phase ?? 'room';
  if (phase === 'room') return prologueCommands['prologue/skip']!(state, { type: 'prologue/skip' }, ctx);
  if (phase === 'machine') {
    let board = state.systems.plugboard as PlugboardState | undefined;
    if ((board?.solved.length ?? 0) === puzzles.length) return OK;
    if (!board) {
      plugboardSystem.commands!['plugboard/reset']!(state, { type: 'plugboard/reset' }, ctx);
      board = state.systems.plugboard as PlugboardState;
    }
    board.solved = puzzles.map(({ id }) => id);
    board.puzzleIndex = puzzles.length - 1;
    plugboardSystem.commands!['plugboard/reset']!(state, { type: 'plugboard/reset' }, ctx);
    ctx.emit('plugboard/all-solved');
  }
  return OK;
}

export function jumpToEra(state: GameState, id: unknown, ctx: SimContext, allow?: AllowResearch): CommandResult {
  const era = ctx.content.eras.find(({ id: eraId }) => eraId === id);
  if (!era) return fail('unknown era');
  const index = new Map(ctx.content.eras.map(({ id }, i) => [id, i]));
  const previous = ctx.content.research.filter((def) => (index.get(def.era) ?? Infinity) < index.get(era.id)!);

  const skip = skipPrologue(state, ctx);
  if (!skip.ok) return skip;
  state.calendar = { eraId: era.id, year: era.startYear, dayOfYear: 1, overdue: false };
  state.resources.cash = Object.hasOwn(STARTER_CASH, era.id) ? STARTER_CASH[era.id]! : 3_000;
  const research = ensureResearchState(state);
  research.completed = selectResearch(state, ctx.content.research, previous, true, allow).map(({ id }) => id);
  research.active = [];
  research.respec = null;
  if (state.systems.hardware) markHardwareDirty(state);

  const tasks = state.systems.tasks as TasksState | undefined;
  if (tasks) {
    const eligible = new Set(ctx.content.tasks.filter((def) => isValidInEra(def, era.id, index)).map(({ id }) => id));
    tasks.active = tasks.active.filter(({ taskId }) => eligible.has(taskId));
    tasks.offers = tasks.offers.filter(({ taskId }) => eligible.has(taskId));
    tasks.started = tasks.offers.length > 0;
  }
  const benchmark = state.systems.benchmark as BenchmarkState | undefined;
  if (benchmark) benchmark.active = null;
  ctx.emit('calendar/jumped', { eraId: era.id, year: era.startYear });
  return OK;
}
