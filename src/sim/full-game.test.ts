import { expect, it } from 'vitest';
import { loadContent } from '../content';
import { createMemoryStore } from '../persistence/store';
import { loadFromSlot, saveToSlot } from '../persistence/saves';
import { createFullGame, createFullGameSystems, LoadGameError, loadGame } from './index';
import type { Command, Engine } from './index';
import { getNetworkState } from './systems/network';
import type { HardwareState } from './systems/hardware';
import { getPrologue, PROLOGUE_TUNING } from './systems/prologue';
import { readResearchState } from './systems/research';
import { readTaskState, TASK_TUNING } from './systems/tasks';

const content = loadContent();
const firstEra = content.eras.find((era) => era.chapter === 0)!;
const entryDate = { eraId: firstEra.id, year: firstEra.startYear, dayOfYear: 1, overdue: false };

function dispatch(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

function starter(game: Engine): void {
  dispatch(game, { type: 'prologue/skip' });
  for (const [defId, x, y] of [
    ['ch0-generator', 0, 1],
    ['ch0-tube-bank', 0, 0],
    ['ch0-tube-bank', 2, 0],
    ['ch0-drum', 1, 1],
  ] as const) {
    dispatch(game, { type: 'hw/place', defId, x, y });
  }
  dispatch(game, { type: 'net/autoRouteAll' });
  expect(getNetworkState(game.getState())?.cables.length).toBeGreaterThan(0);
  game.advance(100);
}

function finishProject(game: Engine, taskId: string, limitSec: number): number {
  const start = game.getState().tick;
  dispatch(game, { type: 'task/accept', taskId });
  for (let i = 0; i < limitSec * 10 && !readTaskState(game.getState())?.completed.includes(taskId); i++) {
    game.advance(100);
  }
  expect(readTaskState(game.getState())?.completed).toContain(taskId);
  return (game.getState().tick - start) / 10;
}

it('provides readonly content catalogs to the engine context', () => {
  const game = createFullGame(7, content);
  const probe = loadGame(game.snapshot(), content, [{
    id: 'probe',
    step(_state, ctx) {
      expect(ctx.content.eras).toBe(content.eras);
      expect(ctx.content.modules).toBe(content.modules);
      expect(ctx.content.tasks).toBe(content.tasks);
      expect(ctx.content.research).toBe(content.research);
      expect(ctx.content.benchmarks).toBe(content.benchmarks);
    },
  }]);
  probe.advance(100);
});

it('parks the calendar until a skip or machine arrival without the plugboard tutorial', () => {
  const skipped = createFullGame(7, content);
  skipped.advance(30_000);
  expect(skipped.getState().calendar).toEqual(entryDate);
  expect(skipped.getState().systems.hardware).toBeUndefined();
  expect(skipped.dispatch({ type: 'plugboard/run' }).ok).toBe(false);
  expect(skipped.dispatch({ type: 'bench/start', id: 'peak' }).ok).toBe(false);
  dispatch(skipped, { type: 'prologue/skip' });
  expect(skipped.getState().calendar).toEqual(entryDate);
  expect(skipped.dispatch({ type: 'prologue/skip' }).ok).toBe(false);
  skipped.advance(100);
  expect(skipped.getState().calendar.dayOfYear).toBeGreaterThan(1);

  const arrived = createFullGame(7, content, { plugboard: false });
  const end = PROLOGUE_TUNING.machine.autoArrivalSeconds;
  while (arrived.getState().simSeconds < end - 30) arrived.advance(30_000);
  expect(arrived.getState().calendar).toEqual(entryDate);
  while (getPrologue(arrived.getState())?.phase === 'room' && arrived.getState().simSeconds <= end) {
    arrived.advance(100);
  }
  expect(getPrologue(arrived.getState())?.phase).toBe('machine');
  expect(arrived.getState().calendar).toEqual(entryDate);
  const restored = loadGame(arrived.snapshot(), content, createFullGameSystems(content));
  expect(restored.dispatch({ type: 'plugboard/run' }).ok).toBe(false);
  dispatch(restored, { type: 'econ/takeLoan', amount: 900 });
  dispatch(restored, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  restored.advance(100);
  expect(restored.getState().calendar.dayOfYear).toBeGreaterThan(1);
  arrived.advance(100);
  expect(arrived.getState().calendar.dayOfYear).toBeGreaterThan(1);
});

it('runs the starter project, funds research, and resumes identically from a persisted slot', () => {
  const game = createFullGame(7, content);
  starter(game);
  const first = readTaskState(game.getState())!.offers[0]!.taskId;
  expect(first).toBe('ch0-ballistic-tables');
  expect(game.getState().speed).toBe(1);
  const projectSec = finishProject(game, first, 60);
  expect(projectSec).toBeGreaterThanOrEqual(30);
  expect(projectSec).toBeLessThanOrEqual(60);
  expect(game.getState().systems.evidence).toEqual({ owned: ['evidence-tube-failure-log'] });

  // The first project's 14 RD doesn't cover the 15 RD node. Fund it with the census.
  expect(game.getState().resources.researchData).toBe(14);
  finishProject(game, 'ch0-census-sort', 600);
  expect(game.getState().resources.researchData).toBe(32);
  const id = 'ch0-improved-vacuum';
  dispatch(game, { type: 'research/start', id });
  expect(readResearchState(game.getState()).computeFactor).toBe(1);
  game.advance(19_900);
  expect(readResearchState(game.getState()).completed).not.toContain(id);
  game.advance(100);
  expect(readResearchState(game.getState()).completed).toContain(id);

  dispatch(game, { type: 'bench/start', id: 'peak' });
  const store = createMemoryStore();
  expect(saveToSlot(store, 'slot-1', game)).toEqual({ ok: true, slotId: 'slot-1' });
  const result = loadFromSlot(store, 'slot-1', content, createFullGameSystems(content));
  if (!result.ok) throw new Error(result.detail ?? result.error);
  expect(result.engine.snapshot()).toBe(game.snapshot());
  for (let i = 0; i < 60; i++) {
    game.advance(1000);
    result.engine.advance(1000);
  }
  expect(result.engine.snapshot()).toBe(game.snapshot());
  expect(game.getState().eventLog.some(({ kind }) => kind === 'bench/failed')).toBe(true);
});

it('reconciles immediately on layout edits and applies real hardware shutdowns to tasks', () => {
  const game = createFullGame(7, content);
  starter(game);
  const state = game.getState();
  const hw = state.systems.hardware as HardwareState;
  const blockedCable = getNetworkState(state)!.cables[0]!;
  dispatch(game, { type: 'hw/place', defId: 'ch0-fan', ...blockedCable.cells[0]! });
  expect(getNetworkState(state)!.cables.some(({ id }) => id === blockedCable.id)).toBe(false);
  dispatch(game, { type: 'net/autoRouteAll' });
  dispatch(game, { type: 'task/accept', taskId: 'ch0-ballistic-tables' });
  game.advance(3000);
  expect(hw.inputs).toEqual({ load: 1, memoryDemand: 256 });
  const cash = state.resources.cash;
  hw.temps.fill(200);
  game.advance(100);
  expect(state.eventLog.slice(-2).map(({ kind }) => kind)).toEqual(['hw/shutdown', 'task/shutdown-penalty']);
  expect(state.resources.cash).toBe(cash - TASK_TUNING.shutdownCost);
  game.advance(100);
  expect(state.resources.cash).toBe(cash - TASK_TUNING.shutdownCost);

  const cable = getNetworkState(state)!.cables[0]!;
  dispatch(game, { type: 'hw/remove', uid: cable.from.uid });
  expect(getNetworkState(state)!.cables.some(({ id }) => id === cable.id)).toBe(false);
});

it('recompiles effective module stats on research completion and respec and honors unlocks', () => {
  // Keep the modifier deterministic and both upgrades available in the test era.
  const game = createFullGame(7, {
    ...content,
    research: content.research.map((def) => def.id === 'ch0-oxide-cathodes'
      ? { ...def, prerequisites: [], requiresEvidence: [], successChance: 1 }
      : def),
    modules: content.modules.map((def) => def.id === 'ch0-air-chiller' ? { ...def, era: firstEra.id } : def),
  });
  starter(game);
  const hw = game.getState().systems.hardware as HardwareState;
  const flops = hw.metrics.theoreticalFlops;
  const chiller = { type: 'hw/place', defId: 'ch0-air-chiller', x: 5, y: 1 };
  dispatch(game, { type: 'dev/enable' });
  dispatch(game, { type: 'dev/addResources', cash: 3000, researchData: 100 });
  expect(game.dispatch(chiller).ok).toBe(false);
  dispatch(game, { type: 'research/start', id: 'ch0-oxide-cathodes' });
  game.advance(30_000);
  game.advance(100);
  expect(hw.metrics.theoreticalFlops).toBeCloseTo(flops * 1.15);
  dispatch(game, { type: 'research/respec', id: 'ch0-oxide-cathodes' });
  game.advance(100);
  expect(hw.metrics.theoreticalFlops).toBeCloseTo(flops);
  dispatch(game, { type: 'research/start', id: 'ch0-improved-vacuum' });
  game.advance(20_000);
  dispatch(game, { type: 'research/start', id: 'ch0-air-conditioning' });
  game.advance(20_000);
  game.advance(20_000);
  dispatch(game, chiller);
});

it('rejects invalid saved system references and progress before the first tick', () => {
  const game = createFullGame(7, content);
  starter(game);
  dispatch(game, { type: 'task/accept', taskId: 'ch0-ballistic-tables' });
  const restore = (edit: (state: ReturnType<typeof JSON.parse>) => void) => {
    const state = JSON.parse(game.snapshot());
    edit(state);
    return () => loadGame(JSON.stringify(state), content, createFullGameSystems(content));
  };
  expect(restore((s) => { s.systems.hardware.modules[0].defId = 'unknown'; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.tasks.active[0].stageIndex = 99; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.research.active = [{ id: 'unknown', progressSec: 0 }]; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.benchmark.active = { id: 'unknown' }; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.campaign.chapterStart.state.resources.cash = 'invalid'; })).toThrow(LoadGameError);
});
