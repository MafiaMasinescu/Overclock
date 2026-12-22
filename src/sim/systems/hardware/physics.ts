import type { ModuleDef, ModuleStats } from '../../../content/schema';
import type {
  Connectivity,
  EmitFn,
  FactorName,
  HardwareState,
  LayoutModule,
  ManualProfile,
  ProfileMode,
} from './types';
import { footprint } from './layout';
import { HW_TUNING as T } from './tuning';

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

export function resolveProfile(mode: ProfileMode, manual: ManualProfile): { freq: number; volt: number } {
  if (mode === 'manual') {
    return {
      freq: clamp(manual.freq, T.manualFreq.min, T.manualFreq.max),
      volt: clamp(manual.volt, T.manualVolt.min, T.manualVolt.max),
    };
  }
  return T.profiles[mode];
}

export function nominalPowerW(draw: number, compute: number, dynamic: number): number {
  return Math.max(0, draw) * (compute > 0 ? dynamic : 1) * T.powerUnitW;
}

/** Compute multiplier from temperature: 1 below 75 C, 0.6 at 100 C, 0.4 at the shutdown point; lower still unprotected. */
export function thermalFactor(tempC: number, protectedByShutdown: boolean): number {
  const th = T.thermal;
  if (tempC <= th.fullBelowC) return 1;
  if (tempC <= th.midC) return 1 - ((1 - th.midFactor) * (tempC - th.fullBelowC)) / (th.midC - th.fullBelowC);
  if (tempC <= th.shutdownC) {
    return th.midFactor - ((th.midFactor - th.shutdownFactor) * (tempC - th.midC)) / (th.shutdownC - th.midC);
  }
  if (protectedByShutdown) return th.shutdownFactor;
  const k = clamp((tempC - th.shutdownC) / (th.unprotectedFloorC - th.shutdownC), 0, 1);
  return th.shutdownFactor + (th.unprotectedFloor - th.shutdownFactor) * k;
}

/** Stability from frequency over the voltage-dependent limit and from heat. */
export function stabilityFactor(freq: number, volt: number, tempC: number): number {
  const s = T.stability;
  const limit = s.limitBase + s.limitPerVolt * volt;
  const loss = Math.max(0, freq - limit) * s.overFreqPenalty + Math.max(0, tempC - s.hotFromC) * s.hotPenaltyPerC;
  return Math.max(s.floor, 1 - loss);
}

/** Memory-bound cap on compute, as a multiple of the nominal (1.0x) rate, for capacity/demand ratio r < 1. */
export function memoryCapMultiple(r: number): number {
  const m = T.memory;
  const k = clamp((r - m.headroomFrom) / (1 - m.headroomFrom), 0, 1);
  return r * (1 + m.headroom * k);
}

export type StatsResolver = (def: ModuleDef, uid: number) => ModuleStats;
export interface ModulePerformance {
  layout: readonly LayoutModule[];
  power: ArrayLike<number>;
  /** Per-module FLOPS before the shared memory cap. */
  compute: ArrayLike<number>;
}
export type PowerBalance = (
  layout: readonly LayoutModule[], pools: Int32Array, supplyW: Float64Array, demandW: Float64Array,
) => { supplyW: Float64Array; chargingW: number } | undefined;

/**
 * Physics runtime. Compiles the layout into typed arrays when `layoutRev` changes, then steps allocation-free.
 * All game state lives in the HardwareState; this object only holds derived caches and scratch buffers.
 */
export class HardwarePhysics {
  private lastState: HardwareState | null = null;
  private lastRev = -1;
  private lastCells = -1;

