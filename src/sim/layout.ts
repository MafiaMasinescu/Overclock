import { BALANCE, MODULE_MAP } from "./content";
import type { ClusterInfo, Dir, GridPoint, Layout, ModuleDef, ModuleInstance, Rotation, Route, RouteKind } from "./types";

export function footprint(def: ModuleDef, rot: Rotation): { w: number; h: number } {
  return rot === 90 || rot === 270 ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}

export function moduleTiles(m: { defId: string; x: number; y: number; rot: Rotation }): GridPoint[] {
  const def = MODULE_MAP[m.defId];
  const f = footprint(def, m.rot);
  const out: GridPoint[] = [];
  for (let dy = 0; dy < f.h; dy++) for (let dx = 0; dx < f.w; dx++) out.push({ x: m.x + dx, y: m.y + dy });
  return out;
}

/** Fan facing direction derived from rotation: 0 -> east, 90 -> south, ... */
export function facing(rot: Rotation): Dir {
  return (rot / 90) as Dir;
}

export const DIRS: ReadonlyArray<[number, number]> = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** The two tiles in front of a board's fast socket: its right side, wherever that points. */
export function socketTiles(m: { defId: string; x: number; y: number; rot: Rotation }): GridPoint[] {
  const f = footprint(MODULE_MAP[m.defId], m.rot), [dx, dy] = DIRS[facing(m.rot)];
  if (dx) return Array.from({ length: f.h }, (_, i) => ({ x: dx > 0 ? m.x + f.w : m.x - 1, y: m.y + i }));
  return Array.from({ length: f.w }, (_, i) => ({ x: m.x + i, y: dy > 0 ? m.y + f.h : m.y - 1 }));
}

/** Tiles a cooling unit reaches, with their share of its strength: a lane in front of a fan, a ring around an air handler. */
export function coolingTiles(m: { defId: string; x: number; y: number; rot: Rotation }, w: number, h: number): (GridPoint & { k: number })[] {
  const def = MODULE_MAP[m.defId], range = def.fanRange, out: (GridPoint & { k: number })[] = [];
  const put = (x: number, y: number, k: number) => { if (x >= 0 && y >= 0 && x < w && y < h) out.push({ x, y, k }); };
  if (!def.fanStrength) return out;
  if (def.extractionW > 0) {
    const f = footprint(def, m.rot);
    for (let y = m.y - range; y < m.y + f.h + range; y++) for (let x = m.x - range; x < m.x + f.w + range; x++) put(x, y, 1);
    return out;
  }
  const d = facing(m.rot), [fx, fy] = DIRS[d], [px, py] = DIRS[(d + 1) % 4];
  for (let k = 1; k <= range; k++) for (let lat = -1; lat <= 1; lat++) put(m.x + fx * k + px * lat, m.y + fy * k + py * lat, (1 - ((k - 1) / range) * 0.55) * (lat ? 0.45 : 1));
  return out;
}

/** Whether any fan blows on a calculating module. */
export function fanHitsCompute(layout: Layout, w: number, h: number): boolean {
  const hot = new Set(Object.values(layout.modules).filter((m) => MODULE_MAP[m.defId].computeFlops > 0).flatMap(moduleTiles).map((t) => t.y * w + t.x));
  return Object.values(layout.modules).some((m) => m.defId === "ventilation-fan" && coolingTiles(m, w, h).some((t) => hot.has(t.y * w + t.x)));
}

