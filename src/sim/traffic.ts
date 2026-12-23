import { MODULE_MAP, TASK_MAP } from "./content";
import { nextRandom } from "./rng";
import type { Game } from "./sim";
import type { ClusterInfo, TaskDef, TrafficState } from "./types";

// Visitors come in waves, and what nobody answers is lost. Racks hang on distributors: everything fed by the same
// one goes dark together. The question of this era is how much to keep in reserve, and where to put it.

const TPS = 10;
export const TRAFFIC = {
  day: 120, // seconds from one busy hour to the next
  night: 0.42, // share of the peak that is left in the quietest moment
  flood: 1.7, // what a front page does to the traffic
  outage: { gapMin: 210, gapMax: 330, sec: 26, warn: 12 },
  good: 0.985, // share of a window's visitors that has to be answered for full marks
  poor: 0.9,
};
export const freshTraffic = (): TrafficState => ({ outage: null, nextOutage: 0, demand: 0, served: 0, smooth: 1, history: [], survived: 0 });

/** Visitors of a service right now, as compute. Each service has its busy hour at a different time. */
export function demandOf(g: Game, d: TaskDef): number {
  if (!d.wave) return d.slaFlops;
  const at = g.state.tick / (TRAFFIC.day * TPS) + d.sort * 0.17, wave = 0.5 - 0.5 * Math.cos(at * Math.PI * 2);
  return d.slaFlops * (1 - d.wave * (1 - TRAFFIC.night) * (1 - wave)) * (g.state.incidents.directive?.kind === "flood" ? TRAFFIC.flood : 1);
}

/** The distributor a part hangs on, and everything else that hangs on it. */
export const zoneOf = (g: Game, id: string): string | null => g.topology().zones[id] ?? null;
export const zoneLabel = (g: Game, zone: string): string => String(g.topology().zoneList.indexOf(zone) + 1);
/** Distributors that something depends on. */
export function usedZones(g: Game): string[] {
  const { zones, zoneList } = g.topology(), mods = g.state.facility.live.modules, used = new Set(Object.entries(zones).filter(([id]) => mods[id] && MODULE_MAP[mods[id].defId].dataNode).map(([, z]) => z));
  return zoneList.filter((z) => used.has(z));
}
export const isDark = (g: Game, id: string): boolean => { const o = g.state.traffic.outage; return !!o && g.state.tick >= o.from && g.topology().zones[id] === o.zone; };

/** What is left of a cluster's speed if this distributor fails: nothing at all without a control unit, storage or gateway elsewhere. */
export function withoutZone(g: Game, c: ClusterInfo, zone: string): number {
  const { zones } = g.topology(), mods = g.state.facility.live.modules, rest = c.moduleIds.filter((id) => zones[id] !== zone).map((id) => MODULE_MAP[mods[id].defId]);
  const all = c.moduleIds.reduce((a, id) => a + MODULE_MAP[mods[id].defId].computeFlops, 0);
  const alive = rest.some((d) => d.category === "control") && rest.some((d) => d.memoryBytes > 0) && (!c.moduleIds.some((id) => mods[id].defId === "gateway") || rest.some((d) => d.id === "gateway"));
  return alive && all > 0 ? rest.reduce((a, d) => a + d.computeFlops, 0) / all : 0;
}
/** The worst failure a cluster can suffer: which distributor, and the share of its speed that survives. */
export function worstCase(g: Game, c: ClusterInfo): { zone: string | null; left: number } {
  const { zones } = g.topology(), list = [...new Set(c.moduleIds.map((id) => zones[id]).filter((z): z is string => !!z))].sort();
  return list.map((zone) => ({ zone, left: withoutZone(g, c, zone) })).sort((a, b) => a.left - b.left)[0] ?? { zone: null, left: 0 };
}

const waves = (g: Game) => g.activeTasks().filter((t) => t.status === "active" && TASK_MAP[t.defId].wave > 0);
/** Peak traffic of the services on a cluster. */
export const peakOn = (g: Game, clusterId: string) => waves(g).filter((t) => t.clusterId === clusterId).reduce((a, t) => a + TASK_MAP[t.defId].slaFlops, 0);

export function cutZone(g: Game, zone: string, delay: number, sec: number, planned: boolean) {
  const s = g.state;
  s.traffic.outage = { zone, from: s.tick + delay * TPS, until: s.tick + (delay + sec) * TPS, planned, hurt: false };
}

export function advanceTraffic(g: Game) {
  const s = g.state, T = s.traffic;
  if (g.era.signature !== "traffic") return;
  const plan = () => { T.nextOutage = s.tick + Math.round((TRAFFIC.outage.gapMin + nextRandom(s) * (TRAFFIC.outage.gapMax - TRAFFIC.outage.gapMin)) * TPS); };
  const o = T.outage;
  if (o) {
    if (s.tick === o.from) g.emit("OUTAGE_STARTED", { zone: zoneLabel(g, o.zone) }, o.planned ? "warn" : "bad");
    if (!s.facility.live.modules[o.zone] || s.tick >= o.until) {
      T.outage = null;
      if (s.tick >= o.until) {
        if (!o.hurt && waves(g).length) { T.survived++; g.unlock("nobody-noticed"); s.research.rd += 8; }
        g.emit("OUTAGE_ENDED", { zone: zoneLabel(g, o.zone), ok: o.hurt ? 0 : 1 }, o.hurt ? "warn" : "good");
      }
      plan();
    }
  } else if (s.tasks.completedDefs.includes(g.era.firstTask) && !s.benchmarks.active) {
    if (!T.nextOutage) T.nextOutage = s.tick + 150 * TPS;
    else if (s.tick >= T.nextOutage) {
      const list = usedZones(g);
      if (list.length) {
        cutZone(g, list[Math.floor(nextRandom(s) * list.length)], g.hasFeature("early-warning") ? TRAFFIC.outage.warn : 0.1, TRAFFIC.outage.sec, false);
        if (g.hasFeature("early-warning")) g.emit("OUTAGE_WARNING", { zone: zoneLabel(g, T.outage!.zone) }, "warn");
      } else plan();
    }
  }
}

/** Books the visitors of this tick; called once the services have been served. */
export function bookTraffic(g: Game, demand: number, served: number) {
  const T = g.state.traffic, share = demand > 0 ? served / demand : 1;
  T.demand = demand; T.served = served;
  T.smooth += (share - T.smooth) * 0.05;
  if (T.outage && g.state.tick >= T.outage.from && share < TRAFFIC.poor) T.outage.hurt = true;
  if (g.state.tick % 5 === 0) { T.history.push([Math.round(demand), Math.round(served)]); if (T.history.length > 180) T.history.shift(); }
}
