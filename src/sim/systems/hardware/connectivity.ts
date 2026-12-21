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
  const pool: PowerSupply = { pool: 0, supplyW: 0 };
  return {
    prepare(layout) {
      supplyW = 0;
      for (const m of layout) supplyW += (m.stats.powerSupply ?? 0) * HW_TUNING.powerUnitW;
      pool.supplyW = supplyW;
    },
    powerSupplyFor() {
      return pool;
    },
    dataDistance: footprintDistance,
  };
}
