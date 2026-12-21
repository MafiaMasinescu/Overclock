/**
 * Balance audit helpers: a "plausible good" layout per generation and the physics measurement of it.
 * Uses the real hardware physics (`evaluateLayout`) with the default ideal wiring (one power pool,
 * Manhattan data distance). Ports and cables are NOT checked: this is an upper bound on what wiring allows.
 */
import type { ModuleDef } from '../../src/content/schema';
import { evaluateLayout } from '../../src/sim/systems/hardware/evaluate';
import type { EvaluationResult } from '../../src/sim/systems/hardware/evaluate';
import { footprint } from '../../src/sim/systems/hardware/layout';
import { memoryCapMultiple } from '../../src/sim/systems/hardware/physics';
import { HW_TUNING as T } from '../../src/sim/systems/hardware/tuning';
import type { PlacedModule } from '../../src/sim/systems/hardware/types';

export const GRID_W = T.defaultGrid.w;
export const GRID_H = T.defaultGrid.h;
export const GRID_CELLS = GRID_W * GRID_H;
/** Share of the grid that counts as "too much" for one purpose (task brief: > 40 %). */
export const GRID_LIMIT = 0.4;
/** Simulated seconds for steady-state checks, and the integration step used for them (faster than the 0.1 s tick). */
export const SIM_SECONDS = 180;
export const SIM_DT = 0.5;

export const cellsOf = (d: ModuleDef): number => d.size.w * d.size.h;
export const drawW = (d: ModuleDef): number => (d.stats.powerDraw ?? 0) * T.powerUnitW;
export const supplyW = (d: ModuleDef): number => (d.stats.powerSupply ?? 0) * T.powerUnitW;
/** Supply role = a power or facility module. A supply on any other role (e.g. a control module) is an oddity, not a plant. */
const SUPPLY_ROLE_TAGS = ['power', 'facility', 'generation'];
export const hasSupplyRole = (d: ModuleDef): boolean => d.tags.some((t) => SUPPLY_ROLE_TAGS.includes(t));
export const isSupply = (d: ModuleDef): boolean => (d.stats.powerSupply ?? 0) > 0 && hasSupplyRole(d);
export const isCompute = (d: ModuleDef): boolean => (d.stats.compute ?? 0) > 0;
export const isMemory = (d: ModuleDef): boolean => (d.stats.memory ?? 0) > 0;
export const isCooling = (d: ModuleDef): boolean => (d.stats.cooling ?? 0) > 0;

/** Sum of 1/(1+d) over every cell within Manhattan radius `r` of the footprint (d = 0 inside it). */
export function coolingReach(d: ModuleDef): number {
  const r = Math.max(0, Math.floor(d.stats.coolingRadius ?? 0));
  const fw = d.size.w;
  const fh = d.size.h;
  let sum = 0;
  for (let y = -r; y < fh + r; y++) {
    for (let x = -r; x < fw + r; x++) {
      const dx = x < 0 ? -x : x > fw - 1 ? x - (fw - 1) : 0;
      const dy = y < 0 ? -y : y > fh - 1 ? y - (fh - 1) : 0;
      if (dx + dy <= r) sum += 1 / (1 + dx + dy);
    }
  }
  return sum;
}

/** Best module per role by density (per cell) among the available ones. */
export interface Kit {
  C?: ModuleDef;
  M?: ModuleDef;
  K?: ModuleDef;
  S?: ModuleDef;
}

function best(list: readonly ModuleDef[], score: (d: ModuleDef) => number): ModuleDef | undefined {
  let pick: ModuleDef | undefined;
  let top = -Infinity;
  for (const d of list) {
    const s = score(d);
    if (s > top) {
      top = s;
      pick = d;
    }
  }
  return pick;
}

/**
 * Densest affordable module per role. Compute may use the whole budget; memory and cooling at most 40 % of it each.
 * With no budget (Infinity) every available module is a candidate.
 */
