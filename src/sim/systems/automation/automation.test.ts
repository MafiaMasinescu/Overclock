import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../content';
import type { Content, ModuleDef, ResearchDef } from '../../../content/schema';
import { translate } from '../../../i18n/translate';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import { createInitialState } from '../../state';
import { testContent } from '../../testkit';
import { createHardwareState, type HardwareState } from '../hardware';
import { createTasksState } from '../tasks/state';
import { readTaskState, TASK_TUNING } from '../tasks';
import { AUTOMATION_FEATURES, readAutomationState, toPseudoCode, type Condition, type Metric, type Rule } from './index';
import { evaluateCondition, readMetric } from './evaluate';

const content = loadContent();
const baseResearch = content.research!.find(({ id }) => id === 'ch1-if-then-automation')!;
const extensions: ResearchDef[] = (['logic', 'not', 'timers', 'capacity'] as const).map((key) => ({
  ...baseResearch,
  id: `test-automation-${key}`,
  prerequisites: [baseResearch.id],
  requiresEvidence: [],
  effects: [{ type: 'unlockFeature', feature: AUTOMATION_FEATURES[key] }],
}));
const extended = { ...content, research: [...content.research!, ...extensions] };

const hw = (game: Engine) => game.getState().systems.hardware as HardwareState;
const cash = (op: '<' | '>', value: number): Condition => ({ kind: 'compare', metric: { kind: 'cash' }, op, value });
const eco = { type: 'hw/setProfile', profile: 'eco' } as const;
const rule = (overrides: Partial<Rule> = {}): Rule => ({
  id: 'r1', enabled: true, when: cash('>', 0), then: [eco], cooldownSec: 0, ...overrides,
});