export function sortedModules(layout: Layout): ModuleInstance[] {
  return Object.values(layout.modules).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function occupancy(layout: Layout, w: number, h: number): (string | null)[] {
  const occ: (string | null)[] = new Array(w * h).fill(null);
  for (const m of sortedModules(layout)) {
    for (const t of moduleTiles(m)) if (t.x >= 0 && t.y >= 0 && t.x < w && t.y < h) occ[t.y * w + t.x] = m.id;
  }
  return occ;
}

export type PlaceIssue = "out-of-bounds" | "collision" | null;

export function placementIssue(layout: Layout, w: number, h: number, defId: string, x: number, y: number, rot: Rotation, ignore: Set<string> | null = null, occ?: (string | null)[]): PlaceIssue {
  const def = MODULE_MAP[defId];
  const f = footprint(def, rot);
  if (x < 0 || y < 0 || x + f.w > w || y + f.h > h) return "out-of-bounds";
  const o = occ ?? occupancy(layout, w, h);
  for (let dy = 0; dy < f.h; dy++)
    for (let dx = 0; dx < f.w; dx++) {
      const id = o[(y + dy) * w + (x + dx)];
      if (id && !(ignore && ignore.has(id))) return "collision";
    }
  return null;
}

/** Pairs of modules sharing at least one edge. */
export function adjacentPairs(layout: Layout, w: number, h: number): [string, string][] {
  const occ = occupancy(layout, w, h);
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = occ[y * w + x];
      if (!a) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= w || ny >= h) continue;
        const b = occ[ny * w + nx];
        if (!b || b === a) continue;
        const key = a < b ? a + "|" + b : b + "|" + a;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(a < b ? [a, b] : [b, a]);
      }
    }
  return out.sort((p, q) => (p[0] + p[1] < q[0] + q[1] ? -1 : 1));
}

export function connectable(kind: RouteKind, a: ModuleInstance, b: ModuleInstance): boolean {
  const da = MODULE_MAP[a.defId], db = MODULE_MAP[b.defId];
  if (kind === "data") return da.dataNode && db.dataNode;
  return true;
}

/** Orthogonal A* between the outer faces of two modules through free tiles. */
export function findRoute(layout: Layout, w: number, h: number, aId: string, bId: string, kind: RouteKind): GridPoint[] | null {
  const a = layout.modules[aId], b = layout.modules[bId];
  if (!a || !b || aId === bId) return null;
  const occ = occupancy(layout, w, h);
  const usage = new Float32Array(w * h);
  for (const r of layout.routes) if (r.kind === kind) for (let i = 1; i < r.path.length - 1; i++) usage[r.path[i].y * w + r.path[i].x] += 1;
  const aTiles = moduleTiles(a), bTiles = moduleTiles(b);
  const bSet = new Set(bTiles.map((t) => t.y * w + t.x));
  // start nodes: free tiles adjacent to A; remember the module tile they exit from
  const startFrom = new Map<number, number>();
  for (const t of aTiles)
    for (const [dx, dy] of DIRS) {
      const nx = t.x + dx, ny = t.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = ny * w + nx;
      if (bSet.has(k)) return null; // adjacent: auto-connected, no cable needed
      if (occ[k]) continue;
      if (!startFrom.has(k)) startFrom.set(k, t.y * w + t.x);
    }
  // goals: free tiles adjacent to B
  const goalTo = new Map<number, number>();
  for (const t of bTiles)
    for (const [dx, dy] of DIRS) {
      const nx = t.x + dx, ny = t.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = ny * w + nx;
      if (occ[k]) continue;
      if (!goalTo.has(k)) goalTo.set(k, t.y * w + t.x);
    }
  if (!startFrom.size || !goalTo.size) return null;
  const bc = { x: b.x, y: b.y };
  const hfn = (k: number) => Math.abs((k % w) - bc.x) + Math.abs(Math.floor(k / w) - bc.y);
  const g = new Float32Array(w * h).fill(Infinity);
  const prev = new Int32Array(w * h).fill(-1);
  const dirAt = new Int8Array(w * h).fill(-1);
  const open: { k: number; f: number }[] = [];
  for (const [k] of startFrom) {
    g[k] = 1 + usage[k] * 0.4;
    open.push({ k, f: g[k] + hfn(k) });
  }
  const closed = new Uint8Array(w * h);
  let found = -1;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f || (open[i].f === open[bi].f && open[i].k < open[bi].k)) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (closed[cur.k]) continue;
    closed[cur.k] = 1;
    if (goalTo.has(cur.k)) { found = cur.k; break; }
    const cx = cur.k % w, cy = Math.floor(cur.k / w);
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (occ[nk] || closed[nk]) continue;
      const turn = dirAt[cur.k] !== -1 && dirAt[cur.k] !== d ? 0.25 : 0;
      const ng = g[cur.k] + 1 + usage[nk] * 0.4 + turn;
      if (ng < g[nk]) {
        g[nk] = ng;
        prev[nk] = cur.k;
        dirAt[nk] = d;
        open.push({ k: nk, f: ng + hfn(nk) });
      }
    }
  }
  if (found < 0) return null;
  const chain: number[] = [];
  for (let k = found; k !== -1; k = prev[k]) chain.push(k);
  chain.reverse();
  const keys = [startFrom.get(chain[0])!, ...chain, goalTo.get(found)!];
  return keys.map((k) => ({ x: k % w, y: Math.floor(k / w) }));
}

