import type { EraDef } from "../era";
import type { ThermalLimits } from "../types";
import { B, base, P, R, S, T } from "./build";

const PLASTIC: ThermalLimits = { normal: 48, warning: 60, critical: 72, shutdown: 84 };
const MEMORY: ThermalLimits = { normal: 45, warning: 56, critical: 68, shutdown: 80 };
const K = 1024;

/** 1975 to 1990: a computer fits on a bench. The chip is quick, its memory is not, so what it needs often has to stay close. */
export const PERSONAL_ERA: EraDef = {
  id: "personal",
  years: [1975, 1990],
  yearSec: 285,
  signature: "cache",
  money: 1,
  budget: 5200,
  heatGain: 36,
  airW: 900, // the garage door stays half open
  legacy: ["sram-cache", "dram-board"],
  heat: PLASTIC,
  wires: ["rush", "demo", "press", "surplus"],
  rush: [260, 0.0006],
  snagOn: ["dram-board"],
  snagAward: "chip-creep",
  capstone: "res-web",
  firstTask: "task-invoices",
  core: ["bus-controller", "cisc-board", "dram-board"],
  starter: [["switching-supply", 4, 6], ["bus-controller", 5, 6], ["cisc-board", 6, 6], ["sram-cache", 8, 6], ["dram-board", 6, 5]],
  objectives: [
    { id: "p_build", done: (s) => s.facility.clusters.some((c) => c.valid) || s.tasks.completedDefs.length > 0 },
    { id: "p_first", done: (s) => s.tasks.completedDefs.includes("task-invoices") },
    { id: "p_two", done: (s) => s.facility.clusters.filter((c) => c.valid).length > 1 || s.research.status["res-winchester"] === "completed" },
    { id: "p_risc", done: (s) => s.research.status["res-reduced-instructions"] === "completed" },
    { id: "p_benchmarks", done: (s) => !!s.benchmarks.best["bench-integer"]?.passed && !!s.benchmarks.best["bench-floating"]?.passed },
    { id: "p_pages", done: (s) => s.research.evidence.includes("linked-pages") },
    { id: "p_final", done: (s) => s.campaign.revealed },
  ],
  modules: [
    { ...base, id: "switching-supply", category: "power", w: 1, h: 2, cost: 190, idleW: 0, loadW: 0, heatW: 9, supplyW: 260, powerNode: true, startupTicks: 5, maintPerMin: 0.6, sort: 1 },
    { ...base, id: "power-strip", category: "power", w: 1, h: 1, cost: 30, idleW: 0, loadW: 0, heatW: 1, powerNode: true, startupTicks: 5, maintPerMin: 0.1, sort: 2 },
    { ...base, id: "cisc-board", category: "compute", w: 2, h: 2, cost: 880, idleW: 14, loadW: 44, heatW: 38, computeFlops: 500000, precisionDigits: 14, wait: 1.6, socket: true, dataNode: true, thermal: PLASTIC, suit: S(1.05, 1, 1, 1, 1), overclockable: true, stableFreq: 1.12, startupTicks: 30, maintPerMin: 3, sort: 3 },
    { ...base, id: "risc-board", category: "compute", w: 2, h: 2, cost: 5400, idleW: 20, loadW: 62, heatW: 50, computeFlops: 2600000, precisionDigits: 16, wait: 7, socket: true, dataNode: true, thermal: PLASTIC, suit: S(1.08, 1.12, 1, 1.05, 1.1), overclockable: true, stableFreq: 1.1, startupTicks: 30, maintPerMin: 9, unlock: "res-reduced-instructions", sort: 4 },
    { ...base, id: "sram-cache", category: "memory", w: 1, h: 2, cost: 640, idleW: 5, loadW: 13, heatW: 11, cacheBytes: 64 * K, plugs: true, dataNode: true, thermal: MEMORY, startupTicks: 10, maintPerMin: 1.5, sort: 5 },
    { ...base, id: "math-coprocessor", category: "compute", w: 1, h: 2, cost: 780, idleW: 6, loadW: 18, heatW: 17, fpu: true, plugs: true, dataNode: true, thermal: PLASTIC, startupTicks: 10, maintPerMin: 1.8, unlock: "res-floating-point", sort: 6 },
    { ...base, id: "bus-controller", category: "control", w: 1, h: 2, cost: 340, idleW: 6, loadW: 15, heatW: 12, dataNode: true, thermal: PLASTIC, suit: S(1.08, 1, 1, 1, 1.05), startupTicks: 20, maintPerMin: 1, sort: 7 },
    { ...base, id: "dram-board", category: "memory", w: 2, h: 1, cost: 420, idleW: 6, loadW: 18, heatW: 15, memoryBytes: 512 * K, bandwidthBps: 1600000, dataNode: true, thermal: MEMORY, suit: S(1, 1, 1.08, 1, 1), startupTicks: 15, maintPerMin: 1, sort: 8 },
    { ...base, id: "floppy-drive", category: "io", w: 1, h: 1, cost: 170, idleW: 3, loadW: 9, heatW: 7, dataNode: true, thermal: MEMORY, startupTicks: 10, maintPerMin: 0.6, sort: 9 },
    { ...base, id: "hard-disk", category: "io", w: 2, h: 1, cost: 1500, idleW: 12, loadW: 28, heatW: 24, bandwidthBps: 900000, dataNode: true, thermal: MEMORY, suit: S(1, 1, 1.05, 1.15, 1), startupTicks: 40, maintPerMin: 3, unlock: "res-winchester", sort: 10 },
    { ...base, id: "ethernet-card", category: "io", w: 1, h: 2, cost: 690, idleW: 4, loadW: 10, heatW: 9, dataNode: true, thermal: PLASTIC, startupTicks: 10, maintPerMin: 1.4, unlock: "res-ethernet", sort: 11 },
    { ...base, id: "case-fan", category: "cooling", w: 1, h: 1, cost: 45, idleW: 2, loadW: 5, heatW: 1, fanStrength: 0.026, fanRange: 3, startupTicks: 5, maintPerMin: 0.2, sort: 12 },
  ],
  tasks: [
    T({ id: "task-invoices", category: "project", year: 1975, sort: 1, tutorial: true, phases: [P(80e6, ["serial"], { memMin: 128 * K, memRec: 256 * K, bandwidth: 400000, reads: 0.55, locality: 0.95, working: 24 * K })], deadlineSec: 330, payout: 3400, rd: 45, rep: 2, abandonPenalty: 250 }),
    T({ id: "task-bookkeeping", category: "service", year: 1975, sort: 2, phases: [P(1e15, ["serial", "sustained"], { memMin: 128 * K, memRec: 256 * K, bandwidth: 300000, reads: 0.5, locality: 0.92, working: 32 * K })], windowPay: 480, windowRd: 7, slaFlops: 260000, rep: 0.25, prereqTasks: ["task-invoices"] }),
    T({ id: "task-bus-traces", category: "experiment", year: 1975, sort: 3, phases: [P(90e6, ["serial", "research-unlock"], { memMin: 128 * K, memRec: 256 * K, bandwidth: 300000, reads: 0.5, locality: 0.6, working: 64 * K })], payout: 900, rd: 110, rep: 1, evidence: ["bus-traces"], prereqTasks: ["task-invoices"], abandonPenalty: 80, repeatable: true }),
    T({ id: "task-arcade", category: "project", year: 1975, sort: 4, repRequired: 2, phases: [P(150e6, ["latency", "time-sensitive"], { memMin: 128 * K, memRec: 256 * K, bandwidth: 500000, latencyTolUs: 60, reads: 0.6, locality: 0.96, working: 48 * K, needs: ["floppy-drive"] })], deadlineSec: 420, payout: 6800, rd: 75, rep: 4, abandonPenalty: 700, prereqTasks: ["task-invoices"], repeatable: true }),
    T({ id: "task-house-plans", category: "project", year: 1975, sort: 5, repRequired: 4, phases: [P(100e6, ["vector", "high-precision"], { precision: 14, memMin: 256 * K, memRec: 512 * K, bandwidth: 700000, reads: 0.25, locality: 0.5, working: 96 * K, math: 0.45 })], deadlineSec: 760, payout: 9800, rd: 95, rep: 4, abandonPenalty: 1000, repeatable: true }),
    T({ id: "task-what-if", category: "project", year: 1975, sort: 6, repRequired: 5, phases: [
      P(110e6, ["serial", "multi-phase"], { memMin: 256 * K, memRec: 512 * K, bandwidth: 600000, reads: 0.5, locality: 0.93, working: 56 * K }),
      P(60e6, ["parallel", "multi-phase"], { precision: 14, memMin: 256 * K, memRec: 768 * K, bandwidth: 700000, reads: 0.3, locality: 0.6, working: 64 * K, math: 0.35 }),
    ], deadlineSec: 900, payout: 13500, rd: 110, rep: 4, abandonPenalty: 1500 }),
    T({ id: "task-mailing-list", category: "service", year: 1975, sort: 7, repRequired: 7, phases: [P(1e15, ["memory-heavy", "sustained"], { memMin: 512 * K, memRec: 1024 * K, bandwidth: 1200000, reads: 0.5, locality: 0.2, working: 256 * K, needs: ["hard-disk"] })], windowPay: 1500, windowRd: 14, slaFlops: 520000, rep: 0.3 }),
    T({ id: "task-newspaper", category: "project", year: 1975, sort: 8, repRequired: 10, phases: [P(460e6, ["memory-heavy", "bandwidth"], { memMin: 1024 * K, memRec: 2048 * K, bandwidth: 2600000, reads: 0.45, locality: 0.8, working: 64 * K, needs: ["hard-disk"] })], deadlineSec: 900, payout: 24000, rd: 140, rep: 5, abandonPenalty: 2500 }),
    T({ id: "task-compiler", category: "project", year: 1975, sort: 9, repRequired: 13, phases: [P(900e6, ["serial"], { memMin: 512 * K, memRec: 1536 * K, bandwidth: 2000000, reads: 0.55, locality: 0.95, working: 80 * K, needs: ["hard-disk"] })], deadlineSec: 900, payout: 36000, rd: 160, rep: 5, abandonPenalty: 3500, repeatable: true }),
    T({ id: "task-glass-ball", category: "project", year: 1975, sort: 10, repRequired: 13, phases: [P(680e6, ["parallel", "high-precision", "thermal"], { precision: 14, memMin: 512 * K, memRec: 1024 * K, bandwidth: 1200000, reads: 0.12, locality: 0.8, working: 48 * K, math: 0.7 })], deadlineSec: 1000, payout: 39000, rd: 160, rep: 5, abandonPenalty: 3800, repeatable: true }),
    T({ id: "task-bulletin-board", category: "service", year: 1975, sort: 11, repRequired: 15, phases: [P(1e15, ["latency", "sustained"], { memMin: 512 * K, memRec: 1536 * K, bandwidth: 1500000, latencyTolUs: 70, reads: 0.4, locality: 0.75, working: 96 * K, needs: ["ethernet-card", "hard-disk"] })], windowPay: 4200, windowRd: 18, slaFlops: 1500000, rep: 0.35 }),
    T({ id: "task-linked-pages", category: "project", year: 1975, sort: 12, repRequired: 18, phases: [
      P(400e6, ["serial", "multi-phase"], { memMin: 1024 * K, memRec: 2048 * K, bandwidth: 2200000, reads: 0.5, locality: 0.94, working: 64 * K, needs: ["hard-disk"] }),
      P(260e6, ["latency", "multi-phase"], { memMin: 1024 * K, memRec: 2048 * K, bandwidth: 2000000, latencyTolUs: 60, reads: 0.4, locality: 0.7, working: 96 * K, needs: ["ethernet-card", "hard-disk"] }),
    ], payout: 34000, rd: 180, rep: 6, evidence: ["linked-pages"], prereqResearch: ["res-ethernet"], abandonPenalty: 3000 }),
  ],
  research: [
    R({ id: "res-floating-point", domain: "architecture", mandatory: true, rd: 40, cash: 700, ops: 28e6, unlocksModules: ["math-coprocessor"], x: 0, y: 0 }),
    R({ id: "res-winchester", domain: "memory", mandatory: true, rd: 60, cash: 1200, ops: 44e6, unlocksModules: ["hard-disk"], x: 0, y: 1 }),
    R({ id: "res-layered-boards", domain: "thermal", rd: 45, cash: 900, ops: 36e6, feature: "burn-in", x: 0, y: 2 }),
    R({ id: "res-parity-chips", domain: "fabrication", rd: 70, cash: 1500, ops: 60e6, feature: "error-checking", prereqs: ["res-layered-boards"], x: 1, y: 2 }),
    R({ id: "res-pc-suite", domain: "software", mandatory: true, rd: 70, cash: 1400, ops: 60e6, feature: "pc-suite", prereqs: ["res-floating-point"], x: 1, y: 0 }),
    R({ id: "res-reduced-instructions", domain: "architecture", mandatory: true, rd: 120, cash: 5500, ops: 150e6, prereqs: ["res-winchester"], evidence: ["bus-traces"], unlocksModules: ["risc-board"], x: 1, y: 1 }),
    R({ id: "res-tagged-cache", domain: "memory", rd: 90, cash: 4800, ops: 200e6, feature: "tagged-cache", prereqs: ["res-reduced-instructions"], x: 2, y: 0 }),
    R({ id: "res-ethernet", domain: "architecture", mandatory: true, rd: 120, cash: 7000, ops: 300e6, prereqs: ["res-reduced-instructions", "res-pc-suite"], unlocksModules: ["ethernet-card"], x: 2, y: 1 }),
    R({ id: "res-portable-system", domain: "software", rd: 130, cash: 5200, ops: 320e6, feature: "compatible-family", prereqs: ["res-pc-suite"], x: 2, y: 2 }),
    R({ id: "res-window-system", domain: "software", mandatory: true, rd: 140, cash: 9000, ops: 460e6, feature: "third-contract", prereqs: ["res-ethernet"], x: 3, y: 1 }),
    R({ id: "res-web", domain: "software", mandatory: true, rd: 230, cash: 30000, ops: 1000e6, minShare: 0.3, prereqs: ["res-window-system"], evidence: ["linked-pages"], benchmarks: ["bench-integer", "bench-floating"], x: 4, y: 1 }),
  ],
  benchmarks: [
    B({ id: "bench-integer", durationSec: 60, feature: "pc-suite", minAvgFlops: 1700000, mem: 1024 * K, minValid: 0.96, maxRetry: 0.05, phase: { reads: 0.55, locality: 0.95, working: 64 * K, math: 0 } }),
    B({ id: "bench-floating", durationSec: 60, feature: "pc-suite", minAvgFlops: 1300000, mem: 1024 * K, minValid: 0.96, maxRetry: 0.05, phase: { reads: 0.12, locality: 0.8, working: 48 * K, math: 0.7 } }),
  ],
};
