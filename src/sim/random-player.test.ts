import { expect, it } from "vitest";
import { ERAS } from "./content";
import { answerTelegram, catchMoth } from "./incidents";
import { endPrologue } from "./prologue";
import { QUANTUM, setCorrection, setPieces } from "./quantum";
import { Game, newGameState } from "./sim";
import { stepsOf } from "./tutorial";
import type { OcProfile, Rotation } from "./types";

// Somebody who presses everything: nothing they do may break the game, however little sense it makes.

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];
function broken(v: unknown, path = ""): string | null {
  if (typeof v === "number") return Number.isFinite(v) ? null : path + " = " + v;
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { const b = broken(x, path + "." + k); if (b) return b; }
  return null;
}

it.each(ERAS.flatMap((e) => [1, 2, 3].map((n) => [e.id, n] as const)))("%s survives random player %i", (id, seed) => {
  let r = seed * 7919 + id.length * 104729;
  const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; }, pick = <T,>(l: readonly T[]): T | undefined => l[Math.floor(rnd() * l.length)];
  const era = ERAS.find((e) => e.id === id)!, g = new Game(newGameState("random" + seed, "Test", era)), s = g.state;
  endPrologue(g, true);
  s.economy.cash = era.budget * (seed === 3 ? 1 : 60);
  if (seed === 2) for (const k of era.research) if (k.id !== era.capstone) s.research.status[k.id] = "completed";
  s.campaign.reputation = seed * 9;
  for (let turn = 0; turn < 130; turn++) {
    const c = pick(s.facility.clusters), dice = rnd();
    if (dice < 0.22) {
      g.enterDesign();
      if (rnd() < 0.3 && s.design) { const m = pick(Object.values(s.design.draft.modules)); if (m) g.removeModule(m.id); }
      for (let i = 0; i < 7; i++) g.placeModule(pick(era.modules)!.id, Math.floor(rnd() * 26) - 1, Math.floor(rnd() * 18) - 1, pick([0, 90, 180, 270] as Rotation[])!);
      if (rnd() < 0.6) while (g.autoRoute().ok);
      g.previewApply(); g.draftTopology();
      if (rnd() < 0.85) g.applyDesign(); else g.cancelDesign();
      if (s.design) g.cancelDesign();
    } else if (dice < 0.42) { const o = pick(s.tasks.offers); if (o) { g.predictTask(o, c?.id); g.acceptTask(o, rnd() < 0.5 ? c?.id : undefined); } }
    else if (dice < 0.5) { const t = pick(g.activeTasks()); if (t) g.abandonTask(t.id); }
    else if (dice < 0.62 && c) g.setClusterProfile(c.id, pick(PROFILES)!, 0.6 + rnd() * 0.9, 0.7 + rnd() * 0.6);
    else if (dice < 0.7) g.startResearch(pick(era.research)!.id, rnd());
    else if (dice < 0.76 && c) g.startBenchmark(pick(era.benchmarks)!.id, c.id);
    else if (dice < 0.8) g.cancelBenchmark();
    else if (dice < 0.86) answerTelegram(g, rnd() < 0.7);
    else if (dice < 0.9) catchMoth(g);
    else if (dice < 0.96 && c) { setPieces(g, c.id, pick(QUANTUM.pieces)!); setCorrection(g, c.id, rnd() < 0.5); }
    else g.debug(pick(["moth", "telegram", "outage", "thermal stress 20", "task complete", "research finish"])!);
    for (const step of stepsOf(g)) { step.done(g); if (typeof step.targets === "function") step.targets(g); }
    g.step(Math.floor(rnd() * 60)); g.settle(); g.drainEvents();
    if (turn % 20 === 0) expect(broken(s)).toBeNull();
  }
  expect(broken(s)).toBeNull();
  // what they left behind can be saved, and goes on the same way
  const twin = new Game(JSON.parse(JSON.stringify(s)));
  g.step(200); twin.step(200);
  expect(twin.state.economy.cash).toBeCloseTo(s.economy.cash, 4);
  expect(twin.state.rngState).toBe(s.rngState);
}, 20000);
