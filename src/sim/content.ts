import { M, P, R, S, T } from "./defs";
import { SOLID_BENCHMARKS, SOLID_MODULES, SOLID_RESEARCH, SOLID_TASKS } from "./transistor";
import type { BenchmarkDef, EraId, ModuleDef, ResearchDef, TaskDef, ThermalLimits } from "./types";

export const CONTENT_VERSION = "0.2.0";

/** Length and calendar of the two eras. A year of the second one is shorter, because more happens in it. */
export const ERAS: Record<EraId, { from: number; to: number; secPerYear: number }> = {
  tube: { from: 1946, to: 1949, secPerYear: 1200 },
  transistor: { from: 1949, to: 1959, secPerYear: 300 },
};

/** One tier of hardware for each era, oldest first. */
export const TIERS = Object.keys(ERAS) as EraId[];
/** Tiers the player has reached. Later ones are not mentioned anywhere. */
export const tiersBy = (now: EraId): EraId[] => TIERS.slice(0, TIERS.indexOf(now) + 1);

export const BALANCE = {
  tickSec: 0.1,
  gridW: 24,
  gridH: 16,
  ambientC: 22,
  heatCoef: 0.0034, // °C per W per second on a tile
  ambientRecovery: 0.022, // per second
  diffusion: 0.03, // per second per neighbour
  baseExtractionW: 7000,
  roomHeatCoef: 0.00012, // °C per excess W per second
  roomRecovery: 0.02,
  roomMaxC: 48,
  latencyPerStepUs: 10,
  startingCash: 7000,
  laborPerModule: 45,
  laborPerRoute: 8,
  energyPricePerKWh: 0.028,
  shutdownFee: 350,
  salvageRatio: 0.6,
  creditLimit: -4000,
  pulseCooldownSec: 30,
  pulseDurationSec: 4,
  taskSlots: 2,
  oc: {
    eco: { freq: 0.8, volt: 0.9 },
    balanced: { freq: 1.0, volt: 1.0 },
    boost: { freq: 1.25, volt: 1.1 },
    manualFreq: [0.65, 1.4] as const,
    manualVolt: [0.85, 1.2] as const,
  },
};

const TUBE: ThermalLimits = { normal: 55, warning: 70, critical: 85, shutdown: 95 };
const RELAY: ThermalLimits = { normal: 50, warning: 65, critical: 80, shutdown: 92 };
const MERCURY: ThermalLimits = { normal: 52, warning: 66, critical: 80, shutdown: 92 };

