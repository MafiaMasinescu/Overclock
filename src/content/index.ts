import { CHAPTERS, ERAS } from './campaign';
import { CH0_EVENTS } from './ch0/events';
import { CH0_GOALS } from './ch0/goals';
import { CH0_MODULES } from './ch0/modules';
import { CH0_RESEARCH } from './ch0/research';
import { CH0_TASKS } from './ch0/tasks';
import { CH1_EVENTS } from './ch1/events';
import { CH1_GOALS } from './ch1/goals';
import { CH1_MODULES } from './ch1/modules';
import { CH1_RESEARCH } from './ch1/research';
import { CH1_TASKS } from './ch1/tasks';
import type { Content } from './schema';
import { requiredKeys, validateContent } from './validate';
import { CH0_BENCHMARKS } from '../sim/systems/benchmark';

export * from './schema';
export { CHAPTERS, ERAS, daysPerSecondFor } from './campaign';
export { CH1_ENCYCLOPEDIA } from './ch1/encyclopedia';
export { requiredKeys, validateContent } from './validate';

/** All game content. Later chapters append their data here. */
export const CONTENT: Content = {
  chapters: CHAPTERS,
  eras: ERAS,
  modules: [...CH0_MODULES, ...CH1_MODULES],
  tasks: [...CH0_TASKS, ...CH1_TASKS],
  research: [...CH0_RESEARCH, ...CH1_RESEARCH],
  benchmarks: CH0_BENCHMARKS,
  events: [...CH0_EVENTS, ...CH1_EVENTS],
  goals: [...CH0_GOALS, ...CH1_GOALS],
};

/** Validates `content` and returns it; throws one error listing every problem. */
export function loadContent(content: Content = CONTENT): Content {
  const errors = validateContent(content);
  if (errors.length > 0) {
    throw new Error(`Invalid content (${errors.length} problems):\n- ${errors.join('\n- ')}`);
  }
  return content;
}

export const REQUIRED_KEYS: readonly string[] = requiredKeys(CONTENT);
