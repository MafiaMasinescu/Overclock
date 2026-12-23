import { BENCHMARK_MAP, MODULE_MAP, TASK_MAP } from "./content";
import { computeTaskBreakdown, type Game } from "./sim";
import type { ClusterInfo, FeedInfo, FeedState } from "./types";

// Data reaches the processor on reels and disks, through channels, into memory. A channel moves one reader's
// data at a time. What the processor asks for and memory does not have yet is time spent waiting.

const TPS = 10, DT = 1 / TPS;

export const freshFeed = (): FeedState => ({ clusters: {}, reels: {}, active: {} });
const blank = (): FeedInfo => ({ level: 0, cap: 0, need: 0, inflow: 0, factor: 1, reading: 0, computing: 0, waiting: 0 });

const rewindSec = (g: Game, defId: string) => MODULE_MAP[defId].reader!.rewindSec * (g.hasFeature("fast-rewind") ? 0.6 : 1);
const rateOf = (defId: string, random: number) => { const r = MODULE_MAP[defId].reader!; return r.seq * (1 - random) + r.rnd * random; };

/** What a cluster's channels bring in on average, rewinding included. `random`: share of the data asked for out of order. */
export function averageInflow(g: Game, clusterId: string, random: number): number {
  const mods = g.state.facility.live.modules;
  let sum = 0;
  for (const line of g.topology().lines[clusterId] ?? []) {
    if (mods[line.channel].status !== "online") continue;
    const readers = line.readers.filter((id) => mods[id].status === "online").map((id) => {
      const r = MODULE_MAP[mods[id].defId].reader!;
      return { rate: rateOf(mods[id].defId, random), duty: r.runSec ? r.runSec / (r.runSec + rewindSec(g, mods[id].defId)) : 1 };
    }).sort((a, b) => b.rate - a.rate);
    let free = 1;
    for (const r of readers) { const part = Math.min(free, r.duty); sum += r.rate * part; free -= part; }
  }
  return sum;
}

/** Room for data: memory that no program occupies, plus the drums. */
export function bufferRoom(g: Game, c: ClusterInfo): number {
  const programs = g.activeTasks().filter((t) => t.clusterId === c.id && t.status === "active").reduce((a, t) => a + TASK_MAP[t.defId].phases[t.phase].memMin, 0);
  return Math.max(c.memoryBytes * 0.1, c.memoryBytes - programs) + c.bufferChars;
}

/** Characters per second a cluster would read if everything were there, and how much of it is out of order. */
function demand(g: Game, c: ClusterInfo) {
  const s = g.state, bench = s.benchmarks.active;
  let need = 0, random = 0, fed = 0, free = 0;
  if (bench?.clusterId === c.id) { need = g.benchPotential(c) * BENCHMARK_MAP[bench.benchmarkId].data; fed = need ? 1 : 0; free = need ? 0 : 1; }
  else for (const t of s.tasks.instances) {
    if (t.status !== "active" || t.clusterId !== c.id) continue;
    const phase = TASK_MAP[t.defId].phases[t.phase], r = computeTaskBreakdown(c, phase, t.share, g.researchShare(), g.latencyPerStep());
    if (r.blocked) continue;
    const v = r.breakdown.useful * phase.data;
    need += v;
    if (phase.random) random += v;
    if (phase.data) fed += t.share; else free += t.share;
  }
  if (s.incidents.directive?.kind === "reserve" && mainFeed(g) === c.id) { const v = averageInflow(g, c.id, 1) * RESERVE_LOAD; need += v; random += v; }
  return { need, random: need ? random / need : 0, fed, free };
}

/** Share of the channels an airline's bookings take while they go first. */
export const RESERVE_LOAD = 0.3;

/** The cluster that reads the most. Offers about data are measured on it. */
export function mainFeed(g: Game): string | null {
  const lines = g.topology().lines;
  const best = g.state.facility.clusters.filter((c) => c.valid && c.lines).sort((a, b) => lines[b.id].length - lines[a.id].length || b.theoretical - a.theoretical || (a.id < b.id ? -1 : 1))[0];
  return best?.id ?? null;
}