export const MODULES: ModuleDef[] = [
  M({ id: "mains-feed", category: "power", w: 2, h: 2, cost: 1200, idleW: 0, loadW: 0, heatW: 260, supplyW: 12000, powerNode: true, startupTicks: 10, maintPerMin: 4, sort: 1 }),
  M({ id: "distribution-panel", category: "power", w: 1, h: 1, cost: 220, idleW: 0, loadW: 0, heatW: 40, powerNode: true, startupTicks: 5, maintPerMin: 1, sort: 2 }),
  M({ id: "relay-calculator", category: "compute", w: 2, h: 1, cost: 650, idleW: 120, loadW: 520, heatW: 470, computeFlops: 70, precisionDigits: 8, dataNode: true, thermal: RELAY, suit: S(1.08, 0.8, 1, 0.9, 0.9), startupTicks: 8, maintPerMin: 3, sort: 3 }),
  M({ id: "tube-accumulator", tubes: true, category: "compute", w: 2, h: 2, cost: 2100, idleW: 700, loadW: 2600, heatW: 2450, computeFlops: 420, precisionDigits: 10, dataNode: true, thermal: TUBE, suit: S(1, 1.05, 1, 1, 1), overclockable: true, stableFreq: 1.12, startupTicks: 40, maintPerMin: 9, sort: 4 }),
  M({ id: "tube-multiplier", tubes: true, category: "compute", w: 3, h: 2, cost: 4200, idleW: 1100, loadW: 4300, heatW: 4100, computeFlops: 1050, precisionDigits: 10, dataNode: true, thermal: TUBE, suit: S(0.88, 1.22, 1, 1.05, 0.95), overclockable: true, stableFreq: 1.07, startupTicks: 50, maintPerMin: 15, unlock: "res-multiplier", sort: 5 }),
  M({ id: "master-programmer", tubes: true, category: "control", w: 1, h: 2, cost: 1400, idleW: 250, loadW: 780, heatW: 720, dataNode: true, thermal: TUBE, suit: S(1.12, 1, 1, 1, 1.08), overclockable: true, stableFreq: 1.15, startupTicks: 30, maintPerMin: 4, sort: 6 }),
  M({ id: "function-table", category: "memory", w: 1, h: 2, cost: 750, idleW: 150, loadW: 480, heatW: 430, memoryBytes: 600, bandwidthBps: 2400, dataNode: true, thermal: TUBE, suit: S(1.05, 1, 0.9, 0.9, 1.15), startupTicks: 25, maintPerMin: 2, sort: 7 }),
  M({ id: "mercury-delay-line", tubes: true, category: "memory", w: 3, h: 1, cost: 2300, idleW: 450, loadW: 950, heatW: 760, memoryBytes: 4000, bandwidthBps: 6500, dataNode: true, thermal: MERCURY, suit: S(1, 1, 1.15, 1, 0.85), startupTicks: 60, maintPerMin: 5, sort: 8 }),
  M({ id: "williams-tube", tubes: true, category: "memory", w: 2, h: 1, cost: 3400, idleW: 500, loadW: 1250, heatW: 1150, memoryBytes: 2048, bandwidthBps: 22000, dataNode: true, thermal: TUBE, suit: S(1, 1.05, 1.05, 1.25, 1.1), startupTicks: 40, maintPerMin: 6, unlock: "res-williams-tube", sort: 9 }),
  M({ id: "card-reader", category: "io", w: 1, h: 2, cost: 600, idleW: 80, loadW: 380, heatW: 300, dataNode: true, thermal: RELAY, suit: S(1.02, 1, 1, 1, 1), startupTicks: 10, maintPerMin: 2, sort: 10 }),
  M({ id: "ventilation-fan", category: "cooling", w: 1, h: 1, cost: 220, idleW: 60, loadW: 160, heatW: 20, fanStrength: 0.022, fanRange: 4, startupTicks: 5, maintPerMin: 0.5, sort: 11 }),
  M({ id: "air-handler", category: "cooling", w: 2, h: 2, cost: 1800, idleW: 300, loadW: 1300, heatW: 100, fanStrength: 0.03, fanRange: 1, extractionW: 11000, startupTicks: 20, maintPerMin: 3, unlock: "res-ventilation", sort: 12 }),
  ...SOLID_MODULES,
];

export const MODULE_MAP: Record<string, ModuleDef> = Object.fromEntries(MODULES.map((m) => [m.id, m]));

export const TASKS: TaskDef[] = [
  T({ id: "task-weather-pilot", category: "project", sort: 1, tutorial: true, phases: [P(90000, ["parallel", "time-sensitive"], { memMin: 150, memRec: 500 })], deadlineSec: 205, payout: 4200, rd: 45, rep: 2, abandonPenalty: 300 }),
  T({ id: "task-census", category: "service", sort: 2, phases: [P(1e12, ["serial", "sustained", "io"], { memMin: 300, memRec: 900, bandwidth: 1200 })], windowSec: 60, windowPay: 520, windowRd: 3, slaFlops: 180, rep: 0.25, prereqTasks: ["task-weather-pilot"] }),
  T({ id: "task-wiring-study", category: "experiment", sort: 3, phases: [P(150000, ["serial", "research-unlock"], { memMin: 200, memRec: 600 })], payout: 1500, rd: 110, rep: 1, evidence: ["wiring-data"], prereqTasks: ["task-weather-pilot"], abandonPenalty: 100, repeatable: true }),
  T({ id: "task-firing-tables", category: "project", sort: 4, repRequired: 2, phases: [P(170000, ["vector", "multi-phase"], { memMin: 400, memRec: 1200, bandwidth: 2500 }), P(120000, ["serial", "high-precision", "multi-phase"], { precision: 10, memMin: 400, memRec: 1000 })], deadlineSec: 900, payout: 9500, rd: 70, rep: 4, abandonPenalty: 1200, prereqTasks: ["task-weather-pilot"], repeatable: true }),
  T({ id: "task-actuarial", category: "service", sort: 5, year: 1947, repRequired: 5, phases: [P(1e12, ["serial", "high-precision", "sustained"], { precision: 10, memMin: 1000, memRec: 3000, bandwidth: 3000 })], windowSec: 60, windowPay: 1500, windowRd: 6, slaFlops: 650, rep: 0.3 }),
  T({ id: "task-reactor-diffusion", category: "project", sort: 6, year: 1947, repRequired: 6, phases: [
    P(380000, ["memory-heavy", "multi-phase"], { memMin: 2500, memRec: 6000, bandwidth: 5000 }),
    P(560000, ["parallel", "thermal", "multi-phase"], { memMin: 1500, memRec: 4000, bandwidth: 5000 }),
    P(300000, ["serial", "high-precision", "multi-phase"], { precision: 10, memMin: 1000, memRec: 3000 }),
  ], deadlineSec: 1500, payout: 26000, rd: 160, rep: 6, evidence: ["monte-carlo"], abandonPenalty: 3000 }),
  T({ id: "task-aero-load", category: "project", sort: 7, year: 1947, repRequired: 5, phases: [P(650000, ["vector", "bandwidth"], { memMin: 1500, memRec: 3500, bandwidth: 14000 })], deadlineSec: 1100, payout: 17000, rd: 100, rep: 4, evidence: ["matrix-methods"], abandonPenalty: 2000 }),
  T({ id: "task-contract-k17", category: "project", sort: 8, year: 1947, repRequired: 8, phases: [P(520000, ["latency", "secret", "serial"], { latencyTolUs: 60, memMin: 800, memRec: 2000, bandwidth: 4000 })], deadlineSec: 950, payout: 32000, rd: 40, rep: -3, abandonPenalty: 5000 }),
  ...SOLID_TASKS,
];

