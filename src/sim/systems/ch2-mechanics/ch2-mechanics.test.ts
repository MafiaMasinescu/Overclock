import { expect, it } from 'vitest';
import { loadContent } from '../../../content';
import { CH2_WORKLOAD_SUITE } from '../../../content/ch2/goals';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import { ensureBenchmarkState } from '../benchmark';
import type { HardwareState } from '../hardware';
import { getNetworkState } from '../network';
import { readResearchState } from '../research';
import { readTaskState, taskProgress } from '../tasks';
import { CH2_FUNDING_TERMS, readCh2State } from './index';

const content = loadContent();

function dispatch(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

function seconds(game: Engine, seconds: number): void {
  while (seconds > 0) {
    const chunk = Math.min(30, seconds);
    game.advance(chunk * 1_000);
    seconds -= chunk;
  }
}

function jump(eraId: string): Engine {
  const game = createFullGame(7, content);
  dispatch(game, { type: 'dev/enable' });
  dispatch(game, { type: 'dev/jumpToEra', eraId });
  dispatch(game, { type: 'dev/freezeHeat', enabled: true });
  return game;
}

function completeResearch(game: Engine, id: string): void {
  dispatch(game, { type: 'dev/completeResearch', id });
}

function hardware(game: Engine): HardwareState {
  return game.getState().systems.hardware as HardwareState;
}

function place(game: Engine, defId: string, x: number, y: number): number {
  dispatch(game, { type: 'hw/place', defId, x, y });
  return hardware(game).modules.at(-1)!.uid;
}

function supply(game: Engine, x: number): void {
  place(game, 'ch0-regulated-supply', x, 3);
}

function startTask(game: Engine, taskId: string): void {
  game.advance(100);
  for (let attempt = 0; attempt < 8; attempt++) {
    const offers = readTaskState(game.getState())!.offers;
    if (offers.some((o) => o.taskId === taskId)) {
      dispatch(game, { type: 'task/accept', taskId });
      game.advance(100);
      return;
    }
    if (offers.length === 5) dispatch(game, { type: 'task/decline', taskId: offers[0]!.taskId });
    seconds(game, 25);
  }
  throw new Error(`No offer for ${taskId}`);
}

function progress(game: Engine, taskId: string): number {
  const before = taskProgress(game.getState(), taskId);
  seconds(game, 1);
  return taskProgress(game.getState(), taskId) - before;
}

it('gates ISA emulation and restores legacy jobs at a translation cost', () => {
  const game = jump('ch2-g5');
  completeResearch(game, 'ch2-risc-specialization');
  const id = 'ch2-risc-cisc-portability';
  place(game, 'ch2-risc-processor', 1, 2);
  place(game, 'ch2-dram-64k', 2, 2);
  place(game, 'ch2-dram-64k', 4, 2);
  supply(game, 1);
  supply(game, 3);
  // Keep the correct era and hardware while revoking the inherited emulation unlock.
  dispatch(game, { type: 'research/respec', id: 'ch2-open-bus' });
  const toggle = { type: 'ch2/setIsaEmulation', enabled: true };
  expect(game.dispatch(toggle).ok).toBe(false);
  startTask(game, id);
  expect(progress(game, id)).toBe(0);
  completeResearch(game, 'ch2-open-bus');
  expect(progress(game, id)).toBe(0);
  dispatch(game, toggle);
  const emulated = progress(game, id);
  expect(emulated).toBeGreaterThan(0);
  expect(emulated * 900_000).toBeLessThan(hardware(game).metrics.usefulFlops / 400 * 6);
});

it('gates external investment and charges for the cash advance via dividends', () => {
  const game = jump('ch2-g2');
  const terms = CH2_FUNDING_TERMS['external-investment'];
  dispatch(game, { type: 'dev/addResources', reputation: terms.minReputation });
  const cash = game.getState().resources.cash;
  const invest = { type: 'ch2/takeInvestment' };
  expect(game.dispatch(invest).ok).toBe(false);
  expect(game.getState().resources.cash).toBe(cash);
  completeResearch(game, 'ch2-open-bus');
  dispatch(game, invest);
  expect(game.getState().resources.cash).toBe(cash + terms.cash);
  expect(game.dispatch(invest).ok).toBe(false);
  expect(game.dispatch({ type: 'ch2/goPublic' })).toEqual({ ok: false, error: 'ch2.mechanics.error.fundingChosen' });
  seconds(game, CH2_FUNDING_TERMS.periodSec);
  expect(game.getState().resources.cash).toBe(cash + terms.cash - terms.dividend);
  expect(readCh2State(game.getState())?.funding).toMatchObject({ installments: terms.installments - 1 });
});

it('gates IPO and checks its growth target even after saving and loading', () => {
  const game = jump('ch2-g2');
  const terms = CH2_FUNDING_TERMS.ipo;
  dispatch(game, { type: 'dev/addResources', reputation: terms.minReputation });
  const rep = game.getState().resources.reputation;
  const cash = game.getState().resources.cash;
  const ipo = { type: 'ch2/goPublic' };
  expect(game.dispatch(ipo).ok).toBe(false);
  expect(readCh2State(game.getState())?.funding).toBeUndefined();
  completeResearch(game, 'ch2-open-bus');
  dispatch(game, ipo);
  expect(game.getState().resources.cash).toBe(cash + terms.cash);
  expect(game.dispatch({ type: 'ch2/takeInvestment' })).toEqual({ ok: false, error: 'ch2.mechanics.error.fundingChosen' });
  const restored = loadGame(game.snapshot(), content, createFullGameSystems(content));
  seconds(restored, CH2_FUNDING_TERMS.periodSec);
  expect(restored.getState().resources.reputation).toBe(rep - terms.missedReputation);
  dispatch(restored, { type: 'dev/addResources', reputation: terms.growth });
  seconds(restored, CH2_FUNDING_TERMS.periodSec);
  expect(restored.getState().resources.reputation).toBe(rep - terms.missedReputation + terms.growth);
});

it('gates packet routing, then trades protocol overhead for live Ethernet failover', () => {
  const game = jump('ch2-g2');
  completeResearch(game, 'ch2-ethernet-csma');
  completeResearch(game, 'ch2-dram-density');
  completeResearch(game, 'ch2-sixteen-bit-integration');
  const id = 'ch2-campus-network';
  const cpu = place(game, 'ch2-sixteen-bit-cpu', 2, 2);
  place(game, 'ch2-dram-64k', 3, 2);
  const primary = place(game, 'ch2-ethernet-adapter', 0, 2);
  place(game, 'ch2-ethernet-adapter', 5, 2);
  supply(game, 0);
  supply(game, 2);
  supply(game, 4);
  dispatch(game, { type: 'net/autoRoute', net: 'data', from: { uid: primary, side: 'e' }, to: { uid: cpu, side: 'w' } });
  const cableId = getNetworkState(game.getState())!.cables[0]!.id;
  const toggle = { type: 'ch2/setPacketRouting', enabled: true };
  expect(game.dispatch(toggle).ok).toBe(false);
  startTask(game, id);
  const circuit = progress(game, id);
  completeResearch(game, 'ch2-arpanet-protocol');
  dispatch(game, toggle);
  const overhead = progress(game, id);
  expect(overhead).toBeCloseTo(circuit * 0.8, 8);
  dispatch(game, { type: 'net/remove', id: cableId });
  expect(progress(game, id)).toBeCloseTo(overhead, 8);
  dispatch(game, { ...toggle, enabled: false });
  expect(progress(game, id)).toBeLessThan(overhead);
});

it('gates cache acceleration and preserves the physical RAM requirement', () => {
  const game = jump('ch2-g3');
  completeResearch(game, 'ch2-vector-pipeline');
  dispatch(game, { type: 'dev/unlockModule', id: 'ch2-cache-board' });
  const id = 'ch2-vector-weather-forecast';
  place(game, 'ch2-vector-coprocessor', 1, 2);
  const ram = place(game, 'ch2-dram-64k', 3, 2);
  place(game, 'ch2-cache-board', 5, 2);
  supply(game, 1);
  supply(game, 3);
  supply(game, 5);
  startTask(game, id);
  const uncached = progress(game, id);
  completeResearch(game, 'ch2-cache-hierarchy');
  const cached = progress(game, id);
  expect(cached).toBeGreaterThan(uncached);
  dispatch(game, { type: 'hw/remove', uid: ram });
  expect(progress(game, id)).toBeLessThan(uncached);
});

it('gates disk paging and keeps sufficient physical RAM faster', () => {
  const game = jump('ch2-g4');
  completeResearch(game, 'ch2-thirty-two-bit-integration');
  const id = 'ch2-cad-factory-layout';
  place(game, 'ch2-thirty-two-bit-cpu', 1, 2);
  // The disk has a south-facing power port and sits one row above the RAM and CPU.
  place(game, 'ch2-hard-disk', 2, 1);
  place(game, 'ch2-dram-64k', 4, 2);
  supply(game, 1);
  supply(game, 3);
  supply(game, 5);
  const toggle = { type: 'ch2/setVirtualMemory', enabled: true };
  expect(game.dispatch(toggle).ok).toBe(false);
  startTask(game, id);
  for (let i = 0; i < 600 && readTaskState(game.getState())!.active[0]?.stageIndex === 0; i++) seconds(game, 1);
  expect(readTaskState(game.getState())!.active[0]?.stageIndex).toBe(1);
  const stressed = progress(game, id);
  completeResearch(game, 'ch2-virtual-memory');
  dispatch(game, toggle);
  const paged = progress(game, id);
  expect(paged).toBeGreaterThan(stressed);
  place(game, 'ch2-dram-64k', 6, 2);
  supply(game, 7);
  expect(progress(game, id)).toBeGreaterThan(paged);
});

it('gates the blueprint library and saves detached layouts with their cable paths', () => {
  const game = jump('ch2-g5');
  const cpu = place(game, 'ch2-thirty-two-bit-cpu', 1, 2);
  const ram = place(game, 'ch2-dram-64k', 3, 2);
  dispatch(game, { type: 'net/autoRoute', net: 'data', from: { uid: cpu, side: 'e' }, to: { uid: ram, side: 'w' } });
  const save = { type: 'ch2/saveBlueprint', name: 'Meridian' };
  expect(game.dispatch(save).ok).toBe(false);
  completeResearch(game, 'ch2-blueprint-library');
  dispatch(game, save);
  dispatch(game, { type: 'hw/remove', uid: ram });
  const restored = loadGame(game.snapshot(), content, createFullGameSystems(content));
  expect(readCh2State(restored.getState())?.blueprints[0]).toMatchObject({
    name: save.name, modules: [{ uid: cpu }, { uid: ram }], cables: [{ from: { uid: cpu }, to: { uid: ram } }],
  });
  dispatch(restored, { type: 'ch2/removeBlueprint', name: save.name });
  expect(readCh2State(restored.getState())?.blueprints).toEqual([]);
});

it('gates the workload suite and requires simultaneous compute, RAM, Ethernet, and CAD', () => {
  const game = jump('ch2-g5');
  const start = { type: 'bench/start', id: CH2_WORKLOAD_SUITE };
  expect(game.dispatch(start).ok).toBe(false);
  completeResearch(game, 'ch2-blueprint-library');
  dispatch(game, start);
  game.advance(100);
  const bench = ensureBenchmarkState(game.getState());
  expect(bench.active).toBeNull();
  expect(bench.certified).not.toContain(CH2_WORKLOAD_SUITE);
  place(game, 'ch2-thirty-two-bit-cpu', 1, 2);
  place(game, 'ch2-thirty-two-bit-cpu', 2, 2);
  place(game, 'ch2-dram-64k', 3, 2);
  place(game, 'ch2-dram-64k', 5, 2);
  supply(game, 1);
  supply(game, 3);
  supply(game, 5);
  dispatch(game, start);
  game.advance(100);
  expect(bench.active).toBeNull();
  expect(game.getState().eventLog).toContainEqual(expect.objectContaining({
    kind: 'bench/aborted', data: { id: CH2_WORKLOAD_SUITE, reason: 'ch2.mechanics.error.suiteNetwork' },
  }));
  place(game, 'ch2-ethernet-adapter', 7, 2);
  supply(game, 7);
  dispatch(game, start);
  game.advance(100);
  expect(game.getState().eventLog).toContainEqual(expect.objectContaining({
    kind: 'bench/aborted', data: { id: CH2_WORKLOAD_SUITE, reason: 'ch2.mechanics.error.suiteCad' },
  }));
  place(game, 'ch2-workstation', 8, 1);
  place(game, 'ch0-regulated-supply', 8, 0);
  dispatch(game, start);
  seconds(game, 16);
  expect(bench.certified).toContain(CH2_WORKLOAD_SUITE);
});

it('in the G5 strategy scenario RISC wins native throughput and CISC wins legacy code', () => {
  const legacy = 'ch2-risc-cisc-portability';
  const native = 'ch2-vector-climate-simulation';
  function run(isa: 'risc' | 'cisc') {
    const game = jump('ch2-g5');
    const chosen = `ch2-${isa}-specialization`;
    const other = `ch2-${isa === 'risc' ? 'cisc' : 'risc'}-specialization`;
    dispatch(game, { type: 'dev/addResources', researchData: 100 });
    dispatch(game, { type: 'dev/grantEvidence', id: isa === 'risc' ? 'evidence-isa-portability' : 'evidence-office-compatibility' });
    dispatch(game, { type: 'research/start', id: chosen });
    completeResearch(game, chosen);
    expect(game.dispatch({ type: 'research/start', id: other })).toEqual({
      ok: false, error: `exclusive group ch2-isa already taken by ${chosen}`,
    });
    expect(game.dispatch({ type: 'dev/completeResearch', id: other }).ok).toBe(false);
    place(game, `ch2-${isa}-processor`, 1, 2);
    for (const x of [2, 4, 6, 8]) {
      place(game, 'ch2-dram-64k', x, 2);
      supply(game, x);
    }
    supply(game, 0);
    dispatch(game, { type: 'ch2/setIsaEmulation', enabled: true });
    startTask(game, legacy);
    const legacyRate = progress(game, legacy);
    const watts = hardware(game).metrics.powerDemandW;
    dispatch(game, { type: 'task/hold', taskId: legacy });
    startTask(game, native);
    const nativeRate = progress(game, native);
    dispatch(game, { type: 'dev/jumpToEra', eraId: 'ch3-g1' });
    const researched = readResearchState(game.getState()).completed;
    expect(researched).toContain(chosen);
    expect(researched).not.toContain(other);
    return { legacyRate, nativeRate, watts };
  }
  const risc = run('risc');
  const cisc = run('cisc');
  expect(risc.nativeRate).toBeGreaterThan(cisc.nativeRate * 1.1);
  expect(cisc.legacyRate).toBeGreaterThan(risc.legacyRate * 1.5);
  expect(risc.watts).toBeLessThan(cisc.watts);
});
