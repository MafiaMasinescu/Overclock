import type { BenchmarkDef, Mix, ModuleDef, Reader, ResearchDef, Suitability, TaskDef, TaskPhaseDef, ThermalLimits } from "../types";

// Shorthands for writing an era's tables: only what differs from the usual is spelled out.

export const PASSIVE: ThermalLimits = { normal: 60, warning: 75, critical: 90, shutdown: 105 };

export const NO_MIX: Mix = { reads: 0, locality: 0, working: 0, math: 0 };

export const S = (serial = 1, parallel = 1, memory = 1, bandwidth = 1, latency = 1): Suitability => ({ serial, parallel, memory, bandwidth, latency });

export const base = {
  computeFlops: 0, precisionDigits: 0, memoryBytes: 0, bandwidthBps: 0, supplyW: 0,
  powerNode: false, dataNode: false, fanStrength: 0, fanRange: 0, extractionW: 0,
  reader: null as Reader | null, channel: false, bufferChars: 0, wait: 0, socket: false, plugs: false, cacheBytes: 0, fpu: false, zone: false, trains: false, joins: false, coherence: 0, cryo: false, helium: 0, shields: false, classic: 0, decodes: 0, drives: 0,
  overclockable: false, stableFreq: 1, startupTicks: 30, unlock: null as string | null,
  suit: S(), thermal: PASSIVE,
};

export const P = (ops: number, tags: TaskPhaseDef["tags"], o: Partial<TaskPhaseDef> = {}): TaskPhaseDef => ({
  ops, tags, memMin: 200, memRec: 600, bandwidth: 1500, latencyTolUs: 150, precision: 8, stabilityMin: 0.3, data: 0, random: false, needs: [], sync: 0, circuit: 0, ...NO_MIX, ...o,
});

export const T = (o: Partial<TaskDef> & Pick<TaskDef, "id" | "category" | "phases" | "sort" | "year">): TaskDef => ({
  repRequired: 0, prereqTasks: [], prereqResearch: [], deadlineSec: null, payout: 0, rd: 0, rep: 0,
  evidence: [], abandonPenalty: 0, repeatable: false, windowSec: 60, windowPay: 0, windowRd: 0, slaFlops: 0, wave: 0, tutorial: false, ...o,
});

export const B = (o: Partial<BenchmarkDef> & Pick<BenchmarkDef, "id" | "durationSec" | "minAvgFlops">): BenchmarkDef => ({
  feature: null, minValid: 0.95, maxRetry: 0.05, maxTempC: 999, allowShutdown: false, mem: 1200, data: 0, phase: NO_MIX, sync: 0, circuit: 0, maxJoule: 0, plug: false, ...o,
});

export const R = (o: Partial<ResearchDef> & Pick<ResearchDef, "id" | "domain" | "rd" | "cash" | "ops" | "x" | "y">): ResearchDef => ({
  mandatory: false, minShare: 0.2, prereqs: [], evidence: [], benchmarks: [], unlocksModules: [], feature: null, ...o,
});