  // per module
  private n = 0;
  private mx0 = new Int32Array(0);
  private my0 = new Int32Array(0);
  private mw = new Int32Array(0);
  private mh = new Int32Array(0);
  private mCompute = new Float64Array(0);
  private mMemory = new Float64Array(0);
  private mDraw = new Float64Array(0);
  private mHeat = new Float64Array(0);
  private mCooling = new Float64Array(0);
  private mCoolR = new Int32Array(0);
  private mPool = new Int32Array(0);
  private mIc = new Float64Array(0);
  private mPf = new Float64Array(0);
  private moduleFlops = new Float64Array(0);
  private layout: LayoutModule[] = [];
  private mCellStart = new Int32Array(0);
  private cellList = new Int32Array(0);
  private computeIdx = new Int32Array(0);
  private memoryIdx = new Int32Array(0);
  private heatIdx = new Int32Array(0);
  private coolIdx = new Int32Array(0);
  private occCells = new Int32Array(0);
  // per pool
  private poolSupply = new Float64Array(0);
  private poolDemand = new Float64Array(0);
  private poolPf = new Float64Array(0);
  private totalSupplyW = 0;
  private nominalFlops = 0;
  private baseFlopsUnits = 0;
  // per cell scratch
  private gen = new Float64Array(0);
  private next = new Float64Array(0);

  constructor(
    private readonly defs: ReadonlyMap<string, ModuleDef>,
    private readonly connectivity: Connectivity,
    private readonly resolveStats: StatsResolver = (d) => d.stats,
  ) {}

