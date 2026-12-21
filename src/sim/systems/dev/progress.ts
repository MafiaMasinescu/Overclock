import type { ResearchDef } from '../../../content/schema';
import { validDevBalances, type CommandResult } from '../../commands';
import type { GameState } from '../../state';
import type { SimContext } from '../../systems';
import { markHardwareDirty, setHardwareInputs } from '../hardware';
import { plugboardSystem, puzzles } from '../plugboard';
import type { PlugboardState } from '../plugboard';
import { getPrologue, prologueCommands } from '../prologue';
import { ensureResearchState } from '../research/state';
import { doneWork, TASK_TUNING, totalWork } from '../tasks';
import type { TasksState } from '../tasks';
import { isValidInEra } from '../tasks/offers';
import { isRecovery } from '../tasks/state';
import type { BenchmarkState } from '../benchmark';
import { STARTER_CASH } from './starter-cash';

export const OK: CommandResult = { ok: true };
export const fail = (error: string): CommandResult => ({ ok: false, error });

export type SelectResearch = (state: GameState, defs: readonly ResearchDef[], replacing: boolean) => readonly ResearchDef[];

export function grantEvidence(state: GameState, ids: readonly string[]): string[] {
  const evidence = (state.systems.evidence ??= { owned: [] }) as { owned: string[] };
  const added = [...new Set(ids)].filter((id) => !evidence.owned.includes(id));
  evidence.owned.push(...added);
  return added;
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

function refreshTaskLoad(state: GameState, tasks: TasksState): void {
  if (!state.systems.hardware) return;
  const running = tasks.active.filter(({ held }) => !held);
  setHardwareInputs(state, {
    load: running.length ? TASK_TUNING.busyLoad : 0,
    memoryDemand: running.reduce((sum, task) => sum + task.stages[task.stageIndex]!.memory, 0),
  });
}

export function completeTask(state: GameState, id: unknown, ctx: SimContext): CommandResult {
  const tasks = state.systems.tasks as TasksState | undefined;
  const task = tasks?.active.find(({ taskId }) => taskId === id);
  const def = ctx.content.tasks.find(({ id: taskId }) => taskId === id);
  if (!tasks || !task || !def) return fail('task is not active');
  if (isRecovery(def) && tasks.completed.includes(def.id)) return fail('recovery project already paid');

  // Match the task system's usual deadline and service payout rules.
  const overdue = task.deadlineAt === null ? 0 : state.simSeconds - task.deadlineAt;
  const lateSec = def.deadlineSec !== null && overdue > 1e-9 ? overdue : 0;
  const lateSpan = Math.max(1e-9, (def.deadlineSec ?? 0) * TASK_TUNING.lateFullFraction);
  const payFactor = Math.max(TASK_TUNING.lateFloor, 1 - (1 - TASK_TUNING.lateFloor) * Math.min(1, lateSec / lateSpan));
  const work = totalWork(task);
  const cash = def.kind === 'service' ? def.pay * (work - doneWork(task)) / work : def.pay * payFactor;
  const pay = def.kind === 'service' ? task.paid + cash : cash;
  const resources = {
    cash: state.resources.cash + cash,
    researchData: state.resources.researchData + def.researchData,
    reputation: state.resources.reputation + def.reputation,
  };
  if (!validDevBalances(resources)) return fail('invalid task rewards');
  for (let i = task.stageIndex; i < task.stages.length - 1; i++) {
    ctx.emit('task/stage-completed', { taskId: def.id, stageId: task.stages[i]!.id, stage: i });
  }
  Object.assign(state.resources, resources);
  const evidence = grantEvidence(state, def.grantsEvidence ?? []);
  tasks.active.splice(tasks.active.indexOf(task), 1);
  if (def.kind !== 'service') tasks.completed.push(def.id);
  refreshTaskLoad(state, tasks);
  ctx.emit('task/completed', {
    taskId: def.id, kind: def.kind, pay, payFactor, late: lateSec > 0, lateSec,
    researchData: def.researchData, reputation: def.reputation, evidence,
  });
  return OK;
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

export function jumpToEra(state: GameState, id: unknown, ctx: SimContext, selectResearch?: SelectResearch): CommandResult {
  const era = ctx.content.eras.find(({ id: eraId }) => eraId === id);
  if (!era) return fail('unknown era');
  const index = new Map(ctx.content.eras.map(({ id }, i) => [id, i]));
  const previous = ctx.content.research.filter((def) => (index.get(def.era) ?? Infinity) < index.get(era.id)!);

  const skip = skipPrologue(state, ctx);
  if (!skip.ok) return skip;
  state.calendar = { eraId: era.id, year: era.startYear, dayOfYear: 1, overdue: false };
  state.resources.cash = Object.hasOwn(STARTER_CASH, era.id) ? STARTER_CASH[era.id]! : 3_000;
  const research = ensureResearchState(state);
  research.completed = (selectResearch?.(state, previous, true) ?? previous).map(({ id }) => id);
  research.active = [];
  research.respec = null;
  if (state.systems.hardware) markHardwareDirty(state);

  const tasks = state.systems.tasks as TasksState | undefined;
  if (tasks) {
    const eligible = new Set(ctx.content.tasks.filter((def) => isValidInEra(def, era.id, index)).map(({ id }) => id));
    tasks.active = tasks.active.filter(({ taskId }) => eligible.has(taskId));
    tasks.offers = tasks.offers.filter(({ taskId }) => eligible.has(taskId));
    tasks.started = tasks.offers.length > 0;
    refreshTaskLoad(state, tasks);
  }
  const benchmark = state.systems.benchmark as BenchmarkState | undefined;
  if (benchmark) benchmark.active = null;
  ctx.emit('calendar/jumped', { eraId: era.id, year: era.startYear });
  return OK;
}
