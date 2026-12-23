import type { EraDef } from "../era";
import type { ThermalLimits } from "../types";
import { B, base, P, R, S, T } from "./build";

const CHIP: ThermalLimits = { normal: 50, warning: 62, critical: 74, shutdown: 86 };
const G = 1024 ** 3, B9 = 1e9, T12 = 1e12;

/** A phase that trains: distance is paid for in the step (sync.ts), so cable length hardly matters. */
const L: typeof P = (ops, tags, o) => P(ops, tags, { latencyTolUs: 600, ...o });

/** 2018 to 2047, and from the middle on nobody has been there yet. Many machines learn one thing, and all of them wait for the last one. */
export const TRAINING_ERA: EraDef = {
  id: "training",
  years: [2018, 2047],
  yearSec: 150,
  signature: "sync",
  money: 300,
  budget: 9500000,
  heatGain: 0.0125,
  airW: 260000,
  legacy: ["gpu-rack", "hbm-rack"],
  heat: CHIP,
  wires: ["rush", "queue", "press", "surplus"],
  rush: [900, 8.5e-9],
  snagOn: ["liquid-distributor"],
  snagAward: "tight-valve",
  capstone: "res-quantum-accelerator",
  firstTask: "task-small-model",
  core: ["cpu-host", "gpu-rack", "hbm-rack", "fast-switch"],
  starter: [["substation", 2, 6], ["cpu-host", 4, 6], ["hbm-rack", 5, 6], ["gpu-rack", 6, 6], ["fast-switch", 7, 6], ["gpu-rack", 8, 6], ["liquid-distributor", 7, 7]],
  objectives: [
    { id: "t_build", done: (s) => s.facility.clusters.some((c) => c.valid) || s.tasks.completedDefs.length > 0 },
    { id: "t_first", done: (s) => s.tasks.completedDefs.includes("task-small-model") },
    { id: "t_island", done: (s) => s.tasks.completedDefs.includes("task-code-model") },
    { id: "t_matrix", done: (s) => s.research.status["res-matrix-chips"] === "completed" && s.research.status["res-light-links"] === "completed" },
    { id: "t_benchmarks", done: (s) => !!s.benchmarks.best["bench-step"]?.passed && !!s.benchmarks.best["bench-answers"]?.passed },
    { id: "t_qubits", done: (s) => s.research.evidence.includes("pulse-shapes") },
    { id: "t_final", done: (s) => s.campaign.revealed },
  ],
  modules: [
    { ...base, id: "substation", category: "power", w: 2, h: 2, cost: 1200000, idleW: 0, loadW: 0, heatW: 40000, supplyW: 2400000, powerNode: true, startupTicks: 10, maintPerMin: 1800, sort: 1 },
    { ...base, id: "busbar", category: "power", w: 1, h: 1, cost: 60000, idleW: 0, loadW: 0, heatW: 1500, powerNode: true, startupTicks: 5, maintPerMin: 60, sort: 2 },
    { ...base, id: "gpu-rack", category: "compute", w: 1, h: 2, cost: 1900000, idleW: 30000, loadW: 120000, heatW: 112000, computeFlops: 40 * B9, precisionDigits: 8, trains: true, dataNode: true, thermal: CHIP, suit: S(0.8, 1.15, 1, 1.05, 0.95), overclockable: true, stableFreq: 1.1, startupTicks: 50, maintPerMin: 1500, sort: 3 },
    { ...base, id: "matrix-rack", category: "compute", w: 1, h: 2, cost: 4800000, idleW: 40000, loadW: 210000, heatW: 190000, computeFlops: 190 * B9, precisionDigits: 6, trains: true, dataNode: true, thermal: CHIP, suit: S(0.75, 1.25, 1, 1.1, 0.9), overclockable: true, stableFreq: 1.07, startupTicks: 60, maintPerMin: 4200, unlock: "res-matrix-chips", sort: 4 },
    { ...base, id: "inference-node", category: "compute", w: 1, h: 2, cost: 2600000, idleW: 15000, loadW: 70000, heatW: 64000, computeFlops: 75 * B9, precisionDigits: 8, dataNode: true, thermal: CHIP, suit: S(1.1, 1, 1, 1, 1.22), overclockable: true, stableFreq: 1.1, startupTicks: 30, maintPerMin: 1600, unlock: "res-serving", sort: 5 },
    { ...base, id: "cpu-host", category: "control", w: 1, h: 2, cost: 420000, idleW: 4000, loadW: 12000, heatW: 11000, dataNode: true, thermal: CHIP, suit: S(1.08, 1, 1, 1, 1.02), startupTicks: 30, maintPerMin: 350, sort: 6 },
    { ...base, id: "hbm-rack", category: "memory", w: 1, h: 2, cost: 900000, idleW: 6000, loadW: 22000, heatW: 20000, memoryBytes: 1024 * G, bandwidthBps: 2e12, dataNode: true, thermal: CHIP, suit: S(1, 1, 1.1, 1.12, 1.05), startupTicks: 30, maintPerMin: 700, sort: 7 },
    { ...base, id: "model-store", category: "memory", w: 1, h: 2, cost: 650000, idleW: 5000, loadW: 14000, heatW: 12000, memoryBytes: 2048 * G, bandwidthBps: 3e11, dataNode: true, thermal: CHIP, suit: S(1, 1, 1.05, 0.9, 1), startupTicks: 50, maintPerMin: 500, sort: 8 },
    { ...base, id: "fast-switch", category: "io", w: 1, h: 1, cost: 380000, idleW: 3000, loadW: 9000, heatW: 8000, joins: true, dataNode: true, thermal: CHIP, startupTicks: 20, maintPerMin: 300, sort: 9 },
    { ...base, id: "photonic-link", category: "io", w: 1, h: 1, cost: 1600000, idleW: 1500, loadW: 4000, heatW: 3000, dataNode: true, thermal: CHIP, startupTicks: 20, maintPerMin: 400, unlock: "res-light-links", sort: 10 },
    { ...base, id: "liquid-distributor", category: "cooling", w: 1, h: 1, cost: 260000, idleW: 2000, loadW: 9000, heatW: 1000, fanStrength: 0.05, fanRange: 1, extractionW: 160000, startupTicks: 15, maintPerMin: 250, sort: 11 },
    { ...base, id: "heat-exchanger", category: "cooling", w: 2, h: 2, cost: 1100000, idleW: 10000, loadW: 52000, heatW: 3000, fanStrength: 0.03, fanRange: 2, extractionW: 1100000, startupTicks: 20, maintPerMin: 800, unlock: "res-warm-water", sort: 12 },
  ],
  tasks: [
    T({ id: "task-small-model", category: "project", year: 2018, sort: 1, tutorial: true, phases: [L(15 * T12, ["parallel"], { precision: 6, memMin: 256 * G, memRec: 1024 * G, bandwidth: 6e11, sync: 0.12 })], deadlineSec: 380, payout: 4200000, rd: 45, rep: 2, abandonPenalty: 200000 }),
    T({ id: "task-assistant", category: "service", year: 2018, sort: 2, phases: [P(1e21, ["latency", "sustained"], { precision: 6, memMin: 256 * G, memRec: 768 * G, bandwidth: 5e11, latencyTolUs: 70 })], windowPay: 640000, windowRd: 6, slaFlops: 34 * B9, rep: 0.3, prereqTasks: ["task-small-model"] }),
    T({ id: "task-step-traces", category: "experiment", year: 2018, sort: 3, phases: [L(16 * T12, ["parallel", "research-unlock"], { precision: 6, memMin: 256 * G, memRec: 512 * G, bandwidth: 5e11, sync: 0.2 })], payout: 900000, rd: 110, rep: 1, evidence: ["step-traces"], prereqTasks: ["task-small-model"], abandonPenalty: 60000, repeatable: true }),
    T({ id: "task-code-model", category: "project", year: 2018, sort: 4, repRequired: 3, phases: [L(38 * T12, ["parallel", "bandwidth"], { precision: 6, memMin: 512 * G, memRec: 2048 * G, bandwidth: 1.6e12, sync: 0.18 })], deadlineSec: 760, payout: 14000000, rd: 95, rep: 4, abandonPenalty: 700000, repeatable: true }),
    T({ id: "task-antibodies", category: "project", year: 2018, sort: 5, repRequired: 4, phases: [L(44 * T12, ["parallel", "vector"], { precision: 8, memMin: 512 * G, memRec: 1024 * G, bandwidth: 8e11, sync: 0.03 })], deadlineSec: 900, payout: 15000000, rd: 100, rep: 4, abandonPenalty: 700000, repeatable: true }),
    T({ id: "task-voices", category: "service", year: 2018, sort: 6, repRequired: 7, phases: [P(1e21, ["latency", "sustained"], { precision: 6, memMin: 768 * G, memRec: 2048 * G, bandwidth: 1.2e12, latencyTolUs: 45 })], windowPay: 1900000, windowRd: 9, slaFlops: 130 * B9, rep: 0.35 }),
    T({ id: "task-driving", category: "project", year: 2018, sort: 7, repRequired: 9, phases: [
      P(70 * T12, ["memory-heavy", "bandwidth", "multi-phase"], { precision: 6, memMin: 1024 * G, memRec: 4096 * G, bandwidth: 3e12 }),
      L(110 * T12, ["parallel", "multi-phase"], { precision: 6, memMin: 1024 * G, memRec: 3072 * G, bandwidth: 3e12, sync: 0.16 }),
    ], deadlineSec: 1000, payout: 31000000, rd: 130, rep: 5, abandonPenalty: 2000000 }),
    T({ id: "task-climate", category: "project", year: 2018, sort: 8, repRequired: 11, phases: [L(75 * T12, ["parallel", "thermal"], { precision: 8, memMin: 1024 * G, memRec: 3072 * G, bandwidth: 2.5e12, sync: 0.08 })], deadlineSec: 1100, payout: 27000000, rd: 130, rep: 5, abandonPenalty: 3000000, repeatable: true }),
    T({ id: "task-large-model", category: "project", year: 2018, sort: 9, repRequired: 14, phases: [L(400 * T12, ["parallel", "bandwidth"], { precision: 6, memMin: 3072 * G, memRec: 8192 * G, bandwidth: 7e12, sync: 0.22 })], deadlineSec: 1300, payout: 84000000, rd: 170, rep: 6, abandonPenalty: 6000000, repeatable: true }),
    T({ id: "task-tutors", category: "service", year: 2018, sort: 10, repRequired: 15, phases: [P(1e21, ["latency", "sustained"], { precision: 6, memMin: 2048 * G, memRec: 6144 * G, bandwidth: 4e12, latencyTolUs: 40, needs: ["inference-node"] })], windowPay: 7200000, windowRd: 14, slaFlops: 560 * B9, rep: 0.45 }),
    T({ id: "task-fusion", category: "project", year: 2018, sort: 11, repRequired: 17, phases: [L(115 * T12, ["parallel", "vector"], { precision: 8, memMin: 1024 * G, memRec: 3072 * G, bandwidth: 4e12, sync: 0.1 })], deadlineSec: 1400, payout: 46000000, rd: 160, rep: 6, abandonPenalty: 7000000, repeatable: true }),
    T({ id: "task-qubit-pulses", category: "project", year: 2018, sort: 12, repRequired: 19, phases: [
      L(250 * T12, ["parallel", "multi-phase"], { precision: 6, memMin: 2048 * G, memRec: 6144 * G, bandwidth: 5e12, sync: 0.2 }),
      P(110 * T12, ["latency", "multi-phase"], { precision: 6, memMin: 2048 * G, memRec: 4096 * G, bandwidth: 3e12, latencyTolUs: 45 }),
    ], payout: 90000000, rd: 190, rep: 6, evidence: ["pulse-shapes"], prereqResearch: ["res-light-links"], abandonPenalty: 5000000 }),
  ],
  research: [
    R({ id: "res-lower-precision", domain: "software", rd: 40, cash: 700000, ops: 5 * T12, feature: "lower-precision", x: 0, y: 0 }),
    R({ id: "res-serving", domain: "software", mandatory: true, rd: 60, cash: 1200000, ops: 8 * T12, unlocksModules: ["inference-node"], x: 0, y: 1 }),
    R({ id: "res-warm-water", domain: "thermal", mandatory: true, rd: 45, cash: 900000, ops: 7 * T12, unlocksModules: ["heat-exchanger"], x: 0, y: 2 }),
    R({ id: "res-step-tests", domain: "software", mandatory: true, rd: 70, cash: 1600000, ops: 12 * T12, feature: "step-tests", prereqs: ["res-lower-precision"], x: 1, y: 0 }),
    R({ id: "res-matrix-chips", domain: "architecture", mandatory: true, rd: 110, cash: 6000000, ops: 26 * T12, unlocksModules: ["matrix-rack"], prereqs: ["res-serving"], evidence: ["step-traces"], x: 1, y: 1 }),
    R({ id: "res-shared-fleet", domain: "software", rd: 80, cash: 2200000, ops: 16 * T12, feature: "third-contract", prereqs: ["res-warm-water"], x: 1, y: 2 }),
    R({ id: "res-overlap", domain: "software", rd: 110, cash: 9000000, ops: 45 * T12, feature: "overlap", prereqs: ["res-step-tests"], x: 2, y: 0 }),
    R({ id: "res-light-links", domain: "architecture", mandatory: true, rd: 140, cash: 11000000, ops: 110 * T12, unlocksModules: ["photonic-link"], prereqs: ["res-matrix-chips"], x: 2, y: 1 }),
    R({ id: "res-spare-links", domain: "fabrication", rd: 100, cash: 6000000, ops: 60 * T12, feature: "error-checking", prereqs: ["res-shared-fleet"], x: 2, y: 2 }),
    R({ id: "res-self-design", domain: "fabrication", mandatory: true, rd: 180, cash: 45000000, ops: 260 * T12, feature: "compatible-family", prereqs: ["res-light-links"], x: 3, y: 1 }),
    R({ id: "res-quantum-accelerator", domain: "fabrication", mandatory: true, rd: 270, cash: 130000000, ops: 470 * T12, minShare: 0.3, prereqs: ["res-self-design"], evidence: ["pulse-shapes"], benchmarks: ["bench-step", "bench-answers"], x: 4, y: 1 }),
  ],
  benchmarks: [
    B({ id: "bench-step", durationSec: 45, feature: "step-tests", minAvgFlops: 420 * B9, mem: 3072 * G, maxRetry: 0.06, sync: 0.18 }),
    B({ id: "bench-answers", durationSec: 60, feature: "step-tests", minAvgFlops: 380 * B9, mem: 2048 * G, maxTempC: 74 }),
  ],
};
