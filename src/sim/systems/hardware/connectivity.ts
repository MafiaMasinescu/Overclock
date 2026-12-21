import type { Connectivity, LayoutModule, PowerSupply } from './types';
import { HW_TUNING } from './tuning';

/** Minimum Manhattan distance between two footprints in cells; edge-adjacent footprints are 1 apart. */
export function footprintDistance(a: LayoutModule, b: LayoutModule): number {
  const dx = Math.max(0, a.x - (b.x + b.w - 1), b.x - (a.x + a.w - 1));
  const dy = Math.max(0, a.y - (b.y + b.h - 1), b.y - (a.y + a.h - 1));
  return dx + dy;
}

/**
 * Prototype-style connectivity: every module is wired to one global power pool, and data distance is the
 * nearest-footprint Manhattan distance. T1.2 swaps in a cable-network implementation of `Connectivity`.
 */
export function createProximityConnectivity(): Connectivity {
  let supplyW = 0;
  let w = 0;
  let h = 0;
  let modules: readonly LayoutModule[] = [];
  const pool: PowerSupply = { pool: 0, supplyW: 0 };
  return {
    prepare(layout, hw) {
      w = hw.w;
      h = hw.h;
      modules = layout;
      supplyW = 0;
      for (const m of layout) supplyW += (m.stats.powerSupply ?? 0) * HW_TUNING.powerUnitW;
      pool.supplyW = supplyW;
    },
    powerSupplyFor() {
      return pool;
    },
    dataDistance: footprintDistance,
    nearestMemoryDistances(memory) {
      const distances = new Int32Array(w * h).fill(-1);
      const queue: number[] = [];
      const visit = (cell: number, distance: number) => {
        if (distances[cell] !== -1) return;
        distances[cell] = distance;
        queue.push(cell);
      };
      for (const module of memory) {
        for (let y = module.y; y < module.y + module.h; y++) {
          for (let x = module.x; x < module.x + module.w; x++) visit(y * w + x, 0);
        }
      }
      for (let i = 0; i < queue.length; i++) {
        const cell = queue[i]!;
        const x = cell % w;
        const next = distances[cell]! + 1;
        if (x > 0) visit(cell - 1, next);
        if (x + 1 < w) visit(cell + 1, next);
        if (cell >= w) visit(cell - w, next);
        if (cell + w < distances.length) visit(cell + w, next);
      }
      const nearest = new Map<number, number>();
      if (queue.length === 0) return nearest;
      for (const module of modules) {
        let best = Infinity;
        for (let y = module.y; y < module.y + module.h; y++) {
          for (let x = module.x; x < module.x + module.w; x++) best = Math.min(best, distances[y * w + x]!);
        }
        nearest.set(module.uid, best);
      }
      return nearest;
    },
  };
}
