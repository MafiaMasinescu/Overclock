import { it } from 'vitest';
import { CH0_MODULES } from '../../../content/ch0/modules';
import { evaluateLayout } from './evaluate';
import type { PlacedModule } from './types';

const defs = CH0_MODULES;
let uid = 1;
const P = (defId: string, x: number, y: number, rot = 0): PlacedModule => ({ uid: uid++, defId, x, y, rot });
it('explore', () => {
  const tubes = (n: number) => Array.from({ length: n }, (_, i) => P('ch0-tube-bank', 1 + (i % 3), 1 + Math.floor(i / 3)));
  const base = (n: number, extra: PlacedModule[] = []) => [P('ch0-generator', 0, 0), P('ch0-generator', 0, 1), P('ch0-generator', 0, 2), P('ch0-generator', 0, 3), P('ch0-generator', 0, 4), P('ch0-generator', 0, 5), P('ch0-generator', 0, 6), ...tubes(n), P('ch0-drum', 5, 1), P('ch0-drum', 5, 3), ...extra];
  const layouts: Record<string, PlacedModule[]> = {
    t4: base(4), t6: base(6), t6fan: base(6, [P('ch0-fan', 4, 1), P('ch0-fan', 4, 2)]), t9: base(9),
  };
  for (const [name, l] of Object.entries(layouts)) {
    for (const mode of ['eco', 'balanced', 'boost'] as const) {
      const r = evaluateLayout(l, { mode }, defs, { memoryDemand: 0 }, 240);
      const m = r.final;
      console.log(name, mode, 'theo', m.theoreticalFlops.toFixed(0), 'use', m.usefulFlops.toFixed(0), JSON.stringify(Object.fromEntries(Object.entries(m.factors).map(([k, v]) => [k, +v.toFixed(2)]))), 'T', m.maxTempC.toFixed(0), 'P', m.powerDemandW, '/', m.powerSupplyW, m.limitingFactor, 'sd', r.shutdowns);
    }
  }
});
