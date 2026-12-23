import { validNow } from "./quantum";
import { BALANCE, MODULE_MAP, TASK_MAP } from "./content";
import { mainCache } from "./cache";
import { averageInflow, mainFeed } from "./feed";
import { cutZone, peakOn, usedZones } from "./traffic";
import { nextRandom } from "./rng";
import { dynPower, ocRatios, type Game } from "./sim";
import type { Bin, ClusterInfo, DirectiveState, IncidentState, TelegramKind } from "./types";

// Everything that interrupts a quiet facility: tube strain, telegrams with short directives, and the snag that
// wants a quick hand: a moth in the tubes, later a tape running slack.

const TPS = 10;

export const INCIDENTS = {
  strain: { freeDyn: 1.05, gain: 2.1, coolDown: { eco: 2.6, balanced: 1.5, idle: 2.2 }, burnIn: 0.65, tripFee: 250, afterTrip: 30, governorHigh: 88, governorLow: 18 },
  telegram: { ttlSec: 50, gapMin: 140, gapMax: 240 },
  moth: { ttlSec: 24, gapMin: 260, gapMax: 420 },
};

export function freshIncidents(): IncidentState {
  return { nextTelegramTick: 0, telegram: null, directive: null, nextMothTick: 0, moth: null, mothsCaught: 0, directivesDone: 0, directivesFailed: 0, lastKind: null, strainHinted: false };
}

/** Incidents stay quiet until the first contract is delivered, so the tutorial teaches one thing at a time. */
export function incidentsUnlocked(g: Game): boolean {
  return g.state.tasks.completedDefs.includes(g.era.firstTask);
}

/** Cluster output with the clock factored out, so a target is fair whatever profile is running. */
export function nominalOutput(g: Game): number {
  let sum = 0;
  for (const c of g.state.facility.clusters) {
    if (!c.valid) continue;
    const oc = g.clusterProfile(c.id);
    sum += c.available / (oc ? ocRatios(oc).freq : 1);
  }
  return sum;
}

/** Output that no training is waiting for: idle accelerators and everything that serves answers. */
export function servingNow(g: Game): number {
  const busy = new Map<string, number>();
  for (const t of g.activeTasks()) if (t.status === "active" && t.clusterId && TASK_MAP[t.defId].phases[t.phase].sync > 0) busy.set(t.clusterId, (busy.get(t.clusterId) ?? 0) + t.share);
  return g.state.facility.clusters.reduce((a, c) => a + (c.valid ? c.available * Math.max(0, 1 - (busy.get(c.id) ?? 0)) : 0), 0);
}

export function liveOutput(g: Game): number {
  return g.state.facility.clusters.reduce((a, c) => a + (c.valid ? c.available : 0), 0);
}

export function hottest(g: Game): number {
  let t = BALANCE.ambientC;
  for (const [id, r] of Object.entries(g.state.facility.runtime)) {
    const cat = MODULE_MAP[g.state.facility.live.modules[id].defId].category;
    if (cat !== "power" && cat !== "cooling") t = Math.max(t, r.tempC);
  }
  return t;
}

/** Strain change per second for a cluster at its current clock, voltage and temperature. */
export function strainRate(g: Game, c: ClusterInfo): number {
  const S = INCIDENTS.strain;
  const oc = g.clusterProfile(c.id);
  if (!oc) return 0;
  const busy = c.moduleIds.some((id) => g.state.facility.runtime[id]?.busy);
  const dyn = dynPower(oc);
  if (!busy) return -S.coolDown.idle;
  if (dyn <= S.freeDyn) return -(dyn < 0.9 ? S.coolDown.eco : S.coolDown.balanced);
  const heat = Math.min(2, Math.max(0.6, 0.6 + (c.maxTempC - 40) / 50));
  return (dyn - S.freeDyn) * S.gain * heat * (g.hasFeature("burn-in") ? S.burnIn : 1);
}

