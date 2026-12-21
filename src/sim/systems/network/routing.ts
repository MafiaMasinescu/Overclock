import { neighbor, portCells, SIDES } from './grid';
import type { Grid } from './grid';
import type { Cable, Net, Port } from './types';

export type Exits = Map<number, Port>;

export function addExits(exits: Exits, grid: Grid, net: Net, port: Port): void {
  for (const cell of portCells(grid, net, port)) {
    if (!grid.occupied[cell] && !exits.has(cell)) exits.set(cell, port);
  }
}

/** Multi-source BFS. Start insertion order and N/E/S/W neighbor order break ties. */
export function shortestRoute(grid: Grid, net: Net, from: Exits, to: Exits, used: ReadonlySet<number>): Omit<Cable, 'id'> | undefined {
  if (from.size === 0 || to.size === 0) return;
  const prev = new Int32Array(grid.occupied.length).fill(-2);
  const queue = new Int32Array(prev.length);
  let tail = 0;
  for (const cell of from.keys()) {
    if (used.has(cell)) continue;
    prev[cell] = -1;
    queue[tail++] = cell;
  }

  for (let head = 0; head < tail; head++) {
    let cell = queue[head]!;
    const target = to.get(cell);
    if (target) {
      const cells = [];
      while (true) {
        cells.push({ x: cell % grid.w, y: Math.floor(cell / grid.w) });
        const parent = prev[cell]!;
        if (parent === -1) return { net, from: from.get(cell)!, to: target, cells: cells.reverse() };
        cell = parent;
      }
    }
    for (let direction = 0; direction < SIDES.length; direction++) {
      const next = neighbor(grid, cell, direction);
      if (next < 0 || prev[next] !== -2 || grid.occupied[next] || used.has(next)) continue;
      prev[next] = cell;
      queue[tail++] = next;
    }
  }
}
