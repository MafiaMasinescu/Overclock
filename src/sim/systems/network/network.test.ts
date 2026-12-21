import { performance } from 'node:perf_hooks';
import { describe, expect, it, vi } from 'vitest';
import type { ModuleDef, ModulePorts, ModuleStats, Side } from '../../../content/schema';
import { createGame, loadGame } from '../../index';
import { createHardwareSystem, HW_TUNING } from '../hardware';
import type { HardwareState } from '../hardware/types';
import { resolveLayout } from './grid';
import { createNetworkConnectivity, createNetworkSystem, getNetworkState, reconcile } from './index';
import type { Cable, NetworkCommand } from './index';

const SIDES = ['n', 'e', 's', 'w'] as const;
const ALL_PORTS = { power: SIDES, data: SIDES };
const CONTENT = { eras: [{ id: 'test', chapter: 0, startYear: 1946, endYear: 1950, daysPerSecond: 1 }] };

function def(id: string, stats: ModuleStats = {}, ports: ModulePorts = ALL_PORTS, w = 1, h = 1): ModuleDef {
  return { id, stats, ports, size: { w, h }, nameKey: id, descKey: id, chapter: 0, era: 'test',
    rotatable: true, cost: 0, upkeepPerMin: 0, tags: [], unlockedBy: null };
}

const PSU = def('psu', { powerSupply: 10 });
const CPU = def('cpu', { powerDraw: 2, compute: 1 });
const RAM = def('ram', { memory: 1 });
const WALL = def('wall', {}, { power: [], data: [] });
const DEFAULT_DEFS = [PSU, CPU, RAM, WALL];

function fixture(defs = DEFAULT_DEFS, w = 7, h = 5, costPerCell = 2) {
  const network = createNetworkSystem(defs, { costPerCell });
  const systems = [network, createHardwareSystem(defs, { connectivity: network.connectivity, grid: { w, h } })];
  const game = createGame(1, CONTENT, systems);
  expect(game.dispatch({ type: 'dev/enable' }).ok).toBe(true);
  expect(game.dispatch({ type: 'dev/addResources', cash: 1000 }).ok).toBe(true);

  return {
    game, network, systems,
    place(defId: string, x: number, y: number, rot = 0) {
      expect(game.dispatch({ type: 'hw/place', defId, x, y, rot }).ok).toBe(true);
    },
    layout: () => resolveLayout(game.getState().systems.hardware as HardwareState, new Map(defs.map((d) => [d.id, d]))),
    hardware: () => game.getState().systems.hardware as HardwareState,
    cables: () => getNetworkState(game.getState())?.cables ?? [],
    cash: () => game.getState().resources.cash,
    dispatch: (cmd: NetworkCommand) => game.dispatch(cmd),
  };
}

const port = (uid: number, side: Side) => ({ uid, side });

