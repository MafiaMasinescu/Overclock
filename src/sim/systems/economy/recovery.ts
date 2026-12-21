import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { SimContext } from '../../systems';
import { playerEraId } from '../campaign';
import { readTaskState, TASK_TUNING, usefulUnits } from '../tasks';
import { isValidInEra } from '../tasks/offers';
import { isRecovery } from '../tasks/state';
import type { TasksState } from '../tasks';

export { isRecovery };

export function updateBoard(
  state: GameState,
  ctx: SimContext,
  defs: ReadonlyMap<string, TaskDef>,
  eraIndex: ReadonlyMap<string, number>,
  recovery: readonly TaskDef[],
  relief: boolean,
  restricted: boolean,
  payFactor: number,
): void {
  const tasks = readTaskState(state) as TasksState | undefined;
  if (!tasks) return;
  const era = playerEraId(state);
  const eligible = (def: TaskDef) => relief && isValidInEra(def, era, eraIndex) &&
    !tasks.completed.includes(def.id) && !tasks.refused.includes(def.id) &&
    (tasks.cooldowns[def.id] ?? 0) <= state.simSeconds && !tasks.active.some(({ taskId }) => taskId === def.id);
  tasks.offers = tasks.offers.filter(({ taskId }) => {
    const def = defs.get(taskId);
    return def && (isRecovery(def) ? eligible(def) : !restricted);
  });
  for (const offer of tasks.offers) {
    if (offer.stages) continue;
    if (payFactor === 1) delete offer.payFactor;
    else offer.payFactor = payFactor;
  }
  if (!relief) return;

  for (const def of recovery) {
    if (!eligible(def) || tasks.offers.some(({ taskId }) => taskId === def.id)) continue;
    if (tasks.offers.length >= TASK_TUNING.maxOffers) {
      const replace = tasks.offers.findIndex(({ taskId }) => !isRecovery(defs.get(taskId)!));
      if (replace < 0) break;
      tasks.offers.splice(replace, 1);
    }

    // Staff can finish the job by hand inside the deadline even at half production.
    const manualRate = def.work / ((def.deadlineSec ?? 120) * 0.4);
    const minCompute = usefulUnits(state);
    tasks.offers.push({
      taskId: def.id,
      offeredAt: state.simSeconds,
      stages: [{ id: 'main', work: def.work, minCompute, memory: def.memory, manualRate }],
    });
    ctx.emit('task/offered', { taskId: def.id, minCompute });
  }
}
