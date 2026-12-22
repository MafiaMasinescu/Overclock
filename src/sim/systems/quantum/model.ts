import type { QuantumModuleDef } from '../../../content/ch7/modules';
import type { ModuleStats } from '../../../content/schema';
import type { GameState } from '../../state';
import { footprint, footprintDistance, HW_TUNING } from '../hardware';
import type { LayoutModule, PlacedModule } from '../hardware';
import { TASK_TUNING } from '../tasks/tuning';

export const QUANTUM_TUNING = {
  grid: { w: 12, h: 8 },
  historySize: 120,
  sampleSec: 1,
  switchCostFraction: 0.25,
  codeDistances: [1, 3, 5, 7, 9],
  zone: { green: 0.72, amber: 0.45 },
  referenceCoherenceSec: 0.001,
  overloadTemperatureGain: 10,
  thermalCoherenceExponent: 1.4,
  cryoLoadReferenceK: 0.015,
  cryoLoadMultiplierCap: 4,
  integratedQpuColdFraction: 0.12,
  baselineErrorScale: 0.08,
  thermalErrorScale: 0.15,
  redErrorMultiplier: 2,
  redLossPerErrorSec: 1.2,
  workPerGate: 8,
  flopsPerWork: TASK_TUNING.flopsPerUnit / TASK_TUNING.workPerUnitSec,
  correctionCyclesPerDistance: 0.35,
  correctionSuppression: 0.32,
  decoderBandwidthFraction: 0.5,
  readoutErrorFactor: 0.8,
  hostControlOverhead: 1.65,
  coordinatedControlOverhead: 1.2,
  unifiedSchedulerGain: 1.35,
  schedulerRackGain: 1.1,
  rackReadoutFraction: 0.25,
  workloadGain: 1.3,
  networkEfficiency: 0.55,
  routerConnectivityGain: 0.12,
  commissioning: { work: 3e9, referenceWorkPerSec: 3e8 },
  circuitWork: 10e9,
  landauer: { boltzmann: 1.380649e-23, reversibleBitFactor: 0.5 },
  certification: { powerReserveFraction: 0.15, maxPhysicalPerLogical: 100 },
  technologies: {
    superconducting: { moduleId: 'ch7-superconducting-qpu', coherenceSec: 0.004, connectivity: 0.58, qubits: 192 },
    'trapped-ion': { moduleId: 'ch7-ion-vacuum-trap', coherenceSec: 0.032, connectivity: 0.98, qubits: 112 },
    photonic: { moduleId: 'ch7-photonic-qpu', coherenceSec: 0.007, connectivity: 0.86, qubits: 160 },
    'neutral-atom': { moduleId: 'ch7-neutral-atom-array', coherenceSec: 0.018, connectivity: 0.78, qubits: 384 },
  },
} as const;

const T = QUANTUM_TUNING;
export type QubitTechnology = keyof typeof T.technologies;
export type CoherenceZone = 'green' | 'amber' | 'red';
export type QuantumLimit = 'classical' | 'quantum' | 'control';
export type RunKind = 'commissioning' | 'circuit';
export const QUANTUM_SYSTEM_ID = 'quantum';

export interface QuantumHost {
  usefulFlops: number;
  powerHeadroomW: number;
  temperatureK: number;
}

export interface QuantumOptions {
  /** Dev mode: circuits never fail. */
  preventCircuitLoss?: (state: GameState) => boolean;
  modules: readonly QuantumModuleDef[];
  /** Match the game's era/availability rules for new placements. */
  canPlaceModule(state: GameState, def: QuantumModuleDef): boolean;
  /** Research unlocks from collectModifiers, plus any carried features. */
  features(state: GameState): readonly string[];
  getStats?(state: GameState, def: QuantumModuleDef): ModuleStats;
  host(state: GameState): QuantumHost;
}

export interface CoherenceSample {
  tick: number;
  coherence: number;
  zone: CoherenceZone;
}

