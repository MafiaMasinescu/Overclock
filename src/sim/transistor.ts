import { M, P, R, S, T } from "./defs";
import type { BenchmarkDef, ModuleDef, ResearchDef, TaskDef, ThermalLimits } from "./types";

// 1949 to 1958. Two things are new. Machines remember their own programs, on a drum that never waits for them. And
// transistors need almost no power, but the early ones are germanium and fail at temperatures a tube does not notice.

const POINT: ThermalLimits = { normal: 30, warning: 36, critical: 46, shutdown: 56 };
const JUNCTION: ThermalLimits = { normal: 36, warning: 44, critical: 55, shutdown: 66 };
const SILICON: ThermalLimits = { normal: 75, warning: 100, critical: 125, shutdown: 145 };
const CORES: ThermalLimits = { normal: 40, warning: 50, critical: 62, shutdown: 76 };

const era = "transistor" as const;

export const SOLID_MODULES: ModuleDef[] = [
  M({ id: "magnetic-drum", era, category: "memory", w: 2, h: 2, cost: 2600, idleW: 200, loadW: 900, heatW: 520, memoryBytes: 16000, bandwidthBps: 18000, dataNode: true, store: "drum", suit: S(1.05, 1, 1.1, 1, 0.92), startupTicks: 60, maintPerMin: 5, sort: 21 }),
  M({ id: "germanium-board", era, category: "compute", w: 1, h: 2, cost: 2200, idleW: 30, loadW: 130, heatW: 115, computeFlops: 620, precisionDigits: 10, dataNode: true, thermal: POINT, suit: S(1.02, 1.02), overclockable: true, stableFreq: 1.03, startupTicks: 10, maintPerMin: 3, unlock: "sol-point-contact", sort: 22 }),
  M({ id: "transistor-sequencer", era, category: "control", w: 1, h: 1, cost: 1800, idleW: 25, loadW: 80, heatW: 70, dataNode: true, thermal: JUNCTION, suit: S(1.15, 1, 1, 1, 1.12), overclockable: true, stableFreq: 1.12, startupTicks: 10, maintPerMin: 2, unlock: "sol-point-contact", sort: 23 }),
  M({ id: "tape-unit", era, category: "io", w: 1, h: 2, cost: 3200, idleW: 120, loadW: 480, heatW: 340, dataNode: true, files: true, suit: S(1.05, 1, 1, 1.12, 1), startupTicks: 20, maintPerMin: 4, unlock: "sol-tape", sort: 24 }),
  M({ id: "partition", era, category: "cooling", w: 1, h: 1, cost: 90, idleW: 0, loadW: 0, heatW: 0, wall: true, startupTicks: 0, maintPerMin: 0, sort: 25 }),
  M({ id: "junction-processor", era, category: "compute", w: 2, h: 2, cost: 9500, idleW: 140, loadW: 900, heatW: 820, computeFlops: 3200, precisionDigits: 12, dataNode: true, thermal: JUNCTION, suit: S(1.08, 1.15, 1, 1.05, 1.05), overclockable: true, stableFreq: 1.1, startupTicks: 15, maintPerMin: 8, unlock: "sol-junction", sort: 26 }),
  M({ id: "core-memory", era, category: "memory", w: 1, h: 2, cost: 8500, idleW: 120, loadW: 420, heatW: 340, memoryBytes: 32000, bandwidthBps: 140000, dataNode: true, store: "core", thermal: CORES, suit: S(1.1, 1.05, 1.2, 1.25, 1.2), startupTicks: 15, maintPerMin: 5, unlock: "sol-core", sort: 27 }),
  M({ id: "silicon-processor", era, category: "compute", w: 3, h: 2, cost: 27000, idleW: 500, loadW: 2200, heatW: 2050, computeFlops: 8400, precisionDigits: 12, dataNode: true, thermal: SILICON, suit: S(1.1, 1.2, 1, 1.1, 1.05), overclockable: true, stableFreq: 1.18, startupTicks: 20, maintPerMin: 14, unlock: "sol-silicon", sort: 28 }),
];

