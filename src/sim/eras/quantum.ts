import type { EraDef } from "../era";
import type { ThermalLimits } from "../types";
import { B, base, P, R, S, T } from "./build";

const RACK: ThermalLimits = { normal: 42, warning: 52, critical: 64, shutdown: 76 };
const G = 1024 ** 3, M = 1e6, B9 = 1e9;
/** A circuit of `micros`; distance between racks matters little next to the time a chip remembers. */
const Q = (ops: number, micros: number, tags: Parameters<typeof P>[1], o: Parameters<typeof P>[2] = {}) => P(ops, tags, { circuit: micros, precision: 0, latencyTolUs: 600, needs: ["pulse-generator"], bandwidth: 2e8, ...o });

/** 2048 to 2064, and all of it is a guess. A machine that is right only for as long as it remembers. */
export const QUANTUM_ERA: EraDef = {
  id: "quantum",
  years: [2048, 2064],
  yearSec: 240,
  signature: "coherence",
  unit: "QOPS",
  money: 900,
  budget: 36000000,
  heatGain: 0.03,
  airW: 460000,
  legacy: ["superconducting-qpu", "pulse-generator"],
  heat: RACK,
  wires: ["rush", "proof", "surplus"],
  rush: [900, 0.0002],
  snagOn: ["superconducting-qpu", "modular-qpu"],
  snagAward: "in-tune",
  capstone: "res-fault-tolerance",
  firstTask: "task-hydrogen",
  core: ["classical-processor", "hybrid-scheduler", "pulse-generator", "cryostat", "superconducting-qpu", "compressor"],
  starter: [["filtered-supply", 2, 6], ["classical-processor", 4, 6], ["hybrid-scheduler", 5, 6], ["pulse-generator", 6, 6], ["superconducting-qpu", 7, 6], ["cryostat", 8, 6], ["superconducting-qpu", 7, 7], ["compressor", 14, 6]],
  objectives: [
    { id: "q_build", done: (s) => s.facility.clusters.some((c) => c.valid) || s.tasks.completedDefs.length > 0 },
    { id: "q_first", done: (s) => s.tasks.completedDefs.includes("task-hydrogen") },
    { id: "q_cut", done: (s) => s.tasks.completedDefs.includes("task-catalyst") },
    { id: "q_correct", done: (s) => s.research.status["res-error-correction"] === "completed" && s.research.status["res-couplers"] === "completed" },
    { id: "q_benchmarks", done: (s) => !!s.benchmarks.best["bench-proof"]?.passed && !!s.benchmarks.best["bench-budget"]?.passed },
    { id: "q_material", done: (s) => s.research.evidence.includes("material-proof") },
    { id: "q_final", done: (s) => s.campaign.revealed },
  ],
  modules: [
    { ...base, id: "filtered-supply", category: "power", w: 2, h: 2, cost: 1500000, idleW: 0, loadW: 0, heatW: 6000, supplyW: 240000, powerNode: true, startupTicks: 10, maintPerMin: 2500, sort: 1 },
    { ...base, id: "superconducting-qpu", category: "compute", w: 1, h: 1, cost: 6000000, idleW: 900, loadW: 2500, heatW: 1200, computeFlops: 4 * M, precisionDigits: 1, coherence: 90, dataNode: true, thermal: RACK, suit: S(1, 1.05, 1, 1, 1), overclockable: true, stableFreq: 1.12, startupTicks: 60, maintPerMin: 5000, sort: 2 },
    { ...base, id: "modular-qpu", category: "compute", w: 1, h: 1, cost: 17000000, idleW: 1200, loadW: 3400, heatW: 1500, computeFlops: 13 * M, precisionDigits: 1, coherence: 170, dataNode: true, thermal: RACK, suit: S(1, 1.1, 1, 1, 1), overclockable: true, stableFreq: 1.12, startupTicks: 70, maintPerMin: 12000, unlock: "res-couplers", sort: 3 },
    { ...base, id: "cryostat", category: "cooling", w: 2, h: 2, cost: 5000000, idleW: 9000, loadW: 16000, heatW: 4000, cryo: true, fanStrength: 0.03, fanRange: 1, extractionW: 12000, startupTicks: 40, maintPerMin: 4000, sort: 4 },
    { ...base, id: "compressor", category: "cooling", w: 1, h: 2, cost: 2500000, idleW: 12000, loadW: 46000, heatW: 34000, helium: 4, startupTicks: 25, maintPerMin: 3000, sort: 5 },
    { ...base, id: "magnetic-shield", category: "cooling", w: 1, h: 1, cost: 350000, idleW: 0, loadW: 0, heatW: 0, shields: true, startupTicks: 5, maintPerMin: 200, sort: 6 },
    { ...base, id: "classical-processor", category: "control", w: 1, h: 2, cost: 1400000, idleW: 6000, loadW: 22000, heatW: 19000, classic: 2.6 * M, dataNode: true, thermal: RACK, suit: S(1.05, 1, 1, 1, 1), startupTicks: 40, maintPerMin: 1800, sort: 7 },
    { ...base, id: "hybrid-scheduler", category: "memory", w: 1, h: 1, cost: 900000, idleW: 2000, loadW: 6000, heatW: 5000, memoryBytes: 128 * G, bandwidthBps: 4e8, dataNode: true, thermal: RACK, suit: S(1, 1, 1.05, 1, 1.1), startupTicks: 30, maintPerMin: 900, sort: 8 },
    { ...base, id: "pulse-generator", category: "io", w: 1, h: 2, cost: 2200000, idleW: 5000, loadW: 17000, heatW: 15000, drives: 4, dataNode: true, thermal: RACK, startupTicks: 30, maintPerMin: 1700, sort: 9 },
    { ...base, id: "readout-amplifier", category: "io", w: 1, h: 1, cost: 1900000, idleW: 1500, loadW: 4000, heatW: 3200, dataNode: true, thermal: RACK, startupTicks: 30, maintPerMin: 1300, unlock: "res-readout", sort: 10 },
    { ...base, id: "syndrome-memory", category: "memory", w: 1, h: 2, cost: 3200000, idleW: 4000, loadW: 13000, heatW: 11000, memoryBytes: 512 * G, bandwidthBps: 9e8, dataNode: true, thermal: RACK, suit: S(1, 1, 1.12, 1.1, 1), startupTicks: 40, maintPerMin: 1900, unlock: "res-error-correction", sort: 11 },
    { ...base, id: "error-decoder", category: "control", w: 1, h: 2, cost: 6500000, idleW: 9000, loadW: 36000, heatW: 30000, decodes: 15 * M, dataNode: true, thermal: RACK, suit: S(1, 1, 1, 1, 1.1), startupTicks: 50, maintPerMin: 4200, unlock: "res-error-correction", sort: 12 },
  ],
  tasks: [
    T({ id: "task-hydrogen", category: "project", year: 2048, sort: 1, tutorial: true, phases: [Q(0.85 * B9, 40, ["parallel"], { memMin: 32 * G, memRec: 128 * G })], deadlineSec: 400, payout: 17000000, rd: 45, rep: 2, abandonPenalty: 800000 }),
    T({ id: "task-dice", category: "service", year: 2048, sort: 2, phases: [Q(1e18, 12, ["sustained"], { memMin: 32 * G, memRec: 64 * G })], windowPay: 1900000, windowRd: 6, slaFlops: 2.6 * M, rep: 0.3, prereqTasks: ["task-hydrogen"] }),
    T({ id: "task-drift-log", category: "experiment", year: 2048, sort: 3, phases: [Q(1.1 * B9, 60, ["parallel", "research-unlock"], { memMin: 32 * G, memRec: 128 * G })], payout: 4000000, rd: 110, rep: 1, evidence: ["drift-log"], prereqTasks: ["task-hydrogen"], abandonPenalty: 300000, repeatable: true }),
    T({ id: "task-routes", category: "project", year: 2048, sort: 4, repRequired: 3, phases: [Q(4.2 * B9, 30, ["parallel"], { memMin: 64 * G, memRec: 128 * G })], deadlineSec: 900, payout: 36000000, rd: 90, rep: 4, abandonPenalty: 2000000, repeatable: true }),
    T({ id: "task-catalyst", category: "project", year: 2048, sort: 5, repRequired: 4, phases: [Q(2.6 * B9, 140, ["parallel"], { memMin: 64 * G, memRec: 256 * G })], deadlineSec: 950, payout: 44000000, rd: 100, rep: 4, abandonPenalty: 2500000, repeatable: true }),
    T({ id: "task-hourly", category: "service", year: 2048, sort: 6, repRequired: 8, phases: [Q(1e18, 70, ["sustained", "latency"], { memMin: 128 * G, memRec: 256 * G })], windowPay: 5600000, windowRd: 9, slaFlops: 9 * M, rep: 0.35 }),
    T({ id: "task-battery", category: "project", year: 2048, sort: 7, repRequired: 9, phases: [
      Q(3.4 * B9, 60, ["parallel", "multi-phase"], { memMin: 128 * G, memRec: 256 * G }),
      Q(3.2 * B9, 320, ["parallel", "multi-phase"], { memMin: 128 * G, memRec: 512 * G }),
    ], deadlineSec: 1300, payout: 92000000, rd: 135, rep: 5, abandonPenalty: 5000000 }),
    T({ id: "task-medicine", category: "project", year: 2048, sort: 8, repRequired: 11, phases: [Q(7 * B9, 420, ["parallel", "memory-heavy"], { memMin: 256 * G, memRec: 640 * G })], deadlineSec: 1300, payout: 104000000, rd: 140, rep: 5, abandonPenalty: 6000000, repeatable: true }),
    T({ id: "task-gravity", category: "project", year: 2048, sort: 9, repRequired: 13, phases: [Q(18 * B9, 45, ["parallel"], { memMin: 256 * G, memRec: 512 * G })], deadlineSec: 1200, payout: 118000000, rd: 150, rep: 5, abandonPenalty: 7000000, repeatable: true }),
    T({ id: "task-secrets", category: "project", year: 2048, sort: 10, repRequired: 15, phases: [Q(8.5 * B9, 900, ["parallel", "memory-heavy"], { memMin: 512 * G, memRec: 1280 * G })], deadlineSec: 1500, payout: 210000000, rd: 170, rep: 6, abandonPenalty: 12000000, repeatable: true }),
    T({ id: "task-harvest", category: "service", year: 2048, sort: 11, repRequired: 17, phases: [Q(1e18, 260, ["sustained"], { memMin: 256 * G, memRec: 640 * G })], windowPay: 19000000, windowRd: 14, slaFlops: 30 * M, rep: 0.45 }),
    T({ id: "task-lossless", category: "project", year: 2048, sort: 12, repRequired: 18, phases: [
      Q(6 * B9, 180, ["parallel", "multi-phase"], { memMin: 512 * G, memRec: 768 * G }),
      Q(6.5 * B9, 1200, ["parallel", "multi-phase"], { memMin: 512 * G, memRec: 1280 * G }),
    ], payout: 260000000, rd: 200, rep: 6, evidence: ["material-proof"], prereqResearch: ["res-couplers"], abandonPenalty: 15000000 }),
  ],
  research: [
    R({ id: "res-readout", domain: "architecture", rd: 40, cash: 4000000, ops: 0.35 * B9, unlocksModules: ["readout-amplifier"], x: 0, y: 0 }),
    R({ id: "res-drift-watch", domain: "software", mandatory: true, rd: 55, cash: 5000000, ops: 0.45 * B9, feature: "drift-watch", x: 0, y: 1 }),
    R({ id: "res-helium-loop", domain: "thermal", mandatory: true, rd: 50, cash: 4500000, ops: 0.45 * B9, feature: "helium-loop", x: 0, y: 2 }),
    R({ id: "res-compiler", domain: "software", rd: 90, cash: 11000000, ops: 1.2 * B9, feature: "compiler", prereqs: ["res-readout"], x: 1, y: 0 }),
    R({ id: "res-error-correction", domain: "architecture", mandatory: true, rd: 110, cash: 15000000, ops: 1.4 * B9, feature: "error-correction", unlocksModules: ["syndrome-memory", "error-decoder"], prereqs: ["res-drift-watch"], evidence: ["drift-log"], x: 1, y: 1 }),
    R({ id: "res-shared-lab", domain: "software", rd: 85, cash: 9000000, ops: 1 * B9, feature: "third-contract", prereqs: ["res-helium-loop"], x: 1, y: 2 }),
    R({ id: "res-fast-gates", domain: "architecture", rd: 120, cash: 26000000, ops: 3 * B9, feature: "fast-gates", prereqs: ["res-compiler"], x: 2, y: 0 }),
    R({ id: "res-couplers", domain: "fabrication", mandatory: true, rd: 140, cash: 36000000, ops: 2.6 * B9, unlocksModules: ["modular-qpu"], prereqs: ["res-error-correction"], x: 2, y: 1 }),
    R({ id: "res-lab-tests", domain: "software", mandatory: true, rd: 90, cash: 14000000, ops: 1.8 * B9, feature: "lab-tests", prereqs: ["res-shared-lab"], x: 2, y: 2 }),
    R({ id: "res-logical-qubits", domain: "architecture", mandatory: true, rd: 180, cash: 110000000, ops: 9 * B9, feature: "compatible-family", prereqs: ["res-couplers", "res-lab-tests"], x: 3, y: 1 }),
    R({ id: "res-fault-tolerance", domain: "architecture", mandatory: true, rd: 270, cash: 320000000, ops: 12 * B9, minShare: 0.3, prereqs: ["res-logical-qubits"], evidence: ["material-proof"], benchmarks: ["bench-proof", "bench-budget"], x: 4, y: 1 }),
  ],
  benchmarks: [
    B({ id: "bench-proof", durationSec: 45, feature: "lab-tests", minAvgFlops: 13 * M, mem: 512 * G, maxRetry: 0.08, minValid: 0.9, circuit: 400 }),
    B({ id: "bench-budget", durationSec: 60, feature: "lab-tests", minAvgFlops: 20 * M, mem: 256 * G, maxRetry: 0.08, minValid: 0.9, circuit: 90, maxJoule: 0.013 }),
  ],
};
