// Authoritative simulation types. Everything in GameState is plain serializable data.

import type { PrologueState } from "./prologue";

export type Rotation = 0 | 90 | 180 | 270;
export type Dir = 0 | 1 | 2 | 3; // 0=E 1=S 2=W 3=N
export type EraId = "tube" | "transistor";
export type ModuleCategory = "power" | "compute" | "control" | "memory" | "io" | "cooling";

export type TaskTag =
  | "serial" | "parallel" | "vector" | "memory-heavy" | "bandwidth" | "latency"
  | "burst" | "sustained" | "time-sensitive" | "multi-phase"
  | "thermal" | "high-precision" | "secret" | "io"
  | "research-unlock" | "historical" | "files";

export interface ThermalLimits { normal: number; warning: number; critical: number; shutdown: number }

export interface Suitability { serial: number; parallel: number; memory: number; bandwidth: number; latency: number }

export interface ModuleDef {
  id: string;
  era: EraId;
  category: ModuleCategory;
  w: number;
  h: number;
  cost: number;
  idleW: number;
  loadW: number;
  heatW: number; // heat at full load
  computeFlops: number;
  precisionDigits: number;
  memoryBytes: number;
  bandwidthBps: number;
  supplyW: number; // contracted supply for power feeds
  powerNode: boolean; // carries power to neighbours / routes
  dataNode: boolean; // participates in data network
  fanStrength: number; // local airflow coefficient (per second)
  fanRange: number;
  extractionW: number; // global heat extraction
  thermal: ThermalLimits;
  suit: Suitability;
  overclockable: boolean;
  stableFreq: number;
  startupTicks: number;
  maintPerMin: number;
  unlock: string | null; // research id
  tubes: boolean; // has vacuum tubes in it
  store: "drum" | "core" | null; // keeps programs
  files: boolean; // reads magnetic tape
  wall: boolean; // heat does not pass
  sort: number;
}

export interface Bin { compute: number; efficiency: number; thermal: number; stability: number }

export type ModuleStatus = "offline" | "starting" | "online" | "brownout" | "shutdown" | "cooldown";

export type OcProfile = "eco" | "balanced" | "boost" | "manual";
export interface OcSettings { profile: OcProfile; freq: number; volt: number }

export interface ModuleInstance {
  id: string;
  defId: string;
  x: number;
  y: number;
  rot: Rotation;
  bin: Bin | null; // null while pending purchase in a design draft
  invUid: string | null; // inventory origin in a draft
  status: ModuleStatus;
  startup: number;
  cooldown: number;
  ageTicks: number;
  oc: OcSettings;
}

export interface GridPoint { x: number; y: number }

export type RouteKind = "power" | "data";
export interface Route { id: string; kind: RouteKind; a: string; b: string; path: GridPoint[] }

export interface Layout { modules: Record<string, ModuleInstance>; routes: Route[] }

export interface InventoryItem { uid: string; defId: string; bin: Bin }

// ---- Runtime results (recomputed each tick, kept in state for inspection) ----

export interface ModuleRuntime {
  requestedW: number;
  deliveredW: number;
  heatW: number;
  tempC: number;
  thermalFactor: number;
  powerFactor: number;
  retryRate: number;
  invalidRate: number;
  stabilityFactor: number;
  theoreticalFlops: number;
  busy: boolean;
  networkId: number; // power network id, -1 when unpowered
  clusterId: string | null;
  limit: "none" | "no-power" | "capacity" | "thermal" | "starting" | "shutdown" | "idle";
}

export type BreakdownFactor =
  | "power" | "thermal" | "program" | "memory" | "interconnect" | "suitability" | "stability" | "precision" | "research" | "share";

export interface ComputeBreakdown {
  theoretical: number;
  factors: Record<BreakdownFactor, number>;
  losses: { factor: BreakdownFactor; lost: number }[]; // sorted desc
  useful: number;
}

export type ClusterIssue = "no-control" | "no-memory" | "no-compute" | "unpowered" | "no-io";

export interface ClusterInfo {
  id: string; // stable key: lowest id control module, else lowest module id
  label: string; // A, B, C...
  moduleIds: string[];
  computeIds: string[];
  valid: boolean;
  issues: ClusterIssue[];
  theoretical: number;
  available: number; // after power/thermal/stability (no task factors)
  memoryBytes: number;
  bandwidthBps: number;
  latencyUs: number;
  precision: number;
  hasIo: boolean;
  hasFiles: boolean;
  store: "drum" | "core" | null; // where its programs are kept
  solid: boolean; // calculates without a single tube
  suit: Suitability;
  maxTempC: number;
  retryRate: number;
  invalidRate: number;
  powerFactor: number;
  thermalFactor: number;
  stabilityFactor: number;
}

// ---- Tasks ----

export type TaskCategory = "service" | "project" | "experiment";