export interface QuantumMetrics {
  physicalQubits: number;
  logicalQubits: number;
  coherence: number;
  coherenceTimeSec: number;
  zone: CoherenceZone;
  gateErrorRate: number;
  gateRate: number;
  connectivity: number;
  cryoLoadW: number;
  cryostatCapacityW: number;
  cryogenic: { uid: number; temperatureK: number }[];
  powerDemandW: number;
  powerFraction: number;
  quantumWorkPerSec: number;
  controlWorkPerSec: number;
  networkWorkPerSec: number;
  telemetry: boolean;
  landauer: { minimumJPerBit: number; measuredJPerBit: number; heatBalanced: boolean } | null;
  certification: { physicalPerLogical: number | null; stable: boolean; powerReserve: boolean; heatBalanced: boolean; passed: boolean } | null;
}

export interface QuantumState {
  grid: { w: number; h: number; modules: PlacedModule[]; nextUid: number };
  technology: QubitTechnology | null;
  codeDistance: number;
  history: CoherenceSample[];
  historyCursor: number;
  nextSampleAt: number;
  lastCircuitTick: number;
  metrics: QuantumMetrics;
  run: { kind: RunKind; progress: number; limitingFactor: QuantumLimit | null } | null;
}

export function readQuantumState(state: GameState): Readonly<QuantumState> | undefined {
  return state.systems[QUANTUM_SYSTEM_ID] as QuantumState | undefined;
}

export function readCoherenceHistory(quantum: Readonly<QuantumState>): CoherenceSample[] {
  return [...quantum.history.slice(quantum.historyCursor), ...quantum.history.slice(0, quantum.historyCursor)];
}

export function isTechnology(value: unknown): value is QubitTechnology {
  return typeof value === 'string' && Object.hasOwn(T.technologies, value);
}

export function isCodeDistance(value: unknown): value is number {
  return T.codeDistances.some((distance) => distance === value);
}

export function isRunKind(value: unknown): value is RunKind {
  return value === 'commissioning' || value === 'circuit';
}

export function runWork(kind: RunKind): number {
  return kind === 'commissioning' ? T.commissioning.work : T.circuitWork;
}

export function coherenceZone(coherence: number): CoherenceZone {
  if (coherence >= T.zone.green) return 'green';
  return coherence >= T.zone.amber ? 'amber' : 'red';
}

export function technologyFor(defId: string): QubitTechnology | undefined {
  return Object.keys(T.technologies).filter(isTechnology).find((id) => T.technologies[id].moduleId === defId);
}

