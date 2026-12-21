import type { GameState } from '../../state';
import { TICK_SECONDS } from '../../clock';
import type { SimContext } from '../../systems';
import { footprint, HARDWARE_SYSTEM_ID, type HardwareState } from '../hardware';
import { readTaskState } from '../tasks';
import type { Comparison, Condition, Metric, Zone } from './rules';

function hottestCell(hw: HardwareState, { x, y, w, h }: Zone): number | undefined {
  if (x + w > hw.w || y + h > hw.h) return undefined;
  let max = hw.temps[y * hw.w + x]!;
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) max = Math.max(max, hw.temps[row * hw.w + col]!);
  }
  return max;
}

export function readMetric(state: GameState, content: SimContext['content'], metric: Metric): number | undefined {
  switch (metric.kind) {
    case 'cash': return state.resources.cash;
    case 'queueLength': return readTaskState(state)?.offers.length ?? 0;
    case 'taskDeadlineRemaining': {
      const task = readTaskState(state)?.active.find((task) => task.taskId === metric.taskId);
      return task?.deadlineAt == null ? undefined : task.deadlineAt - state.simSeconds;
    }
  }
  const hw = state.systems[HARDWARE_SYSTEM_ID] as HardwareState | undefined;
  if (!hw) return undefined;
  const { metrics } = hw;
  switch (metric.kind) {
    case 'moduleTemperature': {
      const module = hw.modules.find(({ uid }) => uid === metric.uid);
      const def = content.modules.find(({ id }) => id === module?.defId);
      if (!module || !def) return undefined;
      return hottestCell(hw, { x: module.x, y: module.y, ...footprint(def, module.rot) });
    }
    case 'zoneTemperature': return metric.zone ? hottestCell(hw, metric.zone) : metrics.maxTempC;
    case 'usefulFlops': return metrics.usefulFlops;
    case 'memoryPressure': return (1 - metrics.factors.memory) * 100;
    case 'powerHeadroom': {
      const { powerSupplyW, powerDemandW } = metrics;
      return powerSupplyW > 0 ? 100 * (powerSupplyW - powerDemandW) / powerSupplyW : undefined;
    }
    case 'stability': return 100 * metrics.factors.stability;
  }
}

function compare(actual: number, op: Comparison, value: number): boolean {
  switch (op) {
    case '<': return actual < value;
    case '<=': return actual <= value;
    case '==': return actual === value;
    case '!=': return actual !== value;
    case '>=': return actual >= value;
    case '>': return actual > value;
  }
}

/** Undefined means a target is missing. In particular NOT cannot turn a missing metric into a match. */
export function evaluateCondition(
  condition: Condition,
  read: (metric: Metric) => number | undefined,
  tick: number,
  since: Record<string, number>,
  path = '0',
): boolean | undefined {
  switch (condition.kind) {
    case 'compare': {
      const actual = read(condition.metric);
      return actual === undefined || !Number.isFinite(actual) ? undefined : compare(actual, condition.op, condition.value);
    }
    case 'and':
    case 'or': {
      // Check every child so its timer still observes samples when a sibling decides the result.
      const results = condition.conditions.map((child, i) => evaluateCondition(child, read, tick, since, `${path}.${i}`));
      const decisive = condition.kind === 'or';
      if (results.includes(decisive)) return decisive;
      return results.includes(undefined) ? undefined : !decisive;
    }
    case 'not': {
      const result = evaluateCondition(condition.condition, read, tick, since, `${path}.0`);
      return result === undefined ? undefined : !result;
    }
    case 'for': {
      const result = evaluateCondition(condition.condition, read, tick, since, `${path}.0`);
      if (result !== true) {
        delete since[path];
        return result;
      }
      const started = since[path] ??= tick;
      return (tick - started) * TICK_SECONDS >= condition.seconds;
    }
  }
}
