import { BALANCE, BENCHMARK_MAP, CONTENT_VERSION, eraById, ERAS, MODULE_MAP, nextEra, RESEARCH_MAP, TASK_MAP } from "./content";
import type { EraDef } from "./era";
import { buildTopology, cloneLayout, connectable, coolingTiles, emptyClusterInfo, findRoute, footprint, moduleTiles, occupancy, placementIssue, routeKey, sortedModules, type Topology } from "./layout";
import { nextRandom, seedToState, triangular } from "./rng";
import type {
  ApplyPreview, Bin, Blueprint, BreakdownFactor, ClusterInfo, ComputeBreakdown, GameState, Layout, LogEntry, ModuleInstance, ModuleRuntime,
  OcProfile, OcSettings, ResearchStatus, Rotation, RouteKind, SimEvent, TaskInstance, TaskPhaseDef, TaskTag,
} from "./types";
import { advanceCache, corePace, usualWarmth, warmth } from "./cache";
import { advanceFeed, averageInflow, feedPace, freshFeed } from "./feed";
import { advanceIncidents, freshIncidents } from "./incidents";
import { advanceTraffic, bookTraffic, cutZone, demandOf, freshTraffic, isDark, TRAFFIC, withoutZone } from "./traffic";
import { endPrologue, freshPrologue, tickPrologue } from "./prologue";
import { bookQuantum, quantumPace } from "./quantum";
import { bookSync, syncPace } from "./sync";
import { boosted, checkTutorial, isGuarded } from "./tutorial";

export type Result = { ok: true; id?: string } | { ok: false; reason: string };
const OK: Result = { ok: true };
const fail = (reason: string): Result => ({ ok: false, reason });

export const SAVE_VERSION = 1;
const TPS = 10;
const TELEMETRY_SEC = 600; // the charts show three minutes; a longer history only made every autosave slower
const DT = BALANCE.tickSec;

const pad = (n: number) => String(n).padStart(8, "0");
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function defaultOc(): OcSettings { return { profile: "balanced", freq: 1, volt: 1 }; }

function blankRuntime(): ModuleRuntime {
  return { requestedW: 0, deliveredW: 0, heatW: 0, tempC: BALANCE.ambientC, thermalFactor: 1, powerFactor: 0, retryRate: 0, invalidRate: 0, stabilityFactor: 1, theoreticalFlops: 0, busy: false, networkId: -1, clusterId: null, limit: "idle" };
}

export function newGameState(seed = "overclock-1946", companyName = "Meridian Calculating Co.", era = ERAS[0]): GameState {
  const W = BALANCE.gridW, H = BALANCE.gridH;
  const research: Record<string, ResearchStatus> = {};
  for (const r of era.research) research[r.id] = "locked";
  return {
    saveVersion: SAVE_VERSION,
    contentVersion: CONTENT_VERSION,
    seed,
    rngState: seedToState(seed),
    tick: 0,
    companyName,
    campaign: { era: era.id, eraTick: 0, tools: [], legacy: [], year: era.years[0], reputation: 0, revealed: false, ended: false, endTick: null },
    economy: { cash: era.budget, totalSpent: 0, totalEarned: 0, energyCostTotal: 0, maintTotal: 0, opCostPerMin: 0, incomePerMin: 0, recoveryUsed: false },
    facility: {
      width: W, height: H, live: { modules: {}, routes: [] }, liveRevision: 1, nextModuleSeq: 1, nextRouteSeq: 1,
      temps: new Array(W * H).fill(BALANCE.ambientC), roomTempC: BALANCE.ambientC, extractionW: era.airW, totalHeatW: 0,
      supplyW: 0, demandW: 0, deliveredW: 0, runtime: {}, clusters: [], clusterLabels: {}, usefulTotal: 0, theoreticalTotal: 0,
    },
    inventory: { items: [], nextUid: 1 },
    design: null,
    tasks: { offers: [], instances: [], slots: BALANCE.taskSlots, nextSeq: 1, completedCount: 0, completedDefs: [], completions: {} },
    research: { rd: 0, evidence: [], status: research, active: null, delivered: 0 },
    benchmarks: { active: null, history: [], best: {}, nextRun: 1 },
    blueprints: { list: [], nextSeq: 1 },
    prologue: freshPrologue(),
    tutorial: { step: 0, done: false, skipped: false, mode: "simple", stepStartedTick: 0 },
    strain: {},
    governor: {},
    feed: freshFeed(),
    cache: {},
    traffic: freshTraffic(),
    quantum: {},
    incidents: freshIncidents(),
    achievements: { unlocked: {} },
    museum: [],
    diagnostics: { pulseCooldown: 0, pulseUntil: 0, pulseTarget: null, pulseFactor: null },
    telemetry: [],
    log: [],
    nextLogId: 1,
    stats: { peakTempC: BALANCE.ambientC, peakUseful: 0, shutdowns: 0, boostTicks: 0, manualUsed: false, sumPowerW: 0, sumTempC: 0, samples: 0, peakPowerW: 0 },
  };
}

// ---------- pure helpers ----------

/** The calendar of the current era. It stops at the end of its last year. */
export function eraDate(s: GameState): { year: number; ofYear: number; ofEra: number } {
  const { years: [first, last], yearSec } = eraById(s.campaign.era), at = Math.min(last - first + 1, (s.tick - s.campaign.eraTick) / (yearSec * TPS));
  const year = Math.min(last, first + Math.floor(at));
  return { year, ofYear: first + at - year, ofEra: at / (last - first + 1) };
}

export function thermalFactor(t: number, lim: { normal: number; warning: number; critical: number; shutdown: number }): number {
  if (t <= lim.normal) return 1;
  if (t <= lim.warning) return lerp(1, 0.96, (t - lim.normal) / (lim.warning - lim.normal));
  if (t <= lim.critical) return lerp(0.96, 0.65, (t - lim.warning) / (lim.critical - lim.warning));
  if (t < lim.shutdown) return lerp(0.65, 0.1, (t - lim.critical) / (lim.shutdown - lim.critical));
  return 0;
}

export function ocRatios(oc: OcSettings): { freq: number; volt: number } {
  if (oc.profile === "manual") return { freq: oc.freq, volt: oc.volt };
  return BALANCE.oc[oc.profile];
}

export function dynPower(oc: OcSettings): number {
  const r = ocRatios(oc);
  return r.volt * r.volt * r.freq;
}

export const TAG_AXIS: Partial<Record<TaskTag, keyof ClusterInfo["suit"]>> = {
  serial: "serial", parallel: "parallel", vector: "parallel", "memory-heavy": "memory", bandwidth: "bandwidth", latency: "latency",
};

export interface BreakdownResult { breakdown: ComputeBreakdown; blocked: string | null }

const warnLevel = (t: { warning: number; critical: number }, temp: number) => (temp >= t.warning ? (temp >= t.critical ? 2 : 1) : 0);
const SURE = { valid: 1, keeps: 1, spare: 1 };
const canTrain = (c: ClusterInfo) => c.parts.some((id) => MODULE_MAP[id].trains);

export function computeTaskBreakdown(c: ClusterInfo | undefined, phase: TaskPhaseDef, share: number, researchShare: number, latencyPerStep: number, feed = 1, warm = 1, sync = 1, quantum = SURE): BreakdownResult {
  const f: Record<BreakdownFactor, number> = { power: 1, thermal: 1, memory: 1, feed: 1, cache: 1, math: 1, sync: 1, valid: 1, spare: 1, keeps: 1, interconnect: 1, suitability: 1, stability: 1, precision: 1, research: 1, share: 1 };
  let blocked: string | null = null;
  if (!c) return { breakdown: { theoretical: 0, factors: f, losses: [], useful: 0 }, blocked: "no-cluster" };
  if (!c.valid) blocked = c.issues[0] ?? "invalid";
  const theoretical = c.theoretical * share;
  f.power = c.powerFactor;
  f.thermal = c.thermalFactor;
  f.stability = c.stabilityFactor;
  // memory
  let cap = 1;
  if (c.memoryBytes < phase.memMin) { cap = 0; blocked = blocked ?? "insufficient-memory"; }
  else if (phase.memRec > 0) cap = Math.min(1, c.memoryBytes / phase.memRec);
  const reqBw = phase.bandwidth * share;
  const bw = reqBw <= 0 ? 1 : clamp(c.bandwidthBps / reqBw, 0.25, 1);
  f.memory = Math.min(cap, bw);
  // interconnect
  const extra = Math.max(0, c.latencyUs - latencyPerStep);
  const latPen = clamp(extra / phase.latencyTolUs, 0, 0.35);
  f.interconnect = clamp(1 - latPen, 0.2, 1);
  // suitability
  const axes = phase.tags.map((t) => TAG_AXIS[t]).filter((a): a is keyof ClusterInfo["suit"] => !!a);
  f.suitability = axes.length ? clamp(axes.reduce((s, a) => s + clamp(c.suit[a], 0.7, 1.25), 0) / axes.length, 0.7, 1.25) : 1;
  f.precision = c.precision >= phase.precision ? 1 : 0.35;
  f.research = 1 - researchShare;
  if (phase.tags.includes("io") && !c.hasIo) blocked = blocked ?? "no-io";
  const missing = phase.needs.find((id) => !c.parts.includes(id));
  if (missing) blocked = blocked ?? "needs-" + missing;
  if (phase.data > 0 && !c.lines) blocked = blocked ?? "no-data";
  if (phase.sync > 0 && !canTrain(c)) blocked = blocked ?? "no-accelerator";
  f.feed = feed;
  const pace = corePace(c.cores, phase, warm);
  f.math = pace.math; f.cache = pace.cache;
  f.sync = sync; f.valid = quantum.valid; f.keeps = quantum.keeps; f.spare = quantum.spare;
  const order: BreakdownFactor[] = ["power", "thermal", "memory", "feed", "math", "cache", "sync", "valid", "spare", "keeps", "interconnect", "suitability", "stability", "precision", "research"];
  let v = theoretical;
  const losses: { factor: BreakdownFactor; lost: number }[] = [];
  for (const k of order) {
    const nv = v * f[k];
    if (f[k] < 1) losses.push({ factor: k, lost: v - nv });
    v = nv;
  }
  losses.sort((a, b) => b.lost - a.lost || order.indexOf(a.factor) - order.indexOf(b.factor));
  const useful = blocked ? 0 : v;
  return { breakdown: { theoretical, factors: f, losses, useful }, blocked };
}

export function blueprintSummary(mods: { defId: string }[]) {
  let cost = 0, flops = 0, powerW = 0, heatW = 0;
  for (const m of mods) {
    const d = MODULE_MAP[m.defId];
    cost += d.cost; flops += d.computeFlops; powerW += d.loadW; heatW += d.heatW;
  }
  return { cost, flops, powerW, heatW };
}

// ---------- Game ----------

export class Game {
  state: GameState;
  private events: SimEvent[] = [];
  private topoCache: { rev: number; topo: Topology } | null = null;
  private draftTopoCache: { rev: number; topo: Topology } | null = null;
  private prevYear: number;
  private warnState: Record<string, number> = {};

  constructor(state?: GameState) {
    this.state = state ?? newGameState();
    this.prevYear = this.state.campaign.year;
    // a loaded game has already announced what is warm in it
    const f = this.state.facility;
    for (const m of Object.values(f.live.modules)) if (f.runtime[m.id]) this.warnState[m.id] = warnLevel(MODULE_MAP[m.defId].thermal, f.runtime[m.id].tempC);
    this.recompute();
  }

