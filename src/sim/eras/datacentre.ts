import type { EraDef } from "../era";
import type { ThermalLimits } from "../types";
import { B, base, P, R, S, T } from "./build";

const SERVER: ThermalLimits = { normal: 40, warning: 50, critical: 60, shutdown: 70 };
const G = 1024 ** 3, M = 1e6;

/** 1996 to 2017: nobody asks how fast a machine is, only whether it answers. Something is always broken. */
export const DATACENTRE_ERA: EraDef = {
  id: "datacentre",
  years: [1996, 2017],
  yearSec: 210,
  signature: "traffic",
  money: 20,
  budget: 420000,
  heatGain: 0.14,
  airW: 14000,
  legacy: ["web-rack", "storage-array"],
  heat: SERVER,
  wires: ["flood", "upkeep", "rush", "surplus"],
  rush: [900, 2.2e-6],
  snagOn: ["storage-array"],
  snagAward: "hot-swap",
  capstone: "res-attention",
  firstTask: "task-first-pages",
  core: ["load-balancer", "web-rack", "storage-array", "gateway", "rack-pdu"],
  starter: [["ups", 2, 6], ["rack-pdu", 4, 6], ["load-balancer", 5, 6], ["web-rack", 6, 6], ["web-rack", 7, 6], ["storage-array", 8, 6], ["gateway", 9, 6], ["floor-cooler", 6, 8]],
  objectives: [
    { id: "d_build", done: (s) => s.facility.clusters.some((c) => c.valid) || s.tasks.completedDefs.length > 0 },
    { id: "d_first", done: (s) => s.tasks.completedDefs.includes("task-first-pages") },
    { id: "d_zones", done: (s) => s.traffic.survived > 0 },
    { id: "d_cores", done: (s) => s.research.status["res-many-cores"] === "completed" && s.research.status["res-cluster-software"] === "completed" },
    { id: "d_benchmarks", done: (s) => !!s.benchmarks.best["bench-load"]?.passed && !!s.benchmarks.best["bench-pulled-plug"]?.passed },
    { id: "d_translate", done: (s) => s.research.evidence.includes("sentence-pairs") },
    { id: "d_final", done: (s) => s.campaign.revealed },
  ],
  modules: [
    { ...base, id: "ups", category: "power", w: 2, h: 2, cost: 60000, idleW: 0, loadW: 0, heatW: 2600, supplyW: 90000, powerNode: true, startupTicks: 10, maintPerMin: 90, sort: 1 },
    { ...base, id: "rack-pdu", category: "power", w: 1, h: 2, cost: 8000, idleW: 0, loadW: 0, heatW: 200, powerNode: true, zone: true, startupTicks: 5, maintPerMin: 12, sort: 2 },
    { ...base, id: "web-rack", category: "compute", w: 1, h: 2, cost: 34000, idleW: 1600, loadW: 5200, heatW: 4600, computeFlops: 120 * M, precisionDigits: 15, dataNode: true, thermal: SERVER, suit: S(1.06, 1, 1, 1, 1.05), overclockable: true, stableFreq: 1.1, startupTicks: 60, maintPerMin: 60, sort: 3 },
    { ...base, id: "multicore-rack", category: "compute", w: 1, h: 2, cost: 135000, idleW: 2200, loadW: 7600, heatW: 6400, computeFlops: 460 * M, precisionDigits: 15, dataNode: true, thermal: SERVER, suit: S(1.02, 1.12, 1, 1.05, 1.08), overclockable: true, stableFreq: 1.08, startupTicks: 60, maintPerMin: 130, unlock: "res-many-cores", sort: 4 },
    { ...base, id: "compute-node", category: "compute", w: 2, h: 2, cost: 420000, idleW: 5200, loadW: 21000, heatW: 18500, computeFlops: 1500 * M, precisionDigits: 16, dataNode: true, thermal: SERVER, suit: S(0.8, 1.25, 1, 1.12, 0.85), overclockable: true, stableFreq: 1.06, startupTicks: 80, maintPerMin: 320, unlock: "res-cluster-software", sort: 5 },
    { ...base, id: "load-balancer", category: "control", w: 1, h: 2, cost: 24000, idleW: 300, loadW: 700, heatW: 620, dataNode: true, thermal: SERVER, suit: S(1.08, 1, 1, 1, 1.05), startupTicks: 40, maintPerMin: 25, sort: 6 },
    { ...base, id: "storage-array", category: "memory", w: 1, h: 2, cost: 32000, idleW: 900, loadW: 1900, heatW: 1700, memoryBytes: 64 * G, bandwidthBps: 1.2e9, dataNode: true, thermal: SERVER, suit: S(1, 1, 1.08, 1, 1), startupTicks: 80, maintPerMin: 45, sort: 7 },
    { ...base, id: "flash-cache", category: "memory", w: 1, h: 2, cost: 96000, idleW: 500, loadW: 1100, heatW: 950, memoryBytes: 32 * G, bandwidthBps: 9e9, dataNode: true, thermal: SERVER, suit: S(1.05, 1, 1.05, 1.22, 1.2), startupTicks: 30, maintPerMin: 60, unlock: "res-flash", sort: 8 },
    { ...base, id: "core-switch", category: "io", w: 1, h: 1, cost: 26000, idleW: 250, loadW: 500, heatW: 460, dataNode: true, thermal: SERVER, startupTicks: 20, maintPerMin: 25, unlock: "res-fabric", sort: 9 },
    { ...base, id: "gateway", category: "io", w: 1, h: 2, cost: 18000, idleW: 250, loadW: 600, heatW: 520, dataNode: true, thermal: SERVER, startupTicks: 30, maintPerMin: 30, sort: 10 },
    { ...base, id: "floor-cooler", category: "cooling", w: 2, h: 2, cost: 45000, idleW: 1500, loadW: 6500, heatW: 300, fanStrength: 0.034, fanRange: 2, extractionW: 34000, startupTicks: 20, maintPerMin: 60, sort: 11 },
    { ...base, id: "containment", category: "cooling", w: 1, h: 1, cost: 9000, idleW: 0, loadW: 60, heatW: 5, fanStrength: 0.03, fanRange: 5, startupTicks: 5, maintPerMin: 5, unlock: "res-cold-aisle", sort: 12 },
  ],
  tasks: [
    T({ id: "task-first-pages", category: "project", year: 1996, sort: 1, tutorial: true, phases: [P(30e9, ["serial"], { memMin: 8 * G, memRec: 32 * G, bandwidth: 6e8, needs: ["gateway"] })], deadlineSec: 330, payout: 190000, rd: 45, rep: 2, abandonPenalty: 9000 }),
    T({ id: "task-search", category: "service", year: 1996, sort: 2, wave: 0.8, phases: [P(1e18, ["serial", "sustained"], { memMin: 16 * G, memRec: 48 * G, bandwidth: 8e8, needs: ["gateway"] })], windowPay: 32000, windowRd: 6, slaFlops: 150 * M, rep: 0.35, prereqTasks: ["task-first-pages"] }),
    T({ id: "task-access-logs", category: "experiment", year: 1996, sort: 3, phases: [P(42e9, ["serial", "research-unlock"], { memMin: 16 * G, memRec: 32 * G, bandwidth: 6e8 })], payout: 45000, rd: 110, rep: 1, evidence: ["access-logs"], prereqTasks: ["task-first-pages"], abandonPenalty: 3000, repeatable: true }),
    T({ id: "task-auction", category: "service", year: 1996, sort: 4, wave: 0.9, repRequired: 4, phases: [P(1e18, ["latency", "sustained"], { memMin: 32 * G, memRec: 64 * G, bandwidth: 1.2e9, latencyTolUs: 60, needs: ["gateway"] })], windowPay: 58000, windowRd: 7, slaFlops: 260 * M, rep: 0.4 }),
    T({ id: "task-web-index", category: "project", year: 1996, sort: 5, repRequired: 4, phases: [P(120e9, ["memory-heavy"], { memMin: 64 * G, memRec: 192 * G, bandwidth: 2e9 })], payout: 420000, rd: 100, rep: 4, abandonPenalty: 30000, repeatable: true }),
    T({ id: "task-film", category: "project", year: 1996, sort: 6, repRequired: 6, phases: [P(230e9, ["parallel", "thermal"], { memMin: 32 * G, memRec: 96 * G, bandwidth: 1.5e9 })], deadlineSec: 1100, payout: 780000, rd: 120, rep: 4, abandonPenalty: 60000, repeatable: true }),
    T({ id: "task-december", category: "service", year: 1996, sort: 7, wave: 1, repRequired: 9, phases: [P(1e18, ["serial", "bandwidth", "sustained"], { memMin: 64 * G, memRec: 128 * G, bandwidth: 4e9, needs: ["gateway"] })], windowPay: 110000, windowRd: 9, slaFlops: 640 * M, rep: 0.45 }),
    T({ id: "task-genome", category: "project", year: 1996, sort: 8, repRequired: 12, phases: [
      P(260e9, ["memory-heavy", "bandwidth", "multi-phase"], { memMin: 128 * G, memRec: 320 * G, bandwidth: 8e9 }),
      P(420e9, ["parallel", "multi-phase"], { memMin: 64 * G, memRec: 192 * G, bandwidth: 5e9 }),
    ], deadlineSec: 1200, payout: 1500000, rd: 150, rep: 5, abandonPenalty: 120000 }),
    T({ id: "task-friends", category: "service", year: 1996, sort: 9, wave: 0.9, repRequired: 18, phases: [P(1e18, ["latency", "bandwidth", "sustained"], { memMin: 128 * G, memRec: 256 * G, bandwidth: 1.2e10, latencyTolUs: 50, needs: ["gateway", "flash-cache"] })], windowPay: 230000, windowRd: 12, slaFlops: 1700 * M, rep: 0.5 }),
    T({ id: "task-folding", category: "project", year: 1996, sort: 10, repRequired: 16, phases: [P(1700e9, ["parallel", "vector"], { precision: 15, memMin: 64 * G, memRec: 192 * G, bandwidth: 6e9 })], deadlineSec: 1200, payout: 1900000, rd: 170, rep: 5, abandonPenalty: 180000, repeatable: true }),
    T({ id: "task-street-photos", category: "project", year: 1996, sort: 11, repRequired: 16, phases: [P(1300e9, ["memory-heavy", "bandwidth"], { memMin: 192 * G, memRec: 448 * G, bandwidth: 1.6e10 })], deadlineSec: 1300, payout: 1700000, rd: 160, rep: 5, abandonPenalty: 150000, repeatable: true }),
    T({ id: "task-translation", category: "project", year: 1996, sort: 12, repRequired: 20, phases: [
      P(1000e9, ["memory-heavy", "multi-phase"], { memMin: 192 * G, memRec: 384 * G, bandwidth: 1.2e10 }),
      P(1800e9, ["parallel", "multi-phase"], { memMin: 128 * G, memRec: 256 * G, bandwidth: 1e10 }),
    ], payout: 2600000, rd: 190, rep: 6, evidence: ["sentence-pairs"], prereqResearch: ["res-cluster-software"], abandonPenalty: 200000 }),
  ],
  research: [
    R({ id: "res-monitoring", domain: "software", rd: 40, cash: 40000, ops: 10e9, feature: "early-warning", x: 0, y: 0 }),
    R({ id: "res-many-cores", domain: "architecture", mandatory: true, rd: 90, cash: 120000, ops: 30e9, evidence: ["access-logs"], unlocksModules: ["multicore-rack"], x: 0, y: 1 }),
    R({ id: "res-cold-aisle", domain: "thermal", rd: 45, cash: 50000, ops: 14e9, unlocksModules: ["containment"], x: 0, y: 2 }),
    R({ id: "res-fabric", domain: "architecture", rd: 60, cash: 70000, ops: 20e9, unlocksModules: ["core-switch"], prereqs: ["res-monitoring"], x: 1, y: 0 }),
    R({ id: "res-load-test", domain: "software", mandatory: true, rd: 70, cash: 90000, ops: 26e9, feature: "load-test", prereqs: ["res-cold-aisle"], x: 1, y: 2 }),
    R({ id: "res-flash", domain: "memory", mandatory: true, rd: 110, cash: 260000, ops: 70e9, unlocksModules: ["flash-cache"], prereqs: ["res-many-cores"], x: 1, y: 1 }),
    R({ id: "res-virtual-machines", domain: "software", rd: 110, cash: 300000, ops: 90e9, feature: "third-contract", prereqs: ["res-many-cores"], x: 2, y: 0 }),
    R({ id: "res-cluster-software", domain: "software", mandatory: true, rd: 140, cash: 420000, ops: 160e9, unlocksModules: ["compute-node"], prereqs: ["res-flash", "res-load-test"], x: 2, y: 1 }),
    R({ id: "res-checksums", domain: "fabrication", rd: 90, cash: 220000, ops: 80e9, feature: "error-checking", prereqs: ["res-load-test"], x: 2, y: 2 }),
    R({ id: "res-deep-networks", domain: "software", mandatory: true, rd: 170, cash: 2200000, ops: 720e9, feature: "compatible-family", prereqs: ["res-cluster-software"], x: 3, y: 1 }),
    R({ id: "res-attention", domain: "software", mandatory: true, rd: 260, cash: 6000000, ops: 1700e9, minShare: 0.3, prereqs: ["res-deep-networks"], evidence: ["sentence-pairs"], benchmarks: ["bench-load", "bench-pulled-plug"], x: 4, y: 1 }),
  ],
  benchmarks: [
    B({ id: "bench-load", durationSec: 30, feature: "load-test", minAvgFlops: 1300 * M, mem: 128 * G }),
    B({ id: "bench-pulled-plug", durationSec: 60, feature: "load-test", minAvgFlops: 900 * M, mem: 128 * G, allowShutdown: true, minValid: 0.55, maxRetry: 0.1, plug: true }),
  ],
};