export function fits(grid: QuantumState['grid'], defs: ReadonlyMap<string, QuantumModuleDef>, placed: PlacedModule): boolean {
  const { x, y, rot } = placed;
  const def = defs.get(placed.defId)!;
  const { w, h } = footprint(def, rot);
  return x >= 0 && y >= 0 && x + w <= grid.w && y + h <= grid.h && grid.modules.every((other) => {
    const size = footprint(defs.get(other.defId)!, other.rot);
    return x + w <= other.x || other.x + size.w <= x || y + h <= other.y || other.y + size.h <= y;
  });
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const sum = <M>(items: readonly M[], value: (item: M, index: number) => number) =>
  items.reduce((total, item, index) => total + value(item, index), 0);

type Module = LayoutModule & { def: QuantumModuleDef };

export function measure(
  state: GameState,
  q: Omit<QuantumState, 'metrics'>,
  defs: ReadonlyMap<string, QuantumModuleDef>,
  options: QuantumOptions,
  features: readonly string[],
  host: QuantumHost,
): QuantumMetrics {
  const has = (id: string) => features.includes(id);
  const technology = q.technology === null ? null : T.technologies[q.technology];
  const techDef = technology && defs.get(technology.moduleId);
  const usable = q.grid.modules.filter(({ defId }) => {
    const family = technologyFor(defId);
    return has('quantum-canvas') && options.canPlaceModule(state, defs.get(defId)!) && (!family || family === q.technology);
  });
  const modules: Module[] = usable.map((placed, index) => {
    const def = defs.get(placed.defId)!;
    return { ...placed, ...footprint(def, placed.rot), index, def, stats: options.getStats?.(state, def) ?? def.stats };
  });
  const withTag = (tag: string) => modules.filter(({ def }) => def.tags.includes(tag));
  const withId = (id: string) => modules.filter(({ def }) => def.id === id);
  const bandwidth = (items: readonly Module[]) => sum(items, ({ stats }) => stats.bandwidth ?? 0);
  const powerDemandW = sum(modules, ({ stats }) => stats.powerDraw ?? 0) * HW_TUNING.powerUnitW;
  const powerFraction = powerDemandW > 0 ? clamp(host.powerHeadroomW / powerDemandW) : 0;
  const qpUs = techDef ? modules.filter(({ def }) => def.id === techDef.id || def.tags.includes('logical-qubit')) : [];
  const fridge = withId('ch7-cryostat-dilution');
  const coldParts = [...qpUs, ...withId('ch7-cryo-amplifier')];
  // These are scaled thermal loads for gameplay. Deep stages require more capacity per watt.
  const load = coldParts.map(({ def, stats }) => {
    const scale = Math.min(T.cryoLoadMultiplierCap, T.cryoLoadReferenceK / (def.operatingTempK ?? techDef?.operatingTempK ?? 1));
    const fraction = def.tags.includes('logical-qubit') ? T.integratedQpuColdFraction : 1;
    return (stats.heat ?? 0) * HW_TUNING.powerUnitW * scale * fraction;
  });
  const chillers = fridge.map((module) => {
    const nearby = coldParts.map((part) => footprintDistance(part, module) <= (module.stats.coolingRadius ?? 0));
    return {
      nearby,
      capacityW: (module.stats.cooling ?? 0) * HW_TUNING.powerUnitW * powerFraction,
    };
  });
  const capacityByPart = coldParts.map((_, i) => sum(chillers, (stage) => stage.nearby[i] ? stage.capacityW : 0));
  const stageLoads = chillers.map(({ nearby, capacityW }) => load.map((watts, i) =>
    nearby[i] ? watts * capacityW / Math.max(1, capacityByPart[i]!) : 0));
  const totalStageLoads = stageLoads.map((parts) => sum(parts, (watts) => watts));
  const temperature = (baseK: number, heat: number, capacity: number) =>
    Math.min(host.temperatureK, baseK * (1 + T.overloadTemperatureGain * Math.max(0, heat / Math.max(1, capacity) - 1)));
  const cryogenic = coldParts.map((part, i) => ({
    uid: part.uid,
    temperatureK: temperature(
      part.def.operatingTempK ?? techDef?.operatingTempK ?? host.temperatureK,
      load[i]!,
      sum(chillers, (stage, j) => stage.capacityW * stageLoads[j]![i]! / Math.max(1, totalStageLoads[j]!)),
    ),
  }));
  fridge.forEach((module, i) => {
    const stage = chillers[i]!;
    cryogenic.push({
      uid: module.uid,
      temperatureK: stage.capacityW > 0 ? temperature(module.def.operatingTempK!, totalStageLoads[i]!, stage.capacityW) : host.temperatureK,
    });
  });
  const warmRatio = techDef ? qpUs.reduce((worst, part, i) => Math.max(worst,
    cryogenic[i]!.temperatureK / (part.def.operatingTempK ?? techDef.operatingTempK!)), 1) : 1;
  const coherenceTimeSec = qpUs.length > 0 && technology
    ? technology.coherenceSec * powerFraction / warmRatio ** T.thermalCoherenceExponent : 0;
  const coherence = coherenceTimeSec / (coherenceTimeSec + T.referenceCoherenceSec);
  const zone = coherenceZone(coherence);
  const physicalQubits = technology && techDef ? Math.floor(sum(qpUs, ({ stats }) =>
    technology.qubits * (stats.compute ?? 0) / techDef.stats.compute!)) : 0;
  const decoder = withId('ch7-error-decoder');
  const distance = has('quantum-error-correction') && decoder.length > 0 ? q.codeDistance : 1;
  const logicalQubits = distance > 1 ? Math.floor(physicalQubits / (2 * distance ** 2 - 1)) : 0;
  const correctionCycles = 1 + (distance - 1) * T.correctionCyclesPerDistance;
  const gateRate = sum(qpUs, ({ stats }) => stats.compute ?? 0) * HW_TUNING.flopsPerComputeUnit;
  const connectivity = qpUs.length > 0 && technology
    ? clamp(technology.connectivity + withId('ch7-qubit-router').length * T.routerConnectivityGain) : 0;
  const rawError = qpUs.length > 0 ? sum(qpUs, ({ stats }) => 1 - clamp(stats.reliability ?? 0)) / qpUs.length : 0;
  const gateErrorRate = qpUs.length > 0 ? clamp(
    (rawError * T.baselineErrorScale + (1 - coherence) * T.thermalErrorScale) *
    (zone === 'red' ? T.redErrorMultiplier : 1) *
    (withId('ch7-cryo-amplifier').length > 0 ? T.readoutErrorFactor : 1) *
    T.correctionSuppression ** ((distance - 1) / 2),
  ) : 0;
  const scheduler = withId('ch7-hybrid-scheduler').length > 0 ? T.schedulerRackGain : 1;
  const controlOverhead = has('quantum-host-control') ? T.coordinatedControlOverhead : T.hostControlOverhead;
  const schedulerGain = scheduler * (has('unified-hybrid-scheduler') ? T.unifiedSchedulerGain : 1);
  const monitor = withId('ch7-coherence-monitor');
  const telemetry = has('quantum-coherence-telemetry') && monitor.length > 0 && powerFraction > 0;
  const controlBandwidth = bandwidth(withId('ch7-classical-control-rack'));
  const rackBandwidth = Math.min(controlBandwidth, bandwidth(withId('ch7-quantum-rack')) * T.rackReadoutFraction);
  const availableBandwidth = (controlBandwidth + rackBandwidth) * schedulerGain / controlOverhead -
    (telemetry ? bandwidth(monitor) : 0);
  const decodingBandwidth = bandwidth(decoder) + bandwidth(withId('ch7-syndrome-buffer')) * T.decoderBandwidthFraction;
  const controlWorkPerSec = Math.max(0, distance > 1 ? Math.min(availableBandwidth, decodingBandwidth) : availableBandwidth) *
    T.workPerGate * powerFraction / correctionCycles;
  const quantumWorkPerSec = logicalQubits === 0 && distance > 1 ? 0
    : gateRate * T.workPerGate * connectivity * coherence * (1 - gateErrorRate) / distance;
  const gateways = withId('ch7-quantum-network-gateway');
  const networkWorkPerSec = has('distributed-quantum-network') && gateways.length >= 2 && qpUs.length >= 2
    ? bandwidth(gateways) * T.networkEfficiency * T.workPerGate * powerFraction : 0;
  const cryoLoadW = sum(load, (watts) => watts);
  const cryostatCapacityW = sum(chillers, (stage) => stage.capacityW);
  const heatW = sum(modules, ({ stats }) => (stats.heat ?? 0) * HW_TUNING.powerUnitW);
  const heatBalanced = sum(withTag('facility'), ({ stats }) => stats.cooling ?? 0) * HW_TUNING.powerUnitW * powerFraction >= heatW;
  const reversible = withId('ch7-reversible-logic');
  const minimumJPerBit = T.landauer.boltzmann * host.temperatureK * Math.LN2;
  const landauer = has('landauer-validation') && reversible.length > 0 && powerFraction > 0 ? {
    minimumJPerBit,
    measuredJPerBit: Math.max(minimumJPerBit,
      sum(reversible, ({ stats }) => stats.heat ?? 0) * HW_TUNING.powerUnitW /
        Math.max(1, sum(reversible, ({ stats }) => stats.compute ?? 0) * HW_TUNING.flopsPerComputeUnit * T.landauer.reversibleBitFactor)),
    heatBalanced,
  } : null;
  const physicalPerLogical = logicalQubits > 0 ? physicalQubits / logicalQubits : null;
  const stable = zone === 'green' && controlWorkPerSec > 0;
  const powerReserve = powerDemandW > 0 && host.powerHeadroomW - powerDemandW >= powerDemandW * T.certification.powerReserveFraction;
  const certification = has('quantum-transition-certifications') ? {
    physicalPerLogical, stable, powerReserve, heatBalanced,
    passed: stable && powerReserve && heatBalanced && physicalPerLogical !== null &&
      physicalPerLogical <= T.certification.maxPhysicalPerLogical,
  } : null;
  return {
    physicalQubits, logicalQubits, coherence, coherenceTimeSec, zone, gateErrorRate, gateRate, connectivity,
    cryoLoadW, cryostatCapacityW, cryogenic, powerDemandW, powerFraction, quantumWorkPerSec, controlWorkPerSec,
    networkWorkPerSec, telemetry, landauer, certification,
  };
}
