import type { EraDef } from "../era";
import type { ThermalLimits } from "../types";
import { B, base, P, R, S, T } from "./build";

const GERMANIUM: ThermalLimits = { normal: 42, warning: 52, critical: 62, shutdown: 72 };
const SILICON: ThermalLimits = { normal: 55, warning: 68, critical: 80, shutdown: 92 };
const MAGNETIC: ThermalLimits = { normal: 40, warning: 50, critical: 60, shutdown: 72 };

/** 1958 to 1971: transistors are fast, reels are not. The processor waits for its data, until it fits on a chip. */
export const MAINFRAME_ERA: EraDef = {
  id: "mainframe",
  years: [1958, 1971],
  yearSec: 320,
  signature: "feed",
  money: 10,
  budget: 112000,
  legacy: ["tape-drive", "io-channel"],
  heat: GERMANIUM,
  wires: ["rush", "reserve", "audit", "surplus"],
  heatGain: 1,
  airW: 7000,
  rush: [700, 0.0085],
  snagOn: ["tape-drive"],
  snagAward: "splicer",
  capstone: "res-microprocessor",
  firstTask: "task-payroll",
  core: ["batch-console", "discrete-processor", "core-memory", "io-channel", "tape-drive"],
  starter: [["regulated-supply", 3, 6], ["batch-console", 5, 6], ["core-memory", 5, 7], ["discrete-processor", 7, 6], ["io-channel", 9, 6], ["tape-drive", 10, 6]],
  objectives: [
    { id: "m_build", done: (s) => s.facility.clusters.some((c) => c.valid) || s.tasks.completedDefs.length > 0 },
    { id: "m_payroll", done: (s) => s.tasks.completedDefs.includes("task-payroll") },
    { id: "m_disk", done: (s) => s.research.status["res-random-access"] === "completed" },
    { id: "m_chips", done: (s) => s.research.status["res-integrated"] === "completed" && s.research.status["res-time-sharing"] === "completed" },
    { id: "m_benchmarks", done: (s) => !!s.benchmarks.best["bench-scientific"]?.passed && !!s.benchmarks.best["bench-commercial"]?.passed },
    { id: "m_masks", done: (s) => s.research.evidence.includes("mask-set") },
    { id: "m_final", done: (s) => s.campaign.revealed },
  ],
  modules: [
    { ...base, id: "regulated-supply", category: "power", w: 2, h: 2, cost: 16000, idleW: 0, loadW: 0, heatW: 420, supplyW: 30000, powerNode: true, startupTicks: 10, maintPerMin: 40, sort: 1 },
    { ...base, id: "bus-duct", category: "power", w: 1, h: 1, cost: 1400, idleW: 0, loadW: 0, heatW: 30, powerNode: true, startupTicks: 5, maintPerMin: 6, sort: 2 },
    { ...base, id: "discrete-processor", category: "compute", w: 2, h: 2, cost: 24000, idleW: 900, loadW: 2800, heatW: 1200, computeFlops: 40000, precisionDigits: 10, dataNode: true, thermal: GERMANIUM, suit: S(1.05, 1, 1, 1, 1), overclockable: true, stableFreq: 1.12, startupTicks: 40, maintPerMin: 90, sort: 3 },
    { ...base, id: "integrated-processor", category: "compute", w: 2, h: 2, cost: 82000, idleW: 1500, loadW: 5200, heatW: 2900, computeFlops: 130000, precisionDigits: 14, dataNode: true, thermal: SILICON, suit: S(1.05, 1.15, 1, 1.05, 1.1), overclockable: true, stableFreq: 1.1, startupTicks: 40, maintPerMin: 190, unlock: "res-integrated", sort: 4 },
    { ...base, id: "batch-console", category: "control", w: 2, h: 1, cost: 9000, idleW: 250, loadW: 600, heatW: 300, dataNode: true, thermal: GERMANIUM, suit: S(1.08, 1, 1, 1, 1.05), startupTicks: 25, maintPerMin: 30, sort: 5 },
    { ...base, id: "core-memory", category: "memory", w: 2, h: 1, cost: 12000, idleW: 300, loadW: 750, heatW: 420, memoryBytes: 32768, bandwidthBps: 90000, dataNode: true, thermal: GERMANIUM, suit: S(1, 1, 1.05, 1.05, 1.05), startupTicks: 30, maintPerMin: 35, sort: 6 },
    { ...base, id: "magnetic-drum", category: "memory", w: 2, h: 1, cost: 15000, idleW: 450, loadW: 800, heatW: 380, bufferChars: 81920, dataNode: true, thermal: MAGNETIC, startupTicks: 60, maintPerMin: 45, unlock: "res-buffering", sort: 7 },
    { ...base, id: "io-channel", category: "io", w: 1, h: 2, cost: 7500, idleW: 180, loadW: 420, heatW: 210, channel: true, dataNode: true, thermal: GERMANIUM, startupTicks: 20, maintPerMin: 25, sort: 8 },
    { ...base, id: "tape-drive", category: "io", w: 1, h: 2, cost: 6500, idleW: 200, loadW: 750, heatW: 280, reader: { seq: 3000, rnd: 250, runSec: 20, rewindSec: 11 }, dataNode: true, thermal: MAGNETIC, startupTicks: 25, maintPerMin: 30, sort: 9 },
    { ...base, id: "disk-file", category: "io", w: 2, h: 2, cost: 34000, idleW: 800, loadW: 1600, heatW: 850, reader: { seq: 5600, rnd: 4400, runSec: 0, rewindSec: 0 }, dataNode: true, thermal: MAGNETIC, startupTicks: 80, maintPerMin: 110, unlock: "res-random-access", sort: 10 },
    { ...base, id: "terminal", category: "io", w: 1, h: 1, cost: 5200, idleW: 80, loadW: 180, heatW: 110, dataNode: true, thermal: GERMANIUM, startupTicks: 10, maintPerMin: 15, unlock: "res-time-sharing", sort: 11 },
    { ...base, id: "chilled-air", category: "cooling", w: 2, h: 2, cost: 13000, idleW: 600, loadW: 2600, heatW: 120, fanStrength: 0.036, fanRange: 2, extractionW: 9000, startupTicks: 20, maintPerMin: 45, sort: 12 },
  ],
  tasks: [
    T({ id: "task-payroll", category: "project", year: 1958, sort: 1, tutorial: true, phases: [P(6.4e6, ["serial"], { memMin: 8192, memRec: 16384, bandwidth: 20000, data: 0.068 })], deadlineSec: 300, payout: 64000, rd: 45, rep: 2, abandonPenalty: 4000 }),
    T({ id: "task-ledger", category: "service", year: 1958, sort: 2, phases: [P(1e15, ["serial", "sustained"], { memMin: 8192, memRec: 16384, bandwidth: 20000, data: 0.068 })], windowPay: 7800, windowRd: 5, slaFlops: 21000, rep: 0.25, prereqTasks: ["task-payroll"] }),
    T({ id: "task-queue-study", category: "experiment", year: 1958, sort: 3, phases: [P(7e6, ["serial", "research-unlock"], { memMin: 6144, memRec: 12288, bandwidth: 20000, data: 0.03 })], payout: 14000, rd: 110, rep: 1, evidence: ["queue-data"], prereqTasks: ["task-payroll"], abandonPenalty: 1000, repeatable: true }),
    T({ id: "task-orbit", category: "project", year: 1958, sort: 4, repRequired: 2, phases: [P(16e6, ["serial", "high-precision"], { precision: 10, memMin: 10240, memRec: 24576, bandwidth: 30000 })], deadlineSec: 540, payout: 98000, rd: 75, rep: 4, abandonPenalty: 12000, prereqTasks: ["task-payroll"], repeatable: true }),
    T({ id: "task-census-tapes", category: "project", year: 1958, sort: 5, repRequired: 4, phases: [
      P(18e6, ["serial", "multi-phase"], { memMin: 12288, memRec: 30720, bandwidth: 40000, data: 0.09 }),
      P(12e6, ["parallel", "multi-phase"], { memMin: 16384, memRec: 40960, bandwidth: 60000 }),
    ], deadlineSec: 760, payout: 185000, rd: 95, rep: 4, abandonPenalty: 20000 }),
    T({ id: "task-reservations", category: "service", year: 1958, sort: 6, repRequired: 6, phases: [P(1e15, ["latency", "sustained"], { memMin: 16384, memRec: 40960, bandwidth: 50000, latencyTolUs: 90, data: 0.045, random: true, needs: ["disk-file"] })], windowPay: 24000, windowRd: 9, slaFlops: 65000, rep: 0.3 }),
    T({ id: "task-bridge", category: "project", year: 1958, sort: 7, repRequired: 6, phases: [P(32e6, ["memory-heavy", "vector"], { memMin: 49152, memRec: 98304, bandwidth: 120000, data: 0.004 })], deadlineSec: 800, payout: 210000, rd: 130, rep: 4, abandonPenalty: 24000 }),
    T({ id: "task-seismic", category: "project", year: 1958, sort: 8, repRequired: 10, phases: [
      P(60e6, ["vector", "bandwidth", "multi-phase"], { memMin: 32768, memRec: 81920, bandwidth: 180000, data: 0.06 }),
      P(50e6, ["parallel", "multi-phase"], { memMin: 32768, memRec: 81920, bandwidth: 120000 }),
    ], deadlineSec: 900, payout: 370000, rd: 150, rep: 5, abandonPenalty: 45000, repeatable: true }),
    T({ id: "task-time-sharing", category: "service", year: 1958, sort: 9, repRequired: 14, phases: [P(1e15, ["latency", "sustained"], { memMin: 32768, memRec: 98304, bandwidth: 120000, latencyTolUs: 60, data: 0.03, random: true, needs: ["terminal", "disk-file"] })], windowPay: 62000, windowRd: 9, slaFlops: 150000, rep: 0.35 }),
    T({ id: "task-forecast", category: "project", year: 1958, sort: 10, repRequired: 14, phases: [P(120e6, ["parallel", "thermal"], { precision: 10, memMin: 49152, memRec: 131072, bandwidth: 200000, data: 0.002 })], deadlineSec: 1000, payout: 480000, rd: 170, rep: 5, abandonPenalty: 60000, repeatable: true }),
    T({ id: "task-masks", category: "project", year: 1958, sort: 11, repRequired: 14, phases: [
      P(70e6, ["serial", "high-precision", "multi-phase"], { precision: 14, memMin: 49152, memRec: 98304, bandwidth: 120000 }),
      P(50e6, ["parallel", "multi-phase"], { precision: 14, memMin: 49152, memRec: 98304, bandwidth: 120000, data: 0.05 }),
    ], payout: 420000, rd: 170, rep: 5, evidence: ["mask-set"], prereqResearch: ["res-integrated"], abandonPenalty: 40000 }),
    T({ id: "task-moonshot", category: "project", year: 1958, sort: 12, repRequired: 20, phases: [P(210e6, ["latency", "high-precision"], { precision: 14, latencyTolUs: 45, memMin: 65536, memRec: 131072, bandwidth: 200000, data: 0.004 })], deadlineSec: 900, payout: 760000, rd: 120, rep: 8, prereqResearch: ["res-integrated"], abandonPenalty: 90000 }),
  ],
  research: [
    R({ id: "res-tape-control", domain: "fabrication", rd: 30, cash: 9000, ops: 2.2e6, feature: "fast-rewind", x: 0, y: 0 }),
    R({ id: "res-buffering", domain: "memory", mandatory: true, rd: 40, cash: 12000, ops: 3.2e6, unlocksModules: ["magnetic-drum"], x: 0, y: 1 }),
    R({ id: "res-clean-supply", domain: "thermal", rd: 45, cash: 14000, ops: 4e6, feature: "burn-in", x: 0, y: 2 }),
    R({ id: "res-parity", domain: "fabrication", rd: 60, cash: 18000, ops: 5e6, feature: "error-checking", prereqs: ["res-tape-control"], x: 1, y: 0 }),
    R({ id: "res-random-access", domain: "memory", mandatory: true, rd: 90, cash: 32000, ops: 8e6, prereqs: ["res-buffering"], evidence: ["queue-data"], unlocksModules: ["disk-file"], x: 1, y: 1 }),
    R({ id: "res-timing-suite", domain: "software", mandatory: true, rd: 70, cash: 20000, ops: 7e6, feature: "timing-suite", prereqs: ["res-clean-supply"], x: 1, y: 2 }),
    R({ id: "res-multiprogramming", domain: "software", rd: 110, cash: 48000, ops: 16e6, feature: "multiprogramming", prereqs: ["res-random-access"], x: 2, y: 0 }),
    R({ id: "res-integrated", domain: "fabrication", mandatory: true, rd: 140, cash: 90000, ops: 20e6, prereqs: ["res-random-access", "res-timing-suite"], unlocksModules: ["integrated-processor"], x: 2, y: 1 }),
    R({ id: "res-compatible-family", domain: "architecture", rd: 130, cash: 70000, ops: 24e6, feature: "compatible-family", prereqs: ["res-timing-suite"], x: 2, y: 2 }),
    R({ id: "res-time-sharing", domain: "software", mandatory: true, rd: 170, cash: 140000, ops: 42e6, prereqs: ["res-integrated"], unlocksModules: ["terminal"], x: 3, y: 1 }),
    R({ id: "res-microprocessor", domain: "fabrication", mandatory: true, rd: 260, cash: 480000, ops: 100e6, minShare: 0.3, prereqs: ["res-time-sharing"], evidence: ["mask-set"], benchmarks: ["bench-scientific", "bench-commercial"], x: 4, y: 1 }),
  ],
  benchmarks: [
    B({ id: "bench-scientific", durationSec: 15, feature: "timing-suite", minAvgFlops: 330000, mem: 65536 }),
    B({ id: "bench-commercial", durationSec: 120, feature: "timing-suite", minAvgFlops: 180000, minValid: 0.97, maxRetry: 0.03, maxTempC: 80, mem: 65536, data: 0.06 }),
  ],
};