export interface TaskPhaseDef {
  ops: number;
  tags: TaskTag[];
  memMin: number;
  memRec: number;
  bandwidth: number; // bytes/s at full share
  latencyTolUs: number;
  precision: number;
  stabilityMin: number;
  routines: RoutineId[]; // programs it runs
}

export interface TaskDef {
  id: string;
  era: EraId;
  category: TaskCategory;
  year: number;
  repRequired: number;
  prereqTasks: string[];
  prereqResearch: string[];
  phases: TaskPhaseDef[];
  deadlineSec: number | null;
  payout: number;
  rd: number;
  rep: number;
  evidence: string[];
  abandonPenalty: number;
  repeatable: boolean;
  // services
  windowSec: number;
  windowPay: number;
  windowRd: number;
  slaFlops: number;
  tutorial: boolean;
  sort: number;
}

export type TaskStatus = "active" | "hold" | "completed" | "failed" | "abandoned";

export interface TaskInstance {
  id: string;
  defId: string;
  status: TaskStatus;
  phase: number;
  phaseOps: number;
  totalOps: number;
  acceptedTick: number;
  deadlineTick: number | null;
  clusterId: string | null;
  share: number; // effective share of the cluster (derived)
  weight: number; // project priority set by the player
  delivered: number; // useful compute this tick
  breakdown: ComputeBreakdown | null;
  blocked: string | null;
  // service
  windowStart: number;
  windowOk: boolean;
  windowsPaid: number;
  windowsMissed: number;
  earned: number;
  atRisk: boolean;
  extended?: boolean; // the client of the tutorial contract agreed to wait
  etaTicks: number | null;
}

// ---- Research ----

// ---- Programs ----

export type StepKind = "read" | "find" | "add" | "multiply" | "compare" | "keep" | "print";
export type RoutineId = "sum" | "match" | "sort" | "table" | "curve" | "grid";
/** The company's programs: the place of every card on the drum, and which programs sit in core memory. */
export interface Library { cards: Partial<Record<RoutineId, number[]>>; core: RoutineId[]; perfect: RoutineId[] }

export interface ResearchDef {
  id: string;
  era: EraId;
  domain: "architecture" | "fabrication" | "memory" | "thermal" | "software";
  mandatory: boolean;
  rd: number;
  cash: number;
  ops: number;
  minShare: number;
  prereqs: string[];
  evidence: string[];
  benchmarks: string[];
  unlocksModules: string[];
  feature: string | null;
  x: number;
  y: number;
}

export type ResearchStatus = "locked" | "available" | "active" | "completed";

export interface ResearchState {
  rd: number;
  evidence: string[];
  status: Record<string, ResearchStatus>;
  active: { id: string; progress: number; share: number; startedTick: number } | null;
  delivered: number;
}

// ---- Benchmarks ----

export interface BenchmarkDef {
  id: string;
  era: EraId;
  solid?: boolean; // only for a machine without tubes
  routines?: RoutineId[]; // programs it runs one after the other
  durationSec: number;
  feature: string | null;
  minAvgFlops: number;
  minValid: number;
  maxRetry: number;
  maxTempC: number;
  allowShutdown: boolean;
}

export interface BenchmarkSample { t: number; flops: number; temp: number; power: number }

export interface BenchmarkResult {
  runId: string;
  benchmarkId: string;
  clusterLabel: string;
  passed: boolean;
  startedTick: number;
  durationTicks: number;
  avgFlops: number;
  peakFlops: number;
  avgPowerW: number;
  peakPowerW: number;
  maxTempC: number;
  retryRate: number;
  validRate: number;
  shutdown: boolean;
  failures: string[];
  profile: string;
  samples: BenchmarkSample[];
}

export interface BenchmarkRun {
  runId: string;
  benchmarkId: string;
  clusterId: string;
  clusterLabel: string;
  startedTick: number;
  ticks: number;
  sumFlops: number;
  peakFlops: number;
  sumPower: number;
  peakPower: number;
  maxTemp: number;
  sumRetry: number;
  sumInvalid: number;
  shutdown: boolean;
  samples: BenchmarkSample[];
}

export interface BenchmarkState {
  active: BenchmarkRun | null;
  history: BenchmarkResult[];
  best: Record<string, BenchmarkResult>;
  nextRun: number;
}

// ---- Blueprints ----

export interface BlueprintModule { defId: string; dx: number; dy: number; rot: Rotation; oc: OcSettings }
export interface BlueprintRoute { kind: RouteKind; a: number; b: number; path: GridPoint[] } // a/b index into modules; path relative
export interface Blueprint {
  id: string;
  name: string;
  version: number;
  w: number;
  h: number;
  modules: BlueprintModule[];
  routes: BlueprintRoute[];
  cost: number;
  flops: number;
  powerW: number;
  heatW: number;
  createdTick: number;
}

