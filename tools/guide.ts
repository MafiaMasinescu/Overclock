// The guide has to point at the right thing, also when the player does things in another order or takes them back.
// Run: npx tsx tools/guide.ts
import assert from "node:assert/strict";
import { RESEARCH, TASK_MAP } from "../src/sim/content";
import { solidGame } from "../src/sim/era";
import { install, moveCard, readyAt, ROUTINE_MAP, turns } from "../src/sim/programs";
import { Game, newGameState } from "../src/sim/sim";
import { endPrologue } from "../src/sim/prologue";
import { guide, guidedResearch, stepsOf } from "../src/sim/tutorial";

const at = (g: Game) => { const v = guide(g)!; return { step: stepsOf(g)[v.step].id, memo: v.memo, first: v.targets.find((x) => !/-apply$|^leave-design$/.test(x)) ?? null, targets: v.targets }; };
const show = (g: Game, step: string, memo: string, first: string | null) => { const v = at(g); assert.deepEqual({ step: v.step, memo: v.memo, first: v.first }, { step, memo, first }); };
const add = (g: Game, id: string, x: number, y: number) => { g.enterDesign(); assert(g.placeModule(id, x, y, 0).ok, id); g.autoRoute(); assert(g.applyDesign().ok, "apply " + id); g.step(130); };
const drop = (g: Game, id: string) => { g.enterDesign(); for (const m of Object.values(g.state.design!.draft.modules)) if (m.defId === id) g.removeModule(m.id); assert(g.applyDesign().ok); g.step(130); };
const carried = (g: Game, id: string) => g.state.tasks.instances.push({ id: "old-" + id, defId: id, status: "active", phase: 0, phaseOps: 0, totalOps: 0, acceptedTick: 0, deadlineTick: null, clusterId: g.state.facility.clusters[0].id, share: 0, weight: 1, delivered: 0, breakdown: null, blocked: null, windowStart: g.state.tick, windowOk: false, windowsPaid: 0, windowsMissed: 0, earned: 0, atRisk: false, etaTicks: null });
const arrange = (g: Game) => { install(g, ["sum"]); for (let i = 1; i < ROUTINE_MAP.sum.steps.length; i++) moveCard(g, "sum", i, readyAt(g, "sum", i)); assert.equal(turns(g, "sum"), 1); };
const until = (g: Game, ok: () => boolean) => { for (let i = 0; i < 40000 && !ok(); i++) g.step(1); assert(ok()); g.step(3); };

// ---------- 1949, with contracts of the first era still running ----------
{
  const g = solidGame("guide");
  g.state.economy.cash = 60000;
  carried(g, "task-census"); carried(g, "task-actuarial");
  show(g, "s-drum", "s-drum", "catalog-magnetic-drum");
  add(g, "magnetic-drum", 8, 4);
  // both slots are taken, and the program is written before the contract is accepted
  show(g, "s-accept", "slots-full", "task-task-census");
  arrange(g); g.step(20);
  show(g, "s-accept", "slots-full", "task-task-census");
  assert(g.abandonTask("old-task-census").ok); g.step(3);
  show(g, "s-accept", "s-accept", "offer-job-bakery");
  assert(g.acceptTask("job-bakery").ok); g.step(3);
  show(g, "s-deliver", "s-deliver", "task-job-bakery");
  // without a drum the bakery stands still, so the drum comes first again
  drop(g, "magnetic-drum");
  show(g, "s-drum", "s-drum", "catalog-magnetic-drum");
  add(g, "magnetic-drum", 8, 4);
  show(g, "s-deliver", "s-deliver", "task-job-bakery");
  until(g, () => g.state.tasks.completedDefs.includes("job-bakery"));

  // research: only the right project counts, and one at a time
  const point = "sol-point-contact";
  show(g, "s-research", "s-research", "research-start-" + point);
  assert.equal(guidedResearch(g), point);
  g.state.research.rd = 20;
  show(g, "s-research", "lab-short", null);
  g.state.research.rd = 400;
  assert(g.startResearch("sol-assembler").ok); g.step(5);
  show(g, "s-research", "lab-busy", null);
  g.cancelResearch(); g.step(5);
  show(g, "s-research", "s-research", "research-start-" + point);
  assert(g.startResearch(point).ok); g.step(5);
  show(g, "s-board", "s-board", "research-mini");
  g.cancelResearch(); g.step(5);
  show(g, "s-research", "s-research", "research-start-" + point);
  assert(g.startResearch("sol-assembler").ok); g.step(5);
  show(g, "s-research", "lab-busy", null);
  g.cancelResearch(); assert(g.startResearch(point, 1).ok);
  until(g, () => g.isModuleUnlocked("germanium-board"));
  assert.equal(at(g).targets.includes("catalog-germanium-board"), true);
  add(g, "germanium-board", 17, 6);
  assert.equal(at(g).step, "s-cool");
  drop(g, "germanium-board");
  assert.equal(at(g).step, "s-board");
}