function advanceStrain(g: Game) {
  const s = g.state, S = INCIDENTS.strain;
  const live = new Set(s.facility.clusters.map((c) => c.id));
  for (const id of Object.keys(s.strain)) if (!live.has(id)) { delete s.strain[id]; delete s.governor[id]; }
  for (const c of s.facility.clusters) {
    if (!c.valid) continue;
    let v = Math.max(0, (s.strain[c.id] ?? 0) + strainRate(g, c) / TPS);
    const bench = s.benchmarks.active?.clusterId === c.id;
    const oc = g.clusterProfile(c.id);
    if (s.governor[c.id] && oc && !bench) {
      if (oc.profile === "boost" && v >= S.governorHigh) g.applyProfile(c.id, "balanced");
      else if (oc.profile === "balanced" && v <= S.governorLow) g.applyProfile(c.id, "boost");
    }
    if (v > 45 && !s.incidents.strainHinted) { s.incidents.strainHinted = true; g.emit("STRAIN_HINT"); }
    if (v >= 100) {
      // the breaker trips: the hottest tube bank goes dark for a moment and the cluster falls back to nominal
      const f = s.facility;
      const bank = c.computeIds.filter((id) => f.live.modules[id].status === "online").sort((a, b) => f.runtime[b].tempC - f.runtime[a].tempC || (a < b ? -1 : 1))[0];
      if (bank) {
        const m = f.live.modules[bank];
        m.status = "shutdown"; m.cooldown = 0; m.startup = MODULE_MAP[m.defId].startupTicks;
        g.spend(S.tripFee);
        s.stats.shutdowns++;
        g.applyProfile(c.id, "balanced");
        g.emit("TUBE_BLOWN", { module: m.defId, id: bank, fee: S.tripFee }, "bad");
      }
      v = S.afterTrip;
    }
    s.strain[c.id] = v;
  }
}

// ---------- telegrams ----------

function schedule(g: Game) {
  const T = INCIDENTS.telegram;
  g.state.incidents.nextTelegramTick = g.state.tick + Math.round((T.gapMin + nextRandom(g.state) * (T.gapMax - T.gapMin)) * TPS);
}

function pickTelegram(g: Game): { kind: TelegramKind; target: number; reward: number; module: string | null } | null {
  const s = g.state;
  const out = nominalOutput(g), heat = hottest(g), power = s.facility.deliveredW;
  const feed = mainFeed(g), money = g.era.money;
  const fits: Record<TelegramKind, boolean> = { rush: out > 200, press: heat > 50, grid: power > 4000, surplus: true, reserve: !!feed, audit: !!feed, demo: !!mainCache(g), flood: s.traffic.demand > 0, upkeep: s.traffic.demand > 0 && !s.traffic.outage && usedZones(g).length > 1, queue: g.era.signature === "sync" && out > 0, proof: g.era.signature === "coherence" && validNow(g) > 0 };
  const pool = g.era.wires.filter((k) => fits[k]).flatMap((k) => (k === "rush" ? [k, k] : [k]));
  const options = pool.filter((k) => k !== s.incidents.lastKind);
  if (!options.length) return null;
  const kind = options[Math.floor(nextRandom(s) * options.length)];
  switch (kind) {
    case "rush": {
      const target = Math.round((out * 1.12) / 10) * 10, pay = g.era.rush[0] + target * g.era.rush[1];
      return { kind, target, reward: Math.round((pay * money) / 50) * 50, module: null };
    }
    case "reserve": return { kind, target: 35, reward: Math.round((900 + averageInflow(g, feed!, 0) * 0.16) / 50) * 50 * money, module: null };
    case "flood": return { kind, target: 95, reward: Math.round((1500 + s.facility.clusters.reduce((a, c) => a + peakOn(g, c.id), 0) * 1.6e-5) / 50) * 50 * money, module: null };
    // customers who want answers now, not a better model later
    case "queue": { const target = Math.round((servingNow(g) + out * 0.3) / 1e9) * 1e9; return { kind, target, reward: Math.round((1200 + target * 4.2e-8) / 50) * 50 * money, module: null }; }
    // somebody wants to see that the answers are right, not that there are many
    case "proof": { const target = Math.min(95, Math.max(50, Math.round((validNow(g) * 100 + 14) / 5) * 5)); return { kind, target, reward: Math.round((2600 + target * 40) / 50) * 50 * money, module: null }; }
    case "upkeep": return { kind, target: 90, reward: 2600 * money, module: null };
    case "demo": return { kind, target: 80, reward: Math.round((400 + out * 0.0004) / 50) * 50 * money, module: null };
    case "audit": return { kind, target: 5, reward: 1100 * money, module: null };
    case "press": return { kind, target: Math.max(44, Math.round(heat - 8)), reward: 600, module: null };
    case "grid": return { kind, target: Math.round((power * 0.8) / 100) * 100, reward: Math.round((400 + power * 0.09) / 50) * 50, module: null };
    case "surplus": {
      const items = g.era.modules.filter((m) => g.isModuleUnlocked(m.id) && (m.category === "compute" || m.category === "memory" || m.category === "io" || m.id === "air-handler") && m.id !== "relay-calculator" && m.id !== "card-reader");
      const m = items[Math.floor(nextRandom(s) * items.length)];
      return { kind, target: 0, reward: Math.round((m.cost * 0.55) / 10) * 10, module: m.id };
    }
  }
}