export function advanceFeed(g: Game) {
  const s = g.state, F = s.feed;
  if (g.era.signature !== "feed") return;
  const mods = s.facility.live.modules, topo = g.topology();
  const known = new Set(s.facility.clusters.map((c) => c.id));
  for (const id of Object.keys(F.clusters)) if (!known.has(id)) delete F.clusters[id];
  for (const id of Object.keys(F.reels)) if (!mods[id]) delete F.reels[id];
  for (const id of Object.keys(F.active)) if (!mods[id]) delete F.active[id];
  for (const r of Object.values(F.reels)) if (r.rewind > 0) r.rewind--;
  for (const c of s.facility.clusters) {
    const lines = topo.lines[c.id] ?? [];
    if (!c.valid && !lines.length) { delete F.clusters[c.id]; continue; }
    const f = (F.clusters[c.id] ??= blank()), d = c.valid ? demand(g, c) : { need: 0, random: 0, fed: 0, free: 0 };
    f.cap = bufferRoom(g, c);
    f.level = d.need > 0 ? Math.min(f.level, f.cap) : 0; // the next job brings its own reels
    let inflow = 0, busy = 0;
    for (const line of lines) {
      const was = F.active[line.channel];
      // reels start again once there is room worth filling, instead of twitching at the brim
      const room = d.need > 0 && f.level < f.cap * (was ? 0.999 : 0.85);
      const ready = !room || mods[line.channel].status !== "online" ? [] : line.readers.filter((id) => mods[id].status === "online" && !((F.reels[id]?.rewind ?? 0) > 0));
      const id = ready.sort((a, b) => rateOf(mods[b].defId, d.random) - rateOf(mods[a].defId, d.random) || (a === was ? -1 : b === was ? 1 : a < b ? -1 : 1))[0];
      if (!id) { F.active[line.channel] = ""; continue; }
      F.active[line.channel] = id;
      busy++;
      inflow += rateOf(mods[id].defId, d.random);
      const run = MODULE_MAP[mods[id].defId].reader!.runSec;
      if (!run) continue;
      const reel = (F.reels[id] ??= { left: run * TPS, rewind: 0 });
      if (--reel.left <= 0) { reel.left = run * TPS; reel.rewind = Math.round(rewindSec(g, mods[id].defId) * TPS); g.emit("REEL_REWIND", { id }); }
    }
    const have = f.level + inflow * DT, ask = d.need * DT;
    f.factor = ask > 0 ? Math.min(1, have / ask) : 1;
    f.level = Math.min(f.cap, have - ask * f.factor);
    f.need = d.need; f.inflow = inflow;
    const k = DT / 2.5, ease = (a: number, b: number) => a + (b - a) * k;
    // with several programs in memory, work that needs no data takes over the time others spend waiting
    const lost = d.fed * (1 - f.factor), taken = d.free > 0 && g.hasFeature("multiprogramming") ? lost : 0;
    f.reading = ease(f.reading, lines.length ? busy / lines.length : 0);
    f.waiting = ease(f.waiting, lost - taken);
    f.computing = ease(f.computing, d.fed * f.factor + d.free + taken);
  }
}

/** How much of a phase's pace the data allows right now; above 1 where it picks up time others spend waiting. */
export function feedPace(g: Game, clusterId: string | null, data: number): number {
  const f = clusterId ? g.state.feed.clusters[clusterId] : undefined;
  if (!f) return 1;
  if (data > 0) return f.factor;
  if (f.factor >= 1 || !g.hasFeature("multiprogramming")) return 1;
  let fed = 0, free = 0;
  for (const t of g.state.tasks.instances) if (t.status === "active" && t.clusterId === clusterId) { if (TASK_MAP[t.defId].phases[t.phase].data) fed += t.share; else free += t.share; }
  return free > 0 ? 1 + (fed * (1 - f.factor)) / free : 1;
}

export interface ReaderNow {
  now: "reading" | "rewinding" | "ready" | "loose"; // loose: no channel serves it
  left: number; // share of the reel still to be read
  sec: number; // seconds until the reel runs out, or until it is rewound
  random: boolean;
}
/** What a tape, a disk or a channel is doing. Null for every other part. */
export function readerState(g: Game, id: string): ReaderNow | null {
  const m = g.state.facility.live.modules[id], def = m && MODULE_MAP[m.defId], F = g.state.feed;
  if (!def || (!def.reader && !def.channel)) return null;
  if (def.channel) return { now: F.active[id] ? "reading" : "ready", left: 1, sec: 0, random: false };
  const f = F.clusters[g.state.facility.runtime[id]?.clusterId ?? ""], random = !!f && f.need > 0 && g.state.tasks.instances.some((t) => t.status === "active" && t.clusterId === g.state.facility.runtime[id].clusterId && TASK_MAP[t.defId].phases[t.phase].random);
  const reel = F.reels[id], run = def.reader!.runSec * TPS, now = g.topology().loose.includes(id) ? "loose" : reel?.rewind ? "rewinding" : Object.values(F.active).includes(id) ? "reading" : "ready";
  if (!run) return { now, left: 1, sec: 0, random };
  if (reel?.rewind) return { now, left: 1 - reel.rewind / (rewindSec(g, m.defId) * TPS), sec: reel.rewind / TPS, random };
  return { now, left: (reel?.left ?? run) / run, sec: (reel?.left ?? run) / TPS, random };
}
