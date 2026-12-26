// Checks the rules of programs, the drum and the change of era: npx tsx tools/programs.ts
import { strict as assert } from "node:assert";
import { MODULES, TASKS } from "../src/sim/content";
import { solidGame, startSolidEra } from "../src/sim/era";
import { gameDate } from "../src/sim/format";
import { arrangement, assemble, bestTurns, coreRoom, DRUM, drumMap, install, moveCard, programSpeed, readyAt, rings, ROUTINES, ROUTINE_MAP, setCore, turnProgram, turnsFor } from "../src/sim/programs";
import { endPrologue } from "../src/sim/prologue";
import { Game } from "../src/sim/sim";
import type { RoutineId } from "../src/sim/types";

let seed = 7;
const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const check = (name: string, fn: () => void) => { fn(); console.log("ok  " + name); };
const ALL = ROUTINES.map((r) => r.id);
const build = (g: Game, ...parts: [string, number, number][]) => { g.enterDesign(); for (const [d, x, y] of parts) assert.deepEqual(g.placeModule(d, x, y, 0).ok, true, d); g.autoRoute(); assert(g.applyDesign().ok); g.step(80); };
/** Every card has a place of its own, inside the rings that exist. */
const sane = (g: Game) => { const lib = g.state.library, n = ALL.reduce((a, id) => a + (lib.cards[id]?.length ?? 0), 0); assert.equal(drumMap(lib).size, n); for (const id of ALL) for (const p of lib.cards[id] ?? []) assert(p >= 0 && p < rings(g) * DRUM); };

check("an untouched program needs one turn for every card", () => {
  const g = solidGame("a"); install(g, ALL); sane(g);
  for (const r of ROUTINES) assert.equal(turnsFor(r.id, g.state.library.cards[r.id]!), r.steps.length);
});

check("following the green frame leads to the best result on an empty drum", () => {
  for (const id of ALL) {
    const g = solidGame("b"); install(g, [id]);
    for (let i = 1; i < ROUTINE_MAP[id].steps.length; i++) { let p = readyAt(g, id, i); while (drumMap(g.state.library).has(p) && g.state.library.cards[id]!.slice(0, i).includes(p)) p = (p + 1) % DRUM; moveCard(g, id, i, p); }
    assert.equal(turnsFor(id, g.state.library.cards[id]!), bestTurns(id), id); assert.equal(programSpeed(g, id), 1);
  }
});

check("5,000 random moves never lose a card, and a turn is always whole", () => {
  const g = solidGame("c"); build(g, ["magnetic-drum", 17, 10], ["magnetic-drum", 19, 10]); assert.equal(rings(g), 2); install(g, ALL);
  for (let k = 0; k < 5000; k++) {
    const id = ALL[rnd(ALL.length)], own = g.state.library.cards[id]!;
    if (rnd(4)) moveCard(g, id, rnd(own.length), rnd(rings(g) * DRUM)); else turnProgram(g, id, rnd(9) - 4);
    const n = turnsFor(id, g.state.library.cards[id]!);
    assert(Number.isInteger(n) && n >= bestTurns(id));
  }
  sane(g);
});

check("the Assembler never makes a program slower and leaves the others alone", () => {
  const g = solidGame("d"); install(g, ALL); g.debug("research all");
  for (let k = 0; k < 60; k++) {
    for (let i = 0; i < 25; i++) { const id = ALL[rnd(ALL.length)]; moveCard(g, id, rnd(g.state.library.cards[id]!.length), rnd(DRUM)); }
    const id = ALL[rnd(ALL.length)], before = structuredClone(g.state.library.cards), ok = assemble(g, id).ok;
    assert(turnsFor(id, g.state.library.cards[id]!) <= turnsFor(id, before[id]!) && (ok || turnsFor(id, arrangement(g.state.library, id, 1)) >= turnsFor(id, before[id]!)));
    for (const o of ALL) if (o !== id) assert.deepEqual(g.state.library.cards[o], before[o]);
    sane(g);
  }
});

check("taking a drum out moves its cards to the other one", () => {
  const g = solidGame("e"); build(g, ["magnetic-drum", 17, 10], ["magnetic-drum", 19, 10]); install(g, ALL);
  for (const id of ALL) g.state.library.cards[id]!.forEach((_, i) => moveCard(g, id, i, DRUM + rnd(DRUM)));
  g.enterDesign(); g.removeModule(Object.values(g.state.design!.draft.modules).filter((m) => m.defId === "magnetic-drum")[1].id); assert(g.applyDesign().ok);
  assert.equal(rings(g), 1); sane(g);
});

