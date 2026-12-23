import { BENCHMARK_MAP, MODULE_MAP, TASK_MAP } from "./content";
import type { Game } from "./sim";
import type { ClusterInfo } from "./types";

// Training goes in steps. Every accelerator gets the same share of the work, and nobody starts the next step before
// the last one has finished and all of them have compared notes. So the slowest sets the pace, and a group that
// talks over long links spends its time talking.

const TPS = 10;
export const SYNC = {
  hop: 1.7, // how much longer comparing notes takes for every doubling of the number of islands
  photonic: 0.3, // what is left of that with light instead of copper
  short: 0.8, // with fewer digits
  overlap: 0.6, // when the first notes leave before the work is done
  drift: 0.09, // how far one accelerator may lag behind its data sheet for a while
  typical: 0.15, // share assumed for a group that is not training at the moment
  steady: { racks: 8, pace: 0.75 }, // what the award asks for
};

/** One accelerator in a training group: what it could do, and how much of a step it spends working. */
export interface Runner { id: string; speed: number; busy: number; island: number }
export interface SyncInfo {
  runners: Runner[];
  islands: number;
  pace: number; // share of the whole cluster's output that training gets; inference nodes stand by meanwhile
  rhythm: number; // the same, counting only the accelerators that train
  talk: number; // share of a step spent comparing notes
  out: number; // FLOPS that reach the model
}

/** Every chip has better and worse minutes; which one is the straggler changes all the time. */
const mood = (id: string, tick: number) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 1 - SYNC.drift * (0.5 + 0.5 * Math.sin(tick / (TPS * 9) + h)) * (0.4 + 0.6 * ((h % 97) / 97)); };

/**
 * How a cluster trains. `share` is the part of a step that goes into comparing notes when all accelerators sit on
 * one switch; `skip` leaves one accelerator out, to ask whether the group would be better off without it.
 */
export function syncOf(g: Game, c: ClusterInfo, share: number, skip?: string): SyncInfo {
  const f = g.state.facility, topo = g.topology(), order = new Map<string, number>(), peak = (id: string) => f.runtime[id]?.theoreticalFlops ?? 0;
  const runners = c.computeIds.filter((id) => id !== skip && MODULE_MAP[f.live.modules[id].defId].trains && peak(id) > 0).map((id): Runner => {
    const r = f.runtime[id], home = topo.islands[id] ?? id;
    if (!order.has(home)) order.set(home, order.size);
    return { id, speed: peak(id) * (r.busy ? r.powerFactor : 1) * r.thermalFactor * r.stabilityFactor * mood(id, g.state.tick), busy: 1, island: order.get(home)! };
  });
  const whole = c.computeIds.reduce((a, id) => a + peak(id), 0), part = whole > 0 ? runners.reduce((a, r) => a + peak(r.id), 0) / whole : 0, all = runners.reduce((a, r) => a + r.speed, 0), islands = order.size;
  if (runners.length < 2) return { runners, islands, pace: part, rhythm: 1, talk: 0, out: all };
  // equal shares of the work: a step lasts as long as the slowest needs for its share
  const slow = Math.min(...runners.map((r) => r.speed));
  const talk = share * (1 + SYNC.hop * Math.log2(islands) * (c.parts.includes("photonic-link") ? SYNC.photonic : 1)) * Math.log2(runners.length) * 0.5 * (g.hasFeature("lower-precision") ? SYNC.short : 1) * (g.hasFeature("overlap") ? SYNC.overlap : 1);
  for (const r of runners) r.busy = slow > 0 ? slow / r.speed / (1 + talk) : 0;
  const rhythm = all > 0 ? (slow * runners.length) / all / (1 + talk) : 0;
  return { runners, islands, pace: part * rhythm, rhythm, talk: talk / (1 + talk), out: (slow * runners.length) / (1 + talk) };
}

/** What a training job makes of a cluster; 1 for work that does not have to wait for anybody. */
export const syncPace = (g: Game, c: ClusterInfo | undefined, share: number): number => (share > 0 && c ? syncOf(g, c, share).pace : 1);

/** How often the training on this cluster compares notes; 0 while nobody there has to wait for anybody. */
export function shareOn(g: Game, c: ClusterInfo): number {
  const b = g.state.benchmarks.active;
  if (b?.clusterId === c.id) return BENCHMARK_MAP[b.benchmarkId].sync; // contracts wait outside meanwhile
  let share = 0;
  for (const t of g.activeTasks()) if (t.status === "active" && t.clusterId === c.id && !t.blocked) share = Math.max(share, TASK_MAP[t.defId].phases[t.phase].sync);
  return c.valid ? share : 0;
}

/** The group with its slowest member, and how much faster the others would learn on their own. */
export function straggler(g: Game, c: ClusterInfo, share: number): { id: string | null; gain: number } {
  const y = syncOf(g, c, share);
  if (y.runners.length < 3) return { id: null, gain: 0 };
  const last = y.runners.reduce((a, r) => (r.speed < a.speed ? r : a));
  return { id: last.id, gain: y.out > 0 ? syncOf(g, c, share, last.id).out / y.out - 1 : 0 };
}

/** Once a second: the award for a large group that keeps time. */
export function bookSync(g: Game) {
  if (g.state.tick % TPS || g.state.achievements.unlocked["in-step"]) return;
  for (const c of g.state.facility.clusters) {
    const share = shareOn(g, c);
    if (share < 0.1) continue;
    const y = syncOf(g, c, share);
    if (y.runners.length >= SYNC.steady.racks && y.rhythm >= SYNC.steady.pace) g.unlock("in-step");
  }
}

/** One step as the eye sees it, in ticks. The real ones are a thousand times shorter. */
export const STEP_TICKS = 26;
export type StepPart = "work" | "wait" | "talk";
/** What an accelerator does at a point of the step (0..1): its share, then nothing, then the notes. */
export const stepPart = (y: SyncInfo, r: Runner, at: number): StepPart => (at >= 1 - y.talk ? "talk" : at < r.busy ? "work" : "wait");
