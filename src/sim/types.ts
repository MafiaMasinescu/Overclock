// Authoritative simulation types. Everything in GameState is plain serializable data.
import type { PrologueState } from "./prologue";

export type Rotation = 0 | 90 | 180 | 270;
export type Dir = 0 | 1 | 2 | 3; // 0=E 1=S 2=W 3=N
export type ModuleCategory = "power" | "compute" | "control" | "memory" | "io" | "cooling";

export type TaskTag =
  | "serial" | "parallel" | "vector" | "memory-heavy" | "bandwidth" | "latency"
  | "burst" | "sustained" | "time-sensitive" | "multi-phase"
  | "thermal" | "high-precision" | "secret" | "io"
  | "research-unlock" | "historical";

export interface ThermalLimits { normal: number; warning: number; critical: number; shutdown: number }

export interface Suitability { serial: number; parallel: number; memory: number; bandwidth: number; latency: number }

export interface ModuleDef {
  id: string;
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
  reader: Reader | null; // tape or disk: brings data in through a channel it touches
  channel: boolean; // moves one reader's data at a time into the cluster's memory
  bufferChars: number; // store for data only; programs do not fit in it
  wait: number; // steps this processor waits for one answer from memory
  socket: boolean; // has a fast socket on its right side, for one part that plugs in
  plugs: boolean; // only works in such a socket
  cacheBytes: number;
  fpu: boolean; // calculates with real numbers in hardware
  zone: boolean; // a distributor: what hangs on it fails with it
  trains: boolean; // an accelerator that can take part in training
  joins: boolean; // a fast switch: accelerators that touch it form one island
  coherence: number; // a quantum chip: microseconds until two thirds of its results are wrong
  cryo: boolean; // a cryostat: quantum chips have to touch one
  helium: number; // quantum chips a compressor keeps cold; it also shakes whatever stands near
  shields: boolean; // stops the shaking and the stray fields behind it
  classic: number; // classical work for stitching results, per second
  decodes: number; // the same, but only for correcting errors
  drives: number; // quantum chips a pulse generator can address at once
  unlock: string | null; // research id
  sort: number;
}

/** Characters per second in order and at random, and how long a reel lasts before it has to be rewound (0 = never). */
export interface Reader { seq: number; rnd: number; runSec: number; rewindSec: number }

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
  | "power" | "thermal" | "memory" | "feed" | "cache" | "math" | "sync" | "valid" | "spare" | "keeps" | "interconnect" | "suitability" | "stability" | "precision" | "research" | "share";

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
  bufferChars: number; // room for data on drums
  lines: number; // channels with something to read
  parts: string[]; // kinds of parts that run
  cores: Core[]; // processors with a fast socket, and what sits in it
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

/** How a program treats memory and numbers. All zero for work where that does not matter. */
export interface Mix {
  reads: number; // answers it needs from memory per operation
  locality: number; // share of them it has asked for shortly before
  working: number; // bytes it keeps coming back to
  math: number; // share of operations on real numbers
}
export interface Core { flops: number; freq: number; wait: number; cache: number; fpu: boolean }

/** How a quantum cluster runs its circuits. */
export interface QuantumSetting { pieces: number; correct: boolean }

export interface TaskPhaseDef extends Mix {
  ops: number;
  tags: TaskTag[];
  memMin: number;
  memRec: number;
  bandwidth: number; // bytes/s at full share
  latencyTolUs: number;
  precision: number;
  stabilityMin: number;
  data: number; // characters read per operation
  random: boolean; // records are asked for in any order, so tapes crawl
  needs: string[]; // parts the cluster must have running
  sync: number; // share of every step that goes into comparing notes; 0 for work that needs no agreement
  circuit: number; // microseconds a quantum chip has to keep its state for one run; 0 for ordinary work
}

export interface TaskDef {
  id: string;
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
  slaFlops: number; // the promised pace; for a service with a wave, its busiest moment
  wave: number; // 0 for a steady promise, up to 1 for visitors who come and go with the hours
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

export interface ResearchDef {
  id: string;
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
  durationSec: number;
  feature: string | null;
  minAvgFlops: number;
  minValid: number;
  maxRetry: number;
  maxTempC: number;
  allowShutdown: boolean;
  mem: number; // memory for full speed
  phase: Mix; // what kind of program it is
  sync: number;
  circuit: number;
  maxJoule: number; // energy the whole hall may use for one operation that counts; 0 for no limit
  plug: boolean; // halfway through, the distributor that hurts most is switched off
  data: number; // characters read per operation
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
  sumWait: number;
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
  era: string;
}

// ---- Incidents ----

export type TelegramKind = "rush" | "press" | "grid" | "surplus" | "reserve" | "audit" | "demo" | "flood" | "upkeep" | "queue" | "proof";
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

// ---- Reading data (the mainframe era) ----

/** One cluster's flow of data, for the last tick. Shares are 0..1, smoothed for the instrument. */
export interface FeedInfo {
  level: number; cap: number; // characters waiting in memory, and the room for them
  need: number; inflow: number; // characters per second
  factor: number; // share of the asked-for data that was there
  reading: number; computing: number; waiting: number;
}
export interface FeedState {
  clusters: Record<string, FeedInfo>;
  reels: Record<string, { left: number; rewind: number }>; // tape module -> ticks of tape left, ticks of rewinding left
  active: Record<string, string>; // channel -> the reader it is moving data from
}

// ---- Staying up (the data centre era) ----

export interface OutageState { zone: string; from: number; until: number; planned: boolean; hurt: boolean } // hurt: visitors were turned away
export interface TrafficState {
  outage: OutageState | null;
  nextOutage: number;
  demand: number; served: number; // right now, as compute
  smooth: number; // share answered, smoothed
  history: [demand: number, served: number][]; // every half second
  survived: number; // failures nobody noticed
}

// ---- Keeping data close (the personal computer era) ----

export interface CacheInfo {
  warm: number; // 0..1, how much of what the program needs has settled in
  program: string | null; // the contract that has the machine right now
  left: number; // ticks until the next one gets its turn
  hit: number; wait: number; // smoothed for the instrument
  switches: number;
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
  campaign: { era: string; eraTick: number; tools: string[]; legacy: string[]; year: number; reputation: number; revealed: boolean; ended: boolean; endTick: number | null };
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
  feed: FeedState;
  cache: Record<string, CacheInfo>; // by cluster
  traffic: TrafficState;
  quantum: Record<string, QuantumSetting>; // by cluster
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
