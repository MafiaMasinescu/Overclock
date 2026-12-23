import { expect, it } from "vitest";
import { MODULE_MAP } from "./content";
import { PERSONAL_ERA } from "./eras/personal";
import { endPrologue } from "./prologue";
import { Game, newGameState } from "./sim";
import type { Rotation } from "./types";

type Part = [string, number, number, Rotation?];
/** Supply, controller and memory around a board at 6,6; its fast socket is on the right, at 8,6. */
const desk = (board = "cisc-board", ram = 1): Part[] => [["switching-supply", 4, 6], ["bus-controller", 5, 6], [board, 6, 6], ...Array.from({ length: ram }, (_, i): Part => ["dram-board", 6, 5 - i])];

function bench(parts: Part[]) {
  const g = new Game(newGameState("cache", "Test", PERSONAL_ERA)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true; s.economy.cash = 1e7; s.campaign.reputation = 99; s.tasks.completedDefs = ["task-invoices"];
  for (const r of PERSONAL_ERA.research) if (r.unlocksModules.length) s.research.status[r.id] = "completed";
  g.enterDesign();
  for (const [d, x, y, rot] of parts) { const p = g.placeModule(d, x, y, rot ?? 0); if (!p.ok) throw new Error(`${d} at ${x},${y}: ${p.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
  for (const m of Object.values(s.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 };
  g.step(100);
  return g;
}
const useful = (g: Game, task: string) => g.predictTask(task).breakdown.useful;

it("a cache in the socket pays for work that comes back to the same data, a coprocessor for real numbers", () => {
  const plain = bench(desk()), cache = bench([...desk(), ["sram-cache", 8, 6]]), fpu = bench([...desk(), ["math-coprocessor", 8, 6]]);
  expect(useful(cache, "task-invoices")).toBeGreaterThan(useful(plain, "task-invoices") * 1.6);
  expect(useful(fpu, "task-invoices")).toBeCloseTo(useful(plain, "task-invoices"), 0);
  expect(useful(fpu, "task-house-plans")).toBeGreaterThan(useful(cache, "task-house-plans") * 1.4);
});

it("the socket is on the right of the board and turns with it", () => {
  const beside = bench([...desk(), ["sram-cache", 8, 8]]);
  expect(beside.topology().loose).toHaveLength(1);
  expect(Object.keys(beside.topology().sockets)).toHaveLength(0);
  const turned = bench([["switching-supply", 4, 6], ["bus-controller", 5, 6], ["cisc-board", 6, 6, 90], ["dram-board", 6, 5], ["sram-cache", 6, 8, 90]]);
  expect(Object.keys(turned.topology().sockets)).toHaveLength(1);
});

it("two programs on one machine keep emptying its cache; two machines do not", () => {
  const one = bench([...desk("cisc-board", 2), ["sram-cache", 8, 6]]), hits = (g: Game) => Object.values(g.state.cache).reduce((a, c) => a + c.hit, 0);
  one.acceptTask("task-bookkeeping");
  let alone = 0; for (let i = 0; i < 600; i++) { one.step(1); if (i > 200) alone += hits(one); }
  one.acceptTask("task-what-if");
  let both = 0; for (let i = 0; i < 600; i++) { one.step(1); if (i > 200) both += hits(one); }
  expect(both).toBeLessThan(alone * 0.75);
  expect(Object.values(one.state.cache)[0].switches).toBeGreaterThan(8);
});

it("a fast processor without a cache is hardly faster than a slow one", () => {
  const slow = bench([...desk(), ["sram-cache", 8, 6]]), bare = bench(desk("risc-board")), fast = bench([...desk("risc-board"), ["sram-cache", 8, 6]]);
  expect(useful(bare, "task-invoices")).toBeLessThan(useful(slow, "task-invoices") * 1.6);
  expect(useful(fast, "task-invoices")).toBeGreaterThan(useful(bare, "task-invoices") * 2);
});

it("no single bench is the best at everything", () => {
  const benches = {
    cached: bench([...desk("risc-board", 2), ["sram-cache", 8, 6], ["floppy-drive", 5, 5], ["hard-disk", 6, 8]]),
    counting: bench([...desk("risc-board", 2), ["math-coprocessor", 8, 6], ["floppy-drive", 5, 5], ["hard-disk", 6, 8]]),
    store: bench([["switching-supply", 4, 6], ["bus-controller", 5, 6], ["cisc-board", 6, 6], ["cisc-board", 6, 8], ["dram-board", 6, 5], ["dram-board", 6, 4], ["dram-board", 4, 5], ["hard-disk", 4, 8], ["floppy-drive", 5, 4]]),
  };
  const wins = new Set(["task-invoices", "task-arcade", "task-house-plans", "task-glass-ball", "task-compiler", "task-mailing-list"].map((id) => Object.entries(benches).map(([name, g]) => {
    const cost = Object.values(g.state.facility.live.modules).reduce((a, m) => a + MODULE_MAP[m.defId].cost, 0);
    return { name, v: useful(g, id) / cost };
  }).sort((a, b) => b.v - a.v)[0].name));
  expect(wins).toEqual(new Set(["cached", "counting", "store"]));
});
