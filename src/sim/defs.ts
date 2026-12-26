import type { ModuleDef, ResearchDef, Suitability, TaskDef, TaskPhaseDef, ThermalLimits } from "./types";

// Shorthand for the content tables: every entry names only what makes it special.

export const PASSIVE: ThermalLimits = { normal: 60, warning: 75, critical: 90, shutdown: 105 };
export const S = (serial = 1, parallel = 1, memory = 1, bandwidth = 1, latency = 1): Suitability => ({ serial, parallel, memory, bandwidth, latency });

const plain = {
  era: "tube" as const, computeFlops: 0, precisionDigits: 0, memoryBytes: 0, bandwidthBps: 0, supplyW: 0,
  powerNode: false, dataNode: false, fanStrength: 0, fanRange: 0, extractionW: 0,
  overclockable: false, stableFreq: 1, startupTicks: 30, unlock: null as string | null,
  suit: S(), thermal: PASSIVE, tubes: false, store: null, files: false, wall: false,
};
type Own = "id" | "category" | "w" | "h" | "cost" | "idleW" | "loadW" | "heatW" | "maintPerMin" | "sort";
export const M = (o: Partial<ModuleDef> & Pick<ModuleDef, Own>): ModuleDef => ({ ...plain, ...o });

export const P = (ops: number, tags: TaskPhaseDef["tags"], o: Partial<TaskPhaseDef> = {}): TaskPhaseDef => ({
  ops, tags, memMin: 200, memRec: 600, bandwidth: 1500, latencyTolUs: 150, precision: 8, stabilityMin: 0.3, routines: [], ...o,
});

export const T = (o: Partial<TaskDef> & Pick<TaskDef, "id" | "category" | "phases" | "sort">): TaskDef => ({
  era: "tube", year: 1946, repRequired: 0, prereqTasks: [], prereqResearch: [], deadlineSec: null, payout: 0, rd: 0, rep: 0,
  evidence: [], abandonPenalty: 0, repeatable: false, windowSec: 60, windowPay: 0, windowRd: 0, slaFlops: 0, tutorial: false, ...o,
});

export const R = (o: Partial<ResearchDef> & Pick<ResearchDef, "id" | "domain" | "rd" | "cash" | "ops" | "x" | "y">): ResearchDef => ({
  era: "tube", mandatory: false, minShare: 0.2, prereqs: [], evidence: [], benchmarks: [], unlocksModules: [], feature: null, ...o,
});
