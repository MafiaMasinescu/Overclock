import type { ModuleDef, ModuleStats } from '../../../content/schema';

export type ProfileMode = 'eco' | 'balanced' | 'boost' | 'manual';

export interface ManualProfile {
  freq: number;
  volt: number;
}

/** What the player chose; `evaluateLayout` takes the same shape. */
export interface OverclockProfile {
  mode: ProfileMode;
  manual?: ManualProfile;
}

export interface PlacedModule {
  uid: number;
  defId: string;
  /** Top-left cell of the (rotated) footprint. */
  x: number;
  y: number;
  /** Quarter turns clockwise, 0..3. Odd values swap width and height. */
  rot: number;
}

export type FactorName = 'power' | 'thermal' | 'memory' | 'interconnect' | 'stability';

export interface FactorBreakdown {
  power: number;
  thermal: number;
  memory: number;
  interconnect: number;
  stability: number;
}

export interface HardwareMetrics {
  /** FLOPS at the current frequency if nothing limited the system. */
  theoreticalFlops: number;
  /** Useful Compute in FLOPS: what tasks actually get. */
  usefulFlops: number;
  /** Each 0..1 (averages over compute modules); useful = theoretical * product, roughly. */
  factors: FactorBreakdown;
  powerSupplyW: number;
  powerDemandW: number;
  /** Smallest reserve fraction across circuits with consumers. */
  powerReserve: number;
  maxTempC: number;
  avgTempC: number;
  /** The smallest factor, or null when nothing limits (all above the threshold). Offline reports 'thermal'. */
  limitingFactor: FactorName | null;
  offline: boolean;
  /** Effective frequency multiplier and voltage of the current profile. */
  freq: number;
  volt: number;
}

/** Inputs other systems write (tasks later): they are part of the state so the sim stays deterministic and saveable. */
export interface HardwareInputs {
  /** 0..1: how busy the compute modules are (drives heat). Default 1. */
  load: number;
  /** Cut compute power while the carbon scheduler waits for off-peak energy. */
  standby?: boolean;
  /** Memory units the running tasks hold. Default 0 = no memory pressure. */
  memoryDemand: number;
}

export interface HardwareState {
  w: number;
  h: number;
  ambientC: number;
  modules: PlacedModule[];
  nextUid: number;
  /** Bumped whenever the layout or module stats change; physics recompiles its caches when it moves. */
  layoutRev: number;
  /** Row-major per-cell temperature, `w * h` entries. */
  temps: number[];
  profile: ProfileMode;
  manual: ManualProfile;
  thermalProtection: boolean;
  offline: boolean;
  /** Seconds of the shutdown left (0 once elapsed; restart still waits for the cool-down). */
  shutdownTimer: number;
  inputs: HardwareInputs;
  metrics: HardwareMetrics;
}

/** A module as the connectivity layer sees it: resolved footprint and effective stats. */
export interface LayoutModule {
  /** Index in the layout array. */
  index: number;
  uid: number;
  defId: string;
  def: ModuleDef;
  stats: ModuleStats;
  x: number;
  y: number;
  /** Footprint size after rotation. */
  w: number;
  h: number;
  rot: number;
}

export interface PowerSupply {
  /** Power pool the module draws from; modules sharing a pool share its supply. -1 = not connected. */
  pool: number;
  /** Total supply of that pool in watts. */
  supplyW: number;
}

/**
 * How power and data reach modules. The default is proximity based (one global pool, Manhattan distance);
 * T1.2 replaces it with a cable-network implementation. `prepare` runs whenever the layout changes, before queries.
 */
export interface Connectivity {
  prepare(layout: readonly LayoutModule[], state: HardwareState): void;
  powerSupplyFor(module: LayoutModule): PowerSupply;
  /** Data path length in cells between a compute module and a memory module; Infinity = unreachable. */
  dataDistance(compute: LayoutModule, memory: LayoutModule): number;
  /** One traversal from all memory modules. Missing entries are unreachable. */
  nearestMemoryDistances?(memory: readonly LayoutModule[]): ReadonlyMap<number, number>;
}

export type EmitFn = (kind: string, data?: unknown) => void;
