import type { ModuleDef, Side } from '../../../content/schema';
import { footprint } from '../hardware/layout';
import type { HardwareState, LayoutModule } from '../hardware/types';
import type { Cable, Net, Port } from './types';

export const SIDES = ['n', 'e', 's', 'w'] as const;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export interface Grid {
  w: number;
  h: number;
  modules: Map<number, LayoutModule>;
  occupied: (LayoutModule | undefined)[];
}

export function resolveLayout(hw: HardwareState, defs: ReadonlyMap<string, ModuleDef>): LayoutModule[] {
  const layout: LayoutModule[] = [];
  for (const placed of hw.modules) {
    const def = defs.get(placed.defId);
    if (def) layout.push({ ...placed, ...footprint(def, placed.rot), index: layout.length, def, stats: def.stats });
  }
  return layout;
}

export function buildGrid({ w, h }: { w: number; h: number }, layout: readonly LayoutModule[]): Grid {
  const occupied = new Array<LayoutModule | undefined>(w * h);
  for (const module of layout) {
    for (let y = module.y; y < module.y + module.h; y++) {
      for (let x = module.x; x < module.x + module.w; x++) occupied[y * w + x] = module;
    }
  }
  return { w, h, modules: new Map(layout.map((module) => [module.uid, module])), occupied };
}

export function cellIndex(grid: Grid, x: number, y: number): number {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < grid.w && y >= 0 && y < grid.h
    ? y * grid.w + x
    : -1;
}

export function neighbor(grid: Grid, cell: number, direction: number): number {
  const x = cell % grid.w + DX[direction]!;
  const y = Math.floor(cell / grid.w) + DY[direction]!;
  return x >= 0 && x < grid.w && y >= 0 && y < grid.h ? y * grid.w + x : -1;
}

export function hasPort(module: LayoutModule, net: Net, side: Side): boolean {
  const unrotated = (SIDES.indexOf(side) - module.rot + 4) % 4;
  return module.def.ports[net].includes(SIDES[unrotated]!);
}

export function portCells(grid: Grid, net: Net, port: Port): number[] {
  const module = grid.modules.get(port.uid);
  if (!module || !hasPort(module, net, port.side)) return [];
  const { x, y, w, h } = module;
  const horizontal = port.side === 'n' || port.side === 's';
  const cells: number[] = [];
  for (let i = 0; i < (horizontal ? w : h); i++) {
    const col = horizontal ? x + i : port.side === 'e' ? x + w : x - 1;
    const row = horizontal ? (port.side === 's' ? y + h : y - 1) : y + i;
    const cell = cellIndex(grid, col, row);
    if (cell >= 0) cells.push(cell);
  }
  return cells;
}

export function portsTouch(grid: Grid, net: Net, from: Port, to: Port): boolean {
  const direction = SIDES.indexOf(from.side);
  if (to.side !== SIDES[(direction + 2) % 4]) return false;
  const target = new Set(portCells(grid, net, to));
  return portCells(grid, net, from).some((cell) =>
    grid.occupied[cell]?.uid === to.uid && target.has(neighbor(grid, cell, (direction + 2) % 4)),
  );
}

/** Validates the path and reserves its cells in `used` only on success. */
export function reserveCable(grid: Grid, cable: Omit<Cable, 'id'>, used: Set<number>): boolean {
  const { from, to, cells, net } = cable;
  if (from.uid === to.uid || cells.length === 0 || cells.length > grid.occupied.length) return false;
  const path = new Set<number>();
  let prev = -1;
  for (const cell of cells) {
    if (!cell || typeof cell !== 'object') return false;
    const index = cellIndex(grid, cell.x, cell.y);
    if (index < 0 || grid.occupied[index] || used.has(index) || path.has(index)) return false;
    if (prev === -1) {
      if (!portCells(grid, net, from).includes(index)) return false;
    } else if (Math.abs(cell.x - prev % grid.w) + Math.abs(cell.y - Math.floor(prev / grid.w)) !== 1) {
      return false;
    }
    path.add(index);
    prev = index;
  }
  if (!portCells(grid, net, to).includes(prev)) return false;
  for (const cell of path) used.add(cell);
  return true;
}
