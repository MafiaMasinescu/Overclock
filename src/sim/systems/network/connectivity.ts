import { HW_TUNING } from '../hardware/tuning';
import type { Connectivity, HardwareState, PowerSupply } from '../hardware/types';
import { buildGrid, hasPort, portCells, reserveCable, SIDES } from './grid';
import type { Grid } from './grid';
import type { Cable, Net } from './types';

type Links = Map<number, { uid: number; distance: number }[]>;

export interface NetworkGraph {
  links: Links;
  used: Set<number>;
}

function addLink(links: Links, from: number, to: number, distance: number): void {
  links.get(from)!.push({ uid: to, distance });
  links.get(to)!.push({ uid: from, distance });
}

export function addCableLink(graph: NetworkGraph, cable: Omit<Cable, 'id'>, grid: Grid): boolean {
  if (!reserveCable(grid, cable, graph.used)) return false;
  // Distance counts grid steps, including the step from the last cable cell into the destination.
  addLink(graph.links, cable.from.uid, cable.to.uid, cable.cells.length + 1);
  return true;
}

export function buildGraph(grid: Grid, cables: readonly Cable[], net: Net): NetworkGraph {
  const graph: NetworkGraph = { links: new Map(), used: new Set() };
  for (const uid of grid.modules.keys()) graph.links.set(uid, []);
  for (const { uid } of grid.modules.values()) {
    const adjacent = new Set<number>();
    for (const [direction, side] of SIDES.entries()) {
      const opposite = SIDES[(direction + 2) % 4]!;
      for (const cell of portCells(grid, net, { uid, side })) {
        const other = grid.occupied[cell];
        if (other && other.uid > uid && hasPort(other, net, opposite)) adjacent.add(other.uid);
      }
    }
    for (const other of adjacent) addLink(graph.links, uid, other, 1);
  }
  for (const cable of cables) {
    if (cable.net === net) addCableLink(graph, cable, grid);
  }
  return graph;
}

export function component(links: Links, start: number): Set<number> {
  const seen = new Set([start]);
  for (const uid of seen) {
    for (const link of links.get(uid)!) seen.add(link.uid);
  }
  return seen;
}

/** Multi-source Dijkstra over weighted links. Modules internally join their ports on the same net. */
function distancesFrom(links: Links, starts: readonly number[]): Map<number, number> {
  const pending = new Map(starts.filter((uid) => links.has(uid)).map((uid) => [uid, 0]));
  const distances = new Map<number, number>();
  while (pending.size > 0) {
    let nearest = 0;
    let shortest = Infinity;
    for (const [uid, distance] of pending) {
      if (distance < shortest) {
        nearest = uid;
        shortest = distance;
      }
    }
    pending.delete(nearest);
    distances.set(nearest, shortest);
    for (const { uid, distance } of links.get(nearest)!) {
      const next = shortest + distance;
      if (!distances.has(uid) && next < (pending.get(uid) ?? Infinity)) pending.set(uid, next);
    }
  }
  return distances;
}

const UNPOWERED: PowerSupply = { pool: -1, supplyW: 0 };

/** Pass a cable reader for detached layouts, or use `createNetworkSystem(...).connectivity` in the engine. */
export function createNetworkConnectivity(readCables: (state: HardwareState) => readonly Cable[] = () => []): Connectivity {
  const pools = new Map<number, PowerSupply>();
  const distances = new Map<number, Map<number, number>>();
  let data: Links = new Map();
  return {
    prepare(layout, hw) {
      const grid = buildGrid(hw, layout);
      const cables = readCables(hw);
      const power = buildGraph(grid, cables, 'power').links;
      data = buildGraph(grid, cables, 'data').links;
      pools.clear();
      distances.clear();

      let pool = 0;
      for (const { uid } of layout) {
        if (pools.has(uid)) continue;
        const connected = component(power, uid);
        let supplyW = 0;
        for (const member of connected) supplyW += (grid.modules.get(member)!.stats.powerSupply ?? 0) * HW_TUNING.powerUnitW;
        const supply = supplyW > 0 ? { pool: pool++, supplyW } : UNPOWERED;
        for (const member of connected) pools.set(member, supply);
      }
    },
    powerSupplyFor: (module) => pools.get(module.uid) ?? UNPOWERED,
    nearestMemoryDistances: (memory) => distancesFrom(data, memory.map(({ uid }) => uid)),
    dataDistance(compute, memory) {
      if (!data.has(compute.uid)) return Infinity;
      let from = distances.get(compute.uid);
      if (!from) {
        from = distancesFrom(data, [compute.uid]);
        distances.set(compute.uid, from);
      }
      return from.get(memory.uid) ?? Infinity;
    },
  };
}
