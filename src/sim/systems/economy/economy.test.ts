import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../content';
import type { TaskDef } from '../../../content/schema';
import type { Command } from '../../commands';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { SimContent } from '../../content';
import { readCampaignState } from '../campaign';
import { ensureCampaignState } from '../campaign/state';
import { ensureHardwareState } from '../hardware';
import type { HardwareState } from '../hardware';
import { createTaskSystem, readTaskState, TASK_TUNING, usefulUnits } from '../tasks';
import { createEconomySystem, ECONOMY_TUNING, readEconomyState, isRecovery } from './index';
import type { EconomyOptions } from './index';

const content = loadContent();
const fixture: SimContent = {
  eras: content.eras.map((era) => ({ ...era, daysPerSecond: 0.1 })),
  modules: content.modules,
};
const service: TaskDef = {
  id: 'service', kind: 'service', nameKey: 'service', eraRange: { from: 'ch0-g1', to: 'ch0-g4' },
  tags: [], work: 60, minCompute: 0, memory: 0, deadlineSec: null, pay: 100,
  researchData: 0, reputation: 0, military: false,
};
const recoveryId = 'ch0-emergency-program';
const recovery = content.tasks.find(({ id }) => id === recoveryId)!;

const economy = (game: Engine) => readEconomyState(game.getState())!;
const offers = (game: Engine) => readTaskState(game.getState())!.offers;
const cash = (game: Engine) => game.getState().resources.cash;

