import { expect, it } from "vitest";
import { jumpTo } from "../app/jumps";
import { decodeSave, encodeSave } from "../app/save";
import { MAINFRAME_ERA } from "./eras/mainframe";
import type { Game } from "./sim";

const certify = (g: Game, id: string, avg: number) => { g.state.benchmarks.best[id] = { benchmarkId: id, passed: true, avgFlops: avg } as Game["state"]["benchmarks"]["best"][string]; };

it("the next hall opens only after the breakthrough, and takes along what a company keeps", () => {
  const g = jumpTo("y1948", "era", "Test");
  expect(g.startNextEra()).toEqual({ ok: false, reason: "locked" });
  certify(g, "bench-peak", 2400 * 1.3); certify(g, "bench-sustained", 1300 * 1.05);
  g.unlock("pulse"); g.debug("reveal");
  const old = g.state.facility.live;
  expect(g.startNextEra().ok).toBe(true);
  const s = g.state;
  expect(s.campaign).toMatchObject({ era: "mainframe", year: 1958, reputation: 0, legacy: ["tape-drive"], tools: ["blueprints"] });
  expect(s.museum[0].layout).toEqual(old);
  expect(s.achievements.unlocked.pulse).toBeTruthy();
  expect(s.economy.cash).toBe(MAINFRAME_ERA.budget);
  expect(s.inventory.items.map((i) => i.defId)).toEqual(["tape-drive"]);
  expect(Object.keys(s.facility.live.modules)).toHaveLength(0);
  expect(g.hasFeature("blueprints")).toBe(true);
  expect(g.hasFeature("burn-in")).toBe(false);
});

it("a save from the second era comes back as it was", async () => {
  const g = jumpTo("y1964", "save", "Test");
  g.acceptTask("task-ledger"); g.step(300);
  const back = await decodeSave(JSON.stringify(await encodeSave(g.state, "t", "", 0)));
  expect(back.payload.gameState).toEqual(JSON.parse(JSON.stringify(g.state)));
});