function send(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

function chapterGame(catalog: Content = extended, unlocked = true): Engine {
  const game = createFullGame(85, catalog);
  send(game, { type: 'dev/enable' });
  send(game, { type: 'dev/jumpToEra', eraId: baseResearch.era });
  if (unlocked) send(game, { type: 'dev/completeResearch', id: baseResearch.id });
  return game;
}

describe('automation research and editing', () => {
  it('unlocks rules when the Chapter 1 research completes and suspends them on respec', () => {
    const game = chapterGame(content, false);
    const add = { type: 'automation/add', rule: rule() };
    expect(game.dispatch(add)).toEqual({ ok: false, error: 'research required: automation-rules' });
    for (const id of baseResearch.prerequisites) send(game, { type: 'dev/completeResearch', id });
    for (const id of baseResearch.requiresEvidence!) send(game, { type: 'dev/grantEvidence', id });
    send(game, { type: 'dev/addResources', cash: 1500, researchData: 30 });
    send(game, { type: 'research/start', id: baseResearch.id });
    game.advance(20_000);
    expect(game.dispatch(add).ok).toBe(false);
    game.advance(18_000);
    send(game, add);
    send(game, { type: 'research/respec', id: baseResearch.id });
    game.advance(1000);
    expect(hw(game).profile).toBe('balanced');
    expect(readAutomationState(game.getState())?.entries[0]?.rule).toEqual(add.rule);
  });

  it('limits rules to three, expands with capacity research and supports all edit commands', () => {
    const game = chapterGame();
    const first = rule({ when: cash('<', 0) });
    send(game, { type: 'automation/add', rule: first });
    first.when = cash('>', 0);
    expect(readAutomationState(game.getState())?.entries[0]?.rule.when).toEqual(cash('<', 0));
    for (const id of ['r2', 'r3']) send(game, { type: 'automation/add', rule: rule({ id, enabled: false }) });
    expect(game.dispatch({ type: 'automation/add', rule: rule() }).ok).toBe(false);
    const fourth = { type: 'automation/add', rule: rule({ id: 'r4' }) };
    expect(game.dispatch(fourth)).toEqual({ ok: false, error: 'automation rule limit reached' });
    send(game, { type: 'dev/completeResearch', id: 'test-automation-capacity' });
    send(game, fourth);
    expect(game.dispatch({ type: 'automation/reorder', ids: ['r1', 'r1', 'r3', 'r4'] }).ok).toBe(false);
    expect(game.dispatch({ type: 'automation/reorder', ids: ['r1', 'r2', , 'r4'] }).ok).toBe(false);
    send(game, { type: 'research/respec', id: 'test-automation-capacity' });
    game.advance(1000);
    expect(hw(game).profile).toBe('balanced');
    send(game, { type: 'automation/reorder', ids: ['r4', 'r3', 'r2', 'r1'] });
    send(game, { type: 'automation/toggle', id: 'r4', enabled: false });
    game.advance(1000);
    expect(hw(game).profile).toBe('balanced');
    send(game, { type: 'automation/update', id: 'r4', patch: { enabled: true, then: [eco] } });
    send(game, { type: 'automation/remove', id: 'r2' });
    game.advance(1000);
    expect(hw(game).profile).toBe('eco');
    expect(readAutomationState(game.getState())?.entries.map(({ rule }) => rule.id)).toEqual(['r4', 'r3', 'r1']);
  });

  it('checks nested unlocks on add and update, and checks researched logic again before execution', () => {
    const game = chapterGame();
    const not: Condition = { kind: 'not', condition: cash('<', 0) };
    const and: Condition = { kind: 'and', conditions: [cash('>', 0), not] };
    const or: Condition = { kind: 'or', conditions: [cash('<', 0), and] };
    const timer: Condition = { kind: 'for', condition: or, seconds: 2 };
    const add = (when: Condition) => game.dispatch({ type: 'automation/add', rule: rule({ when }) });
    for (const when of [and, or]) expect(add(when)).toEqual({ ok: false, error: 'research required: automation-logic' });
    send(game, { type: 'dev/completeResearch', id: 'test-automation-logic' });
    expect(add(or)).toEqual({ ok: false, error: 'research required: automation-not' });
    send(game, { type: 'dev/completeResearch', id: 'test-automation-not' });
    expect(add(or).ok).toBe(true);
    const update = { type: 'automation/update', id: 'r1', patch: { when: timer } };
    expect(game.dispatch(update)).toEqual({ ok: false, error: 'research required: automation-timers' });
    send(game, { type: 'dev/completeResearch', id: 'test-automation-timers' });
    send(game, update);
    send(game, { type: 'research/respec', id: 'test-automation-logic' });
    game.advance(5000);
    expect(hw(game).profile).toBe('balanced');
  });
});

describe('automation conditions', () => {
  const module: ModuleDef = { ...content.modules![0]!, size: { w: 2, h: 1 }, rotatable: true };
  const catalog = { ...testContent, modules: [module] };
  const state = createInitialState(1, catalog);
  const hardware = createHardwareState({ w: 3, h: 3 });
  state.systems.hardware = hardware;
  hardware.modules.push({ uid: 3, defId: module.id, x: 1, y: 1, rot: 1 });
  hardware.temps[7] = 81;
  hardware.temps[5] = 90;
  Object.assign(hardware.metrics, { maxTempC: 81, usefulFlops: 4000, powerSupplyW: 400, powerDemandW: 300 });
  hardware.metrics.factors.memory = 0.75;
  hardware.metrics.factors.stability = 0.75;
  state.resources.cash = 123;
  state.simSeconds = 12;
  const tasks = createTasksState(TASK_TUNING);
  state.systems.tasks = tasks;
  tasks.offers.push({ taskId: 'offer', offeredAt: 0 });
  tasks.active.push({ taskId: 'job', weight: 1, held: false, stages: [], stageIndex: 0, stageProgress: 0,
    acceptedAt: 0, deadlineAt: 18, paid: 0 });

  it.each<[Metric, number]>([
    [{ kind: 'moduleTemperature', uid: 3 }, 81],
    [{ kind: 'zoneTemperature' }, 81],
    [{ kind: 'zoneTemperature', zone: { x: 2, y: 1, w: 1, h: 2 } }, 90],
    [{ kind: 'usefulFlops' }, 4000],
    [{ kind: 'memoryPressure' }, 25],
    [{ kind: 'powerHeadroom' }, 25],
    [{ kind: 'cash' }, 123],
    [{ kind: 'taskDeadlineRemaining', taskId: 'job' }, 6],
    [{ kind: 'queueLength' }, 1],
    [{ kind: 'stability' }, 75],
  ])('reads %j from sim state and compares it', (metric, value) => {
    const read = (metric: Metric) => readMetric(state, catalog, metric);
    expect(evaluateCondition({ kind: 'compare', metric, op: '==', value }, read, 120, {})).toBe(true);
    expect(evaluateCondition({ kind: 'compare', metric, op: '!=', value }, read, 120, {})).toBe(false);
    expect(evaluateCondition({ kind: 'compare', metric, op: '>=', value }, read, 120, {})).toBe(true);
    expect(evaluateCondition({ kind: 'compare', metric, op: '<=', value }, read, 120, {})).toBe(true);
    expect(evaluateCondition({ kind: 'compare', metric, op: '>', value: value - 1 }, read, 120, {})).toBe(true);
    expect(evaluateCondition({ kind: 'compare', metric, op: '<', value }, read, 120, {})).toBe(false);
  });

  it('combines logic without treating missing targets as matches', () => {
    const missing: Condition = { kind: 'compare', metric: { kind: 'moduleTemperature', uid: 99 }, op: '!=', value: 80 };
    const read = (metric: Metric) => readMetric(state, catalog, metric);
    const evaluate = (condition: Condition) => evaluateCondition(condition, read, 120, {});
    expect(evaluate({ kind: 'not', condition: missing })).toBeUndefined();
    expect(evaluate({ kind: 'not', condition: cash('<', 0) })).toBe(true);
    expect(evaluate({ kind: 'or', conditions: [missing, cash('>', 0)] })).toBe(true);
    expect(evaluate({ kind: 'and', conditions: [missing, cash('<', 0)] })).toBe(false);
    expect(evaluate({ kind: 'and', conditions: [cash('>', 0), cash('>', 100)] })).toBe(true);
    expect(evaluate({ kind: 'or', conditions: [cash('<', 0), cash('>', 200)] })).toBe(false);
  });
});

it('keeps elapsed timer samples across a save and resets them when the condition stops matching', () => {
  const game = chapterGame();
  send(game, { type: 'dev/completeResearch', id: 'test-automation-timers' });
  const when: Condition = { kind: 'for', condition: cash('>', 1), seconds: 2 };
  send(game, { type: 'automation/add', rule: rule({ when }) });
  game.advance(1000);
  const initialCash = game.getState().resources.cash;
  send(game, { type: 'dev/addResources', cash: -initialCash });
  game.advance(1000);
  send(game, { type: 'dev/addResources', cash: initialCash });
  game.advance(1000);
  const loaded = loadGame(game.snapshot(), extended, createFullGameSystems(extended));
  loaded.advance(1999);
  expect(hw(loaded).profile).toBe('balanced');
  loaded.advance(1);
  expect(hw(loaded).profile).toBe('eco');
  game.advance(2000);
  expect(loaded.snapshot()).toBe(game.snapshot());
});

it('runs actions through command validation and counts failed dispatches toward cooldown', () => {
  const game = chapterGame();
  const invalid = { type: 'hw/setManual', freq: 500, volt: 1 } as const;
  const direct = game.dispatch(invalid);
  expect(direct).toEqual({ ok: false, error: 'freq out of range' });
  expect(game.dispatch({ type: 'automation/add', rule: { ...rule(), then: [{ type: 'dev/addResources', cash: 10 }] } }).ok).toBe(false);
  send(game, { type: 'automation/add', rule: rule({ then: [invalid, eco], cooldownSec: 3 }) });
  game.advance(999);
  expect(hw(game).profile).toBe('balanced');
  game.advance(1);
  expect(hw(game).profile).toBe('eco');
  const failures = () => game.getState().eventLog.filter(({ kind }) => kind === 'automation/failed');
  expect(failures()).toMatchObject([{ tick: 10, data: { id: 'r1', action: invalid.type, reason: 'freq out of range' } }]);
  game.advance(2900);
  expect(failures()).toHaveLength(1);
  const loaded = loadGame(game.snapshot(), extended, createFullGameSystems(extended));
  loaded.advance(100);
  game.advance(100);
  expect(failures().map(({ tick }) => tick)).toEqual([10, 40]);
  expect(loaded.snapshot()).toBe(game.snapshot());
});

it('runs in configured order with identical outcomes across frame sizes', () => {
  const setup = (reverse: boolean) => {
    // The existing economy offers loans in Chapter 0, so unlock automation there in dev mode.
    const game = createFullGame(85, content);
    send(game, { type: 'prologue/skip' });
    send(game, { type: 'dev/enable' });
    send(game, { type: 'dev/completeResearch', id: baseResearch.id });
    const startCash = game.getState().resources.cash;
    send(game, { type: 'automation/add', rule: rule({ then: [{ type: 'econ/takeLoan', amount: 10 }], cooldownSec: 30 }) });
    send(game, { type: 'automation/add', rule: rule({ id: 'r2', when: cash('>', startCash + 5),
      then: [{ type: 'econ/repay', amount: 6 }], cooldownSec: 30 }) });
    if (reverse) send(game, { type: 'automation/reorder', ids: ['r2', 'r1'] });
    return game;
  };
  const a = setup(false);
  const b = setup(false);
  const reversed = setup(true);
  a.advance(3000);
  for (let i = 0; i < 30; i++) b.advance(100);
  reversed.advance(3000);
  expect(a.snapshot()).toBe(b.snapshot());
  const repayments = (game: Engine) => game.getState().eventLog.filter(({ kind }) => kind === 'econ/loan-repaid').map(({ tick }) => tick);
  expect(repayments(a)).toEqual([10]);
  expect(repayments(reversed)).toEqual([20]);
});

it('dispatches task and benchmark actions using their normal command payloads', () => {
  const game = chapterGame(content);
  game.advance(100);
  const taskId = readTaskState(game.getState())!.offers[0]!.taskId;
  send(game, { type: 'task/accept', taskId });
  const benchmarkId = content.benchmarks![0]!.id;
  send(game, { type: 'automation/add', rule: rule({ then: [
    { type: 'task/hold', taskId }, { type: 'task/resume', taskId }, { type: 'task/setWeight', taskId, weight: 4 },
    { type: 'bench/start', id: benchmarkId }, { type: 'hw/setThermalProtection', enabled: false },
  ] }) });
  game.advance(900);
  expect(readTaskState(game.getState())?.active[0]).toMatchObject({ taskId, held: false, weight: 4 });
  expect(game.getState().eventLog.slice(-3).map(({ kind }) => kind)).toEqual(['task/held', 'task/resumed', 'bench/started']);
  expect(hw(game).thermalProtection).toBe(false);
});

it('renders the same rule as localized pseudo-code without mutating it', () => {
  const compare: Condition = { kind: 'compare', metric: { kind: 'moduleTemperature', uid: 2 }, op: '>', value: 80 };
  const sample = rule({ when: compare });
  const before = JSON.stringify(sample);
  expect(toPseudoCode(sample, (key, params) => translate('en', key, params)))
    .toBe('IF Temperature of module #2 > 80 °C THEN set profile to Eco');
  expect(toPseudoCode(sample, (key, params) => translate('ro', key, params)))
    .toBe('DACĂ Temperatura modulului #2 > 80 °C ATUNCI setează profilul Eco');
  expect(JSON.stringify(sample)).toBe(before);
  const when: Condition = { kind: 'for', seconds: 4, condition: { kind: 'or', conditions: [
    compare, { kind: 'and', conditions: [cash('<', 50), { kind: 'not', condition: cash('<', 0) }] },
  ] } };
  expect(toPseudoCode(rule({ when }), (key, params) => translate('en', key, params))).toBe(
    'IF ((Temperature of module #2 > 80 °C OR (Cash < 50 USD AND NOT (Cash < 0 USD)))) for 4 s THEN set profile to Eco',
  );
});

it('prevents a real thermal shutdown by switching to Eco when a module exceeds 80 °C', () => {
  const tube = content.modules!.find(({ id }) => id === 'ch0-tube-bank')!;
  const generator = content.modules!.find(({ id }) => id === 'ch0-generator')!;
  const thermalContent = { ...content, modules: [...content.modules!,
    { ...tube, id: 'test-thermal-tube', era: baseResearch.era, size: { w: 1, h: 1 }, stats: { ...tube.stats, heat: 30 } },
    { ...generator, id: 'test-thermal-generator', era: baseResearch.era },
  ] };
  const baseline = chapterGame(thermalContent);
  send(baseline, { type: 'hw/place', defId: 'test-thermal-tube', x: 0, y: 0 });
  send(baseline, { type: 'hw/place', defId: 'test-thermal-generator', x: 0, y: 1 });
  send(baseline, { type: 'hw/setProfile', profile: 'boost' });
  const automated = loadGame(baseline.snapshot(), thermalContent, createFullGameSystems(thermalContent));
  const uid = hw(automated).modules[0]!.uid;
  send(automated, { type: 'automation/add', rule: rule({
    when: { kind: 'compare', metric: { kind: 'moduleTemperature', uid }, op: '>', value: 80 }, cooldownSec: 5,
  }) });
  const shutdowns = (game: Engine) => game.getState().eventLog.filter(({ kind }) => kind === 'hw/shutdown');
  for (let i = 0; i < 4; i++) {
    baseline.advance(30_000);
    automated.advance(30_000);
  }
  expect(shutdowns(baseline).length).toBeGreaterThan(0);
  expect(hw(automated).profile).toBe('eco');
  expect(hw(automated).metrics.maxTempC).toBeLessThan(118);
  expect(shutdowns(automated)).toEqual([]);
});