export const TASK_MAP: Record<string, TaskDef> = Object.fromEntries(TASKS.map((t) => [t.id, t]));

export const RESEARCH: ResearchDef[] = [
  R({ id: "res-modular-chassis", domain: "architecture", mandatory: true, rd: 35, cash: 900, ops: 45000, feature: "blueprints", x: 0, y: 0 }),
  R({ id: "res-tube-burn-in", domain: "thermal", rd: 30, cash: 700, ops: 40000, feature: "burn-in", x: 0, y: 2 }),
  R({ id: "res-ventilation", domain: "thermal", rd: 45, cash: 1400, ops: 60000, unlocksModules: ["air-handler"], x: 0, y: 3 }),
  R({ id: "res-benchmark-method", domain: "software", mandatory: true, rd: 55, cash: 1200, ops: 75000, feature: "peak-benchmark", prereqs: ["res-modular-chassis"], x: 1, y: 0 }),
  R({ id: "res-multiplier", domain: "architecture", mandatory: true, rd: 85, cash: 2400, ops: 110000, prereqs: ["res-tube-burn-in"], unlocksModules: ["tube-multiplier"], x: 1, y: 2 }),
  R({ id: "res-cable-discipline", domain: "memory", rd: 60, cash: 900, ops: 80000, evidence: ["wiring-data"], feature: "cable-discipline", x: 0, y: 1 }),
  R({ id: "res-williams-tube", domain: "memory", rd: 110, cash: 2800, ops: 150000, prereqs: ["res-cable-discipline"], unlocksModules: ["williams-tube"], x: 1, y: 1 }),
  R({ id: "res-error-checking", domain: "fabrication", rd: 100, cash: 2600, ops: 140000, prereqs: ["res-tube-burn-in"], feature: "error-checking", x: 1, y: 3 }),
  R({ id: "res-stored-program", domain: "software", mandatory: true, rd: 130, cash: 3800, ops: 240000, prereqs: ["res-multiplier", "res-benchmark-method"], feature: "stored-program", x: 2, y: 1 }),
  R({ id: "res-transistor-theory", domain: "fabrication", mandatory: true, rd: 220, cash: 7500, ops: 380000, minShare: 0.3, prereqs: ["res-stored-program"], evidence: ["monte-carlo"], benchmarks: ["bench-peak", "bench-sustained"], x: 3, y: 1 }),
  ...SOLID_RESEARCH,
];

export const RESEARCH_MAP: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

export const BENCHMARKS: BenchmarkDef[] = [
  { id: "bench-peak", era: "tube", durationSec: 15, feature: "peak-benchmark", minAvgFlops: 2400, minValid: 0.95, maxRetry: 0.05, maxTempC: 999, allowShutdown: false },
  { id: "bench-sustained", era: "tube", durationSec: 120, feature: null, minAvgFlops: 1300, minValid: 0.97, maxRetry: 0.03, maxTempC: 85, allowShutdown: false },
  ...SOLID_BENCHMARKS,
];

export const BENCHMARK_MAP: Record<string, BenchmarkDef> = Object.fromEntries(BENCHMARKS.map((b) => [b.id, b]));

export const ACHIEVEMENTS = [
  "first-light", "full-house", "hot-tubes", "cool-head", "overclocker", "architect", "twin-clusters", "peak", "sustained", "transistor", "deep-pockets", "pulse", "debugged", "on-the-wire",
  "one-turn", "full-library", "all-solid", "integrated",
] as const;
