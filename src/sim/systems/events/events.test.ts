import { expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { EventDef } from '../../../content/schema';
import { TICK_SECONDS } from '../../clock';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import { readAchievementMeta } from '../achievements';
import type { HardwareState } from '../hardware';
import { readMeta } from '../meta';

const eras = CONTENT.eras.filter(({ id }) => ['ch0-g1', 'ch1-g1', 'ch1-g2'].includes(id));
const [first, second, third] = eras.map(({ id }) => id) as [string, string, string];
const catalog = {
  eras,
  modules: CONTENT.modules.filter(({ id }) => id === 'ch0-generator'),
  goals: eras.map(({ id }) => ({ eraId: id, nameKey: 'test.goal' })),
};

function event(id: string, effects: EventDef['effects'] = [], from = first, to = from, weight = 1): EventDef {
  return { id, nameKey: 'test.event', descKey: 'test.event.desc', eraRange: { from, to }, weight, effects };
}

function dispatch(game: Engine, command: Command): void {
  expect(game.dispatch(command)).toEqual({ ok: true });
}

function start(events: readonly EventDef[], seed = 7): Engine {
  const game = createFullGame(seed, { ...catalog, events });
  dispatch(game, { type: 'prologue/skip' });
  return game;
}

function advance(game: Engine, seconds: number): void {
  for (let remaining = seconds; remaining > 0; remaining -= 30) game.advance(Math.min(remaining, 30) * 1000);
}

function triggers(game: Engine) {
  return game.getState().eventLog.filter(({ kind }) => kind === 'event/triggered');
}

function advanceToEvent(game: Engine): void {
  advance(game, 239);
  for (let i = 0; i < 241 / TICK_SECONDS && !triggers(game).length; i++) game.advance(100);
  expect(triggers(game)).toHaveLength(1);
}

const brownout = event('test-brownout', [
  { type: 'ambientHeat', deltaC: 4, durationSec: 1 },
  { type: 'tempModStat', target: 'ch0-generator', stat: 'powerSupply', mul: 0.5, durationSec: 2 },
]);

it('draws a deterministic weighted schedule without repeats in a cycle', () => {
  const events = [event('rare'), event('common', [], first, first, 20), event('other')];
  const a = start(events);
  const b = start(events);
  for (const game of [a, b]) advance(game, 4 * 480);
  const fired = triggers(a);
  expect(triggers(b)).toEqual(fired);
  expect(fired.length).toBeGreaterThanOrEqual(4);
  expect(fired[0]!.data).toEqual({ id: 'common' });
  expect(fired.slice(0, 3).map(({ data }) => data)).toEqual(expect.arrayContaining(events.map(({ id }) => ({ id }))));
  expect(fired[3]!.data).not.toEqual(fired[2]!.data);
  for (const [i, { tick }] of fired.entries()) {
    const gap = (tick - (fired[i - 1]?.tick ?? 0)) * TICK_SECONDS;
    expect(gap).toBeGreaterThanOrEqual(240);
    expect(gap).toBeLessThanOrEqual(480);
  }
});

it('keeps the prologue silent and schedules only events eligible in the player generation', () => {
  const events = [event('early'), event('later', [], second, third)];
  const game = createFullGame(7, { ...catalog, events });
  advance(game, 480);
  expect(triggers(game)).toEqual([]);
  dispatch(game, { type: 'prologue/skip' });
  advance(game, 480);
  expect(triggers(game).map(({ data }) => data)).toEqual([{ id: 'early' }]);
  dispatch(game, { type: 'campaign/advance' });
  advance(game, 239);
  expect(triggers(game)).toHaveLength(1);
  advance(game, 241);
  expect(triggers(game).map(({ data }) => data)).toEqual([{ id: 'early' }, { id: 'later' }]);
});

it('applies and expires timed modifiers with dev mode off', () => {
  const game = start([brownout]);
  dispatch(game, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  game.advance(100);
  const hw = game.getState().systems.hardware as HardwareState;
  const supply = hw.metrics.powerSupplyW;
  const ambient = hw.ambientC;
  advanceToEvent(game);
  expect(game.getState().flags.dev).toBe(false);
  expect(hw.metrics.powerSupplyW).toBe(supply / 2);
  expect(hw.ambientC).toBe(ambient + 4);
  advance(game, 1);
  expect(hw.ambientC).toBe(ambient);
  expect(hw.metrics.powerSupplyW).toBe(supply / 2);
  advance(game, 1);
  expect(hw.metrics.powerSupplyW).toBe(supply);
  expect(game.getState().eventLog).toContainEqual({
    kind: 'event/ended', tick: game.getState().tick, data: { id: brownout.id },
  });
});

it('clamps a scheduled resource loss to the available cash and research data', () => {
  const game = start([event('loss', [
    { type: 'cash', amount: -50_000 }, { type: 'researchData', amount: -20 },
  ])]);
  Object.assign(game.getState().resources, { cash: 9, researchData: 3 });
  advanceToEvent(game);
  expect(game.getState().resources).toMatchObject({ cash: 0, researchData: 0 });
});

it('earns ch1-04 after a scheduled Chapter 1 event and generation transition', () => {
  const game = createFullGame(7, { ...catalog, events: CONTENT.events, achievements: CONTENT.achievements });
  dispatch(game, { type: 'prologue/skip' });
  game.advance(100);
  dispatch(game, { type: 'campaign/advance' });
  advance(game, 480);
  expect(triggers(game)[0]?.data).toEqual({ id: expect.stringMatching(/^ch1-/) });
  expect(game.getState().flags.dev).toBe(false);
  dispatch(game, { type: 'campaign/advance' });
  expect(readAchievementMeta(game.getState())?.unlocked).toContain('ch1-04');
});

it('resumes the active event and future schedule across save and load', () => {
  const events = [brownout, event('later')];
  const content = { ...catalog, events };
  const game = start(events);
  advanceToEvent(game);
  expect(triggers(game)[0]?.data).toEqual({ id: brownout.id });
  const restored = loadGame(game.snapshot(), content, createFullGameSystems(content));
  for (const run of [game, restored]) advance(run, 480);
  expect(triggers(restored).slice(1)).toMatchObject([{ data: { id: 'later' } }]);
  expect(restored.snapshot()).toBe(game.snapshot());
});

it('pays each generation once across saves, with Fixed Budget blocking the cash grant', () => {
  const grant = event('test-grant', [
    { type: 'cash', amount: 1_000 },
    { type: 'reputation', amount: 2 },
  ], first, second);
  const content = { ...catalog, events: [grant] };
  const game = start(content.events);
  const before = { ...game.getState().resources };
  advanceToEvent(game);
  expect(game.getState().resources).toMatchObject({ cash: before.cash + 1_000, reputation: before.reputation + 2 });
  const restored = loadGame(game.snapshot(), content, createFullGameSystems(content));
  advance(restored, 480);
  expect(restored.getState().resources).toMatchObject(game.getState().resources);
  dispatch(restored, { type: 'campaign/advance' });
  const entered = { ...restored.getState().resources };
  advance(restored, 480);
  expect(restored.getState().resources).toMatchObject({ cash: entered.cash + 1_000, reputation: entered.reputation + 2 });

  const fixed = createFullGame(7, { ...CONTENT, events: [grant], achievements: [] });
  dispatch(fixed, { type: 'prologue/skip' });
  const run = readMeta(fixed.getState())!.run;
  run.challenge = { id: 'fixed-budget', status: 'active' };
  const resources = { ...fixed.getState().resources };
  advanceToEvent(fixed);
  expect(fixed.getState().resources).toMatchObject({ cash: resources.cash, reputation: resources.reputation + 2 });
  expect(run.challenge.status).toBe('active');
  expect(run.stats.extraGrants).toBe(0);
});

it('ends an out-of-era modifier at the transition and keeps it ended on reload', () => {
  const penalty = event('test-brownout', [
    { type: 'tempModStat', target: 'ch0-generator', stat: 'powerSupply', mul: 0.5, durationSec: 120 },
  ]);
  const content = { ...catalog, events: [penalty] };
  const game = start(content.events);
  dispatch(game, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  game.advance(100);
  const supply = (game.getState().systems.hardware as HardwareState).metrics.powerSupplyW;
  advanceToEvent(game);
  expect((game.getState().systems.hardware as HardwareState).metrics.powerSupplyW).toBe(supply / 2);
  dispatch(game, { type: 'campaign/advance' });
  expect(game.getState().eventLog.at(-1)).toMatchObject({ kind: 'event/ended', data: { id: penalty.id } });
  const restored = loadGame(game.snapshot(), content, createFullGameSystems(content));
  restored.advance(100);
  expect((restored.getState().systems.hardware as HardwareState).metrics.powerSupplyW).toBe(supply);
});
