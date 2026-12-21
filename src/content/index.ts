import { CHAPTERS, ERAS } from './campaign';
import { CH0_EVENTS } from './ch0/events';
import { CH0_MODULES } from './ch0/modules';
import { CH0_RESEARCH } from './ch0/research';
import { CH0_TASKS } from './ch0/tasks';
import type { Content } from './schema';
import { requiredKeys, validateContent } from './validate';
import { CH0_BENCHMARKS } from '../sim/systems/benchmark';

export * from './schema';
export { CHAPTERS, ERAS, daysPerSecondFor } from './campaign';
export { requiredKeys, validateContent } from './validate';

/** All game content. Later chapters append their data here. */
export const CONTENT: Content = {
  chapters: CHAPTERS,
  eras: ERAS,
  modules: [...CH0_MODULES],
  tasks: [...CH0_TASKS],
  research: [...CH0_RESEARCH],
  benchmarks: CH0_BENCHMARKS,
  events: [...CH0_EVENTS],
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
