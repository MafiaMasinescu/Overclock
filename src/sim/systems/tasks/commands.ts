import type { TaskDef } from '../../../content/schema';
import type { CommandHandler, CommandResult } from '../../commands';
import type { GameState } from '../../state';
import { playerEraId } from '../campaign/state';
import { ensureTasksState, isRecovery, snapshotStages } from './state';
import { eraIndexMap, isValidInEra } from './offers';
import type { ActiveTask, TasksState } from './state';
import type { TaskTuning } from './tuning';

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

export function isVolunteer(def: TaskDef, tuning: TaskTuning): boolean {
  return def.tags.includes(tuning.volunteerTag);
}

/** Held tasks of these kinds keep their deadline still (no penalty for pausing). */
export function pauseIsFree(def: TaskDef, tuning: TaskTuning): boolean {
  return def.kind === 'service' || isVolunteer(def, tuning);
}

export function runningCount(ts: TasksState): number {
  return ts.active.filter((a) => !a.held).length;
}

export function makeTaskCommands(
  byId: ReadonlyMap<string, TaskDef>,
  tuning: TaskTuning,
  deadlineFactor: (state: GameState) => number = () => 1,
  canAccept?: (state: GameState, def: TaskDef) => boolean,
  marketFactor?: (state: GameState, def: TaskDef) => number | undefined,
): Record<string, CommandHandler> {
  const tasksOf = (state: GameState): TasksState => ensureTasksState(state, tuning);
  const idOf = (cmd: { taskId?: unknown }): string | undefined => (typeof cmd.taskId === 'string' ? cmd.taskId : undefined);

  const accept: CommandHandler = (state, cmd, ctx) => {
    const id = idOf(cmd);
    const def = id === undefined ? undefined : byId.get(id);
    if (!def) return fail(`unknown task: ${String(cmd.taskId)}`);
    if (!isValidInEra(def, playerEraId(state), eraIndexMap(ctx))) return fail('task is unavailable in this era');
    if (canAccept && !canAccept(state, def)) return fail('task is unavailable');
    const ts = tasksOf(state);
    if (isRecovery(def) && (ts.refused.includes(def.id) || ts.completed.includes(def.id) ||
      (ts.cooldowns[def.id] ?? 0) > state.simSeconds || ts.active.some((task) => task.taskId === def.id))) {
      return fail('recovery project is unavailable');
    }
    const offer = ts.offers.find((o) => o.taskId === def.id);
    if (!offer) return fail('task is not on the board');
    if (runningCount(ts) >= ts.slots) return fail('no free slot');
    ts.offers.splice(ts.offers.indexOf(offer), 1);
    const market = marketFactor?.(state, def);
    const payFactor = market === undefined ? offer.payFactor : (offer.payFactor ?? 1) * market;
    const a: ActiveTask = {
      taskId: def.id,
      held: false,
      weight: 1,
      stages: offer.stages ?? snapshotStages(def),
      stageIndex: 0,
      stageProgress: 0,
      acceptedAt: state.simSeconds,
      deadlineAt: def.deadlineSec === null ? null : state.simSeconds + def.deadlineSec * deadlineFactor(state),
      paid: 0,
      ...(payFactor === undefined ? {} : { payFactor }),
      ...(market === undefined ? {} : { marketFactor: market }),
    };
    ts.active.push(a);
    ctx.emit('task/accepted', { taskId: def.id, deadlineAt: a.deadlineAt });
    return OK;
  };

  const hold: CommandHandler = (state, cmd, ctx) => {
    const ts = tasksOf(state);
    const a = ts.active.find((t) => t.taskId === idOf(cmd));
    if (!a) return fail(`task is not active: ${String(cmd.taskId)}`);
    if (a.held) return fail('task is already on hold');
    if (ts.active.filter((t) => t.held).length >= tuning.maxHeld) return fail('too many tasks on hold');
    a.held = true;
    ctx.emit('task/held', { taskId: a.taskId });
    return OK;
  };

  const resume: CommandHandler = (state, cmd, ctx) => {
    const ts = tasksOf(state);
    const a = ts.active.find((t) => t.taskId === idOf(cmd));
    if (!a) return fail(`task is not active: ${String(cmd.taskId)}`);
    if (!a.held) return fail('task is not on hold');
    if (runningCount(ts) >= ts.slots) return fail('no free slot');
    a.held = false;
    ctx.emit('task/resumed', { taskId: a.taskId });
    return OK;
  };

  const abandon: CommandHandler = (state, cmd, ctx) => {
    const ts = tasksOf(state);
    const a = ts.active.find((t) => t.taskId === idOf(cmd));
    const def = a ? byId.get(a.taskId) : undefined;
    if (!a || !def) return fail(`task is not active: ${String(cmd.taskId)}`);
    let repPenalty = 0;
    let cashFee = 0;
    if (!isVolunteer(def, tuning) && def.kind !== 'service') {
      repPenalty = Math.max(tuning.abandonRepMin, Math.round(def.reputation * tuning.abandonRepFraction));
      if (def.kind === 'project') cashFee = Math.round(def.pay * tuning.abandonCashFraction);
    }
    state.resources.reputation = Math.max(0, state.resources.reputation - repPenalty);
    state.resources.cash -= cashFee;
    ctx.recordCashFlow?.({ spent: cashFee });
    ts.active.splice(ts.active.indexOf(a), 1);
    ts.cooldowns[def.id] = state.simSeconds + tuning.cooldownSec;
    ctx.emit('task/abandoned', { taskId: def.id, repPenalty, cashFee });
    return OK;
  };

  const decline: CommandHandler = (state, cmd, ctx) => {
    const ts = tasksOf(state);
    const id = idOf(cmd);
    const offer = ts.offers.find((o) => o.taskId === id);
    const def = id === undefined ? undefined : byId.get(id);
    if (!offer || !def) return fail('task is not on the board');
    ts.offers.splice(ts.offers.indexOf(offer), 1);
    if (def.military) {
      if (!ts.refused.includes(def.id)) ts.refused.push(def.id);
    } else {
      ts.cooldowns[def.id] = state.simSeconds + tuning.cooldownSec;
    }
    ctx.emit('task/declined', { taskId: def.id, military: def.military });
    return OK;
  };

  const setWeight: CommandHandler = (state, cmd) => {
    const ts = tasksOf(state);
    const a = ts.active.find((t) => t.taskId === idOf(cmd));
    if (!a) return fail(`task is not active: ${String(cmd.taskId)}`);
    const w: unknown = cmd.weight;
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0 || w > tuning.maxWeight) return fail('invalid weight');
    a.weight = w;
    return OK;
  };

  return {
    'task/accept': accept,
    'task/hold': hold,
    'task/resume': resume,
    'task/abandon': abandon,
    'task/decline': decline,
    'task/setWeight': setWeight,
  };
}