/** Seconds a directive must hold, the window it has, and whether the hold must be unbroken. */
export const DIRECTIVE_RULES: Record<Exclude<TelegramKind, "surplus">, { need: number; window: number; streak: boolean; rep: number; rd: number }> = {
  rush: { need: 40, window: 150, streak: false, rep: 0.5, rd: 12 },
  press: { need: 30, window: 150, streak: true, rep: 1.5, rd: 0 },
  grid: { need: 45, window: 140, streak: false, rep: 0.5, rd: 0 },
  reserve: { need: 40, window: 150, streak: false, rep: 1, rd: 0 },
  audit: { need: 40, window: 160, streak: true, rep: 1, rd: 10 },
  demo: { need: 30, window: 160, streak: true, rep: 1.5, rd: 10 },
  flood: { need: 35, window: 60, streak: false, rep: 1.5, rd: 8 },
  queue: { need: 40, window: 150, streak: false, rep: 1, rd: 8 },
  proof: { need: 40, window: 160, streak: true, rep: 1, rd: 9 },
  upkeep: { need: 24, window: 60, streak: false, rep: 1, rd: 12 },
};

export function directiveValue(g: Game, d: DirectiveState): number {
  const feed = d.kind === "reserve" || d.kind === "audit" ? g.state.feed.clusters[mainFeed(g) ?? ""] : null;
  switch (d.kind) {
    case "rush": return liveOutput(g);
    case "press": return hottest(g);
    case "grid": return g.state.facility.deliveredW;
    case "reserve": return feed && feed.cap > 0 ? (feed.level / feed.cap) * 100 : 0;
    case "audit": return feed ? feed.waiting * 100 : 100;
    // upkeep only counts while the distributor really is off
    case "upkeep": return g.state.traffic.outage && g.state.tick >= g.state.traffic.outage.from && g.state.traffic.demand > 0 ? (g.state.traffic.served / g.state.traffic.demand) * 100 : 0;
    case "queue": return servingNow(g);
    case "proof": return validNow(g) * 100;
    case "flood": return g.state.traffic.demand > 0 ? (g.state.traffic.served / g.state.traffic.demand) * 100 : 0;
    case "demo": return (g.state.cache[mainCache(g)?.id ?? ""]?.hit ?? 0) * 100;
  }
}

/** Offers that ask for at least the target; the others ask to stay under it. */
export const AT_LEAST: TelegramKind[] = ["rush", "reserve", "demo", "flood", "upkeep", "queue", "proof"];

export function directiveMet(g: Game, d: DirectiveState): boolean {
  const v = directiveValue(g, d);
  // nobody passes an audit of the waiting time with an idle machine
  if (d.kind === "audit" && (g.state.feed.clusters[mainFeed(g) ?? ""]?.need ?? 0) <= 0) return false;
  return AT_LEAST.includes(d.kind) ? v >= d.target : v <= d.target;
}

export function answerTelegram(g: Game, accept: boolean): { ok: true } | { ok: false; reason: string } {
  const s = g.state, I = s.incidents, t = I.telegram;
  if (!t) return { ok: false, reason: "expired" };
  if (accept) {
    if (t.kind === "surplus") {
      if (s.economy.cash - t.reward < g.creditLimit) return { ok: false, reason: "cash" };
      const good = () => 1.03 + nextRandom(s) * 0.07;
      const bin: Bin = { compute: good(), efficiency: good(), thermal: good(), stability: good() };
      s.inventory.items.push({ uid: "inv-" + String(s.inventory.nextUid++).padStart(8, "0"), defId: t.module!, bin });
      g.spend(t.reward);
      g.emit("SURPLUS_BOUGHT", { module: t.module!, cost: t.reward }, "good");
    } else {
      const R = DIRECTIVE_RULES[t.kind];
      I.directive = { kind: t.kind, target: t.target, reward: t.reward, held: 0, need: R.need * TPS, startTick: s.tick, endTick: s.tick + R.window * TPS };
      if (t.kind === "upkeep") { const z = usedZones(g); cutZone(g, z[Math.floor(nextRandom(s) * z.length)], 14, 30, true); }
      g.emit("DIRECTIVE_ACCEPTED", { directive: t.kind }, "info");
    }
  }
  I.telegram = null;
  schedule(g);
  return { ok: true };
}

