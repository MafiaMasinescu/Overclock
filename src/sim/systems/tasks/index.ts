import { validDevBalances, type CommandResult } from '../../commands';
import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { knownIds } from '../../save-validation';
import { HARDWARE_SYSTEM_ID, setHardwareInputs } from '../hardware/system';
import { playerEraId } from '../campaign/state';
import type { QuantumThroughput } from '../quantum';
import { makeTaskCommands, pauseIsFree } from './commands';
import { stageRate, usefulUnits } from './compute';
import { updateOffers } from './offers';
import { TASKS_SYSTEM_ID, doneWork, ensureTasksState, isRecovery, readTaskState, totalWork } from './state';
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
  adjustComputeShare?: (state: GameState, def: TaskDef, stage: StageSnapshot, share: number, weightShare: number) => number;
  marketFactor?: (state: GameState, def: TaskDef) => number | undefined;
  deferWork?: (state: GameState, def: TaskDef, stage: StageSnapshot) => boolean;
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
SimSystem & {
  complete(state: GameState, id: string, ctx: SimContext): CommandResult;
  refreshOffers(state: GameState, ctx: SimContext): void;
  writeHardwareInputs(state: GameState): void;
} {
  const tuning: TaskTuning = { ...TASK_TUNING, ...options.tuning };
  const byId = new Map<string, TaskDef>();
  for (const def of taskDefs) {
    if (byId.has(def.id)) throw new Error(`duplicate task id: ${def.id}`);
    byId.set(def.id, def);
  }

  function complete(state: GameState, id: string, ctx: SimContext, instant = true): CommandResult {
    const ts = readTaskState(state);
    const a = ts?.active.find(({ taskId }) => taskId === id);
    const def = byId.get(id);
    if (!ts || !a || !def) return { ok: false, error: 'task is not active' };
    if (instant && isRecovery(def) && ts.completed.includes(id)) return { ok: false, error: 'recovery project already paid' };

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
    payFactor *= a.payFactor ?? 1;
    const service = def.kind === 'service';
    const cash = service ? Math.max(0, def.pay * (a.payFactor ?? 1) - a.paid) : def.pay * payFactor;
    const pay = service ? a.paid + cash : cash;
    const reputation = def.reputation * (a.marketFactor ?? 1);
    const resources = {
      cash: state.resources.cash + cash,
      researchData: state.resources.researchData + def.researchData,
      reputation: state.resources.reputation + reputation,
    };
    if (instant && !validDevBalances(resources)) return { ok: false, error: 'invalid task rewards' };

    for (let i = a.stageIndex; i < a.stages.length - 1; i++) {
      ctx.emit('task/stage-completed', { taskId: a.taskId, stageId: a.stages[i]!.id, stage: i });
    }
    ts.active.splice(ts.active.indexOf(a), 1);
    Object.assign(state.resources, resources);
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
      reputation,
      evidence,
    });
    options.onCompleted?.(state, ctx, def);
    if (instant) writeHardwareInputs(state, ts, tuning);
    return { ok: true };
  }

  return {
    id: TASKS_SYSTEM_ID,
    validateSave(state) {
      const ts = readTaskState(state);
      if (!ts) return;
      const ids = [...ts.offers, ...ts.active].map((task) => task.taskId);
      knownIds([...ids, ...ts.completed, ...ts.refused, ...Object.keys(ts.cooldowns)], byId, 'tasks');
    },
    commands: makeTaskCommands(byId, tuning, options.deadlineFactor, options.canAccept, options.marketFactor),
    complete,
    writeHardwareInputs(state) {
      const ts = readTaskState(state);
      if (ts) writeHardwareInputs(state, ts, tuning);
    },
    refreshOffers(state, ctx) {
      updateOffers(state, ensureTasksState(state, tuning), taskDefs, byId, ctx, tuning, 0,
        playerEraId(state), options.canDraw, true, options.canAccept);
    },
    step(state, ctx, dt) {
      const ts = ensureTasksState(state, tuning);
      applyShutdown(state, ctx, ts, byId, tuning);
      const units = usefulUnits(state, tuning);
      const running = ts.active.filter((a) => !a.held &&
        !options.deferWork?.(state, byId.get(a.taskId)!, a.stages[a.stageIndex]!));
      let weightSum = 0;
      for (const a of running) weightSum += a.weight;

      for (const a of ts.active) {
        if (a.held && a.deadlineAt !== null && pauseIsFree(byId.get(a.taskId)!, tuning)) a.deadlineAt += dt;
      }
      for (const a of running) {
        const weightShare = weightSum > 0 ? a.weight / weightSum : 0;
        const share = units * weightShare;
        const def = byId.get(a.taskId)!;
        const adjustedShare = options.adjustComputeShare?.(state, def, a.stages[a.stageIndex]!, share, weightShare) ?? share;
        const rate = a.weight > 0
          ? stageRate(adjustedShare, a.stages[a.stageIndex]!, tuning) * (ts.productionFactor ?? 1) : 0;
        const throughput = options.advanceTask?.(state, ctx, def, rate, weightShare, dt);
        if (throughput?.limitingFactor != null) a.limitingFactor = throughput.limitingFactor;
        else delete a.limitingFactor;
        if (throughput?.lostCircuit) a.stageProgress = 0;
        if (advance(state, ctx, a, def, (throughput?.rate ?? rate) * dt)) {
          complete(state, a.taskId, ctx, false);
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
  a: ActiveTask,
  def: TaskDef,
  budget: number,
): boolean {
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

  if (!finished && def.kind === 'service') {
    const earned = (def.pay * (a.payFactor ?? 1) * doneWork(a)) / totalWork(a);
    const pay = Math.max(0, earned - a.paid);
    state.resources.cash += pay;
    a.paid += pay;
  }
  return finished;
}

/** Appends to `state.systems.evidence.owned` (created when missing). Returns the ids that were new. */
export function grantEvidence(state: GameState, ids: readonly string[]): string[] {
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
