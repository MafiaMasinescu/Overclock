import type { ModuleDef } from '../../../content/schema';
import type { HardwareState, PlacedModule } from './types';
import { HW_TUNING } from './tuning';
import { emptyMetrics } from './metrics';

export function footprint(def: ModuleDef, rot: number): { w: number; h: number } {
  return rot % 2 === 0 ? { w: def.size.w, h: def.size.h } : { w: def.size.h, h: def.size.w };
}

export function createHardwareState(opts: { w?: number; h?: number; ambientC?: number } = {}): HardwareState {
  const w = opts.w ?? HW_TUNING.defaultGrid.w;
  const h = opts.h ?? HW_TUNING.defaultGrid.h;
  const ambientC = opts.ambientC ?? HW_TUNING.ambientC;
  return {
    w,
    h,
    ambientC,
    modules: [],
    nextUid: 1,
    layoutRev: 0,
    temps: new Array<number>(w * h).fill(ambientC),
    profile: 'balanced',
    manual: { freq: 1, volt: 1 },
    thermalProtection: true,
    offline: false,
    shutdownTimer: 0,
    inputs: { load: 1, memoryDemand: 0 },
    metrics: emptyMetrics(),
  };
}

export type FitResult = { ok: true } | { ok: false; error: string };

/** Bounds and overlap check for a footprint; `ignoreUid` skips one module (for rotating in place). */
export function checkFit(
  hw: HardwareState,
  defs: ReadonlyMap<string, ModuleDef>,
  def: ModuleDef,
  x: number,
  y: number,
  rot: number,
  ignoreUid?: number,
): FitResult {
  const { w, h } = footprint(def, rot);
  if (x < 0 || y < 0 || x + w > hw.w || y + h > hw.h) return { ok: false, error: 'out of bounds' };
  for (const m of hw.modules) {
    if (m.uid === ignoreUid) continue;
    const other = defs.get(m.defId);
    if (!other) continue;
    const f = footprint(other, m.rot);
    if (x < m.x + f.w && m.x < x + w && y < m.y + f.h && m.y < y + h) return { ok: false, error: 'cells occupied' };
  }
  return { ok: true };
}

export function findModule(hw: HardwareState, uid: unknown): PlacedModule | undefined {
  return hw.modules.find((m) => m.uid === uid);
}
