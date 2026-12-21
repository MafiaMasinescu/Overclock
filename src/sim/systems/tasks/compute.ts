import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import { HARDWARE_SYSTEM_ID } from '../hardware/system';
import type { HardwareState } from '../hardware/types';
import { readTaskState, snapshotStages } from './state';
import type { ActiveTask, StageSnapshot } from './state';
import { TASK_TUNING } from './tuning';
import type { TaskTuning } from './tuning';

/** Useful compute in units (FLOPS / flopsPerUnit); 0 when there is no hardware or it is offline. */
export function usefulUnits(state: GameState, tuning: TaskTuning = TASK_TUNING): number {
  const hw = state.systems[HARDWARE_SYSTEM_ID] as HardwareState | undefined;
  if (!hw) return 0;
  return hw.metrics.usefulFlops / tuning.flopsPerUnit;
}

/** Work per second for a compute `share` (units) on `stage`; slower below the stage minimum. */
export function stageRate(share: number, stage: StageSnapshot, tuning: TaskTuning = TASK_TUNING): number {
  return Math.max(stage.manualRate ?? 0, share * (share < stage.minCompute ? tuning.belowMinFactor : 1) * tuning.workPerUnitSec);
}

/**
 * Seconds until `taskId` finishes if the current compute and weights stay as they are.
 * Active tasks use their saved stages. A held task or an offer (pass its `def`) counts as if it were running now,
 * taking its weight next to the running tasks. Infinity when it cannot make progress or is unknown.
 */
export function estimateFinish(
  state: GameState,
  taskId: string,
  def?: TaskDef,
  tuning: TaskTuning = TASK_TUNING,
): number {
  const ts = readTaskState(state);
  const active = ts?.active.find((t) => t.taskId === taskId);
  let self: Pick<ActiveTask, 'stages' | 'stageIndex' | 'stageProgress' | 'weight'>;
  if (active) self = active;
  else if (def && def.id === taskId) {
    const offer = ts?.offers.find((o) => o.taskId === taskId);
    self = { stages: offer?.stages ?? snapshotStages(def), stageIndex: 0, stageProgress: 0, weight: 1 };
  }
  else return Infinity;
  if (self.weight === 0) return Infinity;

  let weightSum = 0;
  for (const a of ts?.active ?? []) if (!a.held && a.taskId !== taskId) weightSum += a.weight;
  weightSum += self.weight;
  const share = weightSum > 0 ? (usefulUnits(state, tuning) * self.weight) / weightSum : 0;

  let seconds = 0;
  for (let i = self.stageIndex; i < self.stages.length; i++) {
    const stage = self.stages[i]!;
    const remaining = stage.work - (i === self.stageIndex ? self.stageProgress : 0);
    if (remaining <= 0) continue;
    const rate = stageRate(share, stage, tuning) * (ts?.productionFactor ?? 1);
    if (!(rate > 0)) return Infinity;
    seconds += remaining / rate;
  }
  return seconds;
}