  get era(): EraDef { return eraById(this.state.campaign.era); }
  get creditLimit(): number { return BALANCE.creditLimit * this.era.money; }

  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }

  emit(kind: string, params: Record<string, string | number> = {}, log?: LogEntry["severity"]) {
    this.events.push({ kind, params });
    if (log) {
      const s = this.state;
      s.log.push({ id: s.nextLogId++, tick: s.tick, kind, severity: log, params });
      if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
    }
  }

  // ----- topology -----

  topology(): Topology {
    const f = this.state.facility;
    if (!this.topoCache || this.topoCache.rev !== f.liveRevision) this.topoCache = { rev: f.liveRevision, topo: buildTopology(f.live, f.width, f.height) };
    return this.topoCache.topo;
  }

  draftTopology(): Topology | null {
    const d = this.state.design;
    if (!d) return null;
    if (!this.draftTopoCache || this.draftTopoCache.rev !== d.revision) this.draftTopoCache = { rev: d.revision, topo: buildTopology(d.draft, this.state.facility.width, this.state.facility.height) };
    return this.draftTopoCache.topo;
  }

  hasFeature(f: string): boolean {
    return this.state.campaign.tools.includes(f) || Object.entries(this.state.research.status).some(([id, st]) => st === "completed" && RESEARCH_MAP[id]?.feature === f);
  }

  isModuleUnlocked(defId: string): boolean {
    const d = MODULE_MAP[defId];
    return !d.unlock || this.state.research.status[d.unlock] === "completed";
  }

  latencyPerStep(): number { return BALANCE.latencyPerStepUs * (this.hasFeature("cable-discipline") ? 0.6 : 1); }
  /** A switch turns a row of hops into one. */
  private latencyOf(steps: number, c: ClusterInfo): number { return (c.parts.includes("core-switch") ? 1 + (steps - 1) * 0.2 : steps) * this.latencyPerStep(); }

  /** Structural check for a layout (used for the design preview and the tutorial). */
  structuralClusters(layout: Layout, topo: Topology) {
    return topo.clusters.map((c) => {
      const issues: string[] = [];
      if (!c.controlIds.length) issues.push("no-control");
      if (!c.memoryIds.length) issues.push("no-memory");
      if (!c.computeIds.length) issues.push("no-compute");
      if (c.moduleIds.some((id) => topo.powerNet[id] < 0)) issues.push("unpowered");
      return { id: c.id, ok: issues.length === 0, issues, size: c.moduleIds.length, computeIds: c.computeIds };
    });
  }

  // ----- tick -----

  step(n = 1) {
    for (let i = 0; i < n; i++) this.tick();
  }

  private tick() {
    const s = this.state;
    if (s.prologue.phase !== "done") { tickPrologue(this); return; } // the hall and the calendar wait
    s.tick++;
    advanceTraffic(this);
    this.recompute(true);
    advanceFeed(this);
    advanceCache(this);
    this.advanceTasks();
    this.advanceResearch();
    this.advanceBenchmark();
    this.applyEconomy();
    this.advanceCampaign();
    advanceIncidents(this);
    if (s.diagnostics.pulseCooldown > 0) s.diagnostics.pulseCooldown--;
    if (s.tick % TPS === 0) {
      this.sampleTelemetry();
      this.checkAchievements();
    }
    this.advanceTutorial();
  }

  private advanceTutorial() {
    const step = checkTutorial(this);
    if (step) this.emit("TUTORIAL_STEP_COMPLETED", { step }, undefined);
  }

  /** What the player finished by hand counts at once, even while the clock stands still. */
  settle() {
    if (this.state.prologue.phase !== "done") return;
    this.checkAchievements();
    this.advanceTutorial();
  }

  /** Power -> heat -> thermal -> stability -> compute. With advance=false only derived values refresh (no lifecycle/time). */
  recompute(advance = false) {
    const s = this.state, f = s.facility, live = f.live;
    const topo = this.topology();
    const mods = sortedModules(live);
    const rt: Record<string, ModuleRuntime> = {};
    for (const m of mods) rt[m.id] = f.runtime[m.id] ? { ...f.runtime[m.id] } : blankRuntime();
    f.runtime = rt;
    // busy clusters
    const busy = new Set<string>();
    for (const t of s.tasks.instances) if (t.status === "active" && t.clusterId && t.share > 0) busy.add(t.clusterId);
    if (s.benchmarks.active) busy.add(s.benchmarks.active.clusterId);
    if (s.research.active) for (const c of topo.clusters) busy.add(c.id);

    // ---- power ----
    const tier = (id: string) => {
      const c = MODULE_MAP[live.modules[id].defId].category;
      return c === "power" ? -1 : c === "cooling" ? 0 : c === "compute" ? 2 : 1;
    };
    let supply = 0, demand = 0, delivered = 0;
    for (const m of mods) {
      const r = rt[m.id];
      const def = MODULE_MAP[m.defId];
      r.networkId = isDark(this, m.id) ? -1 : topo.powerNet[m.id];
      r.clusterId = topo.clusterOf[m.id] ?? null;
      r.busy = def.category === "cooling" || (r.clusterId !== null && busy.has(r.clusterId) && !(def.decodes && !s.quantum[r.clusterId]?.correct)); // decoders rest while nothing is corrected
      const eff = m.bin?.efficiency ?? 1;
      let req = 0;
      if (m.status === "shutdown" || m.status === "cooldown" || def.category === "power") req = 0;
      else if (m.status !== "online") req = def.idleW / eff;
      else req = (r.busy ? def.loadW * (def.overclockable ? dynPower(m.oc) : 1) : def.idleW) / eff;
      r.requestedW = req;
      r.deliveredW = 0;
      demand += req;
    }
    // contracted capacity is facility-wide; a module needs a path to any feed
    const members: string[] = [];
    const feedIds: string[] = [];
    for (const net of topo.networks) {
      for (const fid of net.feeds) { supply += MODULE_MAP[live.modules[fid].defId].supplyW; feedIds.push(fid); }
      for (const id of net.members) if (tier(id) >= 0 && rt[id].networkId >= 0) members.push(id);
    }
    members.sort((a, b) => tier(a) - tier(b) || (a < b ? -1 : 1));
    let left = supply;
    for (const id of members) { // minimum pass
      const m = live.modules[id];
      const need = Math.min(rt[id].requestedW, MODULE_MAP[m.defId].idleW / (m.bin?.efficiency ?? 1));
      const give = Math.min(need, left);
      rt[id].deliveredW = give; left -= give;
    }
    for (const id of members) {
      const give = Math.min(rt[id].requestedW - rt[id].deliveredW, left);
      if (give > 0) { rt[id].deliveredW += give; left -= give; }
    }
    delivered = supply - left;
    for (const net of topo.networks) for (const id of net.members) if (tier(id) < 0) rt[id].heatW = MODULE_MAP[live.modules[id].defId].heatW * (supply > 0 ? delivered / supply : 0);
    f.supplyW = supply; f.demandW = demand; f.deliveredW = delivered;

    // ---- lifecycle + heat ----
    let totalHeat = 0;
    for (const m of mods) {
      const def = MODULE_MAP[m.defId], r = rt[m.id];
      const eff = m.bin?.efficiency ?? 1;
      const minW = def.idleW / eff;
      const powered = def.category === "power" ? r.networkId >= 0 : r.networkId >= 0 && r.deliveredW >= minW - 1e-9;
      if (advance) {
        m.ageTicks++;
        if (m.status === "shutdown" || m.status === "cooldown") { /* handled after thermal */ }
        else if (r.networkId < 0) { m.status = "offline"; m.startup = def.startupTicks; }
        else if (!powered) m.status = "brownout";
        else {
          if (m.status === "offline" || m.status === "brownout") m.status = m.startup > 0 ? "starting" : "online";
          if (m.status === "starting") { m.startup--; if (m.startup <= 0) { m.startup = 0; m.status = "online"; } }
        }
      }
      r.powerFactor = r.requestedW > 0 ? Math.min(1, r.deliveredW / r.requestedW) : def.category === "power" ? (r.networkId >= 0 ? 1 : 0) : 0;
      if (def.category !== "power") {
        const fullLoad = def.loadW / eff;
        r.heatW = fullLoad > 0 ? (def.heatW * r.deliveredW) / fullLoad / (m.bin?.thermal ?? 1) : 0;
      }
      totalHeat += r.heatW;
      r.limit = m.status === "shutdown" || m.status === "cooldown" ? "shutdown" : r.networkId < 0 && def.category !== "power" ? "no-power" : m.status === "starting" ? "starting" : m.status === "brownout" ? "capacity" : !r.busy ? "idle" : r.powerFactor < 0.999 ? "capacity" : "none";
    }
    f.totalHeatW = totalHeat;

    // ---- thermal ----
    const W = f.width, H = f.height;
    const gain = this.era.heatGain;
    let extraction = this.era.airW;
    for (const m of mods) {
      const def = MODULE_MAP[m.defId];
      if (def.extractionW > 0 && m.status === "online") extraction += def.extractionW * rt[m.id].powerFactor;
    }
    f.extractionW = extraction;
    if (advance) {
      const excess = Math.max(0, totalHeat - extraction);
      f.roomTempC = clamp(f.roomTempC + (excess * gain * BALANCE.roomHeatCoef - BALANCE.roomRecovery * (f.roomTempC - BALANCE.ambientC)) * DT, BALANCE.ambientC, BALANCE.roomMaxC);
      const heatIn = new Float64Array(W * H);
      const fan = new Float64Array(W * H);
      for (const m of mods) {
        const def = MODULE_MAP[m.defId], r = rt[m.id];
        const tiles = moduleTiles(m);
        const per = r.heatW / tiles.length;
        for (const t of tiles) heatIn[t.y * W + t.x] += per;
        if (def.fanStrength > 0 && m.status === "online") this.addFanField(fan, m, def.fanStrength * r.powerFactor, W, H);
      }
      const T = f.temps, next = new Array<number>(W * H);
      const lo = BALANCE.ambientC - 10, hi = 250;
      const room = f.roomTempC;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const k = y * W + x, t = T[k];
          let nb = 0;
          if (x + 1 < W) nb += T[k + 1] - t;
          if (y + 1 < H) nb += T[k + W] - t;
          if (x > 0) nb += T[k - 1] - t;
          if (y > 0) nb += T[k - W] - t;
          let v = t + heatIn[k] * gain * BALANCE.heatCoef * DT - (BALANCE.ambientRecovery + fan[k]) * (t - room) * DT + BALANCE.diffusion * nb * DT;
          if (!Number.isFinite(v)) v = room;
          next[k] = clamp(v, lo, hi);
        }
      f.temps = next;
    }

    // ---- throttling, stability, shutdown ----
    const burnIn = this.hasFeature("burn-in"), ecc = this.hasFeature("error-checking");
    for (const m of mods) {
      const def = MODULE_MAP[m.defId], r = rt[m.id];
      let tmax = -Infinity;
      for (const t of moduleTiles(m)) tmax = Math.max(tmax, f.temps[t.y * W + t.x]);
      r.tempC = tmax;
      r.thermalFactor = thermalFactor(tmax, def.thermal);
      if (advance) {
        if (m.status !== "shutdown" && m.status !== "cooldown" && tmax >= def.thermal.shutdown && def.category !== "power") {
          m.status = "shutdown"; m.cooldown = 0; m.startup = def.startupTicks;
          s.stats.shutdowns++;
          this.spend(BALANCE.shutdownFee * this.era.money);
          this.emit("MODULE_SHUTDOWN", { module: m.defId, id: m.id, temp: Math.round(tmax), fee: BALANCE.shutdownFee * this.era.money }, "bad");
        } else if (m.status === "shutdown") {
          m.status = "cooldown";
        } else if (m.status === "cooldown") {
          m.cooldown++;
          if (tmax < def.thermal.warning) { m.status = "offline"; m.startup = def.startupTicks; }
        }
        // thermal warning edges per module
        const warn = warnLevel(def.thermal, tmax);
        const prev = this.warnState[m.id] ?? 0;
        if (warn > prev && def.category !== "power" && def.category !== "cooling") this.emit(warn === 2 ? "THERMAL_CRITICAL" : "THERMAL_WARNING_ENTERED", { module: m.defId, id: m.id, temp: Math.round(tmax) }, warn === 2 ? "bad" : "warn");
        if (warn === 0 && prev > 0 && def.category !== "power" && def.category !== "cooling") this.emit("THERMAL_WARNING_CLEARED", { module: m.defId, id: m.id });
        this.warnState[m.id] = warn;
      }
      const { freq, volt } = def.overclockable ? ocRatios(m.oc) : { freq: 1, volt: 1 };
      const stableFreq = def.stableFreq + (burnIn ? 0.06 : 0);
      const F = clamp((stableFreq * (m.bin?.stability ?? 1) * volt) / freq, 0, 1);
      let retry = clamp(1 - F, 0, 1);
      const tf = tmax <= def.thermal.warning ? 1 : tmax >= def.thermal.shutdown ? 0 : (def.thermal.shutdown - tmax) / (def.thermal.shutdown - def.thermal.warning);
      let invalid = (1 - retry) * (1 - tf) * (1 - tf) * 0.8;
      if (ecc) { retry *= 0.5; invalid *= 0.6; }
      if (m.status === "shutdown" || m.status === "cooldown") { r.thermalFactor = 0; retry = 0; invalid = 1; }
      r.retryRate = retry; r.invalidRate = invalid;
      r.stabilityFactor = clamp(1 - retry - invalid, 0, 1);
      const online = m.status === "online" && r.deliveredW >= (def.idleW / (m.bin?.efficiency ?? 1)) - 1e-9;
      r.theoreticalFlops = def.computeFlops > 0 && online ? def.computeFlops * (m.bin?.compute ?? 1) * freq : 0;
      if (advance && r.busy && def.computeFlops > 0 && m.oc.profile === "boost" && online) s.stats.boostTicks++;
    }

    // ---- clusters ----
    const clusters: ClusterInfo[] = [];
    const labels: Record<string, string> = {};
    topo.clusters.forEach((c, i) => {
      const label = String.fromCharCode(65 + (i % 26));
      labels[c.id] = label;
      const info: ClusterInfo = { id: c.id, label, moduleIds: c.moduleIds, computeIds: c.computeIds, ...emptyClusterInfo() };
      const online = (id: string) => live.modules[id].status === "online" && rt[id].networkId >= 0;
      const issues: ClusterInfo["issues"] = [];
      if (!c.controlIds.some(online)) issues.push("no-control");
      if (!c.memoryIds.some(online)) issues.push("no-memory");
      if (!c.computeIds.some(online)) issues.push("no-compute");
      if (c.moduleIds.some((id) => rt[id].networkId < 0)) issues.unshift("unpowered"); // the cause first: without power the control unit is there, just dark
      info.issues = issues;
      info.valid = !issues.includes("no-control") && !issues.includes("no-memory") && !issues.includes("no-compute");
      info.hasIo = c.ioIds.some(online);
      info.lines = (topo.lines[c.id] ?? []).filter((l) => online(l.channel) && l.readers.some(online)).length;
      let theo = 0, afterP = 0, afterT = 0, afterS = 0, retryW = 0, invW = 0, prec = Infinity, tmax = BALANCE.ambientC;
      for (const id of c.moduleIds) {
        const r = rt[id], def = MODULE_MAP[live.modules[id].defId];
        tmax = Math.max(tmax, r.tempC);
        if (online(id)) {
          info.memoryBytes += def.memoryBytes;
          info.bandwidthBps += def.bandwidthBps;
          info.bufferChars += def.bufferChars;
          if (!info.parts.includes(def.id)) info.parts.push(def.id);
          if (def.socket) {
            const plug = topo.sockets[id], p = plug && online(plug) ? MODULE_MAP[live.modules[plug].defId] : null;
            info.cores.push({ flops: r.theoreticalFlops, freq: ocRatios(live.modules[id].oc).freq, wait: def.wait, cache: p?.cacheBytes ?? 0, fpu: !!p?.fpu });
          }
          info.suit.serial = Math.max(info.suit.serial, def.suit.serial);
          info.suit.parallel = Math.max(info.suit.parallel, def.suit.parallel);
          info.suit.memory = Math.max(info.suit.memory, def.suit.memory);
          info.suit.bandwidth = Math.max(info.suit.bandwidth, def.suit.bandwidth);
          info.suit.latency = Math.max(info.suit.latency, def.suit.latency);
        }
        if (def.computeFlops > 0 && r.theoreticalFlops > 0) {
          prec = Math.min(prec, def.precisionDigits);
          const pf = r.busy ? r.powerFactor : 1;
          theo += r.theoreticalFlops;
          const p = r.theoreticalFlops * pf;
          const t = p * r.thermalFactor;
          afterP += p; afterT += t; afterS += t * r.stabilityFactor;
          retryW += t * r.retryRate; invW += t * r.invalidRate;
        }
      }
      // stored-program improves serial dispatch
      if (this.hasFeature("stored-program")) info.suit.serial = Math.min(1.25, info.suit.serial + 0.1);
      info.precision = prec === Infinity ? 0 : prec;
      info.theoretical = theo;
      info.powerFactor = theo > 0 ? afterP / theo : 0;
      info.thermalFactor = afterP > 0 ? afterT / afterP : 1;
      info.retryRate = afterT > 0 ? retryW / afterT : 0;
      info.invalidRate = afterT > 0 ? invW / afterT : 0;
      info.stabilityFactor = clamp(1 - info.retryRate - info.invalidRate, 0, 1);
      info.available = info.valid ? afterS : 0;
      info.latencyUs = this.latencyOf(c.latencySteps, info);
      info.maxTempC = tmax;
      clusters.push(info);
    });
    f.clusters = clusters;
    f.clusterLabels = labels;
    f.theoreticalTotal = clusters.reduce((a, c) => a + c.theoretical, 0);
  }

  /** Every cooling unit adds to the tiles it reaches. Streams never cancel out, whichever way they point. */
  private addFanField(field: Float64Array, m: ModuleInstance, strength: number, W: number, H: number) {
    for (const t of coolingTiles(m, W, H)) field[t.y * W + t.x] += strength * t.k;
    if (!MODULE_MAP[m.defId].extractionW) field[m.y * W + m.x] += strength * 0.3;
  }

  clusterById(id: string | null): ClusterInfo | undefined {
    return id ? this.state.facility.clusters.find((c) => c.id === id) : undefined;
  }

  /** Why a cluster stands still right now, or null while it runs. Warming up and restarting pass by themselves. */
  clusterHalt(id: string): "warming" | "down" | ClusterInfo["issues"][number] | null {
    const c = this.clusterById(id);
    if (!c || c.valid) return null;
    const st = new Set(c.moduleIds.map((m) => this.state.facility.live.modules[m]?.status));
    return st.has("starting") ? "warming" : st.has("shutdown") || st.has("cooldown") ? "down" : c.issues[0] ?? null;
  }

  researchShare(): number { return this.state.research.active ? this.state.research.active.share : 0; }

  // ----- tasks -----

  private advanceTasks() {
    const s = this.state;
    const bench = s.benchmarks.active;
    const latStep = this.latencyPerStep();
    let total = 0, demand = 0, served = 0;
    this.normalizeShares();
    for (const t of s.tasks.instances) {
      if (t.status !== "active" && t.status !== "hold") continue;
      const def = TASK_MAP[t.defId];
      const guarded = isGuarded(this, t);
      if (guarded && t.deadlineTick !== null && s.tick >= t.deadlineTick) t.deadlineTick = s.tick + 1;
      if (t.deadlineTick !== null && s.tick >= t.deadlineTick) {
        t.status = "failed"; t.delivered = 0;
        s.campaign.reputation = Math.max(0, s.campaign.reputation - 1);
        this.emit("TASK_FAILED", { task: t.defId }, "bad");
        continue;
      }
      // reassign orphan allocation when exactly one valid cluster exists
      if (t.clusterId && !this.clusterById(t.clusterId)) {
        const valid = s.facility.clusters.filter((c) => c.valid);
        t.clusterId = valid.length ? valid[0].id : null;
      }
      const phase = def.phases[t.phase];
      if (t.status === "hold") { t.delivered = 0; t.blocked = "hold"; t.breakdown = null; continue; }
      const c = this.clusterById(t.clusterId);
      const res = computeTaskBreakdown(c, phase, t.share, this.researchShare(), latStep, feedPace(this, t.clusterId, phase.data), warmth(this, t.clusterId), syncPace(this, c, phase.sync), quantumPace(this, c, phase.circuit));
      t.breakdown = res.breakdown;
      t.blocked = res.blocked;
      if (bench && c && bench.clusterId === c.id) t.blocked = "benchmark";
      if (!t.blocked && c && c.stabilityFactor < phase.stabilityMin) t.blocked = "stability-below-minimum";
      const useful = t.blocked ? 0 : res.breakdown.useful;
      t.delivered = useful;
      total += useful;
      if (def.wave && t.blocked === "benchmark") { t.windowStart++; continue; } // visitors are sent to a mirror meanwhile
      if (def.category === "service") {
        const visitors = def.wave ? demandOf(this, def) : 0, answered = Math.min(useful, visitors);
        if (visitors) { demand += visitors; served += answered; total += answered - useful; t.delivered = answered; } // idle racks answer nobody
        if (useful >= def.slaFlops) t.windowOk = true; // track ok ticks via phaseOps
        t.phaseOps += visitors ? answered / visitors : useful >= def.slaFlops ? 1 : 0;
        const winTicks = def.windowSec * TPS;
        if (s.tick - t.windowStart >= winTicks) {
          const ratio = clamp(t.phaseOps / winTicks, 0, 1);
          const pay = Math.round(def.windowPay * ratio);
          if (pay > 0) this.earn(pay);
          const good = ratio >= (def.wave ? TRAFFIC.good : 0.95), rdGain = good ? def.windowRd : 0;
          s.research.rd += rdGain;
          if (def.wave && ratio < TRAFFIC.poor) s.campaign.reputation = Math.max(0, s.campaign.reputation - def.rep);
          if (good) { t.windowsPaid++; s.campaign.reputation += def.rep; } else t.windowsMissed++;
          t.earned += pay;
          this.emit("SERVICE_WINDOW", { task: t.defId, pay, pct: def.wave ? Math.floor(ratio * 1000) / 10 : Math.round(ratio * 100) }, good ? "good" : "warn");
          t.windowStart = s.tick; t.phaseOps = 0; t.windowOk = false;
        }
        continue;
      }
      t.phaseOps += useful * DT;
      t.totalOps += useful * DT;
      // ETA & risk
      const remaining = def.phases.slice(t.phase).reduce((a, p) => a + p.ops, 0) - t.phaseOps;
      // a machine that reads runs in bursts; its deadline is judged by what the channels bring on average
      const need = c && phase.data > 0 && !t.blocked ? s.feed.clusters[c.id]?.need ?? 0 : 0;
      const pace = need > 0 ? computeTaskBreakdown(c, phase, t.share, this.researchShare(), latStep, Math.min(1, averageInflow(this, c!.id, phase.random ? 1 : 0) / need)).breakdown.useful : useful;
      t.etaTicks = pace > 0 ? Math.ceil(remaining / pace / DT) : null;
      if (t.deadlineTick !== null) {
        let risk = t.etaTicks === null ? t.phaseOps > 0 || s.tick - t.acceptedTick > 100 : t.etaTicks > t.deadlineTick - s.tick;
        // the first contract cannot be lost: once the player runs it at full clock, the client waits for the rest
        if (risk && guarded && boosted(this, t)) {
          if (!t.extended) { t.extended = true; this.emit("TASK_EXTENDED", { task: t.defId }, "info"); }
          t.deadlineTick = Math.max(t.deadlineTick + 1, s.tick + (t.etaTicks ?? 0));
          risk = t.etaTicks === null;
        }
        if (risk && !t.atRisk) this.emit("TASK_DEADLINE_AT_RISK", { task: t.defId }, "warn");
        t.atRisk = risk;
      }
      if (t.phaseOps >= phase.ops) {
        t.phaseOps = 0;
        if (t.phase + 1 < def.phases.length) {
          t.phase++;
          this.emit("TASK_PHASE_COMPLETED", { task: t.defId, phase: t.phase }, "info");
        } else {
          t.status = "completed"; t.delivered = 0; t.atRisk = false;
          const reward = this.taskReward(def.id);
          s.tasks.completions[def.id] = (s.tasks.completions[def.id] ?? 0) + 1;
          this.earn(reward.payout);
          t.earned += reward.payout;
          s.research.rd += reward.rd;
          s.campaign.reputation = Math.max(0, s.campaign.reputation + def.rep);
          for (const e of def.evidence) if (!s.research.evidence.includes(e)) s.research.evidence.push(e);
          s.research.evidence.sort();
          s.tasks.completedCount++;
          if (!s.tasks.completedDefs.includes(def.id)) s.tasks.completedDefs.push(def.id);
          this.emit("TASK_COMPLETED", { task: t.defId, payout: reward.payout, rd: reward.rd }, "good");
          this.emit("AUTOSAVE_REQUESTED");
        }
      }
    }
    if (this.era.signature === "traffic") bookTraffic(this, demand, served);
    if (this.era.signature === "sync") bookSync(this);
    if (this.era.signature === "coherence") bookQuantum(this);
    s.facility.usefulTotal = total + s.research.delivered;
    s.stats.peakUseful = Math.max(s.stats.peakUseful, s.facility.usefulTotal);
    // keep history bounded
    const term = s.tasks.instances.filter((t) => t.status !== "active" && t.status !== "hold");
    if (term.length > 12) {
      const drop = new Set(term.slice(0, term.length - 12).map((t) => t.id));
      s.tasks.instances = s.tasks.instances.filter((t) => !drop.has(t.id));
    }
    if (s.tick % TPS === 0) this.reconcileOffers();
  }

  reconcileOffers() {
    const s = this.state;
    if (s.prologue.phase !== "done") { s.tasks.offers = []; return; }
    const live = new Set(s.tasks.instances.filter((t) => t.status === "active" || t.status === "hold").map((t) => t.defId));
    s.tasks.offers = this.era.tasks.filter((d) => {
      if (live.has(d.id)) return false;
      if (s.tasks.completedDefs.includes(d.id) && !d.repeatable && d.category !== "service") return false;
      return true;
    }).map((d) => d.id);
  }

  /** Repeat deliveries of the same contract pay less each time. */
  taskReward(defId: string): { payout: number; rd: number; factor: number } {
    const d = TASK_MAP[defId];
    const factor = Math.max(0.4, Math.pow(this.hasFeature("compatible-family") ? 0.9 : 0.75, this.state.tasks.completions[defId] ?? 0));
    return { payout: Math.round((d.payout * factor) / 10) * 10, rd: Math.round(d.rd * factor), factor };
  }

  taskLockReason(defId: string): string | null {
    const s = this.state, d = TASK_MAP[defId];
    if (d.year > s.campaign.year) return "year";
    if (s.campaign.reputation + 1e-9 < d.repRequired) return "reputation";
    if (d.prereqTasks.some((p) => !s.tasks.completedDefs.includes(p))) return "prereq-task";
    if (d.prereqResearch.some((p) => s.research.status[p] !== "completed")) return "prereq-research";
    return null;
  }

  /** What the company earns per minute as things run now: service pay minus running costs. One-off payments and purchases are left out. */
  steadyPerMin(): number {
    let pay = 0;
    for (const t of this.activeTasks()) { const d = TASK_MAP[t.defId]; if (d.category === "service" && t.status === "active" && (t.breakdown?.useful ?? 0) >= d.slaFlops) pay += (d.windowPay * 60) / d.windowSec; }
    return pay - this.state.economy.opCostPerMin;
  }

  activeTasks(): TaskInstance[] { return this.state.tasks.instances.filter((t) => t.status === "active" || t.status === "hold"); }

  /** Share a new project would receive on a cluster (services keep their SLA slice). */
  freeShare(clusterId: string): number {
    const ts = this.activeTasks().filter((t) => t.clusterId === clusterId && t.status === "active");
    const svc = ts.filter((t) => TASK_MAP[t.defId].category === "service").reduce((a, t) => a + t.share, 0);
    const projects = ts.filter((t) => TASK_MAP[t.defId].category !== "service").length;
    return clamp((1 - svc) / (projects + 1), 0.05, 1);
  }

  /** Effective shares: services take the slice that holds their SLA, projects split the rest by weight. */
  normalizeShares() {
    const s = this.state;
    const byCluster = new Map<string, TaskInstance[]>();
    for (const t of s.tasks.instances) {
      if (t.status !== "active" || !t.clusterId) continue;
      if (!byCluster.has(t.clusterId)) byCluster.set(t.clusterId, []);
      byCluster.get(t.clusterId)!.push(t);
    }
    const rs = this.researchShare();
    for (const [cid, ts] of byCluster) {
      const c = this.clusterById(cid);
      const services = ts.filter((t) => TASK_MAP[t.defId].category === "service");
      const projects = ts.filter((t) => TASK_MAP[t.defId].category !== "service");
      let svcTotal = 0;
      const lat = this.latencyPerStep();
      for (const t of services) {
        const def = TASK_MAP[t.defId];
        const unit = c ? computeTaskBreakdown(c, def.phases[0], 1, rs, lat, 1, warmth(this, cid), syncPace(this, c, def.phases[0].sync), quantumPace(this, c, def.phases[0].circuit)).breakdown.useful : 0;
        const need = unit > 0 ? (def.wave ? demandOf(this, def) * 1.03 : def.slaFlops * 1.12) / unit : 1 / ts.length;
        t.share = clamp(need, 0.05, 1);
        svcTotal += t.share;
      }
      const cap = projects.length ? 1 - 0.1 * projects.length : 1;
      if (svcTotal > cap) { const k = cap / svcTotal; for (const t of services) t.share *= k; svcTotal = cap; }
      const wsum = projects.reduce((a, t) => a + t.weight, 0) || 1;
      for (const t of projects) t.share = clamp(((1 - svcTotal) * t.weight) / wsum, 0.05, 1);
    }
  }

  /**
   * The cluster a contract is offered to first. Services go to the smallest one that keeps the promise, so big
   * machines stay free; everything else goes wherever it gets the most done.
   */
  bestCluster(defId: string): ClusterInfo | undefined {
    const d = TASK_MAP[defId];
    const list = this.state.facility.clusters.filter((c) => c.valid).map((c) => ({ c, ...this.forecast(defId, c) }));
    if (d.category === "service") {
      const enough = list.filter((x) => x.useful >= d.slaFlops * 1.12).sort((a, b) => a.useful - b.useful);
      if (enough.length) return enough[0].c;
    }
    return list.sort((a, b) => (a.etaSec ?? Infinity) - (b.etaSec ?? Infinity) || b.useful - a.useful)[0]?.c;
  }

  /** What a cluster would make of a contract: output in its first phase, and the time all phases take together. */
  private forecast(defId: string, c: ClusterInfo | undefined) {
    const d = TASK_MAP[defId], share = c ? this.freeShare(c.id) : 1, rs = this.researchShare(), lat = this.latencyPerStep();
    const runs = d.phases.map((p) => {
      const others = c && c.cores.length ? this.activeTasks().filter((t) => t.clusterId === c.id && t.status === "active" && t.defId !== defId).length : 0;
      const r = computeTaskBreakdown(c, p, share, rs, lat, 1, usualWarmth(this, others + 1), syncPace(this, c, p.sync), quantumPace(this, c, p.circuit, true)); // a circuit can still be cut after accepting
      const need = r.breakdown.useful * p.data;
      return need > 0 ? computeTaskBreakdown(c, p, share, rs, lat, Math.min(1, averageInflow(this, c!.id, p.random ? 1 : 0) / need)) : r;
    });
    const out = runs.map((r) => (r.blocked ? 0 : r.breakdown.useful));
    const etaSec = d.category !== "service" && out.every((v) => v > 0) ? d.phases.reduce((a, p, i) => a + p.ops / out[i], 0) : null;
    return { useful: out[0], etaSec, blocked: runs[0].blocked, breakdown: runs[0].breakdown };
  }

  acceptTask(defId: string, clusterId?: string): Result {
    const s = this.state, d = TASK_MAP[defId];
    if (!d) return fail("unknown-task");
    if (!s.tasks.offers.includes(defId)) return fail("not-offered");
    const lock = this.taskLockReason(defId);
    if (lock) return fail(lock);
    if (this.activeTasks().length >= s.tasks.slots) return fail("no-slot");
    if (clusterId && !this.clusterById(clusterId)) return fail("unknown-cluster");
    const cluster = clusterId ?? (this.bestCluster(defId) ?? s.facility.clusters[0])?.id ?? null;
    const id = "task-instance-" + pad(s.tasks.nextSeq++);
    s.tasks.instances.push({
      id, defId, status: "active", phase: 0, phaseOps: 0, totalOps: 0, acceptedTick: s.tick,
      deadlineTick: d.deadlineSec ? s.tick + d.deadlineSec * TPS : null, clusterId: cluster, share: 0, weight: 1,
      delivered: 0, breakdown: null, blocked: null, windowStart: s.tick, windowOk: false, windowsPaid: 0, windowsMissed: 0, earned: 0, atRisk: false, etaTicks: null,
    });
    this.normalizeShares();
    this.reconcileOffers();
    this.emit("TASK_ACCEPTED", { task: defId }, "info");
    return { ok: true, id };
  }

  /** Assign a task to a cluster; weight is the project priority (services are automatic). */
  allocateTask(taskId: string, clusterId: string | null, weight?: number): Result {
    const t = this.state.tasks.instances.find((x) => x.id === taskId);
    if (!t || (t.status !== "active" && t.status !== "hold")) return fail("unknown-task");
    if (clusterId && !this.clusterById(clusterId)) return fail("unknown-cluster");
    if (weight !== undefined) {
      if (!(weight > 0 && weight <= 1)) return fail("bad-share");
      t.weight = weight;
    }
    t.clusterId = clusterId;
    this.normalizeShares();
    return OK;
  }

  setTaskHold(taskId: string, hold: boolean): Result {
    const t = this.state.tasks.instances.find((x) => x.id === taskId);
    if (!t) return fail("unknown-task");
    if (hold && t.status === "active") t.status = "hold";
    else if (!hold && t.status === "hold") {
      if (this.state.benchmarks.active && this.state.benchmarks.active.clusterId === t.clusterId) return fail("benchmark-active");
      t.status = "active";
    } else return fail("no-change");
    return OK;
  }

  abandonTask(taskId: string): Result {
    const s = this.state, t = s.tasks.instances.find((x) => x.id === taskId);
    if (!t || (t.status !== "active" && t.status !== "hold")) return fail("unknown-task");
    if (isGuarded(this, t)) return fail("tutorial-task");
    const d = TASK_MAP[t.defId];
    t.status = "abandoned"; t.delivered = 0;
    if (d.abandonPenalty > 0) this.spend(d.abandonPenalty);
    this.reconcileOffers();
    this.emit("TASK_ABANDONED", { task: t.defId, penalty: d.abandonPenalty }, "warn");
    return OK;
  }

  /** Predictive fit for an offer, on the given cluster or on the best one. */
  predictTask(defId: string, clusterId?: string | null) {
    const d = TASK_MAP[defId];
    const c = clusterId ? this.clusterById(clusterId) : this.bestCluster(defId);
    const r = this.forecast(defId, c), { useful, etaSec } = r;
    const warnings: string[] = [];
    if (r.blocked) warnings.push(r.blocked);
    if (d.phases.some((p) => c && c.precision < p.precision && c.precision > 0)) warnings.push("precision-emulation");
    if (d.phases.some((p) => c && c.memoryBytes < p.memMin)) warnings.push("memory-phase");
    if (d.phases.some((p) => p.tags.includes("io")) && c && !c.hasIo) warnings.push("no-io");
    for (const id of new Set(d.phases.flatMap((p) => p.needs))) if (c && !c.parts.includes(id)) warnings.push("needs-" + id); // also what only a later part asks for
    if (c && d.phases.some((p) => p.sync > 0) && !canTrain(c)) warnings.push("no-accelerator");
    if (d.category === "service" && useful < d.slaFlops) warnings.push("sla-risk");
    let margin: number | null = null;
    if (etaSec !== null && d.deadlineSec) {
      margin = d.deadlineSec - etaSec;
      if (margin < 0) warnings.push("deadline-risk");
    }
    const boostGain = margin !== null && margin < 0 ? Math.ceil((etaSec! / d.deadlineSec! - 1) * 100) : 0;
    return { cluster: c, useful, etaSec, margin, warnings: [...new Set(warnings)], boostGain, breakdown: r.breakdown };
  }

  // ----- overclock -----

  setClusterProfile(clusterId: string, profile: OcProfile, freq?: number, volt?: number): Result {
    const s = this.state;
    if (s.benchmarks.active && s.benchmarks.active.clusterId === clusterId) return fail("benchmark-active");
    if (!this.clusterById(clusterId)) return fail("unknown-cluster");
    const [f0, f1] = BALANCE.oc.manualFreq, [v0, v1] = BALANCE.oc.manualVolt;
    const fq = freq ?? 1, vt = volt ?? 1;
    if (profile === "manual") {
      if (!(fq >= f0 - 1e-9 && fq <= f1 + 1e-9 && vt >= v0 - 1e-9 && vt <= v1 + 1e-9)) return fail("manual-out-of-range");
      s.stats.manualUsed = true;
    }
    if (!this.applyProfile(clusterId, profile, fq, vt)) return fail("nothing-overclockable");
    if (profile !== "boost") s.governor[clusterId] = false;
    if (profile === "boost") this.emit("BOOST_ENGAGED", { cluster: this.clusterById(clusterId)!.label });
    this.recompute();
    return OK;
  }

  /** Writes a profile to every overclockable module of a cluster. Also used by the governor and the breaker. */
  applyProfile(clusterId: string, profile: OcProfile, freq = 1, volt = 1): boolean {
    const s = this.state, c = this.clusterById(clusterId);
    if (!c) return false;
    const oc: OcSettings = profile === "manual" ? { profile, freq: Math.round(freq * 100) / 100, volt: Math.round(volt * 100) / 100 } : { profile, ...BALANCE.oc[profile] };
    let n = 0;
    for (const id of c.moduleIds) {
      const m = s.facility.live.modules[id];
      if (MODULE_MAP[m.defId].overclockable) { m.oc = { ...oc }; n++; }
      if (s.design?.draft.modules[id]) s.design.draft.modules[id].oc = { ...oc };
    }
    return n > 0;
  }

  setGovernor(clusterId: string, on: boolean): Result {
    if (!this.hasFeature("burn-in")) return fail("locked");
    if (!this.clusterById(clusterId)) return fail("unknown-cluster");
    this.state.governor[clusterId] = on;
    if (on && (this.state.strain[clusterId] ?? 0) < 60) this.applyProfile(clusterId, "boost");
    return OK;
  }

  clusterProfile(clusterId: string): OcSettings | null {
    const c = this.clusterById(clusterId);
    if (!c) return null;
    for (const id of c.moduleIds) {
      const m = this.state.facility.live.modules[id];
      if (MODULE_MAP[m.defId].overclockable) return m.oc;
    }
    return null;
  }

  // ----- research -----

  researchStatus(id: string): ResearchStatus {
    const s = this.state, d = RESEARCH_MAP[id];
    const st = s.research.status[id];
    if (st === "completed" || st === "active") return st;
    const ok = d.prereqs.every((p) => s.research.status[p] === "completed");
    return ok ? "available" : "locked";
  }

  researchBlockers(id: string): string[] {
    const s = this.state, d = RESEARCH_MAP[id];
    const out: string[] = [];
    for (const p of d.prereqs) if (s.research.status[p] !== "completed") out.push("prereq:" + p);
    for (const e of d.evidence) if (!s.research.evidence.includes(e)) out.push("evidence:" + e);
    for (const b of d.benchmarks) if (!s.benchmarks.best[b]?.passed) out.push("benchmark:" + b);
    if (s.research.rd < d.rd) out.push("rd");
    if (s.economy.cash - d.cash < this.creditLimit) out.push("cash");
    return out;
  }

  startResearch(id: string, share = 0.35): Result {
    const s = this.state, d = RESEARCH_MAP[id];
    if (!d) return fail("unknown-research");
    if (s.research.active) return fail("research-busy");
    const st = this.researchStatus(id);
    if (st !== "available") return fail(st === "completed" ? "already-completed" : "locked");
    const blockers = this.researchBlockers(id);
    if (blockers.length) return fail(blockers[0]);
    s.research.rd -= d.rd;
    this.spend(d.cash);
    s.research.status[id] = "active";
    s.research.active = { id, progress: 0, share: clamp(Math.max(share, d.minShare), d.minShare, 1), startedTick: s.tick };
    this.emit("RESEARCH_STARTED", { research: id }, "research");
    return OK;
  }

  setResearchShare(share: number): Result {
    const a = this.state.research.active;
    if (!a) return fail("no-research");
    a.share = clamp(share, RESEARCH_MAP[a.id].minShare, 1);
    return OK;
  }

  cancelResearch(): Result {
    const s = this.state, a = s.research.active;
    if (!a) return fail("no-research");
    const d = RESEARCH_MAP[a.id];
    s.research.rd += Math.floor(d.rd * 0.75);
    s.research.status[a.id] = "available";
    s.research.active = null;
    this.emit("RESEARCH_CANCELLED", { research: a.id }, "warn");
    return OK;
  }

  private advanceResearch() {
    const s = this.state, a = s.research.active;
    s.research.delivered = 0;
    for (const r of this.era.research) {
      const cur = s.research.status[r.id];
      if (cur !== "completed" && cur !== "active") s.research.status[r.id] = this.researchStatus(r.id);
    }
    if (!a) return;
    const d = RESEARCH_MAP[a.id];
    const bench = s.benchmarks.active;
    let avail = 0;
    for (const c of s.facility.clusters) if (c.valid && !(bench && bench.clusterId === c.id)) avail += c.available;
    const delivered = avail * a.share;
    s.research.delivered = delivered;
    a.progress += delivered * DT;
    if (a.progress >= d.ops) {
      s.research.status[a.id] = "completed";
      s.research.active = null;
      this.emit("RESEARCH_COMPLETED", { research: d.id }, "research");
      if (d.feature === "third-contract") s.tasks.slots = BALANCE.taskSlots + 1;
      for (const m of d.unlocksModules) this.emit("MODULE_UNLOCKED", { module: m }, "research");
      this.emit("AUTOSAVE_REQUESTED");
      if (d.id === this.era.capstone) this.endEra();
    }
  }

  private endEra() {
    const s = this.state;
    if (s.campaign.revealed) return;
    s.campaign.revealed = true;
    s.campaign.endTick = s.tick;
    s.museum.push(this.makeMuseumSnapshot());
    this.unlock({ strain: "transistor", feed: "microprocessor", cache: "web", traffic: "attention", sync: "quantum", coherence: "fault-tolerant" }[this.era.signature]);
    this.emit("ERA_ENDED", { era: this.era.id }, "research");
    this.emit("MUSEUM_SNAPSHOT_CREATED", {}, "info");
  }

  /**
   * Leaves the finished hall to the museum and opens the next one. The company, its awards and its drawing tools
   * go along; money, contracts, parts and research stay behind. A machine that passed its benchmarks with room to
   * spare earns a free part each.
   */
  startNextEra(): Result {
    const old = this.state, prev = this.era, era = nextEra(prev.id);
    if (!era) return fail("no-next-era");
    if (!old.campaign.revealed) return fail("locked");
    const s = newGameState(old.seed, old.companyName, era);
    s.rngState = old.rngState; s.tick = old.tick; s.campaign.eraTick = old.tick;
    s.campaign.tools = this.hasFeature("blueprints") ? ["blueprints"] : [];
    s.prologue = old.prologue; s.museum = old.museum; s.achievements = old.achievements; s.nextLogId = old.nextLogId;
    s.tutorial.mode = old.tutorial.mode;
    this.state = s;
    this.topoCache = this.draftTopoCache = this.clipboard = null;
    this.warnState = {};
    this.prevYear = s.campaign.year;
    prev.benchmarks.forEach((b, i) => {
      const best = old.benchmarks.best[b.id], part = era.legacy[i];
      if (!part || !best?.passed || best.avgFlops < b.minAvgFlops * 1.2) return;
      s.inventory.items.push({ uid: "inv-" + pad(s.inventory.nextUid++), defId: part, bin: this.rollBin() });
      s.campaign.legacy.push(part);
    });
    this.recompute();
    this.reconcileOffers();
    this.emit("ERA_STARTED", { era: era.id }, "research");
    return OK;
  }

  makeMuseumSnapshot() {
    const s = this.state, f = s.facility;
    const temps = Object.values(f.runtime).map((r) => r.tempC);
    return {
      name: s.companyName + " — Mk " + ["I", "II", "III", "IV", "V", "VI"][ERAS.indexOf(this.era)], year: s.campaign.year, tick: s.tick, layout: cloneLayout(f.live),
      theoretical: Math.max(f.theoreticalTotal, s.stats.peakUseful), useful: s.stats.peakUseful,
      avgPowerW: s.stats.samples ? s.stats.sumPowerW / s.stats.samples : 0, peakPowerW: s.stats.peakPowerW,
      avgTempC: s.stats.samples ? s.stats.sumTempC / s.stats.samples : BALANCE.ambientC, maxTempC: Math.max(s.stats.peakTempC, ...temps),
      benchmarks: Object.values(s.benchmarks.best), totalSpent: s.economy.totalSpent, totalEarned: s.economy.totalEarned,
      research: this.era.research.filter((r) => s.research.status[r.id] === "completed").map((r) => r.id), tasksCompleted: s.tasks.completedCount,
      sessionSec: Math.round((s.tick - s.campaign.eraTick) / TPS), era: s.campaign.era,
    };
  }

  // ----- benchmarks -----

  benchmarkLock(id: string): string | null {
    const d = BENCHMARK_MAP[id];
    if (d.feature && !this.hasFeature(d.feature)) return "feature";
    return null;
  }

  startBenchmark(id: string, clusterId: string): Result {
    const s = this.state, d = BENCHMARK_MAP[id];
    if (!d) return fail("unknown-benchmark");
    if (s.benchmarks.active) return fail("benchmark-busy");
    const lock = this.benchmarkLock(id);
    if (lock) return fail(lock);
    const c = this.clusterById(clusterId);
    if (!c || !c.valid) return fail("cluster-invalid");
    const runId = "benchmark-run-" + pad(s.benchmarks.nextRun++);
    s.benchmarks.active = { runId, benchmarkId: id, clusterId, clusterLabel: c.label, startedTick: s.tick, ticks: 0, sumFlops: 0, peakFlops: 0, sumPower: 0, peakPower: 0, maxTemp: 0, sumRetry: 0, sumInvalid: 0, sumWait: 0, shutdown: false, samples: [] };
    this.emit("BENCHMARK_STARTED", { benchmark: id, cluster: c.label }, "info");
    this.emit("AUTOSAVE_REQUESTED");
    return OK;
  }

  /** What a cluster would deliver in the running benchmark if its data were always there. */
  benchPotential(c: ClusterInfo): number {
    const run = this.state.benchmarks.active;
    if (!run || !c.valid) return 0;
    const ic = clamp(1 - clamp(Math.max(0, c.latencyUs - this.latencyPerStep()) / 150, 0, 0.35), 0.2, 1);
    const d = BENCHMARK_MAP[run.benchmarkId], mem = clamp(c.memoryBytes / d.mem, 0.25, 1);
    const p = corePace(c.cores, d.phase, warmth(this, c.id)), qp = quantumPace(this, c, d.circuit);
    return d.data > 0 && !c.lines ? 0 : p.math * p.cache * syncPace(this, c, d.sync) * qp.valid * qp.keeps * qp.spare * c.theoretical * c.powerFactor * c.thermalFactor * c.stabilityFactor * ic * mem;
  }

  /** What kind of program a cluster is running, by the contract's id. */
  programMix(id: string, c: ClusterInfo) {
    const run = this.state.benchmarks.active;
    if (run?.clusterId === c.id) return BENCHMARK_MAP[run.benchmarkId].phase;
    const t = this.state.tasks.instances.find((x) => x.id === id);
    return t ? TASK_MAP[t.defId].phases[t.phase] : null;
  }

  cancelBenchmark(): Result {
    if (!this.state.benchmarks.active) return fail("no-benchmark");
    const b = this.state.benchmarks.active;
    this.state.benchmarks.active = null;
    this.emit("BENCHMARK_CANCELLED", { benchmark: b.benchmarkId }, "warn");
    return OK;
  }

  private advanceBenchmark() {
    const s = this.state, run = s.benchmarks.active;
    if (!run) return;
    const d = BENCHMARK_MAP[run.benchmarkId];
    const c = this.clusterById(run.clusterId);
    let flops = 0, retry = 0, invalid = 1;
    if (c) {
      const pace = feedPace(this, c.id, d.data);
      flops = this.benchPotential(c) * pace;
      run.sumWait += 1 - pace;
      retry = c.retryRate; invalid = c.valid ? c.invalidRate : 1;
      for (const id of c.moduleIds) if (s.facility.live.modules[id]?.status === "shutdown") run.shutdown = true;
    } else run.shutdown = true;
    let maxT = 0;
    for (const r of Object.values(s.facility.runtime)) maxT = Math.max(maxT, r.tempC);
    run.ticks++;
    if (d.plug && c && run.ticks === Math.round(d.durationSec * TPS * 0.5)) { const z = [...new Set(c.moduleIds.map((id) => this.topology().zones[id]).filter(Boolean))].sort((a, b) => withoutZone(this, c, a) - withoutZone(this, c, b))[0]; if (z) cutZone(this, z, 0.1, d.durationSec, true); }
    run.sumFlops += flops; run.peakFlops = Math.max(run.peakFlops, flops);
    run.sumPower += s.facility.deliveredW; run.peakPower = Math.max(run.peakPower, s.facility.deliveredW);
    run.maxTemp = Math.max(run.maxTemp, maxT);
    run.sumRetry += retry; run.sumInvalid += invalid;
    const every = d.durationSec > 30 ? 10 : 2;
    if (run.ticks % every === 0) run.samples.push({ t: run.ticks / TPS, flops, temp: maxT, power: s.facility.deliveredW });
    if (run.ticks >= d.durationSec * TPS) {
      if (d.plug) s.traffic.outage = null;
      const n = run.ticks;
      const avg = run.sumFlops / n, rr = run.sumRetry / n, valid = 1 - run.sumInvalid / n;
      const failures: string[] = [];
      if (avg + 1e-9 < d.minAvgFlops) failures.push("average-compute");
      if (valid + 1e-9 < d.minValid) failures.push("valid-sample-rate");
      if (rr > d.maxRetry + 1e-9) failures.push("retry-rate");
      if (run.maxTemp > d.maxTempC + 1e-9) failures.push("maximum-temperature");
      if (d.maxJoule && run.sumPower / n > d.maxJoule * avg) failures.push("energy-budget");
      if (run.shutdown && !d.allowShutdown) failures.push("shutdown");
      const prof = this.clusterProfile(run.clusterId);
      const result = {
        runId: run.runId, benchmarkId: run.benchmarkId, clusterLabel: run.clusterLabel, passed: failures.length === 0, startedTick: run.startedTick, durationTicks: n,
        avgFlops: avg, peakFlops: run.peakFlops, avgPowerW: run.sumPower / n, peakPowerW: run.peakPower, maxTempC: run.maxTemp, retryRate: rr, validRate: valid,
        shutdown: run.shutdown, failures, profile: prof ? (prof.profile === "manual" ? `manual ${prof.freq.toFixed(2)}f/${prof.volt.toFixed(2)}v` : prof.profile) : "-", samples: run.samples,
      };
      s.benchmarks.history.push(result);
      if (s.benchmarks.history.length > 20) s.benchmarks.history.shift();
      const best = s.benchmarks.best[run.benchmarkId];
      if (result.passed && (!best || !best.passed || result.avgFlops > best.avgFlops)) s.benchmarks.best[run.benchmarkId] = result;
      else if (!best) s.benchmarks.best[run.benchmarkId] = result;
      s.benchmarks.active = null;
      this.emit(result.passed ? "BENCHMARK_COMPLETED" : "BENCHMARK_FAILED", { benchmark: run.benchmarkId, flops: Math.round(avg), runId: run.runId }, result.passed ? "good" : "bad");
      this.emit("AUTOSAVE_REQUESTED");
      if (result.passed && this.era.signature === "strain") this.unlock(run.benchmarkId === "bench-peak" ? "peak" : "sustained");
      if (result.passed && run.benchmarkId === "bench-sustained" && result.maxTempC < 70) this.unlock("cool-head");
      if (result.passed && run.benchmarkId === "bench-commercial" && run.sumWait / n < 0.02) this.unlock("never-waits");
    }
  }

  // ----- economy -----

  spend(v: number) {
    const e = this.state.economy;
    e.cash = Math.round((e.cash - v) * 1e6) / 1e6;
    e.totalSpent += v;
  }

  earn(v: number) {
    const e = this.state.economy;
    e.cash = Math.round((e.cash + v) * 1e6) / 1e6;
    e.totalEarned += v;
    this.emit("CASH_EARNED", { amount: v });
  }

  private applyEconomy() {
    const s = this.state, f = s.facility, e = s.economy;
    const energy = (f.deliveredW / 1000) * (DT / 3600) * BALANCE.energyPricePerKWh;
    const burnIn = this.hasFeature("burn-in");
    let maint = 0;
    for (const m of Object.values(f.live.modules)) {
      const def = MODULE_MAP[m.defId], r = f.runtime[m.id];
      if (!r || m.status === "offline") continue;
      const full = def.loadW / (m.bin?.efficiency ?? 1);
      const wear = def.category === "power" ? 1 : full > 0 ? Math.max(0.3, r.deliveredW / full) : 0.3;
      maint += (def.maintPerMin / 60) * DT * wear * (burnIn ? 0.85 : 1);
    }
    e.cash = Math.round((e.cash - energy - maint) * 1e6) / 1e6;
    e.energyCostTotal += energy;
    e.maintTotal += maint;
    e.opCostPerMin = (energy + maint) * TPS * 60;
    if (e.cash < this.creditLimit && !e.recoveryUsed) {
      const loan = 6000 * this.era.money;
      e.recoveryUsed = true;
      e.cash += loan;
      this.emit("RECOVERY_LOAN", { amount: loan }, "warn");
    }
    if (s.tick % 100 === 0) this.rescue();
  }

  /** Nobody gets stuck: without a running machine and without the means for the era's first one, somebody lends the difference. */
  private rescue() {
    const s = this.state, f = s.facility, mods = Object.values(f.live.modules), parts = this.era.starter;
    if (s.prologue.phase !== "done" || s.design || f.clusters.some((c) => c.valid) || mods.some((m) => m.status === "starting")) return;
    const price = parts.reduce((a, [id]) => a + MODULE_MAP[id].cost, 0) + parts.length * BALANCE.laborPerModule * this.era.money;
    const worth = s.economy.cash - this.creditLimit + [...mods, ...s.inventory.items].reduce((a, m) => a + MODULE_MAP[m.defId].cost * BALANCE.salvageRatio, 0);
    if (worth >= price * 1.05) return; // cables cost a little too
    const round = 100 * this.era.money, loan = Math.ceil((price * 1.15 - worth) / round) * round;
    s.economy.cash += loan;
    s.campaign.reputation = Math.max(0, s.campaign.reputation - 1);
    this.emit("RECOVERY_LOAN", { amount: loan }, "warn");
  }

  // ----- campaign -----

  private advanceCampaign() {
    const s = this.state;
    const year = eraDate(s).year;
    if (year !== this.prevYear) {
      s.campaign.year = year;
      this.prevYear = year;
      this.emit("YEAR_CHANGED", { year }, "info");
      this.reconcileOffers();
    }
  }

  private sampleTelemetry() {
    const s = this.state, f = s.facility;
    let avgT = 0, maxT = BALANCE.ambientC, n = 0;
    for (const r of Object.values(f.runtime)) { avgT += r.tempC; n++; maxT = Math.max(maxT, r.tempC); }
    avgT = n ? avgT / n : f.roomTempC;
    let retry = 0, w = 0;
    for (const c of f.clusters) { retry += c.retryRate * c.theoretical; w += c.theoretical; }
    s.telemetry.push({ t: s.tick, useful: f.usefulTotal, theoretical: f.theoreticalTotal, powerW: f.deliveredW, capW: f.supplyW, avgT, maxT, cash: s.economy.cash, retry: w ? retry / w : 0 });
    if (s.telemetry.length > TELEMETRY_SEC) s.telemetry.splice(0, s.telemetry.length - TELEMETRY_SEC);
    if (n) { s.stats.sumPowerW += f.deliveredW; s.stats.sumTempC += avgT; s.stats.samples++; }
    s.stats.peakTempC = Math.max(s.stats.peakTempC, maxT);
    s.stats.peakPowerW = Math.max(s.stats.peakPowerW, f.deliveredW);
    // income estimate: last 60 s
    const tel = s.telemetry;
    if (tel.length > 2) {
      const back = tel[Math.max(0, tel.length - 61)];
      const dt = (tel[tel.length - 1].t - back.t) / TPS / 60;
      if (dt > 0) s.economy.incomePerMin = (tel[tel.length - 1].cash - back.cash) / dt;
    }
  }

  // ----- achievements -----

  unlock(id: string) {
    const a = this.state.achievements.unlocked;
    if (a[id]) return;
    a[id] = this.state.tick || 1;
    this.emit("ACHIEVEMENT_UNLOCKED", { id }, "good");
  }

  private checkAchievements() {
    const s = this.state, f = s.facility;
    if (f.usefulTotal > 0) this.unlock("first-light");
    if (this.activeTasks().filter((t) => t.status === "active").length >= 2) this.unlock("full-house");
    if (s.stats.peakTempC >= 85 && this.era.signature === "strain") this.unlock("hot-tubes");
    if (s.stats.manualUsed) this.unlock("overclocker");
    if (s.blueprints.list.length > 0) this.unlock("architect");
    if (f.clusters.filter((c) => c.valid).length >= 2) this.unlock("twin-clusters");
    if (s.economy.cash >= 50000 * this.era.money) this.unlock("deep-pockets");
    if (s.incidents.directivesDone >= 3) this.unlock("on-the-wire");
    if (this.era.signature === "cache" && Object.values(s.cache).filter((k) => k.program && k.hit > 0.8).length >= 2) this.unlock("own-machine");
  }

  // ----- diagnostics -----

  triggerPulse(): Result {
    const s = this.state, d = s.diagnostics;
    if (d.pulseCooldown > 0) return fail("cooldown");
    d.pulseCooldown = BALANCE.pulseCooldownSec * TPS;
    d.pulseUntil = s.tick + BALANCE.pulseDurationSec * TPS;
    const b = this.biggestBottleneck();
    d.pulseTarget = b?.moduleId ?? null;
    d.pulseFactor = b?.factor ?? null;
    this.unlock("pulse");
    this.emit("DIAGNOSTIC_PULSE", { factor: b?.factor ?? "none" });
    return OK;
  }

  biggestBottleneck(): { factor: string; lost: number; moduleId: string | null; clusterId: string | null } | null {
    const s = this.state, f = s.facility;
    let best: { factor: string; lost: number; clusterId: string | null } | null = null;
    for (const t of this.activeTasks()) {
      const l = t.breakdown?.losses[0];
      if (t.blocked && t.blocked !== "hold") { best = { factor: t.blocked, lost: Infinity, clusterId: t.clusterId }; break; }
      if (l && (!best || l.lost > best.lost)) best = { factor: l.factor, lost: l.lost, clusterId: t.clusterId };
    }
    if (!best) {
      // fall back to facility-level problems
      const idle = f.clusters.find((c) => c.valid) && !this.activeTasks().some((t) => t.status === "active") && !s.research.active;
      if (idle) { const c = f.clusters.find((x) => x.valid)!; return { factor: "idle", lost: 0, moduleId: c.computeIds[0] ?? null, clusterId: c.id }; }
      const unpowered = Object.entries(f.runtime).find(([, r]) => r.limit === "no-power");
      if (unpowered) return { factor: "unpowered", lost: 0, moduleId: unpowered[0], clusterId: null };
      return null;
    }
    const c = this.clusterById(best.clusterId);
    let moduleId: string | null = null;
    if (c) {
      const ids = c.moduleIds;
      if (best.factor === "thermal" || best.factor === "stability") moduleId = ids.reduce((a, b) => (f.runtime[b].tempC > f.runtime[a].tempC ? b : a), ids[0]);
      else if (best.factor === "power" || best.factor === "unpowered") moduleId = ids.find((id) => f.runtime[id].powerFactor < 0.999) ?? ids[0];
      else if (best.factor === "memory" || best.factor === "insufficient-memory") moduleId = ids.find((id) => MODULE_MAP[f.live.modules[id].defId].category === "memory") ?? ids[0];
      else moduleId = c.computeIds[0] ?? ids[0];
    }
    return { ...best, moduleId };
  }

  // ----- design mode -----

  enterDesign(): Result {
    const s = this.state;
    if (s.design) return OK;
    s.design = { draft: cloneLayout(s.facility.live), undo: [], redo: [], revision: 1 };
    this.draftTopoCache = null;
    this.emit("DESIGN_ENTERED");
    return OK;
  }

  private mutateDraft(fn: (d: Layout) => Result): Result {
    const s = this.state, d = s.design;
    if (!d) return fail("no-design");
    const before = cloneLayout(d.draft);
    const r = fn(d.draft);
    if (!r.ok) { d.draft = before; return r; }
    d.undo.push(before);
    if (d.undo.length > 100) d.undo.shift();
    d.redo = [];
    d.revision++;
    return r;
  }

  placeModule(defId: string, x: number, y: number, rot: Rotation, invUid: string | null = null): Result {
    const s = this.state, f = s.facility;
    if (!MODULE_MAP[defId]) return fail("unknown-module");
    if (!this.isModuleUnlocked(defId)) return fail("locked");
    if (invUid) {
      const it = s.inventory.items.find((i) => i.uid === invUid);
      if (!it || it.defId !== defId) return fail("inventory-missing");
      if (Object.values(s.design?.draft.modules ?? {}).some((m) => m.invUid === invUid)) return fail("inventory-used");
    }
    return this.mutateDraft((d) => {
      const issue = placementIssue(d, f.width, f.height, defId, x, y, rot);
      if (issue) return fail(issue);
      const id = "module-instance-" + pad(f.nextModuleSeq++);
      const inv = invUid ? s.inventory.items.find((i) => i.uid === invUid)! : null;
      d.modules[id] = { id, defId, x, y, rot, bin: inv ? { ...inv.bin } : null, invUid, status: "offline", startup: MODULE_MAP[defId].startupTicks, cooldown: 0, ageTicks: 0, oc: defaultOc() };
      this.clearRoutesUnder(d, id);
      return { ok: true, id };
    });
  }

  moveModule(id: string, x: number, y: number, rot?: Rotation): Result {
    const f = this.state.facility;
    return this.mutateDraft((d) => {
      const m = d.modules[id];
      if (!m) return fail("unknown-module");
      const nr = rot ?? m.rot;
      const issue = placementIssue(d, f.width, f.height, m.defId, x, y, nr, new Set([id]));
      if (issue) return fail(issue);
      if (m.x === x && m.y === y && m.rot === nr) return fail("no-change");
      m.x = x; m.y = y; m.rot = nr;
      d.routes = d.routes.filter((r) => r.a !== id && r.b !== id); // cables must be re-laid
      this.clearRoutesUnder(d, id);
      return OK;
    });
  }

  /** Cables cannot run under a module: placing over one cuts it. */
  private clearRoutesUnder(d: Layout, id: string) {
    const tiles = new Set(moduleTiles(d.modules[id]).map((t) => t.x + "," + t.y));
    const before = d.routes.length;
    d.routes = d.routes.filter((r) => !r.path.slice(1, -1).some((p) => tiles.has(p.x + "," + p.y)));
    if (d.routes.length < before) this.emit("ROUTES_CUT", { count: before - d.routes.length });
  }

  rotateModule(id: string, dir: 1 | -1 = 1): Result {
    const d = this.state.design;
    const m = d?.draft.modules[id];
    if (!m) return fail("unknown-module");
    const rot = (((m.rot + dir * 90) % 360) + 360) % 360 as Rotation;
    return this.moveModule(id, m.x, m.y, rot);
  }

  removeModule(id: string): Result {
    return this.mutateDraft((d) => {
      if (!d.modules[id]) return fail("unknown-module");
      delete d.modules[id];
      d.routes = d.routes.filter((r) => r.a !== id && r.b !== id);
      return OK;
    });
  }

  connect(kind: RouteKind, a: string, b: string): Result {
    const f = this.state.facility;
    return this.mutateDraft((d) => {
      const ma = d.modules[a], mb = d.modules[b];
      if (!ma || !mb || a === b) return fail("invalid-route");
      if (!connectable(kind, ma, mb)) return fail("incompatible-ports");
      const key = routeKey({ kind, a, b });
      if (d.routes.some((r) => routeKey(r) === key)) return fail("duplicate-route");
      const path = findRoute(d, f.width, f.height, a, b, kind);
      if (!path) {
        const adj = moduleTiles(ma).some((t) => moduleTiles(mb).some((u) => Math.abs(t.x - u.x) + Math.abs(t.y - u.y) === 1));
        return fail(adj ? "adjacent" : "no-path");
      }
      const [ca, cb] = a < b ? [a, b] : [b, a];
      const id = "route-" + pad(f.nextRouteSeq++);
      d.routes.push({ id, kind, a: ca, b: cb, path: a < b ? path : path.slice().reverse() });
      return { ok: true, id };
    });
  }

  disconnect(routeId: string): Result {
    return this.mutateDraft((d) => {
      const n = d.routes.length;
      d.routes = d.routes.filter((r) => r.id !== routeId);
      return d.routes.length === n ? fail("invalid-route") : OK;
    });
  }

  /** Connect unpowered modules to the nearest power node and isolated data modules to the nearest control cluster. */
  autoRoute(): Result {
    const f = this.state.facility;
    return this.mutateDraft((d) => {
      let added = 0;
      for (let pass = 0; pass < 2; pass++) {
        const topo = buildTopology(d, f.width, f.height);
        const mods = sortedModules(d);
        if (pass === 0) {
          // connect one module of each unpowered island to the closest powered module, then re-evaluate
          const failed = new Set<string>();
          for (let iter = 0; iter < 24; iter++) {
            const tp = iter === 0 ? topo : buildTopology(d, f.width, f.height);
            const ms = sortedModules(d);
            const powered = ms.filter((m) => tp.powerNet[m.id] >= 0);
            const target = ms.find((m) => tp.powerNet[m.id] < 0 && !failed.has(m.id));
            if (!target || !powered.length) break;
            const cands = powered.slice().sort((p, q) => Math.abs(p.x - target.x) + Math.abs(p.y - target.y) - (Math.abs(q.x - target.x) + Math.abs(q.y - target.y)));
            let ok = false;
            for (const pn of cands.slice(0, 6)) {
              const path = findRoute(d, f.width, f.height, target.id, pn.id, "power");
              if (path) {
                const [ca, cb] = target.id < pn.id ? [target.id, pn.id] : [pn.id, target.id];
                d.routes.push({ id: "route-" + pad(f.nextRouteSeq++), kind: "power", a: ca, b: cb, path: target.id < pn.id ? path : path.slice().reverse() });
                added++; ok = true;
                break;
              }
            }
            if (!ok) failed.add(target.id);
          }
        } else {
          const comps = topo.clusters;
          const complete = comps.filter((c) => c.controlIds.length > 0);
          for (const c of comps) {
            if (c.controlIds.length && c.memoryIds.length && c.computeIds.length) continue;
            const targets = complete.filter((o) => o.id !== c.id);
            if (!targets.length) {
              // no control anywhere: join with the nearest other component
              const others = comps.filter((o) => o.id !== c.id);
              if (!others.length) continue;
              targets.push(...others);
            }
            const src = d.modules[c.moduleIds[0]];
            let bestPath: { path: ReturnType<typeof findRoute>; to: string; from: string } | null = null;
            for (const fromId of c.moduleIds) for (const t of targets) for (const toId of t.moduleIds) {
              const ma = d.modules[fromId], mb = d.modules[toId];
              const dist = Math.abs(ma.x - mb.x) + Math.abs(ma.y - mb.y);
              if (bestPath && bestPath.path && dist > bestPath.path.length + 2) continue;
              const p = findRoute(d, f.width, f.height, fromId, toId, "data");
              if (p && (!bestPath || !bestPath.path || p.length < bestPath.path.length)) bestPath = { path: p, to: toId, from: fromId };
            }
            void src;
            if (bestPath && bestPath.path) {
              const { from, to, path } = bestPath;
              const [ca, cb] = from < to ? [from, to] : [to, from];
              if (!d.routes.some((r) => routeKey(r) === routeKey({ kind: "data", a: ca, b: cb }))) {
                d.routes.push({ id: "route-" + pad(f.nextRouteSeq++), kind: "data", a: ca, b: cb, path: from < to ? path : path.slice().reverse() });
                added++;
              }
              break; // topology changed; recompute on next call
            }
          }
        }
      }
      return added ? OK : fail("nothing-to-route");
    });
  }

  undoDesign(): Result {
    const d = this.state.design;
    if (!d || !d.undo.length) return fail("nothing");
    d.redo.push(cloneLayout(d.draft));
    d.draft = d.undo.pop()!;
    d.revision++;
    return OK;
  }

  redoDesign(): Result {
    const d = this.state.design;
    if (!d || !d.redo.length) return fail("nothing");
    d.undo.push(cloneLayout(d.draft));
    d.draft = d.redo.pop()!;
    d.revision++;
    return OK;
  }

  cancelDesign(): Result {
    if (!this.state.design) return fail("no-design");
    this.state.design = null;
    this.emit("DESIGN_CANCELLED");
    return OK;
  }

  previewApply(): ApplyPreview | null {
    const s = this.state, d = s.design;
    if (!d) return null;
    const live = s.facility.live, draft = d.draft;
    const added = Object.keys(draft.modules).filter((id) => !live.modules[id]).sort();
    const removed = Object.keys(live.modules).filter((id) => !draft.modules[id]).sort();
    const moved = Object.keys(draft.modules).filter((id) => live.modules[id] && (live.modules[id].x !== draft.modules[id].x || live.modules[id].y !== draft.modules[id].y || live.modules[id].rot !== draft.modules[id].rot)).sort();
    const lk = new Set(live.routes.map(routeKey)), dk = new Set(draft.routes.map(routeKey));
    let routesChanged = 0, newRoutes = 0;
    for (const k of lk) if (!dk.has(k)) routesChanged++;
    for (const k of dk) if (!lk.has(k)) { routesChanged++; newRoutes++; }
    let purchaseCost = 0, fromInventory = 0;
    for (const id of added) {
      const m = draft.modules[id];
      if (m.invUid) fromInventory++; else purchaseCost += MODULE_MAP[m.defId].cost;
    }
    const labor = ((added.length + removed.length + moved.length) * BALANCE.laborPerModule + routesChanged * BALANCE.laborPerRoute) * this.era.money;
    const affected = [...added, ...moved];
    const downtimeSec = affected.reduce((a, id) => Math.max(a, MODULE_MAP[draft.modules[id].defId].startupTicks), 0) / TPS;
    const sum = (l: Layout, k: "computeFlops" | "loadW" | "heatW") => Object.values(l.modules).reduce((a, m) => a + MODULE_MAP[m.defId][k], 0);
    const topo = this.draftTopology()!;
    const structural = this.structuralClusters(draft, topo);
    const issues: string[] = [];
    for (const c of structural) for (const i of c.issues) issues.push(`${i}`);
    for (const m of sortedModules(draft)) if (topo.powerNet[m.id] < 0 && !MODULE_MAP[m.defId].powerNode) { issues.push("module-unpowered"); break; }
    const supply = topo.networks.reduce((a, n) => a + n.feeds.reduce((b, fid) => b + MODULE_MAP[draft.modules[fid].defId].supplyW, 0), 0);
    if (sum(draft, "loadW") > supply && Object.keys(draft.modules).length) issues.push("over-capacity");
    const affectedClusters = new Set<string>();
    for (const id of [...affected, ...removed]) { const c = this.topology().clusterOf[id]; if (c) affectedClusters.add(c); }
    const tasksAtRisk = this.activeTasks().filter((t) => t.clusterId && affectedClusters.has(t.clusterId)).map((t) => t.defId);
    const total = purchaseCost + labor;
    return {
      added, removed, moved, routesChanged, purchaseCost, fromInventory, labor, total, downtimeSec, affected, tasksAtRisk, issues: [...new Set(issues)],
      deltaFlops: sum(draft, "computeFlops") - sum(live, "computeFlops"), deltaPowerW: sum(draft, "loadW") - sum(live, "loadW"), deltaHeatW: sum(draft, "heatW") - sum(live, "heatW"),
      // taking apart is always possible: selling parts may be the only way back
      canAfford: s.economy.cash - total >= this.creditLimit || !(added.length + moved.length + newRoutes),
    };
  }

  applyDesign(): Result {
    const s = this.state, d = s.design;
    if (!d) return fail("no-design");
    if (s.benchmarks.active) return fail("benchmark-active");
    const p = this.previewApply()!;
    if (!p.canAfford) return fail("cash");
    const live = s.facility.live, draft = d.draft;
    if (!p.added.length && !p.removed.length && !p.moved.length && !p.routesChanged) { s.design = null; return OK; }
    // removed modules return to inventory
    for (const id of p.removed) {
      const m = live.modules[id];
      s.inventory.items.push({ uid: "inv-" + pad(s.inventory.nextUid++), defId: m.defId, bin: m.bin ?? this.rollBin() });
    }
    for (const id of p.added) {
      const m = draft.modules[id];
      if (m.invUid) {
        const idx = s.inventory.items.findIndex((i) => i.uid === m.invUid);
        if (idx >= 0) { m.bin = { ...s.inventory.items[idx].bin }; s.inventory.items.splice(idx, 1); }
        else m.bin = this.rollBin();
      } else m.bin = this.rollBin();
      m.invUid = null;
      m.status = "offline"; m.startup = MODULE_MAP[m.defId].startupTicks;
      this.emit("MODULE_PURCHASED", { module: m.defId });
    }
    for (const id of p.moved) {
      const m = draft.modules[id];
      m.status = "offline"; m.startup = MODULE_MAP[m.defId].startupTicks;
    }
    // carry over live runtime status for unchanged modules
    for (const id of Object.keys(draft.modules)) {
      if (live.modules[id] && !p.moved.includes(id)) {
        const lm = live.modules[id];
        Object.assign(draft.modules[id], { status: lm.status, startup: lm.startup, cooldown: lm.cooldown, ageTicks: lm.ageTicks, bin: lm.bin, oc: lm.oc });
      }
    }
    this.spend(p.total);
    s.facility.live = draft;
    s.facility.liveRevision++;
    s.design = null;
    // inherit cluster profiles for new compute modules: match existing cluster setting
    const topo = this.topology();
    for (const c of topo.clusters) {
      const ref = c.moduleIds.map((id) => draft.modules[id]).find((m) => MODULE_MAP[m.defId].overclockable && !p.added.includes(m.id));
      if (ref) for (const id of c.moduleIds) if (p.added.includes(id) && MODULE_MAP[draft.modules[id].defId].overclockable) draft.modules[id].oc = { ...ref.oc };
    }
    // re-home orphaned tasks
    this.recompute();
    for (const t of this.activeTasks()) {
      if (!t.clusterId || !this.clusterById(t.clusterId)) {
        const c = s.facility.clusters.filter((x) => x.moduleIds.length > 1).sort((a, b) => b.theoretical - a.theoretical || b.computeIds.length - a.computeIds.length)[0];
        if (c) t.clusterId = c.id;
      }
    }
    this.emit("DESIGN_APPLIED", { cost: Math.round(p.total), added: p.added.length }, "info");
    return OK;
  }

  rollBin(): Bin {
    const r = () => 1 + triangular(this.state) * 0.1;
    return { compute: r(), efficiency: r(), thermal: r(), stability: r() };
  }

  sellInventory(uid: string): Result {
    const s = this.state;
    const idx = s.inventory.items.findIndex((i) => i.uid === uid);
    if (idx < 0) return fail("inventory-missing");
    if (Object.values(s.design?.draft.modules ?? {}).some((m) => m.invUid === uid)) return fail("inventory-used");
    const it = s.inventory.items[idx];
    s.inventory.items.splice(idx, 1);
    this.earn(Math.round(MODULE_MAP[it.defId].cost * BALANCE.salvageRatio));
    return OK;
  }

  // ----- blueprints -----

  /** Transient copy buffer (Ctrl+C); not part of the saved state. */
  clipboard: Blueprint | null = null;

  copySelection(moduleIds: string[]): Result {
    const bp = this.captureBlueprint("clipboard", moduleIds);
    if ("ok" in bp) return bp;
    this.clipboard = { ...bp, id: "clipboard" };
    return OK;
  }

  private captureBlueprint(name: string, moduleIds: string[]): Blueprint | { ok: false; reason: string } {
    const s = this.state;
    const src = s.design?.draft ?? s.facility.live;
    const mods = moduleIds.map((id) => src.modules[id]).filter(Boolean).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!mods.length) return { ok: false, reason: "empty" };
    if (mods.length > 24) return { ok: false, reason: "too-large" };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const m of mods) for (const t of moduleTiles(m)) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); }
    const index = new Map(mods.map((m, i) => [m.id, i]));
    const routes = src.routes.filter((r) => index.has(r.a) && index.has(r.b)).map((r) => ({ kind: r.kind, a: index.get(r.a)!, b: index.get(r.b)!, path: r.path.map((p) => ({ x: p.x - x0, y: p.y - y0 })) }));
    const sum = blueprintSummary(mods);
    return { id: "", name, version: 1, w: x1 - x0 + 1, h: y1 - y0 + 1, modules: mods.map((m) => ({ defId: m.defId, dx: m.x - x0, dy: m.y - y0, rot: m.rot, oc: { ...m.oc } })), routes, ...sum, createdTick: s.tick };
  }

  saveBlueprint(name: string, moduleIds: string[]): Result {
    const s = this.state;
    if (!this.hasFeature("blueprints")) return fail("locked");
    const src = s.design?.draft ?? s.facility.live;
    const mods = moduleIds.map((id) => src.modules[id]).filter(Boolean).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!mods.length) return fail("empty");
    if (mods.length > 24) return fail("too-large");
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const m of mods) for (const t of moduleTiles(m)) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); }
    const index = new Map(mods.map((m, i) => [m.id, i]));
    const routes = src.routes.filter((r) => index.has(r.a) && index.has(r.b)).map((r) => ({ kind: r.kind, a: index.get(r.a)!, b: index.get(r.b)!, path: r.path.map((p) => ({ x: p.x - x0, y: p.y - y0 })) }));
    const id = "blueprint-" + pad(s.blueprints.nextSeq++);
    const clean = name.trim().slice(0, 32) || "Blueprint " + (s.blueprints.list.length + 1);
    const sum = blueprintSummary(mods);
    const bp: Blueprint = { id, name: clean, version: 1, w: x1 - x0 + 1, h: y1 - y0 + 1, modules: mods.map((m) => ({ defId: m.defId, dx: m.x - x0, dy: m.y - y0, rot: m.rot, oc: { ...m.oc } })), routes, ...sum, createdTick: s.tick };
    s.blueprints.list.push(bp);
    this.emit("BLUEPRINT_SAVED", { name: clean }, "good");
    return { ok: true, id };
  }

  renameBlueprint(id: string, name: string): Result {
    const bp = this.state.blueprints.list.find((b) => b.id === id);
    if (!bp) return fail("unknown-blueprint");
    bp.name = name.trim().slice(0, 32) || bp.name;
    bp.version++;
    return OK;
  }

  deleteBlueprint(id: string): Result {
    const l = this.state.blueprints.list;
    const i = l.findIndex((b) => b.id === id);
    if (i < 0) return fail("unknown-blueprint");
    l.splice(i, 1);
    return OK;
  }

  instantiateBlueprint(id: string, x: number, y: number): Result {
    const s = this.state, f = s.facility;
    const bp = id === "clipboard" ? this.clipboard : s.blueprints.list.find((b) => b.id === id);
    if (!bp) return fail("unknown-blueprint");
    if (bp.modules.some((m) => !this.isModuleUnlocked(m.defId))) return fail("locked");
    return this.mutateDraft((d) => {
      const occ = occupancy(d, f.width, f.height);
      const ids: string[] = [];
      for (const bm of bp.modules) {
        const issue = placementIssue(d, f.width, f.height, bm.defId, x + bm.dx, y + bm.dy, bm.rot, null, occ);
        if (issue) return fail(issue);
      }
      for (const bm of bp.modules) {
        const mid = "module-instance-" + pad(f.nextModuleSeq++);
        ids.push(mid);
        d.modules[mid] = { id: mid, defId: bm.defId, x: x + bm.dx, y: y + bm.dy, rot: bm.rot, bin: null, invUid: null, status: "offline", startup: MODULE_MAP[bm.defId].startupTicks, cooldown: 0, ageTicks: 0, oc: { ...bm.oc } };
        this.clearRoutesUnder(d, mid);
      }
      const occ2 = occupancy(d, f.width, f.height);
      for (const br of bp.routes) {
        const path = br.path.map((p) => ({ x: p.x + x, y: p.y + y }));
        // interior tiles must be free
        if (path.slice(1, -1).some((p) => p.x < 0 || p.y < 0 || p.x >= f.width || p.y >= f.height || occ2[p.y * f.width + p.x])) return fail("collision");
        const a = ids[br.a], b = ids[br.b];
        const [ca, cb] = a < b ? [a, b] : [b, a];
        d.routes.push({ id: "route-" + pad(f.nextRouteSeq++), kind: br.kind, a: ca, b: cb, path: a < b ? path : path.slice().reverse() });
      }
      this.emit("BLUEPRINT_INSTANTIATED", { name: bp.name });
      return OK;
    });
  }

  // ----- tutorial skip / starter layout -----

  skipTutorial(): Result {
    const s = this.state;
    endPrologue(this, true);
    s.tutorial.done = true; s.tutorial.skipped = true;
    if (Object.keys(s.facility.live.modules).length === 0) {
      this.enterDesign();
      for (const [defId, x, y, rot] of this.era.starter) this.placeModule(defId, x, y, rot ?? 0);
      this.autoRoute();
      const p = this.previewApply();
      if (p) this.earnSilently(p.total);
      this.applyDesign();
    }
    this.emit("TUTORIAL_SKIPPED", {}, "info");
    return OK;
  }

  private earnSilently(v: number) { this.state.economy.cash += v; }

  setGuidance(mode: "simple" | "engineering" | "off") { this.state.tutorial.mode = mode; }

  // ----- debug -----

  debug(cmd: string): string {
    const s = this.state;
    const [a, b, c] = cmd.trim().split(/\s+/);
    switch (a) {
      case "cash": if (b === "add") { this.earnSilently(Number(c) || 0); return "ok"; } break;
      case "research":
        if (b === "add") { s.research.rd += Number(c) || 0; return "ok"; }
        if (b === "unlock" && RESEARCH_MAP[c]) { s.research.status[c] = "completed"; if (s.research.active?.id === c) s.research.active = null; return "ok"; }
        if (b === "finish") { const a = s.research.active; if (a) { a.progress = RESEARCH_MAP[a.id].ops; return "ok"; } break; }
        if (b === "all") { for (const r of this.era.research) if (r.id !== this.era.capstone) s.research.status[r.id] = "completed"; return "ok"; }
        break;
      case "rep": s.campaign.reputation += Number(b) || 0; return "ok";
      case "simulate": { const n = Math.min(36000, Number(b) || 0); this.step(n); return `simulated ${n} ticks`; }
      case "task": if (b === "complete") { const t = this.activeTasks()[0]; if (t) { const d = TASK_MAP[t.defId]; t.phase = d.phases.length - 1; t.phaseOps = d.phases[t.phase].ops; return "ok"; } } break;
      case "evidence": if (b) { s.research.evidence.push(b); s.research.evidence.sort(); return "ok"; } break;
      case "thermal": if (b === "stress") { const v = Number(c) || 20; s.facility.temps = s.facility.temps.map((t) => t + v); return "ok"; } break;
      case "reveal": this.endEra(); return "ok";
      case "era": { const r = this.startNextEra(); return r.ok ? "ok" : r.reason; }
      case "telegram": s.incidents.telegram = null; s.incidents.directive = null; s.incidents.lastKind = null; s.incidents.nextTelegramTick = s.tick; return "ok";
      case "outage": { const z = this.topology().zoneList; if (!z.length) break; cutZone(this, z[Math.floor(nextRandom(s) * z.length)], 0.1, TRAFFIC.outage.sec, false); return "ok"; }
      case "moth": s.incidents.moth = null; s.incidents.nextMothTick = s.tick; return "ok";
      case "report": { const bn = this.biggestBottleneck(); return bn ? `${bn.factor} on ${bn.moduleId}` : "no bottleneck"; }
    }
    return "unknown command";
  }
}
