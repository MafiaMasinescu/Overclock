import { expect, it } from "vitest";
import { ERAS } from "../sim/content";
import { JUMP_ROWS, jumpTo, JUMPS, type JumpId } from "./jumps";

it("every jump has a button in the row of its era", () => {
  expect(Object.keys(JUMP_ROWS)).toEqual(ERAS.map((e) => e.id));
  expect(Object.values(JUMP_ROWS).flat().sort()).toEqual(Object.keys(JUMPS).sort());
});

it.each(Object.keys(JUMPS) as JumpId[])("jump to %s leaves a game that runs", (id) => {
  const g = jumpTo(id, "jump", "Test");
  g.step(600);
  const s = g.state, late = ["computer", "y1947", "y1948", "transistor", "y1964", "y1969", "microprocessor", "y1982", "y1988", "web", "y2005", "y2014", "attention", "y2026", "y2040", "quantum", "y2053", "y2061", "tolerant"].includes(id);
  expect(s.facility.clusters.some((c) => c.valid)).toBe(late);
  expect(s.stats.shutdowns).toBe(0);
  if (id === "y1948") expect(g.researchBlockers("res-transistor-theory").filter((b) => !b.startsWith("benchmark"))).toEqual([]);
});
