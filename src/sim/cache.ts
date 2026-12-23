import type { Game } from "./sim";
import type { ClusterInfo, Core, Mix } from "./types";

// A processor of this era reads faster than its memory answers. A cache in the board's fast socket keeps what was
// used lately. It helps programs that come back to the same data, it has to warm up, and it is emptied whenever the
// machine turns to another program.

const TPS = 10, DT = 1 / TPS;
export const CACHE = {
  slice: 5, // seconds a program runs before the next one gets its turn
  warm: 2.4, // seconds a cold cache needs for most of the way
  kept: 0.6, // share that survives a switch once lines carry the program's name
  soft: 4.5, // steps a real number costs in software
  hard: 0.55, // and with a coprocessor
  bus: 0.3, // extra waiting for every further processor on the same bus
};

/** Steps per operation for one processor: calculating, and waiting for memory. One step per operation is the data sheet. */
export function steps(core: Core, m: Mix, warm: number, shared: number): { work: number; wait: number; hit: number } {
  const fit = core.cache > 0 && m.working > 0 ? Math.min(1, core.cache / m.working) : core.cache > 0 ? 1 : 0;
  const hit = m.locality * fit * warm;
  return { work: 1 - m.math + m.math * (core.fpu ? CACHE.hard : CACHE.soft), wait: m.reads * (1 - hit) * core.wait * core.freq * (1 + CACHE.bus * (shared - 1)), hit };
}

/** What a kind of work leaves of a cluster's speed, split into the part lost to arithmetic and the part lost to waiting. */
export function corePace(cores: Core[], m: Mix, warm: number): { math: number; cache: number; hit: number } {
  let all = 0, calc = 0, done = 0, hits = 0;
  for (const c of cores) {
    const s = steps(c, m, warm, cores.length);
    all += c.flops; calc += c.flops / s.work; done += c.flops / (s.work + s.wait); hits += c.flops * s.hit;
  }
  return all > 0 ? { math: calc / all, cache: done / calc, hit: hits / all } : { math: 1, cache: 1, hit: 0 };
}

export const warmth = (g: Game, clusterId: string | null): number => (g.era.signature === "cache" ? g.state.cache[clusterId ?? ""]?.warm ?? 1 : 1);
/** The warmth to expect with this many programs taking turns. */
export function usualWarmth(g: Game, programs: number): number {
  if (programs < 2) return 1;
  const { slice, warm, kept } = CACHE, start = g.hasFeature("tagged-cache") ? kept : 0;
  return 1 - (1 - start) * (warm / slice) * (1 - Math.exp(-slice / warm));
}

export function advanceCache(g: Game) {
  if (g.era.signature !== "cache") return;
  const s = g.state, known = new Set(s.facility.clusters.map((c) => c.id));
  for (const id of Object.keys(s.cache)) if (!known.has(id)) delete s.cache[id];
  for (const c of s.facility.clusters) {
    if (!c.cores.length) { delete s.cache[c.id]; continue; }
    const k = (s.cache[c.id] ??= { warm: 0, program: null, left: 0, hit: 0, wait: 0, switches: 0 });
    const bench = s.benchmarks.active?.clusterId === c.id;
    const jobs = bench ? ["bench"] : s.tasks.instances.filter((t) => t.status === "active" && t.clusterId === c.id && !t.blocked).map((t) => t.id);
    if (!jobs.length || !c.valid) { k.program = null; k.warm = 0; k.hit *= 0.9; k.wait *= 0.9; continue; }
    k.left -= 1;
    if (!k.program || !jobs.includes(k.program) || (jobs.length > 1 && k.left <= 0)) {
      const next = jobs[(jobs.indexOf(k.program ?? "") + 1) % jobs.length];
      if (next !== k.program) { k.warm *= g.hasFeature("tagged-cache") && k.program ? CACHE.kept : 0; if (k.program) k.switches++; }
      k.program = next;
      k.left = CACHE.slice * TPS;
    }
    k.warm += ((1 - k.warm) * DT) / CACHE.warm;
    const mix = g.programMix(k.program, c);
    const p = mix ? corePace(c.cores, mix, k.warm) : null, a = DT / 0.8;
    k.hit += ((p?.hit ?? 0) - k.hit) * a;
    k.wait += ((p ? 1 - p.cache : 0) - k.wait) * a;
  }
}

/** Demonstrations and visitors look at the busiest machine that has a cache. */
export function mainCache(g: Game): ClusterInfo | undefined {
  return g.state.facility.clusters.filter((c) => c.valid && c.cores.some((k) => k.cache > 0)).sort((a, b) => Number(!!g.state.cache[b.id]?.program) - Number(!!g.state.cache[a.id]?.program) || b.theoretical - a.theoretical || (a.id < b.id ? -1 : 1))[0];
}
