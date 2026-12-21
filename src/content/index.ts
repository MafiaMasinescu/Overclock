import { ACHIEVEMENTS } from './achievements';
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
import { CH2_EVENTS } from './ch2/events';
import { CH2_GOALS } from './ch2/goals';
import { CH2_MODULES } from './ch2/modules';
import { CH2_RESEARCH } from './ch2/research';
import { CH2_TASKS } from './ch2/tasks';
import { CH3_EVENTS } from './ch3/events';
import { CH3_GOALS } from './ch3/goals';
import { CH3_MODULES } from './ch3/modules';
import { CH3_RESEARCH } from './ch3/research';
import { CH3_TASKS } from './ch3/tasks';
import { CH4_EVENTS } from './ch4/events';
import { CH4_GOALS } from './ch4/goals';
import { CH4_MODULES } from './ch4/modules';
import { CH4_RESEARCH } from './ch4/research';
import { CH4_TASKS } from './ch4/tasks';
import { CH5_EVENTS } from './ch5/events';
import { CH5_GOALS } from './ch5/goals';
import { CH5_MODULES } from './ch5/modules';
import { CH5_RESEARCH } from './ch5/research';
import { CH5_TASKS } from './ch5/tasks';
import { CH6_EVENTS } from './ch6/events';
import { CH6_GOALS } from './ch6/goals';
import { CH6_MODULES } from './ch6/modules';
import { CH6_RESEARCH } from './ch6/research';
import { CH6_TASKS } from './ch6/tasks';
import { CH7_EVENTS } from './ch7/events';
import { CH7_GOALS } from './ch7/goals';
import { CH7_MODULES } from './ch7/modules';
import { CH7_RESEARCH } from './ch7/research';
import { CH7_TASKS } from './ch7/tasks';
import { EPILOG_CHALLENGES } from './epilog/challenges';
import { EPILOG_GOALS } from './epilog/goals';
import { EPILOG_META_UPGRADES } from './epilog/meta-upgrades';
import { EPILOG_TASKS } from './epilog/tasks';
import type { Content } from './schema';
import { requiredKeys, validateContent } from './validate';
import { CH0_BENCHMARKS } from '../sim/systems/benchmark';

export * from './schema';
export { ACHIEVEMENTS } from './achievements';
export { CHAPTERS, ERAS, daysPerSecondFor } from './campaign';
export { CH1_ENCYCLOPEDIA } from './ch1/encyclopedia';
export { CH2_ENCYCLOPEDIA } from './ch2/encyclopedia';
export { CH3_ENCYCLOPEDIA } from './ch3/encyclopedia';
export { CH4_ENCYCLOPEDIA } from './ch4/encyclopedia';
export { CH5_ENCYCLOPEDIA } from './ch5/encyclopedia';
export { CH6_ENCYCLOPEDIA } from './ch6/encyclopedia';
export { CH7_ENCYCLOPEDIA } from './ch7/encyclopedia';
export { EPILOG_ENCYCLOPEDIA } from './epilog/encyclopedia';
export { requiredKeys, validateContent } from './validate';

/** All game content. Later chapters append their data here. */
export const CONTENT: Content = {
  chapters: CHAPTERS,
  eras: ERAS,
  modules: [...CH0_MODULES, ...CH1_MODULES, ...CH2_MODULES, ...CH3_MODULES, ...CH4_MODULES, ...CH5_MODULES, ...CH6_MODULES, ...CH7_MODULES],
  tasks: [...CH0_TASKS, ...CH1_TASKS, ...CH2_TASKS, ...CH3_TASKS, ...CH4_TASKS, ...CH5_TASKS, ...CH6_TASKS, ...CH7_TASKS, ...EPILOG_TASKS],
  research: [...CH0_RESEARCH, ...CH1_RESEARCH, ...CH2_RESEARCH, ...CH3_RESEARCH, ...CH4_RESEARCH, ...CH5_RESEARCH, ...CH6_RESEARCH, ...CH7_RESEARCH],
  benchmarks: CH0_BENCHMARKS,
  events: [...CH0_EVENTS, ...CH1_EVENTS, ...CH2_EVENTS, ...CH3_EVENTS, ...CH4_EVENTS, ...CH5_EVENTS, ...CH6_EVENTS, ...CH7_EVENTS],
  goals: [...CH0_GOALS, ...CH1_GOALS, ...CH2_GOALS, ...CH3_GOALS, ...CH4_GOALS, ...CH5_GOALS, ...CH6_GOALS, ...CH7_GOALS, ...EPILOG_GOALS],
  metaUpgrades: EPILOG_META_UPGRADES,
  challenges: EPILOG_CHALLENGES,
  achievements: ACHIEVEMENTS,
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
