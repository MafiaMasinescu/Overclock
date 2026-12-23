import { expect, it } from "vitest";
import { TRAINING_ERA } from "./eras/training";
import { endPrologue } from "./prologue";
import { Game, newGameState } from "./sim";
import { syncOf } from "./sync";
import type { Rotation } from "./types";

type Part = [string, number, number, Rotation?];
function campus(parts: Part[]) {
  const g = new Game(newGameState("sync", "Test", TRAINING_ERA)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true; s.economy.cash = 1e12; s.campaign.reputation = 99; s.incidents.nextTelegramTick = 1e9;
  for (const r of TRAINING_ERA.research) if (r.unlocksModules.length) s.research.status[r.id] = "completed";
  g.enterDesign();
  for (const [d, x, y, rot] of parts) { const p = g.placeModule(d, x, y, rot ?? 0); if (!p.ok) throw new Error(`${d} at ${x},${y}: ${p.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
  for (const m of Object.values(s.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 };
  g.step(200);
  return g;
}
const main = (g: Game) => g.state.facility.clusters.filter((c) => c.valid).sort((a, b) => b.theoretical - a.theoretical)[0];
const train = (g: Game, share = 0.2) => { const c = main(g), y = syncOf(g, c, share); return { ...y, out: y.pace * c.theoretical }; };

const head: Part[] = [["substation", 1, 5], ["cpu-host", 3, 5], ["hbm-rack", 4, 5]];
/** Four racks around one switch. */
const star = (x: number, y: number, chip = "gpu-rack"): Part[] => [["fast-switch", x, y], [chip, x - 1, y], [chip, x + 1, y], [chip, x, y - 2], [chip, x, y + 1]];
const cool = (x: number, y: number): Part[] => [["liquid-distributor", x - 1, y - 1], ["liquid-distributor", x + 1, y - 1], ["liquid-distributor", x - 1, y + 2], ["liquid-distributor", x + 1, y + 2]];

it("four racks on one switch train faster than the same four on two", () => {
  const one = campus([...head, ...star(6, 5), ...cool(6, 5)]);
  const two = campus([...head, ["gpu-rack", 5, 5], ["fast-switch", 6, 5], ["gpu-rack", 7, 5], ["gpu-rack", 8, 5], ["fast-switch", 9, 5], ["gpu-rack", 10, 5], ["liquid-distributor", 5, 7], ["liquid-distributor", 7, 7], ["liquid-distributor", 8, 7], ["liquid-distributor", 10, 7]]);
  const a = train(one), b = train(two);
  expect([a.runners.length, a.islands, b.runners.length, b.islands]).toEqual([4, 1, 4, 2]);
  expect(a.out).toBeGreaterThan(b.out * 1.15);
});

it("a slow rack holds everybody up, and light makes long links short", () => {
  const four = campus([...head, ...star(6, 5, "matrix-rack"), ...cool(6, 5)]);
  const mixed = campus([...head, ...star(6, 5, "matrix-rack"), ...cool(6, 5), ["gpu-rack", 8, 5], ["liquid-distributor", 9, 5]]);
  const a = train(four), b = train(mixed);
  expect(b.runners).toHaveLength(5);
  expect(b.out).toBeLessThan(a.out * 0.6); // one more accelerator, and less gets done
  expect(Math.max(...b.runners.map((r) => r.busy))).toBeGreaterThan(Math.min(...b.runners.map((r) => r.busy)) * 3);

  const far = campus([...head, ...star(6, 5), ...cool(6, 5), ...star(10, 5), ...cool(10, 5), ["busbar", 8, 5]]);
  const lit = campus([...head, ...star(6, 5), ...cool(6, 5), ...star(10, 5), ...cool(10, 5), ["busbar", 8, 5], ["photonic-link", 8, 6]]);
  expect(train(far).islands).toBe(2);
  expect(train(lit).out).toBeGreaterThan(train(far).out * 1.15);
});

it("work that needs no agreement does not wait", () => {
  const g = campus([...head, ...star(6, 5), ...cool(6, 5)]), c = main(g);
  const wait = (id: string) => g.predictTask(id, c.id).breakdown.factors.sync;
  expect(wait("task-assistant")).toBe(1);
  expect(wait("task-antibodies")).toBeGreaterThan(wait("task-step-traces") + 0.1);
});