export function pickKit(avail: readonly ModuleDef[], budget = Number.POSITIVE_INFINITY): Kit {
  const affordable = (list: ModuleDef[], share: number) => list.filter((d) => d.cost <= share * budget);
  return {
    C: best(affordable(avail.filter(isCompute), 1), (d) => d.stats.compute! / cellsOf(d)),
    M: best(affordable(avail.filter(isMemory), 0.6), (d) => d.stats.memory! / cellsOf(d)),
    K: best(affordable(avail.filter(isCooling), 0.6), (d) => (d.stats.cooling! * coolingReach(d)) / cellsOf(d)),
    S: best(affordable(avail.filter(isSupply), 1), (d) => supplyW(d) / cellsOf(d)),
  };
}

export interface Counts {
  nC: number;
  nM: number;
  nK: number;
  nS: number;
}

/**
 * Compute and supply counts that maximise useful compute for fixed memory and cooling counts (ideal wiring).
 * `budget` caps the total cash of the layout (module costs).
 */
export function searchCounts(
  kit: Kit,
  nM: number,
  nK: number,
  budget = Number.POSITIVE_INFINITY,
  onlyNC?: number,
): Counts & { useful: number } {
  const { C, M, K, S } = kit;
  const fixedCells = (M ? nM * cellsOf(M) : 0) + (K ? nK * cellsOf(K) : 0);
  const fixedDraw = (M ? nM * drawW(M) : 0) + (K ? nK * drawW(K) : 0);
  const fixedCost = (M ? nM * M.cost : 0) + (K ? nK * K.cost : 0);
  let best = { nC: 0, nM, nK, nS: 0, useful: 0 };
  if (!C || fixedCost > budget) return best;
  const cc = cellsOf(C);
  const first = onlyNC ?? 0;
  for (let nC = first; (onlyNC === undefined || nC === first) && nC * cc + fixedCells <= GRID_CELLS && fixedCost + nC * C.cost <= budget; nC++) {
    const maxS = S ? Math.floor((GRID_CELLS - fixedCells - nC * cc) / cellsOf(S)) : 0;
    for (let nS = 0; nS <= maxS && fixedCost + nC * C.cost + (S ? nS * S.cost : 0) <= budget; nS++) {
      const demand = nC * drawW(C) + fixedDraw;
      const supply = S ? nS * supplyW(S) : 0;
      const pf = demand > 0 ? Math.min(1, supply / demand) : 1;
      const useful = nC * C.stats.compute! * pf;
      if (useful > best.useful) best = { nC, nM, nK, nS, useful };
    }
  }
  return best;
}

/** Interleaves groups so that each type is spread over the placement order (keeps memory near compute). */
function interleave(groups: { defs: ModuleDef[] }[]): ModuleDef[] {
  const out: ModuleDef[] = [];
  const used = groups.map(() => 0);
  const total = groups.reduce((s, g) => s + g.defs.length, 0);
  while (out.length < total) {
    let pick = -1;
    let low = Infinity;
    groups.forEach((g, i) => {
      if (used[i]! >= g.defs.length) return;
      const ratio = used[i]! / g.defs.length;
      if (ratio < low) {
        low = ratio;
        pick = i;
      }
    });
    const g = groups[pick]!;
    out.push(g.defs[used[pick]!]!);
    used[pick]! += 1;
  }
  return out;
}

