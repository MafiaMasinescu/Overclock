import { expect, it } from "vitest";
import { jumpTo } from "../app/jumps";
import { decodeSave, encodeSave } from "../app/save";
import { ERAS } from "./content";
import { endPrologue } from "./prologue";
import { MAINFRAME_ERA } from "./eras/mainframe";
import { Game, newGameState } from "./sim";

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

it.each(ERAS.map((e) => [e.id, e] as const))("%s: a ruined company can always build its first machine again", (_, era) => {
  const g = new Game(newGameState("ruin", "Test", era)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true;
  // everything went into one kind of part that does nothing alone, the loan is spent, and the account is at its limit
  s.economy.recoveryUsed = true;
  g.enterDesign();
  for (let x = 0; x < 20; x += 2) if (g.previewApply()!.canAfford) g.placeModule(era.starter[0][0], x, 1, 0);
  if (!g.previewApply()!.canAfford) g.removeModule(Object.keys(s.design!.draft.modules).at(-1)!);
  g.applyDesign();
  s.economy.cash = g.creditLimit + 1;
  g.step(200);
  g.enterDesign();
  for (const m of Object.values(s.design!.draft.modules)) g.removeModule(m.id);
  g.applyDesign();
  for (const it of [...s.inventory.items]) g.sellInventory(it.uid);
  g.step(200);
  g.enterDesign();
  for (const [d, x, y, rot] of era.starter) g.placeModule(d, x, y, rot ?? 0);
  while (g.autoRoute().ok);
  expect(g.applyDesign()).toMatchObject({ ok: true });
  g.step(150);
  expect(s.facility.clusters.some((c) => c.valid)).toBe(true);
  const before = s.economy.cash;
  g.step(600);
  expect(s.economy.cash).toBeLessThanOrEqual(before); // and with a machine running, nobody lends any more
});
