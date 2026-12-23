import { expect, it } from "vitest";
import { MODULE_MAP, TASK_MAP } from "./content";
import { MAINFRAME_ERA } from "./eras/mainframe";
import { endPrologue } from "./prologue";
import { Game, newGameState } from "./sim";
import type { Rotation } from "./types";

type Part = [string, number, number, Rotation?];
const HEAD: Part[] = [["regulated-supply", 1, 6], ["batch-console", 3, 6], ["core-memory", 3, 7], ["discrete-processor", 5, 6]];

/** A hall of the second era with everything researched and money to burn. */
function hall(parts: Part[], research: string[] = MAINFRAME_ERA.research.map((r) => r.id).filter((id) => id === "res-random-access" || id === "res-buffering" || id === "res-integrated" || id === "res-time-sharing")) {
  const g = new Game(newGameState("feed", "Test", MAINFRAME_ERA)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true;
  s.economy.cash = 1e8; s.campaign.reputation = 99;
  for (const id of research) s.research.status[id] = "completed";
  g.enterDesign();
  for (const [d, x, y, r] of parts) { const p = g.placeModule(d, x, y, r ?? 0); if (!p.ok) throw new Error(`${d} at ${x},${y}: ${p.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
  for (const m of Object.values(s.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 };
  g.step(100);
  return g;
}
/** Average output of a contract over some minutes. */
function pace(g: Game, task: string, seconds = 240) {
  const id = (g.acceptTask(task) as { id: string }).id, t = g.state.tasks.instances.find((x) => x.id === id)!;
  let sum = 0;
  for (let i = 0; i < seconds * 10; i++) { g.step(1); sum += t.delivered; if (TASK_MAP[task].category !== "service") t.phaseOps = 0; }
  return sum / (seconds * 10);
}
const tape = (x: number, y: number): Part => ["tape-drive", x, y];
const channel = (x: number, y: number): Part => ["io-channel", x, y];

it("one reel leaves the processor waiting while it rewinds, two on the same channel do not", () => {
  const one = pace(hall([...HEAD, channel(7, 6), tape(8, 6)]), "task-payroll");
  const two = pace(hall([...HEAD, channel(7, 6), tape(8, 6), tape(7, 4)]), "task-payroll");
  expect(one).toBeLessThan(two * 0.92);
  expect(two).toBeGreaterThan(39000);
});

it("a channel serves two readers and moves one at a time; a third is left out", () => {
  const g = hall([...HEAD, channel(7, 6), tape(8, 6), tape(7, 4), tape(7, 8)]), topo = g.topology();
  expect(Object.values(topo.lines)[0][0].readers).toHaveLength(2);
  expect(topo.loose).toHaveLength(1);
  pace(g, "task-payroll", 20);
  expect(Object.values(g.state.feed.clusters)[0].inflow).toBeLessThanOrEqual(3000);
});

it("Boost asks for more data than one channel brings", () => {
  const run = (parts: Part[]) => { const g = hall([...parts, ["chilled-air", 4, 3]]); g.setClusterProfile(g.state.facility.clusters[0].id, "boost"); return pace(g, "task-census-tapes"); };
  const single: Part[] = [...HEAD, channel(7, 6), tape(8, 6), tape(7, 4)];
  const a = run(single), b = run([...single, channel(5, 8), tape(6, 8), tape(4, 8)]);
  expect(b).toBeGreaterThan(a * 1.2);
});

it("records asked for in any order need a disk", () => {
  const onTape = hall([...HEAD, channel(7, 6), tape(8, 6), tape(7, 4)]);
  expect(onTape.predictTask("task-reservations").warnings).toContain("needs-disk-file");
});

it("no single hall is the best at everything", () => {
  const readers = hall([...HEAD, ["discrete-processor", 5, 4], channel(7, 6), tape(8, 6), tape(7, 4), channel(5, 8), tape(6, 8), tape(4, 8), ["chilled-air", 1, 3]]);
  const thinkers = hall([...HEAD, ["discrete-processor", 5, 4], ["discrete-processor", 7, 4], ["discrete-processor", 7, 6], channel(5, 8), tape(6, 8), ["chilled-air", 2, 3], ["regulated-supply", 1, 9]]);
  const askers = hall([...HEAD, ["core-memory", 3, 5], ["integrated-processor", 5, 4], channel(7, 6), ["disk-file", 8, 6], ["terminal", 3, 8], ["chilled-air", 2, 2], ["regulated-supply", 1, 9]]);
  const halls = { readers, thinkers, askers }, wins: Record<string, string> = {};
  for (const id of ["task-payroll", "task-census-tapes", "task-orbit", "task-bridge", "task-reservations", "task-time-sharing"]) {
    const perCost = Object.entries(halls).map(([name, g]) => {
      const cost = Object.values(g.state.facility.live.modules).reduce((a, m) => a + MODULE_MAP[m.defId].cost, 0), p = g.predictTask(id);
      return { name, v: p.breakdown.useful / cost };
    }).sort((a, b) => b.v - a.v);
    wins[id] = perCost[0].v > 0 ? perCost[0].name : "-";
  }
  expect(new Set(Object.values(wins))).toEqual(new Set(["readers", "thinkers", "askers"]));
});