function advanceTelegrams(g: Game) {
  const s = g.state, I = s.incidents;
  if (I.nextTelegramTick === 0) { I.nextTelegramTick = s.tick + 45 * TPS; return; }
  if (I.telegram && s.tick >= I.telegram.expiresTick) { I.telegram = null; schedule(g); g.emit("TELEGRAM_EXPIRED"); }
  const d = I.directive;
  if (d) {
    const R = DIRECTIVE_RULES[d.kind];
    if (directiveMet(g, d)) d.held++;
    else if (R.streak) d.held = 0;
    if (d.held >= d.need) {
      I.directive = null; I.directivesDone++;
      g.earn(d.reward);
      s.campaign.reputation += R.rep;
      s.research.rd += R.rd;
      g.emit("DIRECTIVE_DONE", { directive: d.kind, pay: d.reward }, "good");
      schedule(g);
    } else if (s.tick >= d.endTick) {
      I.directive = null; I.directivesFailed++;
      g.emit("DIRECTIVE_FAILED", { directive: d.kind }, "warn");
      schedule(g);
    }
    return;
  }
  if (!I.telegram && !s.benchmarks.active && s.tick >= I.nextTelegramTick) {
    const p = pickTelegram(g);
    if (!p) { schedule(g); return; }
    I.lastKind = p.kind;
    I.telegram = { ...p, arrivedTick: s.tick, expiresTick: s.tick + INCIDENTS.telegram.ttlSec * TPS };
    g.emit("TELEGRAM_ARRIVED", { directive: p.kind }, "info");
  }
}

// ---------- the moth ----------

function advanceMoth(g: Game) {
  const s = g.state, I = s.incidents, M = INCIDENTS.moth;
  const next = () => { I.nextMothTick = s.tick + Math.round((M.gapMin + nextRandom(s) * (M.gapMax - M.gapMin)) * TPS); };
  if (I.nextMothTick === 0) { I.nextMothTick = s.tick + 150 * TPS; return; }
  if (I.moth) {
    const m = s.facility.live.modules[I.moth.moduleId];
    if (!m || m.status !== "online" || s.benchmarks.active) { I.moth = null; next(); return; }
    if (s.tick >= I.moth.landTick) {
      m.status = "shutdown"; m.cooldown = 0; m.startup = MODULE_MAP[m.defId].startupTicks;
      I.moth = null; next();
      g.emit("MOTH_LANDED", { module: m.defId, id: m.id }, "warn");
    }
    return;
  }
  if (s.tick < I.nextMothTick || s.benchmarks.active) return;
  const lit = Object.values(s.facility.live.modules).filter((m) => g.era.snagOn.includes(m.defId) && m.status === "online").sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!lit.length) { next(); return; }
  const m = lit[Math.floor(nextRandom(s) * lit.length)];
  I.moth = { moduleId: m.id, bornTick: s.tick, landTick: s.tick + M.ttlSec * TPS };
  g.emit("MOTH_SPOTTED", { module: m.defId }, "info");
}

export function catchMoth(g: Game): { ok: true } | { ok: false; reason: string } {
  const s = g.state, I = s.incidents;
  if (!I.moth) return { ok: false, reason: "no-change" };
  I.moth = null;
  I.mothsCaught++;
  I.nextMothTick = s.tick + Math.round((INCIDENTS.moth.gapMin + nextRandom(s) * (INCIDENTS.moth.gapMax - INCIDENTS.moth.gapMin)) * TPS);
  s.research.rd += 10;
  g.emit("MOTH_CAUGHT", { rd: 10 }, "good");
  g.unlock(g.era.snagAward);
  return { ok: true };
}

export function advanceIncidents(g: Game) {
  if (!incidentsUnlocked(g)) return;
  if (g.era.signature === "strain") advanceStrain(g);
  advanceTelegrams(g);
  advanceMoth(g);
}