// ---- Design mode ----

export interface DesignState {
  draft: Layout;
  undo: Layout[];
  redo: Layout[];
  revision: number;
}

export interface ApplyPreview {
  added: string[];
  removed: string[];
  moved: string[];
  routesChanged: number;
  purchaseCost: number;
  fromInventory: number;
  labor: number;
  total: number;
  downtimeSec: number;
  affected: string[];
  tasksAtRisk: string[];
  issues: string[];
  deltaFlops: number;
  deltaPowerW: number;
  deltaHeatW: number;
  canAfford: boolean;
}

// ---- Tutorial / achievements / museum ----

export type GuidanceMode = "simple" | "engineering" | "off";

export interface TutorialState {
  step: number;
  done: boolean;
  skipped: boolean;
  mode: GuidanceMode;
  stepStartedTick: number;
}

export interface MuseumSnapshot {
  name: string;
  year: number;
  tick: number;
  layout: Layout;
  theoretical: number;
  useful: number;
  avgPowerW: number;
  peakPowerW: number;
  avgTempC: number;
  maxTempC: number;
  benchmarks: BenchmarkResult[];
  totalSpent: number;
  totalEarned: number;
  research: string[];
  tasksCompleted: number;
  sessionSec: number;
  architecture: "vacuum-tube" | "transistor";
  library?: Library;
}

// ---- Incidents ----

export type TelegramKind = "rush" | "press" | "grid" | "surplus";
/** A short offer. For "surplus" the reward field holds the asking price. */
export interface TelegramState { kind: TelegramKind; target: number; reward: number; module: string | null; arrivedTick: number; expiresTick: number }
export interface DirectiveState { kind: Exclude<TelegramKind, "surplus">; target: number; reward: number; held: number; need: number; startTick: number; endTick: number }
export interface MothState { moduleId: string; bornTick: number; landTick: number }
export interface IncidentState {
  nextTelegramTick: number;
  telegram: TelegramState | null;
  directive: DirectiveState | null;
  nextMothTick: number;
  moth: MothState | null;
  mothsCaught: number;
  directivesDone: number;
  directivesFailed: number;
  lastKind: TelegramKind | null;
  strainHinted: boolean;
}

export interface EconomyState {
  cash: number;
  totalSpent: number;
  totalEarned: number;
  energyCostTotal: number;
  maintTotal: number;
  opCostPerMin: number;
  incomePerMin: number;
  recoveryUsed: boolean;
}

export interface TelemetryPoint { t: number; useful: number; theoretical: number; powerW: number; capW: number; avgT: number; maxT: number; cash: number; retry: number }

export interface LogEntry { id: number; tick: number; kind: string; severity: "info" | "good" | "warn" | "bad" | "research"; params: Record<string, string | number> }

export interface GameState {
  saveVersion: number;
  contentVersion: string;
  seed: string;
  rngState: number;
  tick: number;
  companyName: string;
  library: Library;
  campaign: { era: EraId; eraTick: number; repBase: number; year: number; reputation: number; revealed: boolean; ended: boolean; endTick: number | null };
  economy: EconomyState;
  facility: {
    width: number;
    height: number;
    live: Layout;
    liveRevision: number;
    nextModuleSeq: number;
    nextRouteSeq: number;
    temps: number[]; // per tile
    roomTempC: number;
    extractionW: number;
    totalHeatW: number;
    supplyW: number;
    demandW: number;
    deliveredW: number;
    runtime: Record<string, ModuleRuntime>;
    clusters: ClusterInfo[];
    clusterLabels: Record<string, string>;
    usefulTotal: number;
    theoreticalTotal: number;
  };
  inventory: { items: InventoryItem[]; nextUid: number };
  design: DesignState | null;
  tasks: { offers: string[]; instances: TaskInstance[]; slots: number; nextSeq: number; completedCount: number; completedDefs: string[]; completions: Record<string, number> };
  research: ResearchState;
  benchmarks: BenchmarkState;
  blueprints: { list: Blueprint[]; nextSeq: number };
  prologue: PrologueState;
  tutorial: TutorialState;
  strain: Record<string, number>; // cluster id -> 0..100, builds under overclock
  governor: Record<string, boolean>; // cluster id -> automatic Boost duty cycle
  incidents: IncidentState;
  achievements: { unlocked: Record<string, number> };
  museum: MuseumSnapshot[];
  diagnostics: { pulseCooldown: number; pulseUntil: number; pulseTarget: string | null; pulseFactor: string | null };
  telemetry: TelemetryPoint[];
  log: LogEntry[];
  nextLogId: number;
  stats: { peakTempC: number; peakUseful: number; shutdowns: number; boostTicks: number; manualUsed: boolean; sumPowerW: number; sumTempC: number; samples: number; peakPowerW: number };
}

export type SimEvent = { kind: string; params?: Record<string, string | number> };