export interface Packed {
  placed: PlacedModule[];
  unplaced: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * First-fit row-major packing; rotatable modules may take either orientation.
 * With an `anchor`, each module takes the free spot closest to it. `reserved` cells are never used.
 */
export function pack(seq: readonly ModuleDef[], anchor?: Rect, reserved: readonly Rect[] = []): Packed {
  const occ = new Uint8Array(GRID_CELLS);
  for (const r of reserved) {
    for (let yy = r.y; yy < r.y + r.h; yy++) {
      for (let xx = r.x; xx < r.x + r.w; xx++) occ[yy * GRID_W + xx] = 1;
    }
  }
  const placed: PlacedModule[] = [];
  let unplaced = 0;
  let uid = 1;
  for (const def of seq) {
    const rots = def.rotatable ? [0, 1] : [0];
    let spot: { x: number; y: number; rot: number } | undefined;
    let spotScore = Infinity;
    for (const rot of rots) {
      const fp = footprint(def, rot);
      for (let y = 0; y + fp.h <= GRID_H; y++) {
        for (let x = 0; x + fp.w <= GRID_W; x++) {
          let free = true;
          for (let yy = y; free && yy < y + fp.h; yy++) {
            for (let xx = x; xx < x + fp.w; xx++) {
              if (occ[yy * GRID_W + xx]) {
                free = false;
                break;
              }
            }
          }
          if (!free) continue;
          // Without an anchor the first free spot wins; with one, the closest to the anchor.
          const score = anchor
            ? Math.abs(x + fp.w / 2 - (anchor.x + anchor.w / 2)) + Math.abs(y + fp.h / 2 - (anchor.y + anchor.h / 2))
            : y * GRID_W + x;
          if (score < spotScore) {
            spotScore = score;
            spot = { x, y, rot };
          }
          if (!anchor) break;
        }
        if (!anchor && spot) break;
      }
      if (!anchor && spot) break;
    }
    if (!spot) {
      unplaced += 1;
      continue;
    }
    const fp = footprint(def, spot.rot);
    for (let yy = spot.y; yy < spot.y + fp.h; yy++) {
      for (let xx = spot.x; xx < spot.x + fp.w; xx++) occ[yy * GRID_W + xx] = 1;
    }
    placed.push({ uid: uid++, defId: def.id, x: spot.x, y: spot.y, rot: spot.rot });
  }
  return { placed, unplaced };
}

export interface Build {
  counts: Counts;
  placed: PlacedModule[];
  defs: ModuleDef[];
  unplaced: number;
}

export function build(kit: Kit, counts: Counts): Build {
  const groups = [
    { defs: kit.C ? Array.from({ length: counts.nC }, () => kit.C!) : [] },
    { defs: kit.M ? Array.from({ length: counts.nM }, () => kit.M!) : [] },
    { defs: kit.K ? Array.from({ length: counts.nK }, () => kit.K!) : [] },
    { defs: kit.S ? Array.from({ length: counts.nS }, () => kit.S!) : [] },
  ];
  const seq = interleave(groups);
  const packed = pack(seq);
  return { counts, placed: packed.placed, defs: [...new Set(seq)], unplaced: packed.unplaced };
}

export interface Measure {
  /** Average over the run (no memory pressure, so `contrib` is the compute before the memory cap). */
  contrib: number;
  nominal: number;
  thermal: number;
  power: number;
  interconnect: number;
  stability: number;
  pf: number;
  supplyW: number;
  demandW: number;
  peakC: number;
  shutdowns: number;
  /** Powered memory capacity (units), counted as the physics does: powered only when pf >= 0.3. */
  capacity: number;
  result: EvaluationResult;
}

export function measure(b: Build, seconds = SIM_SECONDS, dt = SIM_DT): Measure {
  const defs = b.defs;
  const result = evaluateLayout(b.placed, { mode: 'balanced' }, defs, { load: 1, memoryDemand: 0 }, seconds, { dt });
  const byId = new Map(defs.map((d) => [d.id, d]));
  let sup = 0;
  let dem = 0;
  let cap = 0;
  let nominal = 0;
  for (const p of b.placed) {
    const d = byId.get(p.defId)!;
    sup += supplyW(d);
    dem += drawW(d);
    nominal += (d.stats.compute ?? 0) * T.flopsPerComputeUnit;
  }
  const pf = dem > 0 ? Math.min(1, sup / dem) : 1;
  for (const p of b.placed) {
    const d = byId.get(p.defId)!;
    if (isMemory(d) && pf >= T.memory.minPowerFactor) cap += d.stats.memory!;
  }
  const avg = result.average;
  return {
    contrib: avg.usefulFlops,
    nominal,
    thermal: avg.factors.thermal,
    power: avg.factors.power,
    interconnect: avg.factors.interconnect,
    stability: avg.factors.stability,
    pf,
    supplyW: sup,
    demandW: dem,
    peakC: result.peakTempC,
    shutdowns: result.shutdowns,
    capacity: cap,
    result,
  };
}

/** Useful FLOPS when the running task needs `demand` memory units (same rule as the physics memory cap). */
export function usefulWith(m: Measure, demand: number): number {
  if (demand <= 0 || m.contrib <= 0) return m.contrib;
  const r = m.capacity / demand;
  if (r >= 1) return m.contrib;
  const limit = m.nominal * memoryCapMultiple(r);
  return m.contrib > limit ? limit + T.memory.leak * (m.contrib - limit) : m.contrib;
}

export interface Plan {
  kit: Kit;
  build: Build;
  m: Measure;
}

/**
 * Plausible good layout for an era: best density modules, memory sized for the era's largest task (at most 30 % of
 * the grid and 40 % of the budget), then cooling added until the average thermal factor is >= 0.98 (at most 25 % of
 * the grid and 40 % of the budget), then compute and supply counts searched for the most useful FLOPS that fit
 * the grid and the budget (total module cost <= `budget`).
 */
export function planEra(avail: readonly ModuleDef[], memoryNeed: number, budget = Number.POSITIVE_INFINITY): Plan {
  const kit = pickKit(avail, budget);
  let nM = kit.M && memoryNeed > 0
    ? Math.min(Math.ceil(memoryNeed / kit.M.stats.memory!), Math.floor((0.3 * GRID_CELLS) / cellsOf(kit.M)))
    : 0;
  // Memory and cooling share at most 60 % of the budget, and always leave the cost of one compute module.
  const reserve = kit.C ? kit.C.cost : 0;
  if (kit.M && nM * kit.M.cost > 0.6 * budget) nM = Math.floor((0.6 * budget) / kit.M.cost);
  while (kit.M && nM > 0 && nM * kit.M.cost + reserve > budget) nM -= 1;
  const maxK = kit.K ? Math.floor((0.25 * GRID_CELLS) / cellsOf(kit.K)) : 0;
  let chosen: Plan | undefined;
  for (let nK = 0; nK <= maxK; nK++) {
    if (kit.K && nK > 0 && (nK * kit.K.cost + nM * (kit.M?.cost ?? 0) > 0.6 * budget || nK * kit.K.cost + nM * (kit.M?.cost ?? 0) + reserve > budget)) break;
    let c = searchCounts(kit, nM, nK, budget);
    let b = build(kit, c);
    while (b.unplaced > 0 && c.nC > 0) {
      c = { ...c, nC: c.nC - 1 };
      b = build(kit, c);
    }
    const m = measure(b);
    if (!chosen || m.contrib > chosen.m.contrib) chosen = { kit, build: b, m };
    if ((m.thermal >= 0.98 && c.nC > 0) || !kit.K) break;
  }
  // Heat can make extra compute worthless: try fewer compute modules (with the chosen cooling) and keep the
  // layout with the most measured useful FLOPS.
  if (chosen && kit.C && chosen.build.counts.nC > 0) {
    const base = chosen.build.counts;
    const cands = new Set<number>([base.nC]);
    for (let f = 0; f <= 20; f++) cands.add(Math.round((base.nC * f) / 20));
    for (const nC of cands) {
      const s = searchCounts(kit, base.nM, base.nK, budget, nC);
      const b = build(kit, s);
      if (b.unplaced > 0) continue;
      const m = measure(b);
      if (m.contrib > chosen.m.contrib) chosen = { kit, build: b, m };
    }
  }
  if (!chosen) {
    const b = build(kit, { nC: 0, nM: 0, nK: 0, nS: 0 });
    chosen = { kit, build: b, m: measure(b) };
  }
  return chosen;
}

/** A supply with unlimited output on one cell: isolates heat from power in the cooling test (not game data). */
export const IDEAL_SUPPLY: ModuleDef = {
  id: 'ideal-supply',
  nameKey: 'audit.ideal-supply',
  descKey: 'audit.ideal-supply',
  chapter: 0,
  era: 'ch0-g1',
  size: { w: 1, h: 1 },
  rotatable: false,
  cost: 0,
  upkeepPerMin: 0,
  ports: { power: [], data: [] },
  stats: { powerSupply: 1e9 },
  tags: ['power'],
  unlockedBy: null,
};

/**
 * Smallest cooling count (0..maxCells) that keeps one module under the shutdown temperature at balanced
 * load, with enough supply to power the module and its cooling. Returns the number of cooling modules, or
 * null when even the largest tested count (<= 40 % of the grid) fails.
 */
export function coolingToHold(
  target: ModuleDef,
  kit: Kit,
  shutdownC: number,
): { k: number; peakC: number; cooler?: ModuleDef } | null {
  const K = kit.K;
  const cap = K ? Math.max(0, Math.floor((0.4 * GRID_CELLS - cellsOf(target)) / cellsOf(K))) : 0;
  // Power is idealised here (one unlimited supply cell), so the result is about heat and cooling only.
  const holds = (k: number): { ok: boolean; peakC: number } => {
    const defs: ModuleDef[] = [target, IDEAL_SUPPLY, ...(K ? Array.from({ length: k }, () => K) : [])];
    const fpT = footprint(target, 0);
    const anchor = { x: Math.floor((GRID_W - fpT.w) / 2), y: Math.floor((GRID_H - fpT.h) / 2), w: fpT.w, h: fpT.h };
    const rest = pack(defs.slice(1), anchor, [anchor]);
    if (rest.unplaced > 0) return { ok: false, peakC: Infinity };
    const placed: PlacedModule[] = [{ uid: 1, defId: target.id, x: anchor.x, y: anchor.y, rot: 0 }];
    const all = [...placed, ...rest.placed.map((p, i) => ({ ...p, uid: i + 2 }))];
    const r = evaluateLayout(all, { mode: 'balanced' }, defs, { load: 1, memoryDemand: 0 }, SIM_SECONDS, { dt: SIM_DT });
    return { ok: r.peakTempC < shutdownC && r.shutdowns === 0, peakC: r.peakTempC };
  };
  if (!K) {
    const r0 = holds(0);
    return r0.ok ? { k: 0, peakC: r0.peakC } : null;
  }
  let lo = 0;
  let hi = cap;
  let top = holds(hi);
  if (!top.ok) return null;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (holds(mid).ok) hi = mid;
    else lo = mid + 1;
  }
  return { k: hi, peakC: holds(hi).peakC, cooler: K };
}

/**
 * Smallest power-of-two multiple (up to 64x) of the best cooling module's `cooling` that lets `target` hold
 * under the shutdown temperature, with the same cell and count limits as `coolingToHold`. Null when even 64x fails.
 */
export function coolingScaleNeeded(target: ModuleDef, avail: readonly ModuleDef[], shutdownC: number): number | null {
  const kit = pickKit(avail);
  if (!kit.K) return null;
  const base = kit.K;
  for (let s = 1; s <= 64; s *= 2) {
    const scaled: ModuleDef = { ...base, stats: { ...base.stats, cooling: base.stats.cooling! * s } };
    if (coolingToHold(target, { ...kit, K: scaled }, shutdownC)) return s;
  }
  return null;
}
