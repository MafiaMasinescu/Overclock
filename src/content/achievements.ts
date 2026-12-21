import { CH0_GOALS } from './ch0/goals';
import { CH1_GOALS } from './ch1/goals';
import { CH2_GOALS } from './ch2/goals';
import { CH3_GOALS } from './ch3/goals';
import { CH4_GOALS } from './ch4/goals';
import type {
  AchievementDef, AchievementEvent, AchievementField, AchievementPredicate, AchievementScope, AchievementTrigger,
  GenerationGoalDef,
} from './schema';

type Trigger = AchievementTrigger;
const eq = (field: AchievementField, value: string | number | boolean): AchievementPredicate => ({ field, op: 'eq', value });
const prefix = (field: AchievementField, value: string): AchievementPredicate => ({ field, op: 'prefix', value });
const lt = (field: AchievementField, value: number): AchievementPredicate => ({ field, op: 'lt', value });
const lte = (field: AchievementField, value: number): AchievementPredicate => ({ field, op: 'lte', value });
const gte = (field: AchievementField, value: number): AchievementPredicate => ({ field, op: 'gte', value });
const compare = (field: AchievementField, op: 'gt' | 'lte', other: AchievementField): AchievementPredicate =>
  ({ field, op, value: { field: other } });
const match = (kind: string, ...where: AchievementPredicate[]): AchievementEvent => ({ kind, where });
const event = (kind: string, ...where: AchievementPredicate[]): Trigger => ({ type: 'event', event: match(kind, ...where) });
const seen = (scope: AchievementScope, kind: string, ...where: AchievementPredicate[]): Trigger =>
  ({ type: 'event', scope, event: match(kind, ...where) });
const none = (scope: AchievementScope, kind: string, ...where: AchievementPredicate[]): Trigger =>
  ({ type: 'event', scope, event: match(kind, ...where), none: true });
const all = (...triggers: Trigger[]): Trigger => ({ type: 'all', triggers });
const state = (...where: AchievementPredicate[]): Trigger => ({ type: 'state', where });

const task = (...where: AchievementPredicate[]) => event('task/completed', ...where);
const taskFrom = (era: string) => task(eq('task.eraFrom', era));
const chapterTask = (chapter: number) => task(prefix('event.taskId', `ch${chapter}-`));
const onTime = (id: string) => task(eq('event.taskId', id), eq('event.late', false));
const research = (id: string) => event('research/completed', eq('event.id', id));
const researched = (id: string) => seen('run', 'research/completed', eq('event.id', id));
const bench = (...where: AchievementPredicate[]) => event('bench/passed', ...where);
/** Passing any of these goals' `-peak` or `-sustained` benchmarks. */
function goalBench(goals: readonly GenerationGoalDef[], kind: 'peak' | 'sustained', ...where: AchievementPredicate[]): Trigger {
  const ids = goals.flatMap((goal) => goal.benchmarks ?? []).map(({ id }) => id).filter((id) => id.endsWith(`-${kind}`));
  return { type: 'any', triggers: ids.map((id) => bench(eq('event.id', id), ...where)) };
}
// Chapters 0-4 are the ones with peak and sustained goal benchmarks.
const goals: readonly GenerationGoalDef[] = [...CH0_GOALS, ...CH1_GOALS, ...CH2_GOALS, ...CH3_GOALS, ...CH4_GOALS];
const transition = (...where: AchievementPredicate[]) => event('campaign/transition', ...where);
const chapterEnd = (chapter: number) => event('campaign/chapter-complete', eq('event.chapter', chapter));
const finished = event('campaign/finished');
const civil = eq('task.military', false);
const hybrid: AchievementPredicate = { field: 'task.tags', op: 'includes', value: 'HYBRID' };
const installed = (id: string) => state({ field: 'state.installedModules', op: 'includes', value: id });
const noShutdown = (scope: 'chapter' | 'generation') => none(scope, 'hw/shutdown');
const noLoan = state(eq('state.loanPrincipal', 0));

function declinedMilitary(chapter: number): Trigger {
  const military = [prefix('event.taskId', `ch${chapter}-`), eq('task.military', true), eq('chapter', chapter)];
  return all(chapterEnd(chapter), {
    type: 'event', scope: 'chapter', event: match('task/offered', ...military),
    distinctBy: 'event.taskId', removeOn: match('task/declined', ...military), none: true,
  });
}