// ---------- Topology ----------

class UnionFind {
  p = new Map<string, string>();
  find(x: string): string {
    let r = this.p.get(x) ?? x;
    if (r !== x) { r = this.find(r); this.p.set(x, r); }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra === rb) return;
    if (ra < rb) this.p.set(rb, ra); else this.p.set(ra, rb);
  }
}

export interface Topology {
  powerNet: Record<string, number>; // module id -> network index (-1 none)
  networks: { id: number; feeds: string[]; members: string[] }[];
  clusters: { id: string; moduleIds: string[]; computeIds: string[]; memoryIds: string[]; controlIds: string[]; ioIds: string[]; latencySteps: number }[];
  clusterOf: Record<string, string>;
  adjacency: [string, string][];
  lines: Record<string, DataLine[]>; // cluster -> its channels, with the readers each one serves
  sockets: Record<string, string>; // processor -> the part in its fast socket
  zones: Record<string, string>; // part -> the distributor it hangs on
  zoneList: string[]; // distributors, in the order they were placed
  islands: Record<string, string>; // accelerator -> the fast switch it sits on
  cryo: Record<string, string>; // quantum chip -> the cryostat it hangs in
  shaken: Record<string, { by: string; shielded: boolean }[]>; // quantum chip -> compressors within reach
  loose: string[]; // parts that do nothing where they stand: readers no channel serves, plug-in parts outside a socket
}

/** A channel and the tapes or disks touching it. It serves two. */
export interface DataLine { channel: string; readers: string[] }
export const READERS_PER_CHANNEL = 2;
/** Accelerators that a fast switch joins directly. */
export const RACKS_PER_SWITCH = 4;
/** Quantum chips that fit around one cryostat, and how many tiles a compressor's shaking carries. */
export const CHIPS_PER_CRYOSTAT = 4, SHAKE_REACH = 3;

