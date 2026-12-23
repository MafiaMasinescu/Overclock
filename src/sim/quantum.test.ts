import { expect, it } from "vitest";
import { QUANTUM_ERA } from "./eras/quantum";
import { endPrologue } from "./prologue";
import { bestSetting, coherenceOf, setCorrection, setPieces } from "./quantum";
import { Game, newGameState } from "./sim";
import type { Rotation } from "./types";

type Part = [string, number, number, Rotation?];
function lab(parts: Part[]) {
  const g = new Game(newGameState("quantum", "Test", QUANTUM_ERA)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true; s.economy.cash = 1e13; s.campaign.reputation = 99; s.incidents.nextTelegramTick = 1e9;
  for (const r of ["res-readout", "res-error-correction", "res-couplers"]) s.research.status[r] = "completed";
  g.enterDesign();
  for (const [d, x, y, rot] of parts) { const p = g.placeModule(d, x, y, rot ?? 0); if (!p.ok) throw new Error(`${d} at ${x},${y}: ${p.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
  for (const m of Object.values(s.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 };
  g.step(200);
  return g;
}
const main = (g: Game) => g.state.facility.clusters.find((c) => c.valid && c.computeIds.length)!;
/** Supply, one processor, scheduler, generator, a cryostat with chips on its left and upper side, and a compressor far away. */
const bench = (chips: number): Part[] => [["filtered-supply", 1, 5], ["filtered-supply", 1, 3], ["classical-processor", 3, 5], ["hybrid-scheduler", 4, 5], ["pulse-generator", 5, 5], ["hybrid-scheduler", 6, 4], ["readout-amplifier", 5, 4], ["cryostat", 7, 5],
  ...([[6, 5], [6, 6], [7, 4], [8, 4]] as const).slice(0, chips).map(([x, y]): Part => ["superconducting-qpu", x, y]), ["compressor", 15, 5], ["compressor", 17, 5]];
/** The best a laboratory can do with a circuit, as output that counts. */
const best = (g: Game, micros: number) => { const c = main(g), y = coherenceOf(g, c, micros, bestSetting(g, c, micros)); return y.valid * y.keeps * y.spare * c.theoretical; };

it("three laboratories, and each is the right one for some circuit", () => {
  const raw = lab([...bench(4), ["cryostat", 7, 8], ["superconducting-qpu", 7, 7], ["superconducting-qpu", 8, 7], ["superconducting-qpu", 6, 7], ["pulse-generator", 5, 7]]);
  const cut = lab([...bench(4), ...[7, 9].flatMap((y): Part[] => [["classical-processor", 3, y], ["classical-processor", 4, y]])]);
  const corrected = lab([...bench(4), ["syndrome-memory", 4, 7], ["error-decoder", 3, 7]]);
  const at = (micros: number) => [best(raw, micros), best(cut, micros), best(corrected, micros)];
  const winner = (v: number[]) => v.indexOf(Math.max(...v));
  expect(winner(at(15))).toBe(0);
  expect(winner(at(90))).toBe(1);
  expect(winner(at(600))).toBe(2);
});

it("cutting helps until nobody is left to stitch, and correcting needs both parts", () => {
  const g = lab(bench(4)), c = main(g), at = (pieces: number) => { const y = coherenceOf(g, c, 200, { pieces, correct: false }); return y.valid * y.keeps; };
  expect(at(2)).toBeGreaterThan(at(1) * 1.5);
  expect(at(12)).toBeLessThan(at(3));
  expect(setCorrection(g, c.id, true).ok).toBe(false);
  expect(setPieces(g, c.id, 5).ok).toBe(false);
  expect(setPieces(g, c.id, 3).ok).toBe(true);
  g.acceptTask("task-hydrogen");
  g.step(20);
  expect(g.state.tasks.instances[0].breakdown!.factors.valid).toBeGreaterThan(0.7);
});

it("a compressor shakes what stands near, unless a shield stands between", () => {
  const near = lab([...bench(2), ["compressor", 6, 8]]), far = lab(bench(2)), behind = lab([...bench(2), ["compressor", 6, 8], ["magnetic-shield", 6, 7]]);
  const memory = (g: Game) => coherenceOf(g, main(g), 100).memory;
  expect(memory(near)).toBeLessThan(memory(far) * 0.7);
  expect(memory(behind)).toBeCloseTo(memory(far), 0);
  const warm = lab(bench(4).filter(([d]) => d !== "compressor"));
  expect(memory(warm)).toBe(0);
});

it("decoders rest, and save power, while nothing is being corrected", () => {
  const g = lab([...bench(4), ["filtered-supply", 1, 1], ["filtered-supply", 1, 7], ["syndrome-memory", 4, 7], ...[[3, 9], [5, 9], [7, 9], [9, 9], [11, 9], [13, 9]].map(([x, y]): Part => ["error-decoder", x, y])]), c = main(g), watts = () => { g.step(30); return g.state.facility.demandW; };
  g.acceptTask("task-hydrogen", c.id);
  expect(setCorrection(g, c.id, true).ok).toBe(true);
  const on = watts();
  setCorrection(g, c.id, false);
  expect(watts()).toBeLessThan(on - 140000);
});