function send(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

function advance(game: Engine, seconds: number): void {
  let ms = Math.round(seconds * 1000);
  while (ms > 0) {
    const chunk = Math.min(30_000, ms);
    game.advance(chunk);
    ms -= chunk;
  }
}

function testGame(options?: EconomyOptions): Engine {
  return createGame(1, fixture, [createEconomySystem(fixture, options)]);
}

describe('costs and credit', () => {
  it('bills each installed module and prorates energy from the measured watts', () => {
    const game = testGame();
    const state = game.getState();
    state.resources.cash = 100;
    const hw = ensureHardwareState(state);
    hw.modules = [
      { uid: 1, defId: 'ch0-generator', x: 0, y: 0, rot: 0 },
      { uid: 2, defId: 'ch0-tube-bank', x: 1, y: 0, rot: 0 },
      { uid: 3, defId: 'ch0-tube-bank', x: 3, y: 0, rot: 0 },
    ];
    hw.metrics.powerDemandW = 3_000;
    advance(game, 30);
    expect(cash(game)).toBe(100);
    hw.metrics.powerDemandW = 0;
    advance(game, 30);
    expect(cash(game)).toBeCloseTo(100 - (4 + 6 + 6) - 3 * 0.04 / 120, 10);
  });

  it('bills a Chapter 6 installation and still bills upkeep in a fixture with no tariff', () => {
    const bill = (options?: EconomyOptions) => {
      const game = testGame(options);
      const state = game.getState();
      const era = fixture.eras.find(({ id }) => id === 'ch6-g1')!;
      Object.assign(state.calendar, { eraId: era.id, year: era.startYear });
      state.resources.cash = 1_000;
      const hw = ensureHardwareState(state);
      hw.modules = [{ uid: 1, defId: 'ch6-foton-gpu', x: 0, y: 0, rot: 0 }];
      hw.metrics.powerDemandW = 140_000;
      advance(game, 60);
      return 1_000 - cash(game);
    };
    expect(bill({ energyByChapter: {} })).toBeCloseTo(92);
    expect(bill()).toBeCloseTo(92 + 140 * 0.14 / 60);
  });

  it('compounds the chapter tariff by calendar year and uses the next chapter tariff', () => {
    const game = testGame({ energyByChapter: {
      0: { basePerKwh: 0.1, inflationPerYear: 0.05 },
      1: { basePerKwh: 0.2, inflationPerYear: 0.03 },
    } });
    const { calendar } = game.getState();
    calendar.year = 1948;
    advance(game, 0.1);
    expect(economy(game).energyPricePerKwh).toBeCloseTo(0.1 * 1.05 ** 2);
    const next = fixture.eras.find(({ chapter }) => chapter === 1)!;
    calendar.eraId = next.id;
    calendar.year = next.startYear;
    advance(game, 0.1);
    expect(economy(game).energyPricePerKwh).toBe(0.2);
  });

  it('caps outstanding credit by reputation and era, accrues simple interest, and repays interest first', () => {
    const game = testGame();
    const state = game.getState();
    const take = (amount: number) => ({ type: 'econ/takeLoan', amount });
    expect(game.dispatch(take(Infinity)).ok).toBe(false);
    expect(game.dispatch(take(1_601)).ok).toBe(false);
    state.resources.reputation = 1;
    send(game, take(1_700));
    expect(game.dispatch(take(61)).ok).toBe(false);
    advance(game, 60);
    expect(cash(game)).toBe(1_700);
    expect(economy(game).loanInterest).toBeCloseTo(17, 10);
    send(game, { type: 'econ/repay', amount: 117 });
    expect(cash(game)).toBe(1_583);
    expect(economy(game).loanPrincipal).toBeCloseTo(1_600, 10);
    expect(economy(game).loanInterest).toBe(0);
    expect(game.dispatch(take(500)).ok).toBe(false);
    ensureCampaignState(state).playerEraId = 'ch0-g2';
    send(game, take(500));
    expect(game.dispatch({ type: 'econ/repay', amount: 2_101 }).ok).toBe(false);
    state.resources.cash += 20;
    send(game, { type: 'econ/repay', amount: economy(game).loanPrincipal });
    expect(economy(game).loanPrincipal).toBe(0);
  });
});

describe('bankruptcy', () => {
  it('resets the grace clock when solvent and never points a game without a checkpoint to a transition', () => {
    const game = testGame({ graceSec: 1 });
    const state = game.getState();
    state.resources.cash = -1;
    advance(game, 1.1);
    expect(economy(game).gameOver).toBe(false);
    send(game, { type: 'econ/takeLoan', amount: 1 });
    expect(economy(game).negativeSince).toBeNull();
    state.resources.cash = -1;
    advance(game, 1.2);
    expect(economy(game)).toMatchObject({ gameOver: true, bankruptcies: 1, restricted: false });
    expect(state.paused).toBe(true);
    expect(state.eventLog.filter(({ kind }) => kind === 'econ/game-over')).toEqual([
      expect.objectContaining({ data: { eraId: 'ch0-g1', bankruptcies: 1 } }),
    ]);
  });

  it('reloads and restarts the first Normal bankruptcy from chapter entry, then ends on the second', () => {
    const game = createFullGame(7, content);
    send(game, { type: 'prologue/skip' });
    const entry = readCampaignState(game.getState())!.chapterStart!.state;
    send(game, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
    game.getState().resources.cash = -1;
    advance(game, ECONOMY_TUNING.graceSec + 1);
    expect(economy(game)).toMatchObject({ gameOver: false, bankruptcies: 1, restartFromChapterStart: true });
    expect(readCampaignState(game.getState())?.transitions).toBe(0);
    expect(game.getState().paused).toBe(true);

    const registry = createFullGameSystems(content);
    const loaded = loadGame(game.snapshot(), content, registry);
    send(loaded, { type: 'econ/restartChapter' });
    expect(loaded.getState()).toMatchObject({
      tick: entry.tick, resources: entry.resources, calendar: entry.calendar, paused: false,
    });
    expect(loaded.getState().systems.hardware).toBeUndefined();
    expect(loaded.dispatch({ type: 'econ/restartChapter' }).ok).toBe(false);
    const resumed = loadGame(loaded.snapshot(), content, registry);
    expect(economy(resumed).bankruptcies).toBe(1);
    resumed.getState().resources.cash = -1;
    advance(resumed, ECONOMY_TUNING.graceSec + 1);
    expect(economy(resumed)).toMatchObject({ gameOver: true, bankruptcies: 2 });
    expect(resumed.dispatch({ type: 'econ/restartChapter' }).ok).toBe(false);
  });

  it('keeps Relaxed playable, halves production, and restores normal offers at zero cash', () => {
    const catalog = { ...fixture, tasks: [service, recovery] };
    const game = createGame(1, catalog, [
      createTaskSystem(catalog.tasks, { canDraw: (_, def) => !isRecovery(def) }),
      createEconomySystem(catalog, { difficulty: 'relaxed', graceSec: 0.1 }),
    ]);
    const state = game.getState();
    state.resources.cash = -1_000;
    const hw = ensureHardwareState(state);
    hw.metrics.usefulFlops = 400;
    advance(game, 0.1);
    send(game, { type: 'task/accept', taskId: service.id });
    advance(game, 0.3);
    expect(economy(game)).toMatchObject({ difficulty: 'relaxed', gameOver: false, restricted: true });
    expect(offers(game).map(({ taskId }) => taskId)).toEqual([recoveryId]);
    const task = readTaskState(state)!.active[0]!;
    const before = task.stageProgress;
    advance(game, 1);
    expect(task.stageProgress - before).toBeCloseTo(3);
    send(game, { type: 'econ/takeLoan', amount: -cash(game) });
    expect(economy(game).restricted).toBe(false);
    const after = task.stageProgress;
    advance(game, 1);
    expect(task.stageProgress - after).toBeCloseTo(6);
    expect(offers(game).some(({ taskId }) => taskId === recoveryId)).toBe(false);
  });

  it('offers relief without a working machine and persists the starting difficulty', () => {
    const options = { difficulty: 'relaxed' } as const;
    const game = createFullGame(7, content, options);
    const loaded = loadGame(game.snapshot(), content, createFullGameSystems(content));
    expect(economy(loaded).difficulty).toBe('relaxed');
    send(loaded, { type: 'prologue/skip' });
    loaded.getState().resources.cash = -1_000;
    advance(loaded, ECONOMY_TUNING.graceSec + 1);
    expect(offers(loaded).find(({ taskId }) => taskId === recoveryId)?.stages?.[0]?.minCompute).toBe(0);
    send(loaded, { type: 'task/accept', taskId: recoveryId });
    advance(loaded, 100);
    expect(cash(loaded)).toBeGreaterThanOrEqual(0);
    expect(economy(loaded).restricted).toBe(false);
  });
});

it('honors recovery cooldowns and permanent refusals and pays a recovery project only once', () => {
  const military = { ...recovery, id: 'military-recovery', military: true };
  const catalog = { ...fixture, tasks: [recovery, military] };
  const registry = () => [
    createTaskSystem(catalog.tasks, { canDraw: (_, def) => !isRecovery(def) }),
    createEconomySystem(catalog),
  ];
  const game = createGame(1, catalog, registry());
  ensureCampaignState(game.getState()).lagYears = 1;
  advance(game, 0.1);
  const accept = { type: 'task/accept', taskId: recoveryId };
  send(game, { type: 'task/decline', taskId: military.id });
  send(game, { type: 'task/decline', taskId: recoveryId });
  advance(game, TASK_TUNING.cooldownSec - 0.1);
  expect(offers(game)).toEqual([]);
  expect(game.dispatch(accept).ok).toBe(false);
  advance(game, 0.1);
  expect(offers(game).map(({ taskId }) => taskId)).toEqual([recoveryId]);
  send(game, accept);
  advance(game, 100);
  expect(game.getState().resources).toMatchObject({ cash: recovery.pay, researchData: recovery.researchData });
  const loaded = loadGame(game.snapshot(), catalog, registry());
  advance(loaded, TASK_TUNING.cooldownSec + 1);
  expect(offers(loaded)).toEqual([]);
  expect(loaded.dispatch(accept).ok).toBe(false);
  expect(loaded.getState().resources).toMatchObject({ cash: recovery.pay, researchData: recovery.researchData });
});

it('warns once, discounts new contracts up to 40%, and scales reputation drift', () => {
  const second = { ...service, id: 'second' };
  const catalog = { ...fixture, tasks: [service, second, recovery] };
  const game = createGame(1, catalog, [
    createTaskSystem(catalog.tasks, { canDraw: (_, def) => !isRecovery(def) }),
    createEconomySystem(catalog),
  ]);
  const state = game.getState();
  state.resources.reputation = 10;
  ensureHardwareState(state).metrics.usefulFlops = 400;
  const campaign = ensureCampaignState(state);
  campaign.lagYears = 1;
  advance(game, 0.1);
  expect(offers(game).find(({ taskId }) => taskId === service.id)?.payFactor).toBe(0.9);
  send(game, { type: 'task/accept', taskId: service.id });
  advance(game, 10);
  expect(cash(game)).toBeCloseTo(90);

  campaign.lagYears = 2;
  advance(game, 0.1);
  expect(economy(game).offerPayFactor).toBe(0.8);
  campaign.lagYears = 7;
  advance(game, 0.1);
  expect(offers(game).find(({ taskId }) => taskId === second.id)?.payFactor).toBe(0.6);
  expect(offers(game).find(({ taskId }) => taskId === recoveryId)?.payFactor).toBeUndefined();
  send(game, { type: 'task/accept', taskId: second.id });
  const rep = state.resources.reputation;
  advance(game, 60);
  expect(cash(game)).toBeCloseTo(150);
  expect(state.resources.reputation).toBeCloseTo(rep - 1);
  expect(state.eventLog.filter(({ kind }) => kind === 'econ/gap-warning')).toHaveLength(1);

  campaign.lagYears = -1;
  advance(game, 0.1);
  expect(economy(game).offerPayFactor).toBe(1);
  expect(offers(game).some(({ taskId }) => taskId === recoveryId)).toBe(false);
});

it('recovers cash and meets the real generation goal after wasted hardware purchases and a failed project', () => {
  const game = createFullGame(7, content);
  const state = game.getState();
  send(game, { type: 'prologue/skip' });
  for (const [defId, x, y] of [
    ['ch0-generator', 0, 1], ['ch0-tube-bank', 0, 0], ['ch0-tube-bank', 2, 0], ['ch0-drum', 1, 1],
  ] as const) send(game, { type: 'hw/place', defId, x, y });
  send(game, { type: 'net/autoRouteAll' });
  advance(game, 718);
  const useful = usefulUnits(state);
  send(game, { type: 'econ/takeLoan', amount: 1_065 });
  for (const [defId, x, y] of [
    ['ch0-williams-tube', 10, 7], ['ch0-card-punch', 14, 7], ['ch0-fan', 12, 3],
  ] as const) send(game, { type: 'hw/place', defId, x, y });
  expect(cash(game)).toBeLessThan(35);
  advance(game, 0.1);
  expect(usefulUnits(state)).toBeCloseTo(useful);
  send(game, { type: 'task/accept', taskId: 'ch0-ballistic-tables' });
  advance(game, 1.9);
  send(game, { type: 'task/abandon', taskId: 'ch0-ballistic-tables' });
  expect(cash(game)).toBeLessThan(0);

  advance(game, 0.1);
  expect(readCampaignState(state)?.lagYears).toBe(1);
  const hardware = state.systems.hardware as HardwareState;
  const placed = hardware.modules.length;
  const offer = offers(game).find(({ taskId }) => taskId === recoveryId)!;
  expect(offer.stages?.[0]?.minCompute).toBeCloseTo(hardware.metrics.usefulFlops / 400);
  send(game, { type: 'task/accept', taskId: recoveryId });
  expect(readTaskState(state)?.active[0]?.stages).toEqual(offer.stages);
  advance(game, 50);
  expect(cash(game)).toBeGreaterThanOrEqual(0);
  expect(economy(game).gameOver).toBe(false);
  expect(state.systems.evidence).toEqual({ owned: ['evidence-stored-program-validation'] });
  expect(economy(game).recoveryBonusUntil).toBeGreaterThan(state.simSeconds);

  send(game, { type: 'research/start', id: 'ch0-card-batch-scheduling' });
  advance(game, 10);
  send(game, { type: 'research/start', id: 'ch0-stored-program-architecture' });
  send(game, { type: 'bench/start', id: 'ch0-g1-peak' });
  advance(game, 15.1);
  send(game, { type: 'bench/start', id: 'ch0-g1-sustained' });
  advance(game, 90.1);
  expect(readCampaignState(state)?.pending?.toEraId).toBe('ch0-g2');
  send(game, { type: 'campaign/advance' });
  advance(game, 0.1);
  expect(readCampaignState(state)?.lagYears).toBe(0);
  expect(economy(game).offerPayFactor).toBe(1);
  expect(state.eventLog.some(({ kind }) => kind === 'econ/gap-closed')).toBe(true);
  expect(hardware.modules).toHaveLength(placed);
});