export const SOLID_TASKS: TaskDef[] = [
  T({ id: "job-bakery", era, category: "project", sort: 21, year: 1949, tutorial: true, phases: [P(120000, ["serial"], { memMin: 800, memRec: 3000, bandwidth: 4000, routines: ["sum"] })], payout: 8000, rd: 70, rep: 2 }),
  T({ id: "job-forecast", era, category: "project", sort: 22, year: 1950, prereqTasks: ["job-bakery"], phases: [
    P(380000, ["parallel", "multi-phase"], { memMin: 3000, memRec: 12000, bandwidth: 12000, precision: 10, routines: ["curve"] }),
    P(140000, ["serial", "multi-phase"], { memMin: 2000, memRec: 6000, bandwidth: 6000, routines: ["sum"] }),
  ], deadlineSec: 1000, payout: 30000, rd: 130, rep: 5, abandonPenalty: 4000 }),
  T({ id: "job-payroll", era, category: "service", sort: 23, year: 1949, prereqTasks: ["job-bakery"], phases: [P(1e12, ["serial", "sustained", "io"], { memMin: 2000, memRec: 8000, bandwidth: 5000, routines: ["sort", "sum"] })], windowPay: 2400, windowRd: 8, slaFlops: 700, rep: 0.4 }),
  T({ id: "job-hearing", era, category: "experiment", sort: 24, year: 1949, prereqTasks: ["job-bakery"], phases: [P(260000, ["serial", "research-unlock"], { memMin: 1000, memRec: 4000, bandwidth: 4000, routines: ["match"] })], payout: 7000, rd: 160, rep: 2, evidence: ["junction-samples"], abandonPenalty: 500 }),
  T({ id: "job-census", era, category: "project", sort: 25, year: 1951, repRequired: 6, phases: [
    P(850000, ["memory-heavy", "files", "multi-phase"], { memMin: 8000, memRec: 20000, bandwidth: 16000, routines: ["sort"] }),
    P(400000, ["serial", "files", "multi-phase"], { memMin: 4000, memRec: 12000, bandwidth: 12000, routines: ["sum"] }),
  ], deadlineSec: 1300, payout: 54000, rd: 180, rep: 7, abandonPenalty: 8000 }),
  T({ id: "job-election", era, category: "project", sort: 26, year: 1952, repRequired: 10, phases: [P(700000, ["time-sensitive", "burst", "historical"], { memMin: 4000, memRec: 12000, bandwidth: 14000, routines: ["match", "sum"] })], deadlineSec: 260, payout: 56000, rd: 120, rep: 10, abandonPenalty: 12000 }),
  T({ id: "job-seats", era, category: "service", sort: 27, year: 1953, repRequired: 14, phases: [P(1e12, ["latency", "sustained", "io"], { memMin: 8000, memRec: 24000, bandwidth: 20000, latencyTolUs: 60, routines: ["table", "match"] })], windowPay: 5200, windowRd: 14, slaFlops: 2600, rep: 0.6 }),
  T({ id: "job-translation", era, category: "experiment", sort: 28, year: 1954, repRequired: 14, phases: [P(1500000, ["memory-heavy", "historical"], { memMin: 12000, memRec: 32000, bandwidth: 24000, routines: ["table", "sort"] })], payout: 30000, rd: 340, rep: 4, abandonPenalty: 3000, repeatable: true }),
  T({ id: "job-radar", era, category: "project", sort: 29, year: 1954, repRequired: 18, phases: [P(2800000, ["latency", "secret", "parallel"], { memMin: 8000, memRec: 24000, bandwidth: 40000, latencyTolUs: 60, precision: 10, routines: ["match", "curve"] })], deadlineSec: 900, payout: 125000, rd: 120, rep: -6, abandonPenalty: 25000 }),
  T({ id: "job-protein", era, category: "project", sort: 30, year: 1955, repRequired: 20, phases: [
    P(3400000, ["parallel", "memory-heavy", "multi-phase"], { memMin: 16000, memRec: 48000, bandwidth: 60000, precision: 12, routines: ["grid"] }),
    P(1900000, ["vector", "high-precision", "multi-phase"], { memMin: 12000, memRec: 32000, bandwidth: 40000, precision: 12, routines: ["curve"] }),
  ], deadlineSec: 1500, payout: 105000, rd: 420, rep: 10, abandonPenalty: 20000 }),
  T({ id: "job-orbit", era, category: "project", sort: 31, year: 1957, repRequired: 24, phases: [P(4200000, ["time-sensitive", "high-precision", "historical"], { memMin: 12000, memRec: 32000, bandwidth: 40000, precision: 12, routines: ["curve", "table"] })], deadlineSec: 600, payout: 130000, rd: 380, rep: 12, evidence: ["orbit-data"], abandonPenalty: 30000 }),
];

