import { MODULE_MAP } from "./content";
import type { Game } from "./sim";
import type { ClusterInfo } from "./types";

// Training goes in steps. Every accelerator gets the same share of the work, and nobody starts the next step before
// the last one has finished and all of them have compared notes. So the slowest sets the pace, and a group that
// talks over long links spends its time talking.

const TPS = 10;
export const SYNC = {
  hop: 1.7, // how much longer comparing notes takes for every doubling of the number of islands
  photonic: 0.3, // what is left of that with light instead of copper
  drift: 0.09, // how far one accelerator may lag behind its data sheet for a while
};

/** One accelerator in a training group: what it could do, and how much of a step it spends working. */
export interface Runner { id: string; speed: number; busy: number; island: number }
export interface SyncInfo { runners: Runner[]; islands: number; pace: number; talk: number }

/** Every chip has better and worse minutes; which one is the straggler changes all the time. */
const mood = (id: string, tick: number) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 1 - SYNC.drift * (0.5 + 0.5 * Math.sin(tick / (TPS * 9) + h)) * (0.4 + 0.6 * ((h % 97) / 97)); };

/**
 * How a cluster trains. `share` is the part of a step that goes into comparing notes when all accelerators sit on
 * one switch. Returns the pace as a share of what the same accelerators would do without waiting for each other.
 */
export function syncOf(g: Game, c: ClusterInfo, share: number): SyncInfo {
  const f = g.state.facility, topo = g.topology(), order = new Map<string, number>();
  const runners = c.computeIds.filter((id) => MODULE_MAP[f.live.modules[id].defId].trains && (f.runtime[id]?.theoreticalFlops ?? 0) > 0).map((id): Runner => {
    const r = f.runtime[id], home = topo.islands[id] ?? id;
    if (!order.has(home)) order.set(home, order.size);
    return { id, speed: r.theoreticalFlops * (r.busy ? r.powerFactor : 1) * r.thermalFactor * r.stabilityFactor * mood(id, g.state.tick), busy: 1, island: order.get(home)! };
  });
  // inference nodes stand by while the others train
  const whole = c.computeIds.reduce((a, id) => a + (f.runtime[id]?.theoreticalFlops ?? 0), 0), own = runners.reduce((a, r) => a + f.runtime[r.id].theoreticalFlops, 0), part = whole > 0 ? own / whole : 0;
  if (runners.length < 2) return { runners, islands: runners.length, pace: part, talk: 0 };
  // equal shares of the work: a step lasts as long as the slowest needs for its share
  const slow = Math.min(...runners.map((r) => r.speed)), all = runners.reduce((a, r) => a + r.speed, 0), islands = order.size;
  const talk = share * (1 + SYNC.hop * Math.log2(islands) * (c.parts.includes("photonic-link") ? SYNC.photonic : 1)) * Math.log2(runners.length) * 0.5 * (g.hasFeature("overlap") ? 0.6 : 1);
  for (const r of runners) r.busy = slow > 0 ? slow / r.speed / (1 + talk) : 0;
  return { runners, islands, pace: all > 0 ? (part * (slow * runners.length)) / all / (1 + talk) : 0, talk: talk / (1 + talk) };
}

/** What a training job makes of a cluster; 1 for work that does not have to wait for anybody. */
export const syncPace = (g: Game, c: ClusterInfo | undefined, share: number): number => (share > 0 && c ? syncOf(g, c, share).pace : 1);