describe('hardware cable networks', () => {
  it('auto-connects facing ports on rotated multi-cell edges and keeps the nets separate', () => {
    const source = def('source', { powerSupply: 4 }, { power: ['n'], data: ['s'] }, 2, 1);
    const receiver = def('receiver', { compute: 1 }, { power: ['w'], data: ['w'] });
    const f = fixture([source, receiver]);
    f.place('source', 1, 1, 1);
    f.place('receiver', 2, 2);
    f.game.advance(100);
    const [a, b] = f.layout();
    expect(f.network.connectivity.powerSupplyFor(b!)).toEqual({ pool: 0, supplyW: 4 * HW_TUNING.powerUnitW });
    expect(f.network.connectivity.dataDistance(a!, b!)).toBe(Infinity);
    expect(f.cables()).toEqual([]);

    expect(f.game.dispatch({ type: 'hw/rotate', uid: 2 }).ok).toBe(true);
    f.game.advance(100);
    expect(f.network.connectivity.powerSupplyFor(b!).pool).toBe(-1);
  });

  it('takes the shortest detour around hardware and breaks route ties deterministically', () => {
    const run = () => {
      const f = fixture();
      f.place('cpu', 1, 2);
      f.place('ram', 5, 2);
      f.place('wall', 3, 2);
      expect(f.dispatch({ type: 'net/autoRoute', net: 'data', from: port(1, 'e'), to: port(2, 'w') }).ok).toBe(true);
      f.game.advance(100);
      const [cpu, ram] = f.layout();
      expect(f.network.connectivity.dataDistance(cpu!, ram!)).toBe(6);
      expect(f.network.connectivity.powerSupplyFor(cpu!).pool).toBe(-1);
      return f.cables()[0]!.cells;
    };
    const path = run();
    expect(path).toEqual([{ x: 2, y: 2 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 2 }]);
    expect(run()).toEqual(path);
  });

  it('splits power pools immediately on the next physics tick after removing a cable', () => {
    const f = fixture();
    f.place('psu', 0, 0);
    f.place('cpu', 1, 0);
    f.place('psu', 4, 0);
    const route = { type: 'net/connect', net: 'power', from: port(2, 'e'), to: port(3, 'w'),
      cells: [{ x: 2, y: 0 }, { x: 3, y: 0 }] } as const;
    expect(f.dispatch({ ...route, cells: [...route.cells] }).ok).toBe(true);
    f.game.advance(100);
    const [a, cpu, b] = f.layout();
    const supply = (module: typeof cpu) => f.network.connectivity.powerSupplyFor(module!);
    expect(supply(cpu)).toEqual({ pool: supply(b).pool, supplyW: 20 * HW_TUNING.powerUnitW });
    expect(f.dispatch({ type: 'net/remove', id: f.cables()[0]!.id }).ok).toBe(true);
    f.game.advance(100);
    expect(supply(cpu)).toEqual(supply(a));
    expect(supply(cpu).supplyW).toBe(10 * HW_TUNING.powerUnitW);
    expect(supply(cpu).pool).not.toBe(supply(b).pool);
  });

  it('gets the shortest data distance across alternative links and returns Infinity when disconnected', () => {
    const f = fixture();
    f.place('cpu', 0, 1);
    f.place('ram', 0, 2);
    f.place('ram', 4, 2);
    const [cpu, adjacent, distant] = f.layout();
    const connectivity = createNetworkConnectivity(f.cables);
    const prepare = () => connectivity.prepare(f.layout(), f.hardware());
    const route = (from: ReturnType<typeof port>, to: ReturnType<typeof port>) =>
      expect(f.dispatch({ type: 'net/autoRoute', net: 'data', from, to }).ok).toBe(true);

    prepare();
    expect(connectivity.dataDistance(cpu!, adjacent!)).toBe(1);
    expect(connectivity.dataDistance(cpu!, distant!)).toBe(Infinity);
    route(port(1, 'n'), port(3, 'n'));
    route(port(2, 'e'), port(3, 'w'));
    prepare();
    expect(connectivity.dataDistance(cpu!, distant!)).toBe(5);
  });

  it('compiles one weighted nearest-memory traversal for all processors', () => {
    const f = fixture();
    f.place('cpu', 1, 1);
    f.place('ram', 1, 4);
    f.place('ram', 5, 1);
    f.place('cpu', 5, 4);
    f.place('cpu', 0, 3); // Disconnected.
    for (const [from, to, side, opposite] of [
      [1, 2, 's', 'n'], [1, 3, 'e', 'w'], [4, 3, 'n', 's'],
    ] as const) {
      expect(f.dispatch({ type: 'net/autoRoute', net: 'data', from: port(from, side), to: port(to, opposite) }).ok).toBe(true);
    }
    const connect = f.network.connectivity;
    const nearest = vi.spyOn(connect, 'nearestMemoryDistances');
    const pair = vi.spyOn(connect, 'dataDistance');
    f.game.advance(200);
    expect(nearest).toHaveBeenCalledTimes(1);
    expect(pair).not.toHaveBeenCalled();
    const distances = nearest.mock.results[0]!.value as ReadonlyMap<number, number>;
    expect([distances.get(1), distances.get(4), distances.get(5)]).toEqual([3, 3, undefined]);
  });

  it('reconciles removed and moved endpoints without modifying state', () => {
    const f = fixture([CPU, RAM, def('tall', { powerSupply: 4 }, ALL_PORTS, 1, 2)]);
    f.place('tall', 0, 0);
    f.place('cpu', 2, 1);
    f.place('ram', 4, 1);
    expect(f.dispatch({ type: 'net/autoRoute', net: 'power', from: port(1, 'e'), to: port(2, 'w') }).ok).toBe(true);
    expect(f.dispatch({ type: 'net/autoRoute', net: 'data', from: port(2, 'e'), to: port(3, 'w') }).ok).toBe(true);
    f.game.advance(100);
    expect(f.game.dispatch({ type: 'hw/remove', uid: 3 }).ok).toBe(true);
    // Simulates a move keeping the existing cable against the same side of the footprint.
    f.hardware().modules[0]!.y++;
    const before = f.game.snapshot();
    const result = reconcile(f.game.getState());
    expect(f.game.snapshot()).toBe(before);
    expect(result.removedIds).toEqual([1, 2]);
    expect(result.network?.cables).toEqual([]);
    expect(result.events).toEqual([
      { kind: 'net/route-lost', tick: 1, data: { id: 1, net: 'power' } },
      { kind: 'net/route-lost', tick: 1, data: { id: 2, net: 'data' } },
    ]);
    f.game.advance(100);
    expect(f.cables()).toEqual([]);
    expect(f.game.getState().eventLog.filter((event) => event.kind === 'net/route-lost')).toHaveLength(2);
  });

  it('invalidates routes occupied by a newly placed module and preserves others', () => {
    const f = fixture();
    f.place('cpu', 0, 1);
    f.place('ram', 4, 1);
    f.place('psu', 0, 4);
    expect(f.dispatch({ type: 'net/autoRoute', net: 'data', from: port(1, 'e'), to: port(2, 'w') }).ok).toBe(true);
    expect(f.dispatch({ type: 'net/autoRoute', net: 'power', from: port(1, 's'), to: port(3, 'n') }).ok).toBe(true);
    f.place('wall', 2, 1);
    expect(f.network.reconcile(f.game.getState()).removedIds).toEqual([1]);
    f.game.advance(100);
    expect(f.cables().map((cable) => cable.id)).toEqual([2]);
  });

  it('validates explicit paths, charges per cell and refunds half the paid price', () => {
    const f = fixture();
    f.place('cpu', 0, 1);
    f.place('ram', 4, 1);
    f.place('wall', 2, 2);
    const cells = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }];
    const cmd = { type: 'net/connect', net: 'data', from: port(1, 'e'), to: port(2, 'w'), cells } as const;
    expect(f.dispatch({ ...cmd, cells: [cells[0]!, cells[2]!] }).ok).toBe(false);
    expect(f.dispatch({ ...cmd, cells: [cells[0]!, cells[1]!, { x: 2, y: 2 }, cells[1]!, cells[2]!] }).ok).toBe(false);
    expect(f.dispatch({ ...cmd, cells: [cells[0]!, cells[1]!, cells[0]!, cells[1]!, cells[2]!] }).ok).toBe(false);
    expect(f.dispatch({ ...cmd, from: port(1, 'n') }).ok).toBe(false);
    expect(f.cash()).toBe(1000);
    expect(f.dispatch(cmd).ok).toBe(true);
    expect(f.cash()).toBe(994);
    expect(f.dispatch(cmd).ok).toBe(false);
    expect(f.dispatch({ ...cmd, net: 'power' }).ok).toBe(true);
    cells[0]!.x = 0;
    expect(f.cables()[0]!.cells[0]).toEqual({ x: 1, y: 1 });
    expect(f.cash()).toBe(988);
    expect(f.dispatch({ type: 'net/remove', id: 1 }).ok).toBe(true);
    expect(f.cash()).toBe(991);
    expect(f.dispatch({ type: 'net/remove', id: 1 }).ok).toBe(false);
    expect(f.cash()).toBe(991);
    expect(f.game.dispatch({ type: 'dev/addResources', cash: -990 }).ok).toBe(true);
    expect(f.dispatch({ ...cmd, cells: f.cables()[0]!.cells }).ok).toBe(false);
    expect(f.cash()).toBe(1);
  });

  it('routes to the nearest reachable targets, skips existing connections and supports the auto-routing toggle', () => {
    const f = fixture(DEFAULT_DEFS, 10, 5);
    f.place('cpu', 3, 2);
    f.place('psu', 2, 2);
    f.place('psu', 8, 2);
    f.place('ram', 6, 2);
    f.place('ram', 3, 4);
    expect(f.dispatch({ type: 'net/autoRouteAll' }).ok).toBe(true);
    expect(f.cables().map(({ from, to, net }) => [from.uid, to.uid, net])).toEqual([[1, 5, 'data']]);
    const cash = f.cash();
    expect(f.dispatch({ type: 'net/autoRouteAll' }).ok).toBe(true);
    expect(f.cash()).toBe(cash);

    expect(f.dispatch({ type: 'net/setAutoRouting', on: true }).ok).toBe(true);
    f.place('cpu', 8, 4);
    f.game.advance(100);
    expect(f.cables().filter(({ from }) => from.uid === 6)).toHaveLength(2);
    expect(f.dispatch({ type: 'net/setAutoRouting', on: false }).ok).toBe(true);
    f.place('cpu', 0, 0);
    f.game.advance(100);
    expect(f.cables().some(({ from }) => from.uid === 7)).toBe(false);
  });

  it('can extend a supplied component when the source has no free exits', () => {
    const source = def('source', { powerSupply: 10 }, { power: ['e'], data: [] });
    const f = fixture([CPU, source]);
    f.place('source', 0, 0);
    f.place('cpu', 2, 0);
    f.place('cpu', 5, 0);
    expect(f.dispatch({ type: 'net/autoRouteAll' }).ok).toBe(true);
    expect(f.cables().map(({ from, to }) => [from.uid, to.uid])).toEqual([[2, 1], [3, 2]]);
    f.game.advance(100);
    const [, first, second] = f.layout();
    expect(f.network.connectivity.powerSupplyFor(first!)).toEqual(f.network.connectivity.powerSupplyFor(second!));
    expect(f.hardware().metrics.factors.power).toBe(1);
  });

  it('restores cables and uses them on the first tick of a loaded game', () => {
    const f = fixture();
    f.place('cpu', 0, 0);
    f.place('psu', 3, 0);
    expect(f.dispatch({ type: 'net/autoRoute', net: 'power', from: port(1, 'e'), to: port(2, 'w') }).ok).toBe(true);
    const loaded = loadGame(f.game.snapshot(), CONTENT, f.systems);
    loaded.advance(100);
    expect((loaded.getState().systems.hardware as HardwareState).metrics.factors.power).toBe(1);
    expect(getNetworkState(loaded.getState())?.cables).toEqual(f.cables());
  });

  it('preserves a manual removal across reload with auto-routing enabled', () => {
    const f = fixture();
    f.place('cpu', 0, 0);
    f.place('psu', 3, 0);
    expect(f.dispatch({ type: 'net/setAutoRouting', on: true }).ok).toBe(true);
    expect(f.dispatch({ type: 'net/remove', id: 1 }).ok).toBe(true);
    const loaded = loadGame(f.game.snapshot(), CONTENT, f.systems);
    loaded.advance(100);
    expect(getNetworkState(loaded.getState())?.cables).toEqual([]);
  });

  it('auto-routes a 24×16 grid with 40 modules in under 20 ms', () => {
    const timings: number[] = [];
    let expected: Cable[] | undefined;
    for (let trial = 0; trial < 7; trial++) {
      const f = fixture(DEFAULT_DEFS, 24, 16, 0);
      for (const y of [2, 10]) {
        for (const x of [0, 5, 10, 15, 20]) {
          f.place('psu', x, y);
          f.place('cpu', x + 2, y);
          f.place('ram', x + 2, y + 2);
          f.place('cpu', x, y + 2);
        }
      }
      const start = performance.now();
      const result = f.dispatch({ type: 'net/autoRouteAll' });
      timings.push(performance.now() - start);
      expect(result.ok).toBe(true);
      expect(f.cables()).toHaveLength(40);
      expected ??= f.cables();
      expect(f.cables()).toEqual(expected);
    }
    const median = timings.sort((a, b) => a - b)[3]!;
    expect(median, `autoRouteAll median: ${median.toFixed(2)} ms`).toBeLessThan(20);
  });
});