export const SOLID_RESEARCH: ResearchDef[] = [
  R({ id: "sol-assembler", era, domain: "software", rd: 60, cash: 3000, ops: 260000, feature: "assembler", x: 0, y: 0 }),
  R({ id: "sol-tape", era, domain: "memory", rd: 70, cash: 4000, ops: 240000, unlocksModules: ["tape-unit"], x: 0, y: 1 }),
  R({ id: "sol-point-contact", era, domain: "fabrication", mandatory: true, rd: 50, cash: 3000, ops: 140000, unlocksModules: ["germanium-board", "transistor-sequencer"], x: 0, y: 2 }),
  R({ id: "sol-cold-air", era, domain: "thermal", rd: 80, cash: 6000, ops: 320000, feature: "cold-air", x: 0, y: 3 }),
  R({ id: "sol-fortran", era, domain: "software", rd: 210, cash: 22000, ops: 1700000, prereqs: ["sol-assembler"], feature: "fortran", x: 1, y: 0 }),
  R({ id: "sol-core", era, domain: "memory", rd: 150, cash: 14000, ops: 700000, prereqs: ["sol-tape"], unlocksModules: ["core-memory"], x: 1, y: 1 }),
  R({ id: "sol-junction", era, domain: "fabrication", mandatory: true, rd: 130, cash: 11000, ops: 450000, prereqs: ["sol-point-contact"], evidence: ["junction-samples"], unlocksModules: ["junction-processor"], x: 1, y: 2 }),
  R({ id: "sol-printed", era, domain: "architecture", rd: 160, cash: 15000, ops: 1000000, prereqs: ["sol-junction"], feature: "printed", x: 2, y: 3 }),
  R({ id: "sol-silicon", era, domain: "fabrication", mandatory: true, rd: 240, cash: 28000, ops: 1900000, prereqs: ["sol-junction"], unlocksModules: ["silicon-processor"], x: 2, y: 2 }),
  R({ id: "sol-all-solid", era, domain: "architecture", mandatory: true, rd: 450, cash: 70000, ops: 5500000, minShare: 0.3, prereqs: ["sol-silicon"], evidence: ["orbit-data"], benchmarks: ["bench-solid", "bench-suite"], x: 3, y: 1.5 }),
];

export const SOLID_BENCHMARKS: BenchmarkDef[] = [
  { id: "bench-solid", era, solid: true, durationSec: 20, feature: null, minAvgFlops: 12000, minValid: 0.96, maxRetry: 0.05, maxTempC: 999, allowShutdown: false },
  { id: "bench-suite", era, solid: true, routines: ["sort", "curve", "grid"], durationSec: 90, feature: null, minAvgFlops: 8000, minValid: 0.97, maxRetry: 0.03, maxTempC: 999, allowShutdown: false },
];
