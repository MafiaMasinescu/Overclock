import { expect, it } from "vitest";
import { Game } from "../sim/sim";
import { jumpTo, type JumpId } from "./jumps";
import { canonical, decodeSave, encodeSave } from "./save";

const LATE: JumpId[] = ["y1948", "y1969", "y1988", "y2014", "y2040", "y2061"];
/** A hall at work: every slot taken by whatever contract it is offered first. */
function busy(id: JumpId): Game {
  const g = jumpTo(id, "save", "Test"), s = g.state;
  for (const offer of [...s.tasks.offers]) if (g.activeTasks().length < s.tasks.slots) g.acceptTask(offer);
  g.step(900);
  return g;
}

it.each(LATE)("a save from %s goes on exactly where it stopped", async (id) => {
  const g = busy(id), raw = JSON.stringify(await encodeSave(g.state, "t", "", 0));
  const back = new Game((await decodeSave(raw)).payload.gameState);
  expect(g.activeTasks().length).toBeGreaterThan(0);
  for (const x of [g, back]) { x.step(1200); x.drainEvents(); }
  expect(canonical(back.state) === canonical(g.state)).toBe(true); // a save sorts its keys
  expect(raw.length).toBeLessThan(1.5e6); // browsers give a site about 5 MB, and there are three autosaves
});

it("a save from before the quantum era can still be loaded and carried on", async () => {
  const g = busy("y2040"), old = JSON.parse(JSON.stringify(g.state)) as Record<string, unknown>;
  delete old.quantum;
  const back = new Game((await decodeSave(JSON.stringify(await encodeSave(old as never, "t", "", 0)))).payload.gameState);
  back.step(600);
  back.debug("reveal");
  expect(back.startNextEra().ok).toBe(true);
  expect(back.state.campaign.era).toBe("quantum");
  expect(back.state.quantum).toEqual({});
});
