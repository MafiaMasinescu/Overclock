import type { ModuleDef } from '../../../content/schema';
import { createProximityConnectivity } from './connectivity';
import { createHardwareState } from './layout';
import { HardwarePhysics } from './physics';
import type { StatsResolver } from './physics';
import { HW_TUNING } from './tuning';
import type { Connectivity, FactorName, HardwareInputs, HardwareMetrics, OverclockProfile, PlacedModule } from './types';

export interface EvaluateOptions {
  grid?: { w: number; h: number };
  ambientC?: number;
  thermalProtection?: boolean;
  connectivity?: Connectivity;
  getStats?: StatsResolver;
  /** Start from these cell temperatures (e.g. the live ones) instead of ambient. */
  startTemps?: readonly number[];
  /** Integration step in sim seconds; default `HW_TUNING.evaluateDt` (= the sim tick). */
  dt?: number;
}

export interface EvaluationResult {
  /** Mean of every metric over the run (factors, FLOPS, W, temperatures). `limitingFactor` is the smallest averaged factor. */
  average: HardwareMetrics;
  /** Metrics of the last step: what a live game shows after the same time. */
  final: HardwareMetrics;
  peakTempC: number;
  shutdowns: number;
  ticks: number;
}

/**
 * Runs the same physics on a detached copy of a layout and returns averaged metrics; never touches game state.
 * Basis of the Test Bench and the Design Mode "what-if" (DECISIONS Q35).
 */
export function evaluateLayout(
  modules: readonly PlacedModule[],
  profile: OverclockProfile,
  defs: readonly ModuleDef[],
  inputs: Partial<HardwareInputs>,
  seconds: number,
  options: EvaluateOptions = {},
): EvaluationResult {
  const byId = new Map(defs.map((d) => [d.id, d]));
  const hw = createHardwareState({ w: options.grid?.w, h: options.grid?.h, ambientC: options.ambientC });
  hw.modules = modules.map((m) => ({ ...m }));
  hw.nextUid = hw.modules.reduce((mx, m) => Math.max(mx, m.uid), 0) + 1;
  hw.profile = profile.mode;
  if (profile.manual) hw.manual = { ...profile.manual };
  hw.thermalProtection = options.thermalProtection ?? true;
  hw.inputs = { load: inputs.load ?? 1, memoryDemand: inputs.memoryDemand ?? 0 };
  if (options.startTemps && options.startTemps.length === hw.temps.length) hw.temps = options.startTemps.slice();

  const physics = new HardwarePhysics(byId, options.connectivity ?? createProximityConnectivity(), options.getStats);
  const dt = options.dt ?? HW_TUNING.evaluateDt;
  const ticks = Math.max(1, Math.round(seconds / dt));
  let shutdowns = 0;
  let peak = hw.ambientC;
  const sum = {
    theo: 0, useful: 0, power: 0, thermal: 0, memory: 0, ic: 0, stab: 0, sup: 0, dem: 0, reserve: 0, max: 0, avg: 0, offline: 0,
  };
  const emit = (kind: string): void => {
    if (kind === 'hw/shutdown') shutdowns += 1;
  };
  for (let i = 0; i < ticks; i++) {
    physics.step(hw, dt, emit);
    const m = hw.metrics;
    sum.theo += m.theoreticalFlops;
    sum.useful += m.usefulFlops;
    sum.power += m.factors.power;
    sum.thermal += m.factors.thermal;
    sum.memory += m.factors.memory;
    sum.ic += m.factors.interconnect;
    sum.stab += m.factors.stability;
    sum.sup += m.powerSupplyW;
    sum.dem += m.powerDemandW;
    sum.reserve += m.powerReserve;
    sum.max += m.maxTempC;
    sum.avg += m.avgTempC;
    sum.offline += m.offline ? 1 : 0;
    if (m.maxTempC > peak) peak = m.maxTempC;
  }
  const k = 1 / ticks;
  const factors = {
    power: sum.power * k,
    thermal: sum.thermal * k,
    memory: sum.memory * k,
    interconnect: sum.ic * k,
    stability: sum.stab * k,
  };
  let limiting: FactorName | null = null;
  let min: number = HW_TUNING.limitingThreshold;
  for (const name of ['power', 'thermal', 'memory', 'interconnect', 'stability'] as const) {
    if (factors[name] < min) {
      min = factors[name];
      limiting = name;
    }
  }
  const final = structuredClone(hw.metrics);
  return {
    average: {
      theoreticalFlops: sum.theo * k,
      usefulFlops: sum.useful * k,
      factors,
      powerSupplyW: sum.sup * k,
      powerDemandW: sum.dem * k,
      powerReserve: sum.reserve * k,
      maxTempC: sum.max * k,
      avgTempC: sum.avg * k,
      limitingFactor: limiting,
      offline: sum.offline * k > 0.5,
      freq: final.freq,
      volt: final.volt,
    },
    final,
    peakTempC: peak,
    shutdowns,
    ticks,
  };
}