  /** Advances temperatures, shutdown state and metrics by `dt` seconds. */
  step(hw: HardwareState, dt: number, emit: EmitFn, observe?: (sample: ModulePerformance) => void,
    preventShutdown = false, adjustMemoryDemand?: (demand: number, sample: ModulePerformance) => number,
    profile = resolveProfile(hw.profile, hw.manual),
    coolingFactor?: (module: LayoutModule, layout: readonly LayoutModule[]) => number,
    balancePower?: PowerBalance): void {
    if (this.lastState !== hw || this.lastRev !== hw.layoutRev || this.lastCells !== hw.w * hw.h) this.compile(hw);
    const { w, h } = hw;
    const temps = hw.temps;
    const amb = hw.ambientC;
    const { freq, volt } = profile;
    const dyn = volt * volt * freq;
    const on = hw.offline ? 0 : 1;
    const load = clamp(hw.inputs.load, 0, 1);
    const computeHeatMul = dyn * (T.heat.idleFraction + (1 - T.heat.idleFraction) * load);

    const computePowerMul = hw.inputs.standby ? dyn * T.standbyPowerFraction : dyn;

    // ---- power ----
    this.poolDemand.fill(0);
    let demandNominalW = 0;
    let powerReserve = 1;
    for (let i = 0; i < this.n; i++) {
      const d = this.mDraw[i]!;
      if (d <= 0) continue;
      const watts = nominalPowerW(d, this.mCompute[i]!, computePowerMul);
      demandNominalW += watts;
      const p = this.mPool[i]!;
      if (p >= 0) this.poolDemand[p]! += watts;
      else powerReserve = 0;
    }
    const balance = balancePower?.(this.layout, this.mPool, this.poolSupply, this.poolDemand);
    const supply = balance?.supplyW ?? this.poolSupply;
    for (let p = 0; p < this.poolPf.length; p++) {
      const dem = this.poolDemand[p]!;
      if (dem > 0) powerReserve = Math.min(powerReserve, 1 - dem / supply[p]!);
      this.poolPf[p] = dem > 0 ? Math.min(1, supply[p]! / dem) : 1;
    }
    for (let i = 0; i < this.n; i++) {
      const p = this.mPool[i]!;
      this.mPf[i] = p >= 0 ? this.poolPf[p]! : this.mDraw[i]! > 0 ? 0 : 1;
    }

    // ---- heat generation ----
    this.gen.fill(0);
    for (let k = 0; k < this.heatIdx.length; k++) {
      const i = this.heatIdx[k]!;
      const mul = this.mCompute[i]! > 0 ? computeHeatMul : 1;
      const cells = this.mCellStart[i + 1]! - this.mCellStart[i]!;
      const g = (this.mHeat[i]! * T.heat.gain * mul * this.mPf[i]! * on) / cells;
      for (let c = this.mCellStart[i]!; c < this.mCellStart[i + 1]!; c++) this.gen[this.cellList[c]!]! += g;
    }

    // ---- diffusion + ambient loss ----
    const kd = T.heat.diffusion * dt;
    const ka = T.heat.ambientLoss * dt;
    const next = this.next;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const idx = row + x;
        const t = temps[idx]!;
        let s = 0;
        let cnt = 0;
        if (x > 0) {
          s += temps[idx - 1]!;
          cnt++;
        }
        if (x < w - 1) {
          s += temps[idx + 1]!;
          cnt++;
        }
        if (y > 0) {
          s += temps[idx - w]!;
          cnt++;
        }
        if (y < h - 1) {
          s += temps[idx + w]!;
          cnt++;
        }
        const avg = cnt > 0 ? s / cnt : t;
        next[idx] = t + this.gen[idx]! * dt + (avg - t) * kd - (t - amb) * ka;
      }
    }

    // ---- cooling: strength / (1 + manhattan distance to the footprint), within the radius ----
    for (let k = 0; k < this.coolIdx.length; k++) {
      const i = this.coolIdx[k]!;
      const factor = coolingFactor?.(this.layout[i]!, this.layout) ?? 1;
      const eff = this.mCooling[i]! * factor * T.heat.coolingGain * this.mPf[i]! * on * dt;
      if (eff <= 0) continue;
      const r = this.mCoolR[i]!;
      const x0 = this.mx0[i]!;
      const y0 = this.my0[i]!;
      const x1 = x0 + this.mw[i]! - 1;
      const y1 = y0 + this.mh[i]! - 1;
      const ya = Math.max(0, y0 - r);
      const yb = Math.min(h - 1, y1 + r);
      const xa = Math.max(0, x0 - r);
      const xb = Math.min(w - 1, x1 + r);
      for (let y = ya; y <= yb; y++) {
        const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
        for (let x = xa; x <= xb; x++) {
          const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
          const d = dx + dy;
          if (d <= r) next[y * w + x]! -= eff / (1 + d);
        }
      }
    }
    for (let idx = 0; idx < w * h; idx++) {
      const v = next[idx]!;
      temps[idx] = v > amb ? v : amb;
    }

    // ---- temperature summary over module cells ----
    let maxT = amb;
    let sumT = 0;
    for (let k = 0; k < this.occCells.length; k++) {
      const t = temps[this.occCells[k]!]!;
      if (t > maxT) maxT = t;
      sumT += t;
    }
    const avgT = this.occCells.length > 0 ? sumT / this.occCells.length : amb;

    // ---- thermal shutdown ----
    const th = T.thermal;
    if (hw.offline) {
      hw.shutdownTimer = Math.max(0, hw.shutdownTimer - dt);
      if (hw.shutdownTimer <= 0 && maxT < th.restartBelowC) {
        hw.offline = false;
        emit('hw/restart', { maxTempC: maxT });
      }
    } else if (hw.thermalProtection && !preventShutdown && maxT >= th.shutdownC) {
      hw.offline = true;
      hw.shutdownTimer = th.shutdownSeconds;
      emit('hw/shutdown', { maxTempC: maxT });
    }

    // ---- compute: factors and useful flops ----
    const m = hw.metrics;
    const f = m.factors;
    let sumPf = 0;
    let sumTh = 0;
    let sumIc = 0;
    let sumSt = 0;
    let contrib = 0;
    const protectedByShutdown = hw.thermalProtection && !preventShutdown;
    let nc = 0;
    for (let k = 0; k < this.computeIdx.length; k++) {
      const i = this.computeIdx[k]!;
      let t = amb;
      for (let c = this.mCellStart[i]!; c < this.mCellStart[i + 1]!; c++) {
        const ct = temps[this.cellList[c]!]!;
        if (ct > t) t = ct;
      }
      const tf = thermalFactor(t, protectedByShutdown);
      const st = stabilityFactor(freq, volt, t);
      const pf = this.mPf[i]!;
      const ic = this.mIc[i]!;
      const flops = this.mCompute[i]! * T.flopsPerComputeUnit * freq * pf * tf * ic * st;
      if (observe) this.moduleFlops[i] = hw.offline ? 0 : flops;
      if (this.layout[i]!.def.tags.includes('dedicated-compute')) continue;
      nc++;
      sumPf += pf;
      sumTh += tf;
      sumIc += ic;
      sumSt += st;
      contrib += flops;
    }

    // memory: capacity vs demand; capped throughput leaks through only slightly
    let memFactor = 1;
    const sample = observe || adjustMemoryDemand
      ? { layout: this.layout, power: this.mPf, compute: this.moduleFlops } : undefined;
    const demand = adjustMemoryDemand?.(hw.inputs.memoryDemand, sample!) ?? hw.inputs.memoryDemand;
    let usefulPre = contrib;
    if (demand > 0 && contrib > 0) {
      let cap = 0;
      for (let k = 0; k < this.memoryIdx.length; k++) {
        const i = this.memoryIdx[k]!;
        if (this.mPf[i]! >= T.memory.minPowerFactor && !hw.offline) cap += this.mMemory[i]!;
      }
      const r = cap / demand;
      if (r < 1) {
        const limit = this.nominalFlops * memoryCapMultiple(r);
        if (contrib > limit) usefulPre = limit + T.memory.leak * (contrib - limit);
        memFactor = usefulPre / contrib;
      }
    }

    const theoretical = this.baseFlopsUnits * freq;
    const useful = hw.offline ? 0 : usefulPre;
    if (nc > 0) {
      f.power = sumPf / nc;
      f.thermal = sumTh / nc;
      f.interconnect = sumIc / nc;
      f.stability = sumSt / nc;
    } else {
      f.power = 1;
      f.thermal = 1;
      f.interconnect = 1;
      f.stability = 1;
    }
    f.memory = memFactor;
    if (hw.offline) f.thermal = 0;

    m.theoreticalFlops = theoretical;
    m.usefulFlops = useful;
    m.powerSupplyW = balance ? supply.reduce((sum, watts) => sum + watts, balance.chargingW) : this.totalSupplyW;
    m.powerDemandW = hw.offline ? 0 : demandNominalW + (balance?.chargingW ?? 0);
    m.powerReserve = m.powerDemandW > 0 ? Math.max(0, powerReserve) : 0;
    m.maxTempC = maxT;
    m.avgTempC = avgT;
    m.offline = hw.offline;
    m.freq = freq;
    m.volt = volt;
    m.limitingFactor = limiting(f, hw.offline);
    observe?.(sample!);
  }

  private compile(hw: HardwareState): void {
    const layout: LayoutModule[] = [];
    for (const pm of hw.modules) {
      const def = this.defs.get(pm.defId);
      if (!def) continue;
      const fp = footprint(def, pm.rot);
      layout.push({
        index: layout.length,
        uid: pm.uid,
        defId: pm.defId,
        def,
        stats: this.resolveStats(def, pm.uid),
        x: pm.x,
        y: pm.y,
        w: fp.w,
        h: fp.h,
        rot: pm.rot,
      });
    }
    this.connectivity.prepare(layout, hw);
    this.layout = layout;

    const n = layout.length;
    this.n = n;
    this.mx0 = new Int32Array(n);
    this.my0 = new Int32Array(n);
    this.mw = new Int32Array(n);
    this.mh = new Int32Array(n);
    this.mCompute = new Float64Array(n);
    this.mMemory = new Float64Array(n);
    this.mDraw = new Float64Array(n);
    this.mHeat = new Float64Array(n);
    this.mCooling = new Float64Array(n);
    this.mCoolR = new Int32Array(n);
    this.mPool = new Int32Array(n);
    this.mIc = new Float64Array(n).fill(1);
    this.mPf = new Float64Array(n).fill(1);
    this.moduleFlops = new Float64Array(n);
    this.mCellStart = new Int32Array(n + 1);

    let totalCells = 0;
    for (const m of layout) totalCells += m.w * m.h;
    this.cellList = new Int32Array(totalCells);

    const compute: number[] = [];
    const memory: number[] = [];
    const heating: number[] = [];
    const cooling: number[] = [];
    let maxPool = -1;
    let cursor = 0;
    this.totalSupplyW = 0;
    this.baseFlopsUnits = 0;
    const occupied = new Uint8Array(hw.w * hw.h);

    for (const m of layout) {
      const i = m.index;
      const s = m.stats;
      const dedicated = m.def.tags.includes('dedicated-compute');
      this.mx0[i] = m.x;
      this.my0[i] = m.y;
      this.mw[i] = m.w;
      this.mh[i] = m.h;
      this.mCompute[i] = s.compute ?? 0;
      this.mMemory[i] = dedicated ? 0 : s.memory ?? 0;
      this.mDraw[i] = s.powerDraw ?? 0;
      this.mHeat[i] = s.heat ?? 0;
      this.mCooling[i] = s.cooling ?? 0;
      this.mCoolR[i] = Math.max(0, Math.floor(s.coolingRadius ?? 0));
      this.mCellStart[i] = cursor;
      for (let yy = m.y; yy < m.y + m.h; yy++) {
        for (let xx = m.x; xx < m.x + m.w; xx++) {
          const idx = yy * hw.w + xx;
          this.cellList[cursor++] = idx;
          occupied[idx] = 1;
        }
      }
      this.totalSupplyW += (s.powerSupply ?? 0) * T.powerUnitW;
      if ((s.compute ?? 0) > 0) {
        compute.push(i);
        if (!dedicated) this.baseFlopsUnits += (s.compute ?? 0) * T.flopsPerComputeUnit;
      }
      if (this.mMemory[i]! > 0) memory.push(i);
      if ((s.heat ?? 0) > 0) heating.push(i);
      if ((s.cooling ?? 0) > 0) cooling.push(i);
    }
    this.mCellStart[n] = cursor;
    this.nominalFlops = this.baseFlopsUnits;

    const poolSupply: number[] = [];
    for (const m of layout) {
      const ps = this.connectivity.powerSupplyFor(m);
      this.mPool[m.index] = ps.pool;
      if (ps.pool >= 0) {
        if (ps.pool > maxPool) maxPool = ps.pool;
        poolSupply[ps.pool] = ps.supplyW;
      }
    }
    this.poolSupply = new Float64Array(maxPool + 1);
    for (let p = 0; p <= maxPool; p++) this.poolSupply[p] = poolSupply[p] ?? 0;
    this.poolDemand = new Float64Array(maxPool + 1);
    this.poolPf = new Float64Array(maxPool + 1).fill(1);

    const nearest = compute.length > 0 && memory.length > 0
      ? this.connectivity.nearestMemoryDistances?.(memory.map((i) => layout[i]!))
      : undefined;
    for (const ci of compute) {
      const c = layout[ci]!;
      let best = nearest?.get(c.uid) ?? Infinity;
      if (!nearest) {
        for (const mi of memory) best = Math.min(best, this.connectivity.dataDistance(c, layout[mi]!));
      }
      const ic = T.interconnect;
      this.mIc[ci] =
        memory.length === 0
          ? ic.noMemory
          : Number.isFinite(best)
            ? 1 - ic.perCell * Math.min(best, ic.maxCells)
            : ic.unreachable;
    }

    this.computeIdx = Int32Array.from(compute);
    this.memoryIdx = Int32Array.from(memory);
    this.heatIdx = Int32Array.from(heating);
    this.coolIdx = Int32Array.from(cooling);
    const occ: number[] = [];
    for (let idx = 0; idx < occupied.length; idx++) if (occupied[idx]) occ.push(idx);
    this.occCells = Int32Array.from(occ);
    this.gen = new Float64Array(hw.w * hw.h);
    this.next = new Float64Array(hw.w * hw.h);
    this.lastState = hw;
    this.lastRev = hw.layoutRev;
    this.lastCells = hw.w * hw.h;
  }
}

const FACTOR_ORDER: readonly FactorName[] = ['power', 'thermal', 'memory', 'interconnect', 'stability'];

function limiting(f: Record<FactorName, number>, offline: boolean): FactorName | null {
  if (offline) return 'thermal';
  let best: FactorName | null = null;
  let min: number = T.limitingThreshold;
  for (const name of FACTOR_ORDER) {
    if (f[name] < min) {
      min = f[name];
      best = name;
    }
  }
  return best;
}
