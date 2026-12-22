import { describe, expect, it } from 'vitest';
import { CONTENT, validateContent, requiredKeys } from '../../../content';
import { CH0_GOALS } from '../../../content/ch0/goals';
import type { ModuleDef } from '../../../content/schema';
import { ro } from '../../../i18n/ro';
import type { Command } from '../../commands';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { BenchmarkState } from '../benchmark';
import { ECONOMY_TUNING, readEconomyState } from '../economy';
import type { HardwareState } from '../hardware';
import { getNetworkState } from '../network';
import { readTaskState } from '../tasks';
import { createCampaignSystem, readCampaignState } from './index';
import type { CampaignContent } from './index';

const campaign = (game: Engine) => readCampaignState(game.getState())!;
const events = (game: Engine, kind: string) => game.getState().eventLog.filter((event) => event.kind === kind);
const hardware = (game: Engine) => game.getState().systems.hardware as HardwareState;
const benchmark = (game: Engine) => game.getState().systems.benchmark as BenchmarkState;

function command(game: Engine, cmd: Command): void {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

function devGame(content: CampaignContent): Engine {
  const game = createFullGame(7, content);
  command(game, { type: 'dev/enable' });
  command(game, { type: 'dev/skipPrologue' });
  return game;
}

const firstEra = CONTENT.eras[0]!;
const nextEra = CONTENT.eras[1]!;
const researchId = 'ch0-stored-program-architecture';
const fixture: CampaignContent = {
  ...CONTENT,
  eras: [{ ...firstEra, daysPerSecond: 10_950 }, nextEra, CONTENT.eras[2]!],
  benchmarks: [{ id: 'test-cert', durationSec: 0.1 }],
  goals: [{ eraId: firstEra.id, nameKey: 'campaign.ch0.g1.goal', research: [researchId],
    certifications: ['test-cert'], minCash: 1_500, minReputation: 2 }],
};

describe('generation goals and calendar', () => {
  it('uses net cash and matures the original credit line after crossing a generation and chapter', () => {
    const later = CONTENT.eras.find(({ chapter }) => chapter === 1)!;
    const content = {
      eras: [firstEra, nextEra, later],
      goals: [
        { eraId: firstEra.id, nameKey: 'first', minCash: 3_100 },
        { eraId: nextEra.id, nameKey: 'second' },
      ],
    };
    const game = createFullGame(7, content);
    command(game, { type: 'prologue/skip' });
    const state = game.getState();
    state.resources.cash = 3_000;
    command(game, { type: 'econ/takeLoan', amount: 1_000 });
    game.advance(100);
    expect(state.resources.cash).toBe(4_000);
    expect(campaign(game).pending).toBeNull();
    state.resources.cash += 110;
    game.advance(100);
    expect(campaign(game).pending?.toEraId).toBe(nextEra.id);
    state.resources.cash -= 10;
    expect(game.dispatch({ type: 'campaign/advance' }).ok).toBe(false);
    state.resources.cash += 10;
    command(game, { type: 'campaign/advance' });
    command(game, { type: 'econ/takeLoan', amount: 500 });
    game.advance(100);
    command(game, { type: 'campaign/advance' });

    expect(campaign(game).playerEraId).toBe(later.id);
    expect(campaign(game).chapterStart).toMatchObject({
      chapter: 1, state: { systems: { economy: { loanPrincipal: 1_500, loanDueAt: ECONOMY_TUNING.loanTermSec } } },
    });
    const loaded = loadGame(game.snapshot(), content, createFullGameSystems(content));
    for (let i = 0; i < 19; i++) loaded.advance(30_000);
    loaded.advance(29_600);
    const econ = readEconomyState(loaded.getState())!;
    expect(econ.loanPrincipal).toBe(1_500);
    expect(econ.loanInterest).toBeCloseTo((1_000 * 0.2 + 1_500 * 599.7) * ECONOMY_TUNING.interestPerMin / 60);
    loaded.advance(100);
    expect(econ).toMatchObject({ loanPrincipal: 0, loanInterest: 0 });
    expect(econ.loanDueAt).toBeUndefined();
    expect(loaded.getState().resources.cash).toBeCloseTo(3_110 -
      (1_000 * 0.2 + 1_500 * 599.8) * ECONOMY_TUNING.interestPerMin / 60);
    expect(events(loaded, 'econ/loan-matured')).toHaveLength(1);
  });

  it('refreshes offers within advance and rejects a stale offer using the player era', () => {
    const tasks = [firstEra, nextEra].map(({ id }) => ({
      ...CONTENT.tasks[0]!, id, eraRange: { from: id, to: id },
    }));
    const game = createFullGame(7, {
      eras: [firstEra, nextEra], tasks, goals: [{ eraId: firstEra.id, nameKey: 'first' }],
    });
    command(game, { type: 'prologue/skip' });
    game.advance(100);
    const board = readTaskState(game.getState())!;
    const old = board.offers[0]!;
    expect(old.taskId).toBe(firstEra.id);
    command(game, { type: 'campaign/advance' });
    expect(game.getState().calendar.eraId).toBe(firstEra.id);
    expect(board.offers.map(({ taskId }) => taskId)).toEqual([nextEra.id]);
    board.offers.push(old); // Simulate an older save with an out-of-era offer.
    expect(game.dispatch({ type: 'task/accept', taskId: old.taskId }).ok).toBe(false);
    command(game, { type: 'task/accept', taskId: nextEra.id });
  });

  it('requires research, a certification, cash and reputation, and rechecks them on confirmation', () => {
    const game = devGame(fixture);
    game.advance(100);
    expect(game.dispatch({ type: 'campaign/advance' }).ok).toBe(false);
    expect(game.getState().calendar.eraId).toBe(nextEra.id);
    expect(campaign(game)).toMatchObject({ playerEraId: firstEra.id, lagYears: 1, pending: null });
    expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-census-sort');

    command(game, { type: 'dev/completeResearch', id: researchId });
    command(game, { type: 'dev/addResources', reputation: 2 });
    command(game, { type: 'dev/addResources', cash: -game.getState().resources.cash + 1_499 });
    game.advance(100);
    expect(campaign(game).pending).toBeNull();
    command(game, { type: 'bench/start', id: 'test-cert' });
    game.advance(100);
    expect(campaign(game).pending).toBeNull();
    command(game, { type: 'dev/addResources', cash: 1 });
    game.advance(100);
    expect(campaign(game).pending).toMatchObject({ fromEraId: firstEra.id, toEraId: nextEra.id });
    game.advance(100);
    expect(events(game, 'campaign/goal-met')).toHaveLength(1);

    command(game, { type: 'dev/addResources', reputation: -1 });
    expect(game.dispatch({ type: 'campaign/advance' }).ok).toBe(false);
    command(game, { type: 'dev/addResources', reputation: 1 });
    const date = { ...game.getState().calendar };
    command(game, { type: 'campaign/advance' });
    expect(campaign(game)).toMatchObject({ playerEraId: nextEra.id, lagYears: 0, pending: null });
    expect(game.getState().calendar).toEqual(date);
    expect(game.dispatch({ type: 'campaign/advance' }).ok).toBe(false);
  });

  it('allows the player to lead the historical calendar and synchronizes a dev jump', () => {
    const content = { ...fixture, eras: CONTENT.eras, goals: [{ eraId: firstEra.id, nameKey: 'campaign.ch0.g1.goal' }] };
    const game = devGame(content);
    game.advance(100);
    command(game, { type: 'campaign/advance' });
    expect(campaign(game)).toMatchObject({ playerEraId: nextEra.id, lagYears: -1 });
    expect(game.getState().calendar.eraId).toBe(firstEra.id);
    command(game, { type: 'dev/jumpToEra', eraId: 'ch0-g4' });
    expect(campaign(game)).toMatchObject({ playerEraId: 'ch0-g4', lagYears: 0, pending: null });
  });
});

it('retrofitting retains output while keeping adaptable or obsolete hardware reduces it', () => {
  const tube = CONTENT.modules.find(({ id }) => id === 'ch0-tube-bank')!;
  const obsolete = { ...tube, id: 'test-obsolete', tags: [...tube.tags, `obsolete-by:${nextEra.id}`] };
  const content = {
    ...fixture,
    goals: [{ eraId: firstEra.id, nameKey: 'first', retrofit: [tube.id] }],
    modules: [...CONTENT.modules, obsolete],
  };
  const game = devGame(content);
  command(game, { type: 'dev/addResources', cash: 3_000 });
  command(game, { type: 'hw/place', defId: tube.id, x: 0, y: 0 });
  command(game, { type: 'hw/place', defId: obsolete.id, x: 3, y: 0 });
  game.advance(100);
  const originalFlops = hardware(game).metrics.theoreticalFlops;
  expect(originalFlops).toBeGreaterThan(0);
  const keep = loadGame(game.snapshot(), content, createFullGameSystems(content));
  command(keep, { type: 'campaign/keep', uid: 1 });
  command(game, { type: 'campaign/retrofit', uid: 1 });
  command(game, { type: 'campaign/advance' });
  command(keep, { type: 'campaign/advance' });
  game.advance(100);
  keep.advance(100);
  expect(hardware(game).metrics.theoreticalFlops).toBeCloseTo(originalFlops * 0.75);
  expect(hardware(keep).metrics.theoreticalFlops).toBeCloseTo(originalFlops * 0.7);
});

it('classifies hardware, restores pending choices, and applies all three actions at confirmation', () => {
  const modules: ModuleDef[] = CONTENT.modules.map((def) => def.id === 'ch0-drum'
    ? { ...def, tags: [...def.tags, `obsolete-by:${nextEra.id}`] }
    : def);
  const content = { ...fixture, modules, eras: CONTENT.eras, goals: [{
    eraId: firstEra.id, nameKey: 'campaign.ch0.g1.goal', retrofit: ['ch0-generator'],
  }] };
  const game = devGame(content);
  command(game, { type: 'dev/addResources', cash: 3_000 });
  command(game, { type: 'hw/place', defId: 'ch0-generator', x: 1, y: 1 });
  command(game, { type: 'hw/place', defId: 'ch0-tube-bank', x: 0, y: 0, rot: 2 });
  command(game, { type: 'hw/place', defId: 'ch0-drum', x: 2, y: 1 });
  command(game, { type: 'net/autoRouteAll' });
  expect(getNetworkState(game.getState())?.cables.some((cable) => cable.to.uid === 3 || cable.from.uid === 3)).toBe(true);
  game.advance(100);
  expect(campaign(game).pending?.modules).toMatchObject([
    { uid: 1, classification: 'retrofit', retrofitCost: 270, recommended: 'retrofit' },
    { uid: 2, classification: 'compatible', recommended: 'keep' },
    { uid: 3, classification: 'obsolete', salvageRefund: 158, recommended: 'keep' },
  ]);
  expect(game.dispatch({ type: 'campaign/retrofit', uid: 3 }).ok).toBe(false);
  command(game, { type: 'campaign/keep', uid: 2 });
  command(game, { type: 'campaign/retrofit', uid: 1 });
  command(game, { type: 'campaign/salvage', uid: 3 });
  const saved = game.snapshot();
  const restored = loadGame(saved, content, createFullGameSystems(content));
  expect(restored.snapshot()).toBe(saved);
  const cash = game.getState().resources.cash;
  const removed = loadGame(saved, content, createFullGameSystems(content));
  command(removed, { type: 'hw/remove', uid: 3 });
  expect(removed.getState().resources.cash - cash).toBe(158);
  const { usefulFlops, powerDemandW, maxTempC } = hardware(game).metrics;
  const capturedModules = hardware(game).modules.map((module) => ({ ...module }));
  for (const engine of [game, restored]) {
    command(engine, { type: 'campaign/advance' });
    expect(engine.getState().resources.cash).toBe(cash - 270 + 158);
    expect(hardware(engine).modules.map(({ uid }) => uid)).toEqual([1, 2]);
    expect(campaign(engine).retrofitted).toEqual([1]);
    expect(getNetworkState(engine.getState())?.cables.every((cable) => cable.to.uid !== 3 && cable.from.uid !== 3)).toBe(true);
    expect(campaign(engine).museum).toEqual([{
      eraId: firstEra.id, year: firstEra.startYear,
      modules: capturedModules, metrics: { usefulFlops, powerDemandW, maxTempC, cash },
    }]);
    command(engine, { type: 'hw/rotate', uid: 2 });
    expect(campaign(engine).museum[0]?.modules[1]?.rot).toBe(2);
    expect(events(engine, 'campaign/transition').at(-1)?.data).toMatchObject({
      fromEraId: firstEra.id, toEraId: nextEra.id,
      modules: [{ action: 'retrofit' }, { action: 'keep' }, { action: 'salvage' }],
    });
  }
  expect(restored.snapshot()).toBe(game.snapshot());
});

it('classifies by generation age and rejects an unaffordable plan without taking a snapshot', () => {
  const content = { ...fixture, eras: [firstEra, { ...nextEra, obsoleteAfterGenerations: 0 }],
    goals: [{ eraId: firstEra.id, nameKey: 'campaign.ch0.g1.goal', retrofit: ['ch0-generator'] }] };
  const aged = devGame(content);
  command(aged, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  aged.advance(100);
  expect(campaign(aged).pending?.modules[0]?.classification).toBe('obsolete');

  const game = devGame({ ...content, eras: [firstEra, nextEra] });
  command(game, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  command(game, { type: 'dev/addResources', cash: -game.getState().resources.cash });
  game.advance(100);
  expect(campaign(game).pending?.modules[0]?.recommended).toBe('keep');
  command(game, { type: 'campaign/retrofit', uid: 1 });
  const before = game.snapshot();
  expect(game.dispatch({ type: 'campaign/advance' }).ok).toBe(false);
  expect(game.snapshot()).toBe(before);
});

it('retains the most recent 64 JSON snapshots and finishes the epilog once', () => {
  const eras = Array.from({ length: 66 }, (_, i) => ({
    id: `era-${i}`, chapter: i === 65 ? 8 : 0, startYear: 2000 + i, endYear: 2000 + i, daysPerSecond: 3650,
  }));
  const content = { eras };
  const game = createGame(1, content, [createCampaignSystem(content)]);
  for (const era of eras) {
    game.advance(100);
    expect(campaign(game).pending?.fromEraId).toBe(era.id);
    command(game, { type: 'campaign/advance' });
  }
  expect(campaign(game).museum.map(({ eraId }) => eraId)).toEqual(eras.slice(-64).map(({ id }) => id));
  expect(campaign(game).finished).toBe(true);
  expect(events(game, 'campaign/finished').map(({ data }) => data)).toEqual([
    expect.objectContaining({ eraId: 'era-65', year: 2066, museumEntries: 64, transitions: 66 }),
  ]);
  const saved = game.snapshot();
  const restored = loadGame(saved, content, [createCampaignSystem(content)]);
  expect(restored.snapshot()).toBe(saved);
  restored.advance(100);
  expect(events(restored, 'campaign/finished')).toHaveLength(1);
});

it('validates the Ch0 goal and benchmark data and their Romanian labels', () => {
  // Achievements name later chapters' benchmarks, which a Ch0-only goal list does not have.
  const content = { ...CONTENT, goals: CH0_GOALS, achievements: [] };
  expect(validateContent(content)).toEqual([]);
  expect(CH0_GOALS.every(({ nameKey }) => requiredKeys(CONTENT).includes(nameKey) && Object.hasOwn(ro, nameKey))).toBe(true);
  expect(validateContent({
    ...content, goals: [...CH0_GOALS, { ...CH0_GOALS[0]!, research: ['unknown'], certifications: ['unknown'] }],
  })).toEqual(expect.arrayContaining([
    'duplicate generation goal: ch0-g1', 'goal ch0-g1: unknown research unknown', 'goal ch0-g1: unknown benchmark unknown',
  ]));
});

it('reaches the ending after a dev jump to the epilog', () => {
  const game = devGame(CONTENT);
  command(game, { type: 'dev/jumpToEra', eraId: 'epilog' });
  game.advance(100);
  expect(campaign(game)).toMatchObject({ playerEraId: 'epilog', lagYears: 0, pending: null });
  command(game, { type: 'task/accept', taskId: 'ch8-landauer-suite' });
  command(game, { type: 'dev/completeTask', id: 'ch8-landauer-suite' });
  const epilog = CONTENT.eras.at(-1)!;
  command(game, { type: 'dev/jumpToYear', year: epilog.endYear });
  game.advance(30_000);
  game.advance(5_000);
  expect(campaign(game).pending).toMatchObject({ fromEraId: 'epilog', toEraId: null });
  command(game, { type: 'campaign/advance' });
  expect(events(game, 'campaign/finished').at(-1)?.data).toMatchObject({
    eraId: 'epilog', year: epilog.endYear + 1, museumEntries: 1,
  });
});

it('plays all four Ch0 goals through campaign commands using dev research, tasks and funds', () => {
  const game = devGame(CONTENT);
  command(game, { type: 'dev/addResources', cash: 30_000 });
  command(game, { type: 'dev/addResources', reputation: 8 });
  command(game, { type: 'dev/freezeHeat', enabled: true });
  // Eight directly connected compute/memory pairs meet the final peak threshold.
  for (const y of [0, 3]) {
    for (const x of [0, 4, 8, 12]) {
      command(game, { type: 'hw/place', defId: 'ch0-generator', x, y });
      command(game, { type: 'hw/place', defId: 'ch0-generator', x: x + 2, y });
      command(game, { type: 'hw/place', defId: 'ch0-tube-bank', x, y: y + 1 });
      command(game, { type: 'hw/place', defId: 'ch0-drum', x: x + 2, y: y + 1, rot: 1 });
    }
  }
  for (const { eraId, research, anyResearch, benchmarks } of CH0_GOALS) {
    game.advance(100);
    expect(campaign(game).playerEraId).toBe(eraId);
    for (const id of [...(research ?? []), ...(anyResearch?.slice(0, 1) ?? [])]) {
      command(game, { type: 'dev/completeResearch', id });
    }
    const taskId = eraId === 'ch0-g2' ? 'ch0-census-backfile'
      : eraId === 'ch0-g4' ? 'ch0-meridian-rand-control-study' : undefined;
    if (taskId) {
      for (let i = 0; i < 10 && !readTaskState(game.getState())?.offers.some((o) => o.taskId === taskId); i++) {
        game.advance(26_000);
      }
      command(game, { type: 'task/accept', taskId });
      command(game, { type: 'dev/completeTask', id: taskId });
    }
    for (const def of benchmarks ?? []) {
      command(game, { type: 'bench/start', id: def.id });
      for (let i = 0; i < 7 && benchmark(game).active; i++) game.advance(30_000);
      const result = benchmark(game).history.at(-1);
      expect(result, JSON.stringify(result)).toMatchObject({ id: def.id, passed: true });
    }
    expect(campaign(game).pending).toMatchObject({ fromEraId: eraId });
    command(game, { type: 'campaign/advance' });
  }
  expect(campaign(game).playerEraId).toBe('ch1-g1');
  expect(campaign(game).museum.map(({ eraId }) => eraId)).toEqual(CH0_GOALS.map(({ eraId }) => eraId));
  expect(events(game, 'campaign/chapter-complete').map(({ data }) => data)).toEqual([
    { chapter: 0, eraId: 'ch0-g4', nextEraId: 'ch1-g1' },
  ]);
});
