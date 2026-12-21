import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { finite, list, record, requireSave } from '../../save-validation';
import { validateTasks } from '../../system-saves';
import { HARDWARE_SYSTEM_ID, setHardwareInputs } from '../hardware/system';
import { playerEraId } from '../campaign/state';
import type { QuantumThroughput } from '../quantum';
import { makeTaskCommands, pauseIsFree } from './commands';
import { stageRate, usefulUnits } from './compute';
import { updateOffers } from './offers';
import { TASKS_SYSTEM_ID, doneWork, ensureTasksState, isRecovery, readTaskState } from './state';
import type { ActiveTask, StageSnapshot, TasksState } from './state';
import { TASK_TUNING } from './tuning';
import type { TaskTuning } from './tuning';

export { TASK_TUNING } from './tuning';
export type { TaskTuning } from './tuning';
export { estimateFinish, stageRate, usefulUnits } from './compute';
export { TASKS_SYSTEM_ID, readTaskState, taskProgress, totalWork, doneWork } from './state';
export type { ActiveTask, Offer, StageSnapshot, TasksState } from './state';

export interface TaskSystemOptions {
  /** Overrides for `TASK_TUNING` (tests, difficulty). */
  tuning?: Partial<TaskTuning>;
  /** The regular draw can exclude projects supplied by another system. */
  canDraw?: (state: GameState, def: TaskDef) => boolean;
  canAccept?: (state: GameState, def: TaskDef) => boolean;
  deadlineFactor?: (state: GameState) => number;
  onCompleted?: (state: GameState, ctx: SimContext, def: TaskDef) => void;
  adjustComputeShare?: (state: GameState, def: TaskDef, stage: StageSnapshot, share: number) => number;
  advanceTask?: (
    state: GameState, ctx: SimContext, def: TaskDef, rate: number, share: number, dt: number,
  ) => QuantumThroughput & { lostCircuit: boolean };
}

const EPS = 1e-9;

/**
 * The tasks system: offer board, active slots, compute allocation, progress, pay.
 * Commands: `task/accept`, `task/hold`, `task/resume`, `task/abandon`, `task/decline`, `task/setWeight`.
 * Events: `task/offered`, `task/accepted`, `task/held`, `task/resumed`, `task/declined`, `task/abandoned`,
 * `task/stage-completed` (every stage except the last), `task/completed`
 * ({ taskId, kind, pay, payFactor, late, lateSec, researchData, reputation, evidence }), `task/shutdown-penalty`.
 * Reads hardware metrics, writes `inputs.load` and `inputs.memoryDemand`, appends to `state.systems.evidence.owned`.
 */
