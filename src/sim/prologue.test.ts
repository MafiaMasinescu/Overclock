import { expect, it } from "vitest";
import { assignPerson, buyCalculator, deliverTable, endPrologue, filled, openDoors, plug, printed, readWiring, ROOM, sheet, startRun, unplug, wrongRows, type JackId, type PanelCable } from "./prologue";
import { Game } from "./sim";

const until = (g: Game, done: () => boolean, max = 3000) => { let n = 0; while (!done() && n < max) { g.step(1); n++; } expect(done()).toBe(true); return n / 10; };

/** Plays the first table with one person at each desk and leaves the second one open. */
function secondTable() {
  const g = new Game(), p = g.state.prologue;
  assignPerson(g, "edna", "lookup"); assignPerson(g, "walt", "multiply"); assignPerson(g, "ruth", "add");
  until(g, () => filled(p));
  expect(deliverTable(g)).toEqual({ ok: true });
  return { g, p };
}
const FULL: [JackId, JackId][] = [["mains.out", "bus.in"], ["control.out", "table.in"], ["table.out", "mult.in"], ["mult.out", "acc.in"], ["acc.out", "print.in"], ["acc.out", "control.in"]];

it("an unchecked slip spreads to every later height and costs the fee", () => {
  const { g, p } = secondTable();
  assignPerson(g, "frances", "multiply");
  until(g, () => filled(p));
  expect(wrongRows(p)).toBeGreaterThanOrEqual(p.rows.length - ROOM.firstSlipRow);
  const cash = g.state.economy.cash;
  deliverTable(g);
  expect(g.state.economy.cash - cash).toBeLessThan(ROOM.tables[1].pay * 0.5);
  expect(g.state.campaign.reputation).toBe(0);
});

it("a checker sends the slip back and the heights after it are added again", () => {
  const { g, p } = secondTable();
  buyCalculator(g);
  assignPerson(g, "frances", "multiply"); assignPerson(g, "harold", "check");
  const sec = until(g, () => p.rows.every((r) => r.checked));
  expect(wrongRows(p)).toBe(0);
  expect(p.slipSeen).toBe(true);
  expect(sec).toBeGreaterThan(30);
  expect(sec).toBeLessThan(ROOM.tables[1].dueSec!);
  deliverTable(g);
  expect(p.phase).toBe("offer");
});

it("adding is serial, and one slow desk sets the pace", () => {
  const { g, p } = secondTable();
  expect(assignPerson(g, "frances", "add")).toEqual({ ok: false, reason: "pro-serial" });
  const alone = until(g, () => filled(p));
  expect(alone).toBeGreaterThan(p.rows.length * (ROOM.seconds.multiply / 1.3) * 0.95);
});

it("the machine prints the desks' own table once it is wired in their order", () => {
  const { g, p } = secondTable();
  assignPerson(g, "harold", "check");
  until(g, () => p.rows.every((r) => r.checked));
  const byHand = sheet(p).map((r) => r.truth);
  deliverTable(g); openDoors(g);
  expect(startRun(g)).toEqual({ ok: false, reason: "pro-no-power" });
  for (const [a, b] of FULL) expect(plug(g, b, a)).toEqual({ ok: true }); // the direction of the drag does not matter
  expect(plug(g, "mains.out", "mult.in").ok).toBe(false);
  expect(byHand.map((_, i) => printed(readWiring(p.cables), i))).toEqual(byHand);
  unplug(g, "control.in");
  startRun(g); until(g, () => p.run === null);
  expect(p.lastFault).toBe("one-row");
  plug(g, "acc.out", "control.in");
  startRun(g); until(g, () => p.phase === "won");
  expect(endPrologue(g)).toEqual({ ok: true });
  expect(g.state.tick).toBe(0);
});

it("every wrong wiring is named", () => {
  const w = (...c: [JackId, JackId][]) => readWiring(c.map(([from, to]): PanelCable => ({ from, to }))).fault;
  const go: [JackId, JackId] = ["control.out", "table.in"];
  expect(w(["table.out", "print.in"])).toBe("no-start");
  expect(w(go)).toBe("nothing");
  expect(w(go, ["table.out", "print.in"])).toBe("speeds");
  expect(w(go, ["table.out", "mult.in"], ["mult.out", "print.in"])).toBe("steps");
  expect(w(go, ["table.out", "acc.in"], ["acc.out", "print.in"])).toBe("speed-sum");
  expect(w(go, ["mult.out", "acc.in"], ["acc.out", "mult.in"], ["acc.out", "print.in"])).toBe("nothing");
  expect(w(go, ["table.out", "acc.in"], ["acc.out", "mult.in"], ["mult.out", "print.in"], ["mult.out", "control.in"])).toBe(null);
});
