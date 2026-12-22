import { expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { HardwareState } from '../hardware';
import { getNetworkState } from '../network';
import { readResearchState } from '../research';
import { readTaskState, taskProgress } from '../tasks';

const WEATHER = 'ch3-cluster-weather';
const BANK = 'ch3-bank-smp';
const CAD = 'ch3-cad-render';
const SEARCH = 'ch3-search-index';
const GRID = 'ch3-grid-genomics';
const WEB = 'ch3-dotcom-pilot';

function dispatch(game: Engine, cmd: Command): void {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

function jump(generation: number, ...taskIds: string[]): Engine {
  const game = createFullGame(7, { ...CONTENT, tasks: CONTENT.tasks.filter(({ id }) => taskIds.includes(id)) });
  dispatch(game, { type: 'dev/enable' });
  dispatch(game, { type: 'dev/jumpToEra', eraId: `ch3-g${generation}` });
  dispatch(game, { type: 'dev/unlockAll' });
  dispatch(game, { type: 'dev/freezeHeat', enabled: true });
  return game;
}

function research(game: Engine, id: string): void {
  dispatch(game, { type: 'dev/completeResearch', id });
}

function hw(game: Engine): HardwareState {
  return game.getState().systems.hardware as HardwareState;
}

function place(game: Engine, model: string, x: number, y: number, rot = 0): number {
  dispatch(game, { type: 'hw/place', defId: `ch3-${model}`, x, y, rot });
  return hw(game).modules.at(-1)!.uid;
}

function rack(game: Engine, x = 0): number {
  place(game, 'datacenter-pdu', x, 2);
  return place(game, 'rack-server', x, 0);
}

function fabric(game: Engine, disk = 'raid-array'): number {
  place(game, 'datacenter-pdu', 2, 1);
  const sw = place(game, 'san-switch', 2, 0);
  place(game, 'datacenter-pdu', 4, 2);
  place(game, disk, 4, 0);
  return sw;
}

function cluster(game: Engine, nodes = 2): number {
  for (let x = 0; x < nodes * 2; x += 2) {
    place(game, 'beowulf-node', x, 0);
    if (x % 4 === 0) place(game, 'datacenter-pdu', x + (x + 2 < nodes * 2 ? 1 : 0), 2);
  }
  place(game, 'datacenter-pdu', nodes * 2, 1);
  return place(game, 'ethernet-switch', nodes * 2, 0);
}

function accept(game: Engine, taskId: string): void {
  game.advance(100);
  dispatch(game, { type: 'task/accept', taskId });
  game.advance(200);
}

function progress(game: Engine, taskId: string): number {
  const start = taskProgress(game.getState(), taskId);
  game.advance(1_000);
  return taskProgress(game.getState(), taskId) - start;
}

it('graphics-acceleration reserves the powered GPU for graphics instead of raising general FLOPS', () => {
  const game = jump(3, CAD);
  rack(game);
  place(game, '3d-gpu', 2, 0);
  place(game, 'datacenter-pdu', 2, 1);
  accept(game, CAD);
  const locked = progress(game, CAD);
  const general = hw(game).metrics.usefulFlops;
  research(game, 'ch3-3d-graphics');
  expect(progress(game, CAD)).toBeGreaterThan(locked);
  expect(hw(game).metrics.usefulFlops).toBe(general);
});

it('san-fabric improves storage jobs only while the switched storage path is available', () => {
  const game = jump(3, SEARCH);
  rack(game);
  const sw = fabric(game);
  accept(game, SEARCH);
  const locked = progress(game, SEARCH);
  research(game, 'ch3-san');
  expect(progress(game, SEARCH)).toBeGreaterThan(locked);
  dispatch(game, { type: 'hw/remove', uid: sw });
  expect(progress(game, SEARCH)).toBeCloseTo(locked, 8);
});

it('cluster-computing scales a parallel job with networked nodes', () => {
  const game = jump(3, WEATHER);
  const sw = cluster(game);
  accept(game, WEATHER);
  expect(progress(game, WEATHER)).toBe(0);
  research(game, 'ch3-beowulf-cluster');
  const connected = progress(game, WEATHER);
  dispatch(game, { type: 'hw/remove', uid: sw });
  const disconnected = progress(game, WEATHER);
  expect(connected).toBeGreaterThan(disconnected);
  expect(disconnected).toBeGreaterThan(0);
});

it('smp-shared-memory activates shared-memory throughput and excludes Beowulf', () => {
  const game = jump(3, BANK);
  place(game, 'smp-server', 0, 0);
  place(game, 'datacenter-pdu', 0, 2);
  accept(game, BANK);
  expect(progress(game, BANK)).toBe(0);
  research(game, 'ch3-smp');
  expect(progress(game, BANK)).toBeGreaterThan(0);
  expect(game.dispatch({ type: 'research/start', id: 'ch3-beowulf-cluster' }).ok).toBe(false);
  expect(game.dispatch({ type: 'dev/completeResearch', id: 'ch3-beowulf-cluster' }).ok).toBe(false);
});

it('cluster-scheduling can trade scheduling overhead for better use of the second node', () => {
  const game = jump(3, WEATHER);
  research(game, 'ch3-beowulf-cluster');
  cluster(game);
  accept(game, WEATHER);
  const schedule = { type: 'ch3/setClusterScheduling', enabled: true };
  expect(game.dispatch(schedule).ok).toBe(false);
  research(game, 'ch3-cluster-scheduler');
  const unmanaged = progress(game, WEATHER);
  dispatch(game, schedule);
  expect(progress(game, WEATHER)).toBeGreaterThan(unmanaged);
});

it('dotcom-market-correction trades a web premium for lower returns after the market turns', () => {
  function rewards(year: number, corrected: boolean) {
    const game = jump(3, WEB);
    dispatch(game, { type: 'dev/jumpToYear', year });
    if (corrected) research(game, 'ch3-dotcom-crash');
    accept(game, WEB);
    const before = { ...game.getState().resources };
    dispatch(game, { type: 'dev/completeTask', id: WEB });
    const after = game.getState().resources;
    return { cash: after.cash - before.cash, reputation: after.reputation - before.reputation };
  }
  const locked = rewards(2000, false);
  const corrected = rewards(2000, true);
  expect(rewards(1999, true).cash).toBeGreaterThan(locked.cash);
  expect(corrected.cash).toBeLessThan(locked.cash);
  expect(corrected.reputation).toBeLessThan(locked.reputation);
});

it('rack-layout buys a wired replica and leaves a failed placement atomic', () => {
  const game = jump(4);
  const server = place(game, 'rack-server', 0, 0);
  const supply = place(game, 'datacenter-pdu', 0, 3);
  dispatch(game, {
    type: 'net/connect', net: 'power', from: { uid: server, side: 's' },
    to: { uid: supply, side: 'n' }, cells: [{ x: 0, y: 2 }],
  });
  dispatch(game, { type: 'ch2/saveBlueprint', name: 'Wired rack' });
  const copy = { type: 'ch3/replicateRack', name: 'Wired rack', x: 4, y: 0 };
  expect(game.dispatch(copy).ok).toBe(false);
  research(game, 'ch3-rack-replication');
  const cash = game.getState().resources.cash;
  game.advance(100);
  const flops = hw(game).metrics.usefulFlops;
  dispatch(game, copy);
  expect(game.getState().resources.cash).toBeLessThan(cash);
  expect(getNetworkState(game.getState())!.cables.at(-1)!.cells).toEqual([{ x: 4, y: 2 }]);
  game.advance(100);
  expect(hw(game).metrics.usefulFlops).toBeGreaterThan(flops);
  place(game, 'datacenter-pdu', 9, 3);
  const before = game.snapshot();
  expect(game.dispatch({ ...copy, x: 9 }).ok).toBe(false);
  expect(game.snapshot()).toBe(before);
});

it('virtualization uses shared pages with concurrent jobs and costs throughput on a single job', () => {
  const game = jump(4, GRID, WEB);
  place(game, 'datacenter-pdu', 0, 2);
  place(game, 'virtualization-host', 0, 0);
  const toggle = { type: 'ch3/setVirtualization', enabled: true };
  expect(game.dispatch(toggle).ok).toBe(false);
  research(game, 'ch3-virtualization');
  accept(game, GRID);
  const native = progress(game, GRID);
  dispatch(game, toggle);
  expect(progress(game, GRID)).toBeLessThan(native);
  accept(game, WEB);
  dispatch(game, { type: 'task/setWeight', taskId: WEB, weight: 0.25 });
  const grid = readTaskState(game.getState())!.active.find(({ taskId }) => taskId === GRID)!;
  for (let i = 0; i < 4_000 && grid.stageIndex === 0; i++) game.advance(100);
  expect(grid.stageIndex).toBe(1);
  const consolidated = progress(game, GRID);
  dispatch(game, { ...toggle, enabled: false });
  expect(progress(game, GRID)).toBeLessThan(consolidated);
});

it('facility-layout pays for new powered floor space and keeps it through save/load', () => {
  const game = jump(4);
  const expand = { type: 'ch3/expandFacility' };
  expect(game.dispatch(expand).ok).toBe(false);
  research(game, 'ch3-datacenter-grid');
  game.advance(100);
  const row = hw(game).h;
  const cash = game.getState().resources.cash;
  dispatch(game, expand);
  expect(game.getState().resources.cash).toBeLessThan(cash);
  const loaded = loadGame(game.snapshot(), CONTENT, createFullGameSystems(CONTENT));
  place(loaded, 'rack-server', 0, row + 1, 2);
  loaded.advance(100);
  expect(hw(loaded).metrics.usefulFlops).toBeGreaterThan(0);
});

it('grid-scheduling trades dispatch overhead for compute in a separate data island', () => {
  const game = jump(4, GRID);
  rack(game);
  const sw = fabric(game, 'san-array');
  rack(game, 8);
  accept(game, GRID);
  const toggle = { type: 'ch3/setGridScheduling', enabled: true };
  expect(game.dispatch(toggle).ok).toBe(false);
  const local = progress(game, GRID);
  research(game, 'ch3-grid-scheduler');
  dispatch(game, toggle);
  expect(progress(game, GRID)).toBeGreaterThan(local);
  dispatch(game, { type: 'hw/remove', uid: sw });
  const noFabric = progress(game, GRID);
  dispatch(game, { ...toggle, enabled: false });
  expect(progress(game, GRID)).toBeCloseTo(noFabric);
});

it('a Chapter 3 dev jump favors Beowulf on batch work and SMP on shared transactions', () => {
  const run = (architecture: 'beowulf-cluster' | 'smp') => {
    const game = jump(3, WEATHER, BANK);
    research(game, `ch3-${architecture}`);
    if (architecture === 'beowulf-cluster') {
      cluster(game, 4);
      research(game, 'ch3-cluster-scheduler');
      dispatch(game, { type: 'ch3/setClusterScheduling', enabled: true });
    } else {
      place(game, 'smp-server', 0, 0);
      place(game, 'datacenter-pdu', 0, 2);
    }
    accept(game, WEATHER);
    const batch = progress(game, WEATHER);
    dispatch(game, { type: 'task/hold', taskId: WEATHER });
    accept(game, BANK);
    return { batch, transactions: progress(game, BANK) };
  };
  const beowulf = run('beowulf-cluster');
  const smp = run('smp');
  expect(beowulf.batch).toBeGreaterThan(smp.batch);
  expect(smp.transactions).toBeGreaterThan(beowulf.transactions);
});