export function createTaskSystem(taskDefs: readonly TaskDef[], options: TaskSystemOptions = {}):
SimSystem & { refreshOffers(state: GameState, ctx: SimContext): void } {
  const tuning: TaskTuning = { ...TASK_TUNING, ...options.tuning };
  const byId = new Map<string, TaskDef>();
  for (const def of taskDefs) {
    if (byId.has(def.id)) throw new Error(`duplicate task id: ${def.id}`);
    byId.set(def.id, def);
  }

  return {
    id: TASKS_SYSTEM_ID,
    validateSave(state) {
      validateTasks(state, byId, tuning.maxWeight);
      const tasks = readTaskState(state);
      if (tasks?.productionFactor !== undefined) finite(tasks.productionFactor, 'tasks.productionFactor', 0, 1);
      for (const task of [...(tasks?.offers ?? []), ...(tasks?.active ?? [])]) {
        if ('limitingFactor' in task) {
          requireSave(task.limitingFactor === null || ['classical', 'quantum', 'control'].some(
            (limit) => limit === task.limitingFactor), 'task.limitingFactor');
        }
        if (task.payFactor !== undefined) finite(task.payFactor, 'task.payFactor', 0, 1);
        if (task.stages === undefined) continue;
        const stages = list(task.stages, 'task.stages');
        requireSave(stages.length > 0, 'task.stages');
        for (const value of stages) {
          const stage = record(value, 'task stage');
          requireSave(typeof stage.id === 'string', 'task stage.id');
          requireSave(finite(stage.work, 'task stage.work', 0) > 0, 'task stage.work');
          finite(stage.minCompute, 'task stage.minCompute', 0);
          finite(stage.memory, 'task stage.memory', 0);
          if (stage.manualRate !== undefined) finite(stage.manualRate, 'task stage.manualRate', 0);
        }
      }
    },
    commands: makeTaskCommands(byId, tuning, options.deadlineFactor, options.canAccept),
    refreshOffers(state, ctx) {
      updateOffers(state, ensureTasksState(state, tuning), taskDefs, byId, ctx, tuning, 0,
        playerEraId(state), options.canDraw, true, options.canAccept);
    },
    step(state, ctx, dt) {
      const ts = ensureTasksState(state, tuning);
      // Active tasks whose content disappeared (old save): drop them silently.
      ts.active = ts.active.filter((a) => byId.has(a.taskId));

      applyShutdown(state, ctx, ts, byId, tuning);
      const units = usefulUnits(state, tuning);
      const running = ts.active.filter((a) => !a.held);
      let weightSum = 0;
      for (const a of running) weightSum += a.weight;

      for (const a of ts.active) {
        if (a.held && a.deadlineAt !== null && pauseIsFree(byId.get(a.taskId)!, tuning)) a.deadlineAt += dt;
      }
      for (const a of running) {
        const weightShare = weightSum > 0 ? a.weight / weightSum : 0;
        const share = units * weightShare;
        const def = byId.get(a.taskId)!;
        // Older saves can have another copy of a recovery job already paid out.
        if (isRecovery(def) && ts.completed.includes(def.id)) {
          ts.active.splice(ts.active.indexOf(a), 1);
          continue;
        }
        const adjustedShare = options.adjustComputeShare?.(state, def, a.stages[a.stageIndex]!, share) ?? share;
        const rate = a.weight > 0
          ? stageRate(adjustedShare, a.stages[a.stageIndex]!, tuning) * (ts.productionFactor ?? 1) : 0;
        const throughput = options.advanceTask?.(state, ctx, def, rate, weightShare, dt);
        if (throughput?.limitingFactor != null) a.limitingFactor = throughput.limitingFactor;
        else delete a.limitingFactor;
        if (throughput?.lostCircuit) a.stageProgress = 0;
        if (advance(state, ctx, ts, a, def, (throughput?.rate ?? rate) * dt, tuning)) {
          options.onCompleted?.(state, ctx, def);
        }
      }

      updateOffers(state, ts, taskDefs, byId, ctx, tuning, dt, playerEraId(state), options.canDraw, false, options.canAccept);
      writeHardwareInputs(state, ts, tuning);
    },
  };
}

function advance(
  state: GameState,
  ctx: SimContext,
  ts: TasksState,
  a: ActiveTask,
  def: TaskDef,
  budget: number,
  tuning: TaskTuning,
): boolean {
  const total = a.stages.reduce((s, st) => s + st.work, 0);
  let finished = false;
  while (budget > 0) {
    const stage = a.stages[a.stageIndex]!;
    const room = stage.work - a.stageProgress;
    if (budget < room - EPS) {
      a.stageProgress += budget;
      break;
    }
    budget -= room;
    a.stageProgress = stage.work;
    if (a.stageIndex === a.stages.length - 1) {
      finished = true;
      break;
    }
    ctx.emit('task/stage-completed', { taskId: a.taskId, stageId: stage.id, stage: a.stageIndex });
    a.stageIndex += 1;
    a.stageProgress = 0;
  }

  if (def.kind === 'service' && total > 0) {
    const earned = (def.pay * (a.payFactor ?? 1) * doneWork(a)) / total;
    const pay = Math.max(0, earned - a.paid);
    state.resources.cash += pay;
    a.paid += pay;
  }
  if (finished) complete(state, ctx, ts, a, def, tuning);
  return finished;
}