function twoBenchmarks(chapter?: number, clearOn?: AchievementEvent): Trigger {
  return {
    type: 'event', scope: 'chapter', event: match('bench/passed', ...(chapter === undefined ? [] : [eq('chapter', chapter)])),
    count: 2, distinctBy: 'event.id', ...(clearOn && { clearOn }),
  };
}

const challenge = (id: string, ...where: AchievementPredicate[]) =>
  event('challenge/completed', eq('challenge.id', id), eq('challenge.valid', true), ...where);
const cash = (amount: number): AchievementDef['reward'] => ({ type: 'cash', amount });

function achievement(
  id: string, row: number, col: number, trigger: Trigger, reward: AchievementDef['reward'] | string, hidden = false,
): AchievementDef {
  const key = `achievement.${id}`;
  return {
    id, row, col, hidden, trigger,
    nameKey: `${key}.name`, descKey: `${key}.desc`, noteKey: `${key}.note`,
    reward: typeof reward === 'string' ? { type: 'cosmetic', id: reward, nameKey: `${key}.reward` } : reward,
  };
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  achievement('pro-01', 1, 1, event('prologue/contract-delivered', eq('event.contractId', 'ballistic-1')), 'badge-paper'),
  achievement('pro-02', 1, 2, event('prologue/error-caught', { field: 'event.stage', op: 'present' }), 'decal-red-mark'),
  achievement('pro-03', 1, 3, event('plugboard/all-solved'), 'frame-crt'),
  achievement('pro-04', 1, 4, event('prologue/machine-arrived'), cash(100)),
  achievement('pro-05', 1, 5, all(event('prologue/machine-arrived'), none('run', 'prologue/contract-accepted', eq('event.category', 'military'))), 'portrait-operator', true),

  achievement('ch0-01', 2, 1, task(prefix('event.taskId', 'ch0-'), eq('task.eraFrom', 'ch0-g1')), cash(100)),
  achievement('ch0-02', 2, 2, taskFrom('ch0-g2'), 'badge-drum'),
  achievement('ch0-03', 2, 3, goalBench(CH0_GOALS, 'peak'), 'frame-amber'),
  achievement('ch0-04', 2, 4, goalBench(CH0_GOALS, 'sustained', lte('event.maxTempC', 74)), cash(150)),
  achievement('ch0-05', 2, 5, all(chapterEnd(0), noShutdown('chapter')), 'skin-perforated-board'),

  achievement('ch1-01', 3, 1, taskFrom('ch1-g1'), cash(100)),
  achievement('ch1-02', 3, 2, all(task(civil), noLoan), 'badge-grant'),
  achievement('ch1-03', 3, 3, research('ch1-core-plane-weaving'), cash(150)),
  achievement('ch1-04', 3, 4, all(transition(eq('chapter', 1)), seen('generation', 'event/triggered', prefix('event.id', 'ch1-'))), 'decal-supply'),
  achievement('ch1-05', 3, 5, declinedMilitary(1), 'skin-green'),

  achievement('ch2-01', 4, 1, chapterTask(2), cash(100)),
  achievement('ch2-02', 4, 2, event('research/completed', prefix('event.id', 'ch2-')), 'badge-wafer'),
  achievement('ch2-03', 4, 3, all(transition(eq('chapter', 2)), state(gte('state.reputation', 0))), cash(150)),
  achievement('ch2-04', 4, 4, twoBenchmarks(), 'frame-pcb'),
  achievement('ch2-05', 4, 5, declinedMilitary(2), 'title-pacifist-on-budget'),

  achievement('ch3-01', 5, 1, chapterTask(3), cash(100)),
  achievement('ch3-02', 5, 2, all(bench(), state({ field: 'state.installedModules', op: 'includesPrefix', value: 'ch3-' })), 'badge-rack'),
  achievement('ch3-03', 5, 3, { type: 'event', scope: 'run', event: match('research/completed', prefix('event.id', 'ch3-')), count: 2 }, cash(150)),
  achievement('ch3-04', 5, 4, transition(eq('event.obsoleteCount', 0)), 'skin-chassis'),
  achievement('ch3-05', 5, 5, declinedMilitary(3), 'portrait-engineer'),

  achievement('ch4-01', 6, 1, chapterTask(4), cash(100)),
  achievement('ch4-02', 6, 2, bench(eq('chapter', 4), lt('event.maxTempC', 80)), cash(150)),
  achievement('ch4-03', 6, 3, all(
    seen('run', 'research/completed', prefix('event.id', 'ch4-'), eq('research.tree', 'hardware')),
    seen('run', 'research/completed', prefix('event.id', 'ch4-'), eq('research.tree', 'software')),
  ), 'badge-network'),
  achievement('ch4-04', 6, 4, all(chapterEnd(4), noShutdown('chapter')), cash(200)),
  achievement('ch4-05', 6, 5, declinedMilitary(4), 'decal-civil'),

  achievement('ch5-01', 7, 1, onTime('ch5-gpu-training-civ'), cash(100)),
  achievement('ch5-02', 7, 2, onTime('ch5-data-pipeline-civ'), cash(150)),
  achievement('ch5-03', 7, 3, all(bench(), installed('ch5-direct-liquid-cooling')), 'skin-liquid'),
  achievement('ch5-04', 7, 4, all(transition(), installed('ch5-grid-dispatch')), cash(200)),
  achievement('ch5-05', 7, 5, declinedMilitary(5), 'title-no-classifier'),

  achievement('ch6-01', 8, 1, chapterTask(6), cash(100)),
  achievement('ch6-02', 8, 2, all(bench(), researched('ch6-optical-coherence')), cash(150)),
  achievement('ch6-03', 8, 3, task(prefix('event.taskId', 'ch6-'), eq('event.late', false)), 'skin-violet'),
  achievement('ch6-04', 8, 4, twoBenchmarks(6, match('hw/shutdown')), cash(200)),
  achievement('ch6-05', 8, 5, declinedMilitary(6), 'decal-mask'),

  achievement('ch7-01', 9, 1, task(prefix('event.taskId', 'ch7-'), civil), cash(100)),
  achievement('ch7-02', 9, 2, task(prefix('event.taskId', 'ch7-'), hybrid, civil), 'badge-qubit'),
  achievement('ch7-03', 9, 3, research('ch7-logical-qubits'), cash(150)),
  achievement('ch7-04', 9, 4, all(
    transition(eq('event.fromEraId', 'ch7-g3'), eq('event.toEraId', 'ch7-g4')),
    seen('run', 'task/completed', prefix('event.taskId', 'ch7-'), hybrid),
  ), 'frame-quantum'),
  achievement('ch7-05', 9, 5, finished, cash(250)),

  achievement('eng-01', 10, 1, bench(lt('event.maxTempC', 70)), cash(100)),
  achievement('eng-02', 10, 2, goalBench(goals, 'peak'), cash(150)),
  achievement('eng-03', 10, 3, goalBench(goals, 'sustained', lt('event.maxTempC', 60)), 'frame-blue'),
  achievement('eng-04', 10, 4, all(transition(), noShutdown('generation')), cash(200)),
  achievement('eng-05', 10, 5, goalBench(goals, 'sustained', gte('event.avgStability', 0.95), lt('event.maxTempC', 60)), 'title-thermal'),

  achievement('eco-01', 11, 1, task(eq('event.late', false)), cash(100)),
  achievement('eco-02', 11, 2, event('econ/loan-repaid', eq('event.remaining', 0)), cash(150)),
  achievement('eco-03', 11, 3, event('econ/gap-closed'), 'badge-arrow'),
  achievement('eco-04', 11, 4, event('econ/solvent'), cash(200)),
  achievement('eco-05', 11, 5, all(event('campaign/chapter-complete'), noLoan, none('chapter', 'econ/game-over')), 'frame-gold'),

  achievement('chal-01', 12, 1, challenge('compute-cup', compare('event.avgUsefulFlops', 'gt', 'challenge.recordUsefulFlops')), 'badge-trophy'),
  achievement('chal-02', 12, 2, challenge('fixed-budget'), cash(150)),
  achievement('chal-03', 12, 3, challenge('low-power', compare('challenge.peakPower', 'lte', 'challenge.powerCap')), 'badge-lightning'),
  achievement('chal-04', 12, 4, challenge('no-overclock'), 'frame-white'),
  achievement('chal-05', 12, 5, challenge('speedrun-generation', compare('challenge.elapsedActiveSec', 'lte', 'challenge.targetSec')), 'title-human-stopwatch'),
];