check("core memory holds one program for each unit, and lets go when it is removed", () => {
  const g = solidGame("f"); install(g, ALL); g.debug("research all"); assert.equal(setCore(g, "grid", true).ok, false);
  g.debug("cash add 90000"); build(g, ["core-memory", 17, 10]); assert.equal(coreRoom(g), 1);
  assert(setCore(g, "grid", true).ok); assert.equal(programSpeed(g, "grid"), 1); assert.deepEqual(setCore(g, "sort", true), { ok: false, reason: "core-full" });
  g.enterDesign(); g.removeModule(Object.values(g.state.design!.draft.modules).find((m) => m.defId === "core-memory")!.id); assert(g.applyDesign().ok);
  assert(programSpeed(g, "grid") < 1);
});

check("the new era keeps cash, machines, research and running services", () => {
  const g = new Game(), s = g.state; endPrologue(g, true); assert.equal(startSolidEra(g).ok, false);
  assert(!g.isModuleUnlocked("magnetic-drum") && !g.isModuleUnlocked("partition"));
  g.skipTutorial(); g.step(100); s.tasks.completedDefs.push("task-weather-pilot"); g.reconcileOffers(); assert(g.acceptTask("task-census").ok);
  g.debug("research all"); g.debug("reveal"); const cash = s.economy.cash, mods = Object.keys(s.facility.live.modules).length;
  assert(startSolidEra(g).ok); g.step(30);
  assert(Math.abs(s.economy.cash - cash) < 50 && Object.keys(s.facility.live.modules).length === mods && s.research.status["res-multiplier"] === "completed");
  assert.equal(gameDate(s).year, 1949); assert(s.tasks.offers.length > 5 && s.tasks.offers.every((id) => TASKS.find((d) => d.id === id)!.era === "transistor"));
  assert.equal(g.activeTasks()[0].defId, "task-census"); g.step(1300); assert(g.activeTasks()[0].windowsPaid + g.activeTasks()[0].windowsMissed > 0);
  assert.equal(s.museum.length, 1);
});

check("a contract without a drum waits, and starts when there is one", () => {
  const g = solidGame("h"), s = g.state; assert(g.acceptTask("job-bakery").ok); g.step(20); assert.equal(s.tasks.instances[0].blocked, "no-store");
  build(g, ["magnetic-drum", 5, 3]); assert(s.tasks.instances[0].delivered > 100);
});

check("3,000 careless actions break nothing", () => {
  const g = solidGame("i"), s = g.state; g.debug("research all"); g.debug("rep 90"); g.debug("cash add 3000000");
  for (let k = 0; k < 3000; k++) {
    const mods = Object.keys((s.design?.draft ?? s.facility.live).modules), cl = s.facility.clusters[rnd(Math.max(1, s.facility.clusters.length))]?.id, id = ALL[rnd(6)] as RoutineId;
    switch (rnd(14)) {
      case 0: g.enterDesign(); break;
      case 1: case 2: case 3: if (s.design) g.placeModule(MODULES[rnd(MODULES.length)].id, rnd(24), rnd(16), ([0, 90, 180, 270] as const)[rnd(4)]); break;
      case 4: if (s.design && mods.length > 12) g.removeModule(mods[rnd(mods.length)]); break;
      case 5: if (s.design) g.autoRoute(); break;
      case 6: if (s.design) { if (rnd(4)) g.applyDesign(); else g.cancelDesign(); } break;
      case 7: if (s.tasks.offers.length) g.acceptTask(s.tasks.offers[rnd(s.tasks.offers.length)], cl); break;
      case 8: if (cl) g.setClusterProfile(cl, (["eco", "balanced", "boost"] as const)[rnd(3)]); break;
      case 9: if (s.library.cards[id]) moveCard(g, id, rnd(s.library.cards[id]!.length), rnd(rings(g) * DRUM)); else install(g, [id]); break;
      case 10: setCore(g, id, !!rnd(2)); break;
      case 11: if (g.activeTasks().length) g.abandonTask(g.activeTasks()[0].id); break;
      case 12: if (cl) g.startBenchmark(rnd(2) ? "bench-solid" : "bench-suite", cl); break;
      default: g.step(rnd(60)); g.drainEvents();
    }
    assert(Number.isFinite(s.economy.cash) && Number.isFinite(s.facility.usefulTotal) && s.facility.temps.every(Number.isFinite)); sane(g);
  }
});
console.log("all rules hold");