// ---------- the same in the first era ----------
{
  const g = new Game(newGameState("guide-tube"));
  endPrologue(g, true);
  g.state.tutorial.step = stepsOf(g).findIndex((s) => s.id === "start-research");
  g.state.tasks.completedDefs.push("task-weather-pilot"); g.state.research.rd = 200; g.state.economy.cash = 20000;
  show(g, "start-research", "start-research", "research-start-res-modular-chassis");
  assert(g.startResearch("res-tube-burn-in").ok); g.step(5);
  show(g, "start-research", "lab-busy", null);
  g.cancelResearch(); assert(g.startResearch("res-modular-chassis").ok); g.step(5);
  show(g, "save-blueprint", "save-blueprint", "research-mini");
  g.cancelResearch(); g.step(5);
  show(g, "start-research", "start-research", "research-start-res-modular-chassis");
}

// ---------- careless players: whatever they do, the guide has an answer that can be followed ----------
let seed = 7, seen = new Set<string>();
const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
for (let run = 0; run < 12; run++) {
  const g = solidGame("careless" + run);
  g.state.economy.cash = 90000; g.state.research.rd = 300;
  if (run % 2) carried(g, "task-census");
  if (run % 3 === 0) carried(g, "task-actuarial");
  for (let i = 0; i < 90; i++) {
    const s = g.state, open = RESEARCH.filter((r) => g.researchStatus(r.id) === "available"), jobs = g.activeTasks();
    switch (rnd(9)) {
      case 0: if (!s.facility.live.modules || !Object.values(s.facility.live.modules).some((m) => m.defId === "magnetic-drum")) { g.enterDesign(); g.placeModule("magnetic-drum", 8, 4, 0); g.autoRoute(); if (!g.applyDesign().ok) g.cancelDesign(); } break;
      case 1: g.enterDesign(); for (const m of Object.values(s.design?.draft.modules ?? {})) if (m.defId === "magnetic-drum" && rnd(3) === 0) g.removeModule(m.id); g.applyDesign(); break;
      case 2: g.acceptTask("job-bakery"); break;
      case 3: if (jobs.length) g.abandonTask(jobs[rnd(jobs.length)].id); break;
      case 4: if (open.length) g.startResearch(open[rnd(open.length)].id, 0.5); break;
      case 5: if (rnd(2)) g.cancelResearch(); break;
      case 6: arrange(g); break;
      default: g.step(rnd(300));
    }
    g.step(2);
    const v = guide(g);
    if (!v) { assert(s.tutorial.done); break; }
    seen.add(v.memo);
    const active = s.research.active?.id;
    // nothing on the Research page is marked while the lab works, and never a project nobody asked for
    if (active) assert(!v.targets.some((x) => x.startsWith("rail-research") || x.startsWith("research-start")), v.memo + " " + active);
    if (v.memo === "s-deliver") assert(g.activeTasks().some((t) => TASK_MAP[t.defId].id === "job-bakery"));
    if (v.memo === "s-accept") assert(g.activeTasks().length < s.tasks.slots);
  }
}
console.log("guide: all rules hold; careless players saw", [...seen].join(", "));
