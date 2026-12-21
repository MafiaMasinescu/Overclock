import type { TaskDef } from '../../../content/schema';
import { nextFloat } from '../../rng';
import type { GameState } from '../../state';
import type { SimContext } from '../../systems';
import type { TasksState } from './state';
import type { TaskTuning } from './tuning';

/** Index of every era id in campaign order; a task is valid while the current era is inside its range. */
export function eraIndexMap(ctx: SimContext): Map<string, number> {
  return new Map(ctx.content.eras.map((e, i) => [e.id, i]));
}

export function isValidInEra(def: TaskDef, eraId: string, index: Map<string, number>): boolean {
  const cur = index.get(eraId);
  const from = index.get(def.eraRange.from);
  const to = index.get(def.eraRange.to);
  if (cur === undefined || from === undefined || to === undefined) return false;
  return cur >= from && cur <= to;
}

function candidates(state: GameState, ts: TasksState, defs: readonly TaskDef[], ctx: SimContext): TaskDef[] {
  const index = eraIndexMap(ctx);
  const onBoard = new Set(ts.offers.map((o) => o.taskId));
  const busy = new Set(ts.active.map((a) => a.taskId));
  return defs.filter(
    (d) =>
      isValidInEra(d, state.calendar.eraId, index) &&
      !onBoard.has(d.id) &&
      !busy.has(d.id) &&
      !ts.refused.includes(d.id) &&
      (d.kind === 'service' || !ts.completed.includes(d.id)) &&
      (ts.cooldowns[d.id] ?? 0) <= state.simSeconds,
  );
}

/** Draws one offer with the sim RNG. Returns false when nothing is eligible. */
export function drawOffer(
  state: GameState,
  ts: TasksState,
  defs: readonly TaskDef[],
  ctx: SimContext,
  tuning: TaskTuning,
  canDraw: (state: GameState, def: TaskDef) => boolean = () => true,
): boolean {
  const pool = candidates(state, ts, defs, ctx).filter((def) => canDraw(state, def));
  if (pool.length === 0) return false;
  let total = 0;
  for (const d of pool) total += Math.max(0, tuning.offerWeights[d.kind]);
  let pick: TaskDef | undefined;
  if (total > 0) {
    let roll = nextFloat(state) * total;
    for (const d of pool) {
      roll -= Math.max(0, tuning.offerWeights[d.kind]);
      if (roll < 0) {
        pick = d;
        break;
      }
    }
  }
  pick ??= pool[pool.length - 1]!;
  ts.offers.push({ taskId: pick.id, offeredAt: state.simSeconds });
  ctx.emit('task/offered', { taskId: pick.id });
  return true;
}

/** Drops offers that stopped being valid (era moved on) and refills the board over time. */
export function updateOffers(
  state: GameState,
  ts: TasksState,
  defs: readonly TaskDef[],
  byId: ReadonlyMap<string, TaskDef>,
  ctx: SimContext,
  tuning: TaskTuning,
  dt: number,
  canDraw?: (state: GameState, def: TaskDef) => boolean,
): void {
  const index = eraIndexMap(ctx);
  ts.offers = ts.offers.filter((o) => {
    const def = byId.get(o.taskId);
    return def !== undefined && isValidInEra(def, state.calendar.eraId, index);
  });

  if (!ts.started) {
    ts.started = true;
    for (let i = 0; i < tuning.initialOffers && ts.offers.length < tuning.maxOffers; i++) {
      if (!drawOffer(state, ts, defs, ctx, tuning, canDraw)) break;
    }
    ts.offerTimer = tuning.offerIntervalSec;
    return;
  }
  if (ts.offers.length >= tuning.maxOffers) {
    ts.offerTimer = tuning.offerIntervalSec;
    return;
  }
  ts.offerTimer -= dt;
  if (ts.offerTimer <= 1e-9) {
    ts.offerTimer = tuning.offerIntervalSec;
    drawOffer(state, ts, defs, ctx, tuning, canDraw);
  }
}