export function buildTopology(layout: Layout, w: number, h: number): Topology {
  const mods = sortedModules(layout);
  const adj = adjacentPairs(layout, w, h);
  // power
  const pu = new UnionFind();
  const powerLinked = new Set<string>();
  const pEdges: [string, string][] = [];
  for (const [a, b] of adj) pEdges.push([a, b]);
  for (const r of layout.routes) if (r.kind === "power") pEdges.push([r.a, r.b]);
  // every module carries power to its neighbours through a shared backplane; cables bridge gaps
  for (const [a, b] of pEdges) {
    if (!layout.modules[a] || !layout.modules[b]) continue;
    pu.union(a, b); powerLinked.add(a); powerLinked.add(b);
  }
  const roots = new Map<string, { feeds: string[]; members: string[] }>();
  for (const m of mods) {
    const def = MODULE_MAP[m.defId];
    if (!def.powerNode && !powerLinked.has(m.id)) continue;
    const r = pu.find(m.id);
    if (!roots.has(r)) roots.set(r, { feeds: [], members: [] });
    const g = roots.get(r)!;
    g.members.push(m.id);
    if (def.supplyW > 0) g.feeds.push(m.id);
  }
  const networks: Topology["networks"] = [];
  const powerNet: Record<string, number> = {};
  for (const m of mods) powerNet[m.id] = -1;
  [...roots.keys()].sort().forEach((r) => {
    const g = roots.get(r)!;
    if (!g.feeds.length) return;
    const id = networks.length;
    networks.push({ id, feeds: g.feeds, members: g.members });
    for (const mId of g.members) powerNet[mId] = id;
  });

  // data clusters
  const du = new UnionFind();
  const dataEdges: { a: string; b: string; steps: number }[] = [];
  for (const [a, b] of adj) {
    const ma = layout.modules[a], mb = layout.modules[b];
    if (MODULE_MAP[ma.defId].dataNode && MODULE_MAP[mb.defId].dataNode) dataEdges.push({ a, b, steps: 1 });
  }
  for (const r of layout.routes) if (r.kind === "data" && layout.modules[r.a] && layout.modules[r.b]) dataEdges.push({ a: r.a, b: r.b, steps: Math.max(1, r.path.length - 1) });
  for (const e of dataEdges) du.union(e.a, e.b);
  const comps = new Map<string, string[]>();
  for (const m of mods) {
    if (!MODULE_MAP[m.defId].dataNode) continue;
    const r = du.find(m.id);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r)!.push(m.id);
  }
  const adjList = new Map<string, { to: string; steps: number }[]>();
  for (const e of dataEdges) {
    if (!adjList.has(e.a)) adjList.set(e.a, []);
    if (!adjList.has(e.b)) adjList.set(e.b, []);
    adjList.get(e.a)!.push({ to: e.b, steps: e.steps });
    adjList.get(e.b)!.push({ to: e.a, steps: e.steps });
  }
  const clusters: Topology["clusters"] = [];
  const clusterOf: Record<string, string> = {};
  for (const ids of comps.values()) {
    ids.sort();
    const byCat = (c: string) => ids.filter((id) => MODULE_MAP[layout.modules[id].defId].category === c);
    const controlIds = byCat("control"), memoryIds = byCat("memory").filter((id) => MODULE_MAP[layout.modules[id].defId].memoryBytes > 0), ioIds = byCat("io");
    const computeIds = ids.filter((id) => MODULE_MAP[layout.modules[id].defId].computeFlops > 0);
    const key = controlIds[0] ?? ids[0];
    // shortest path (Dijkstra, tiny graphs) from every compute module to nearest memory
    let worst = 0;
    const memSet = new Set(memoryIds);
    for (const c of computeIds) {
      const dist = new Map<string, number>([[c, 0]]);
      const q: string[] = [c];
      let best = Infinity;
      while (q.length) {
        q.sort((x, y) => dist.get(x)! - dist.get(y)!);
        const u = q.shift()!;
        const du0 = dist.get(u)!;
        if (memSet.has(u)) { best = du0; break; }
        for (const e of adjList.get(u) ?? []) {
          const nd = du0 + e.steps;
          if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); q.push(e.to); }
        }
      }
      if (best !== Infinity) worst = Math.max(worst, best);
    }
    clusters.push({ id: key, moduleIds: ids, computeIds, memoryIds, controlIds, ioIds, latencySteps: worst });
    for (const id of ids) clusterOf[id] = key;
  }
  // real machines get the first letters; loose parts come after them, so placing one never renames a machine
  const rank = (c: Topology["clusters"][number]) => (c.controlIds.length && c.moduleIds.length > 1 ? 0 : 1);
  clusters.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
  const lines: Topology["lines"] = {}, served = new Set<string>();
  const isReader = (id: string) => !!MODULE_MAP[layout.modules[id].defId].reader;
  for (const m of mods) {
    if (!MODULE_MAP[m.defId].channel) continue;
    const readers = adj.filter((p) => p.includes(m.id)).map(([a, b]) => (a === m.id ? b : a)).filter((id) => isReader(id) && !served.has(id)).sort().slice(0, READERS_PER_CHANNEL);
    for (const id of readers) served.add(id);
    (lines[clusterOf[m.id]] ??= []).push({ channel: m.id, readers });
  }
  // every part hangs on the distributor that is the fewest steps away along the power
  const zones: Topology["zones"] = {}, zoneList = mods.filter((m) => MODULE_MAP[m.defId].zone).map((m) => m.id);
  if (zoneList.length) {
    const next = new Map<string, string[]>();
    for (const [a, b] of pEdges) { if (!layout.modules[a] || !layout.modules[b]) continue; next.set(a, [...(next.get(a) ?? []), b]); next.set(b, [...(next.get(b) ?? []), a]); }
    let wave = zoneList.slice();
    for (const id of wave) zones[id] = id;
    while (wave.length) { const later: string[] = []; for (const id of wave) for (const n of (next.get(id) ?? []).sort()) if (!zones[n] && !MODULE_MAP[layout.modules[n].defId].supplyW) { zones[n] = zones[id]; later.push(n); } wave = later; }
  }
  const islands: Topology["islands"] = {};
  for (const m of mods) {
    if (!MODULE_MAP[m.defId].joins) continue;
    const near = adj.filter((p) => p.includes(m.id)).map(([a, b]) => (a === m.id ? b : a)).filter((id) => MODULE_MAP[layout.modules[id].defId].trains && !islands[id]).sort().slice(0, RACKS_PER_SWITCH);
    for (const id of near) islands[id] = m.id;
  }
  const cryo: Topology["cryo"] = {}, shaken: Topology["shaken"] = {}, chips = mods.filter((m) => MODULE_MAP[m.defId].coherence);
  if (chips.length) {
    const tiles = new Map(mods.map((m) => [m.id, moduleTiles(m)])), wall = new Set(mods.filter((m) => MODULE_MAP[m.defId].shields).flatMap((m) => tiles.get(m.id)!.map((q) => q.x + "," + q.y)));
    const gap = (a: string, b: string, steps: (dx: number, dy: number) => number) => Math.min(...tiles.get(a)!.flatMap((p) => tiles.get(b)!.map((q) => steps(Math.abs(p.x - q.x), Math.abs(p.y - q.y)))));
    const mid = (id: string) => { const t = tiles.get(id)!; return [t.reduce((a, q) => a + q.x, 0) / t.length, t.reduce((a, q) => a + q.y, 0) / t.length]; };
    for (const m of mods) if (MODULE_MAP[m.defId].cryo) for (const k of chips.filter((k) => !cryo[k.id] && gap(k.id, m.id, (x, y) => x + y) === 1).slice(0, CHIPS_PER_CRYOSTAT)) cryo[k.id] = m.id;
    for (const m of mods) if (MODULE_MAP[m.defId].helium) for (const k of chips) {
      if (gap(k.id, m.id, Math.max) > SHAKE_REACH) continue;
      // a shield helps where it stands in the way
      const [x0, y0] = mid(m.id), [x1, y1] = mid(k.id), n = 24; let shielded = false;
      for (let i = 1; i < n && !shielded; i++) shielded = wall.has(Math.round(x0 + ((x1 - x0) * i) / n) + "," + Math.round(y0 + ((y1 - y0) * i) / n));
      (shaken[k.id] ??= []).push({ by: m.id, shielded });
    }
  }
  const sockets: Topology["sockets"] = {};
  const plugIns = new Map(mods.filter((m) => MODULE_MAP[m.defId].plugs).map((m) => [moduleTiles(m).map((q) => q.x + "," + q.y).sort().join("|"), m.id]));
  for (const m of mods) {
    if (!MODULE_MAP[m.defId].socket) continue;
    const id = plugIns.get(socketTiles(m).map((q) => q.x + "," + q.y).sort().join("|"));
    if (id) { sockets[m.id] = id; served.add(id); }
  }
  const loose = mods.filter((m) => (MODULE_MAP[m.defId].reader || MODULE_MAP[m.defId].plugs) && !served.has(m.id)).map((m) => m.id);
  return { powerNet, networks, clusters, clusterOf, adjacency: adj, lines, sockets, zones, zoneList, islands, cryo, shaken, loose };
}

export function emptyClusterInfo(): Omit<ClusterInfo, "id" | "label" | "moduleIds" | "computeIds"> {
  return {
    valid: false, issues: [], theoretical: 0, available: 0, memoryBytes: 0, bandwidthBps: 0, latencyUs: 0, precision: 0, hasIo: false, bufferChars: 0, lines: 0, parts: [], cores: [],
    suit: { serial: 1, parallel: 1, memory: 1, bandwidth: 1, latency: 1 }, maxTempC: BALANCE.ambientC, retryRate: 0, invalidRate: 0,
    powerFactor: 0, thermalFactor: 1, stabilityFactor: 1,
  };
}

export function routeKey(r: Pick<Route, "kind" | "a" | "b">): string {
  return r.kind + ":" + (r.a < r.b ? r.a + "|" + r.b : r.b + "|" + r.a);
}

export function cloneLayout(l: Layout): Layout {
  return JSON.parse(JSON.stringify(l));
}