function complete(state: GameState, ctx: SimContext, ts: TasksState, a: ActiveTask, def: TaskDef, tuning: TaskTuning): void {
  ts.active.splice(ts.active.indexOf(a), 1);

  let lateSec = 0;
  let payFactor = 1;
  if (a.deadlineAt !== null && def.deadlineSec !== null) {
    lateSec = Math.max(0, state.simSeconds - a.deadlineAt);
    if (lateSec > EPS) {
      const lateSpan = Math.max(EPS, def.deadlineSec * tuning.lateFullFraction);
      payFactor = Math.max(tuning.lateFloor, 1 - (1 - tuning.lateFloor) * Math.min(1, lateSec / lateSpan));
    } else {
      lateSec = 0;
    }
  }
  const late = lateSec > 0;
  // Services were paid per operation along the way; projects and experiments pay now.
  payFactor *= a.payFactor ?? 1;
  const pay = def.kind === 'service' ? a.paid : def.pay * payFactor;
  if (def.kind !== 'service') state.resources.cash += pay;
  state.resources.researchData += def.researchData;
  state.resources.reputation += def.reputation;
  const evidence = grantEvidence(state, def.grantsEvidence ?? []);
  if (def.kind !== 'service' && !ts.completed.includes(def.id)) ts.completed.push(def.id);
  ctx.emit('task/completed', {
    taskId: def.id,
    kind: def.kind,
    pay,
    payFactor,
    late,
    lateSec,
    researchData: def.researchData,
    reputation: def.reputation,
    evidence,
  });
}

/** Appends to `state.systems.evidence.owned` (created when missing). Returns the ids that were new. */
function grantEvidence(state: GameState, ids: readonly string[]): string[] {
  const existing = state.systems.evidence as { owned?: unknown } | undefined;
  const bag: { owned: string[] } = existing && Array.isArray(existing.owned) ? (existing as { owned: string[] }) : { owned: [] };
  state.systems.evidence = bag;
  const added: string[] = [];
  for (const id of ids) {
    if (!bag.owned.includes(id)) {
      bag.owned.push(id);
      added.push(id);
    }
  }
  return added;
}

/** Charges one thermal shutdown (read from the event log) to the running projects. */
function applyShutdown(
  state: GameState,
  ctx: SimContext,
  ts: TasksState,
  byId: ReadonlyMap<string, TaskDef>,
  tuning: TaskTuning,
): void {
  let newest = ts.lastShutdownTick;
  for (let i = state.eventLog.length - 1; i >= 0; i--) {
    const ev = state.eventLog[i]!;
    if (ev.tick <= ts.lastShutdownTick) break;
    if (ev.kind === 'hw/shutdown' && ev.tick > newest) newest = ev.tick;
  }
  if (newest === ts.lastShutdownTick) return;
  ts.lastShutdownTick = newest;

  const hit = ts.active.filter((a) => !a.held && byId.get(a.taskId)?.kind === 'project');
  if (hit.length === 0) return;
  for (const a of hit) {
    const loss = Math.min(a.stageProgress, tuning.shutdownProgressLoss * doneWork(a));
    a.stageProgress -= loss;
  }
  state.resources.cash -= tuning.shutdownCost;
  ctx.recordCashFlow?.({ spent: tuning.shutdownCost });
  ctx.emit('task/shutdown-penalty', { taskIds: hit.map((a) => a.taskId), cost: tuning.shutdownCost });
}

/** Tells the hardware how busy it is and how much memory the running tasks hold. */
function writeHardwareInputs(state: GameState, ts: TasksState, tuning: TaskTuning): void {
  if (!state.systems[HARDWARE_SYSTEM_ID]) return;
  let memory = 0;
  let any = false;
  for (const a of ts.active) {
    if (a.held) continue;
    any = true;
    memory += a.stages[a.stageIndex]!.memory;
  }
  setHardwareInputs(state, { load: any ? tuning.busyLoad : 0, memoryDemand: memory });
}
