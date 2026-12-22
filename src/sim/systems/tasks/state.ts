import type { TaskDef, TaskId } from '../../../content/schema';
import type { GameState } from '../../state';
import type { QuantumLimit } from '../quantum';
import type { TaskTuning } from './tuning';

export const TASKS_SYSTEM_ID = 'tasks';
export const isRecovery = (def: TaskDef): boolean => def.kind === 'project' && def.tags.includes('recovery');

/** Per-stage numbers frozen at accept time, so the state alone is enough to estimate and display progress. */
export interface StageSnapshot {
  id: string;
  work: number;
  minCompute: number;
  memory: number;
  /** Work per second possible by hand, even when the machine is offline. */
  manualRate?: number;
}

export interface Offer {
  taskId: TaskId;
  /** `simSeconds` when it appeared. */
  offeredAt: number;
  stages?: StageSnapshot[];
  payFactor?: number;
}

export interface ActiveTask {
  marketFactor?: number;
  taskId: TaskId;
  held: boolean;
  /** Relative share of the useful compute among the running tasks. */
  weight: number;
  stages: StageSnapshot[];
  stageIndex: number;
  /** Work done in the current stage. */
  stageProgress: number;
  limitingFactor?: QuantumLimit | null;
  acceptedAt: number;
  /** Absolute `simSeconds` of the deadline, or null. Moves later while a volunteer task or a service is held. */
  deadlineAt: number | null;
  /** Cash a service has paid so far. */
  paid: number;
  /** The quoted pay multiplier at acceptance; full pay when absent. */
  payFactor?: number;
}

/** Lives in `state.systems.tasks`. Plain JSON. */
export interface TasksState {
  slots: number;
  offers: Offer[];
  /** Seconds until the next refill, counted only while the board has room. */
  offerTimer: number;
  /** False until the first step has drawn the initial offers. */
  started: boolean;
  active: ActiveTask[];
  /** Finished non-service tasks; they are never offered again. */
  completed: TaskId[];
  /** Military tasks the player refused: never offered again. */
  refused: TaskId[];
  /** Task id -> `simSeconds` until which it stays off the board. */
  cooldowns: Record<TaskId, number>;
  /** Tick of the last `hw/shutdown` already charged. */
  lastShutdownTick: number;
  /** Economy can reduce throughput without changing hardware metrics. */
  productionFactor?: number;
}

export function createTasksState(tuning: TaskTuning): TasksState {
  return {
    slots: tuning.baseSlots,
    offers: [],
    offerTimer: 0,
    started: false,
    active: [],
    completed: [],
    refused: [],
    cooldowns: {},
    lastShutdownTick: -1,
  };
}

export function ensureTasksState(state: GameState, tuning: TaskTuning): TasksState {
  const existing = state.systems[TASKS_SYSTEM_ID] as TasksState | undefined;
  if (existing) return existing;
  const created = createTasksState(tuning);
  state.systems[TASKS_SYSTEM_ID] = created;
  return created;
}

/** Read-only view for the UI and other systems; undefined before the first tick. */
export function readTaskState(state: GameState): Readonly<TasksState> | undefined {
  return state.systems[TASKS_SYSTEM_ID] as TasksState | undefined;
}

export function snapshotStages(def: TaskDef): StageSnapshot[] {
  if (def.stages && def.stages.length > 0) {
    return def.stages.map((s) => ({
      id: s.id,
      work: s.work,
      minCompute: s.minCompute ?? def.minCompute,
      memory: s.memory ?? def.memory,
    }));
  }
  return [{ id: 'main', work: def.work, minCompute: def.minCompute, memory: def.memory }];
}

export function totalWork(a: Pick<ActiveTask, 'stages'>): number {
  let sum = 0;
  for (const s of a.stages) sum += s.work;
  return sum;
}

/** Work done over all stages. */
export function doneWork(a: Pick<ActiveTask, 'stages' | 'stageIndex' | 'stageProgress'>): number {
  let sum = a.stageProgress;
  for (let i = 0; i < a.stageIndex; i++) sum += a.stages[i]!.work;
  return sum;
}

/** 0..1 */
export function taskProgress(state: GameState, taskId: TaskId): number {
  const a = readTaskState(state)?.active.find((t) => t.taskId === taskId);
  if (!a) return 0;
  const total = totalWork(a);
  return total > 0 ? Math.min(1, doneWork(a) / total) : 1;
}
