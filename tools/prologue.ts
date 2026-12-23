// Checks the rules of the opening: npx tsx tools/prologue.ts
import { strict as assert } from "node:assert";
import { assignPerson, buyCalculator, deliverTable, endPrologue, filled, openDoors, plug, printed, readWiring, ROOM, sheet, startRun, unplug, wrongRows, type JackId, type PanelCable } from "../src/sim/prologue";
import { Game } from "../src/sim/sim";

const until = (g: Game, done: () => boolean, max = 3000) => { let n = 0; while (!done() && n < max) { g.step(1); n++; } assert(done()); return n / 10; };
const check = (name: string, fn: () => void) => { fn(); console.log("ok  " + name); };

/** Plays the first table with one person at each desk and leaves the second one open. */
function secondTable() {
  const g = new Game(), p = g.state.prologue;
  assignPerson(g, "edna", "lookup"); assignPerson(g, "walt", "multiply"); assignPerson(g, "ruth", "add");
  until(g, () => filled(p));
  assert(deliverTable(g).ok);
  return { g, p };
}
const FULL: [JackId, JackId][] = [["mains.out", "bus.in"], ["control.out", "table.in"], ["table.out", "mult.in"], ["mult.out", "acc.in"], ["acc.out", "print.in"], ["acc.out", "control.in"]];

check("an unchecked slip spreads to every later height and costs the fee", () => {
  const { g, p } = secondTable();
  assignPerson(g, "frances", "multiply");
  until(g, () => filled(p));
  assert(wrongRows(p) >= p.rows.length - ROOM.firstSlipRow);
  const cash = g.state.economy.cash;
  deliverTable(g);
  assert(g.state.economy.cash - cash < ROOM.tables[1].pay * 0.5);
  assert.equal(g.state.campaign.reputation, 0);
});

check("a checker sends the slip back and the heights after it are added again", () => {
  const { g, p } = secondTable();
  buyCalculator(g);
  assignPerson(g, "frances", "multiply"); assignPerson(g, "harold", "check");
  const sec = until(g, () => p.rows.every((r) => r.checked));
  assert.equal(wrongRows(p), 0);
  assert(p.slipSeen && sec > 30 && sec < ROOM.tables[1].dueSec!);
  deliverTable(g);
  assert.equal(p.phase, "offer");
});

check("adding is serial, and one slow desk sets the pace", () => {
  const { g, p } = secondTable();
  assert.deepEqual(assignPerson(g, "frances", "add"), { ok: false, reason: "pro-serial" });
  assert(until(g, () => filled(p)) > p.rows.length * (ROOM.seconds.multiply / 1.3) * 0.95);
});

check("the machine prints the desks' own table once it is wired in their order", () => {
  const { g, p } = secondTable();
  assignPerson(g, "harold", "check");
  until(g, () => p.rows.every((r) => r.checked));
  const byHand = sheet(p).map((r) => r.truth);
  deliverTable(g); openDoors(g);
  assert.deepEqual(startRun(g), { ok: false, reason: "pro-no-power" });
  for (const [a, b] of FULL) assert(plug(g, b, a).ok); // the direction of the drag does not matter
  assert(!plug(g, "mains.out", "mult.in").ok);
  assert.deepEqual(byHand.map((_, i) => printed(readWiring(p.cables), i)), byHand);
  unplug(g, "control.in");
  startRun(g); until(g, () => p.run === null);
  assert.equal(p.lastFault, "one-row");
  plug(g, "acc.out", "control.in");
  startRun(g); until(g, () => p.phase === "won");
  assert(endPrologue(g).ok);
  assert.equal(g.state.tick, 0);
});

check("every wrong wiring is named", () => {
  const w = (...c: [JackId, JackId][]) => readWiring(c.map(([from, to]): PanelCable => ({ from, to }))).fault, go: [JackId, JackId] = ["control.out", "table.in"];
  assert.equal(w(["table.out", "print.in"]), "no-start");
  assert.equal(w(go), "nothing");
  assert.equal(w(go, ["table.out", "print.in"]), "speeds");
  assert.equal(w(go, ["table.out", "mult.in"], ["mult.out", "print.in"]), "steps");
  assert.equal(w(go, ["table.out", "acc.in"], ["acc.out", "print.in"]), "speed-sum");
  assert.equal(w(go, ["mult.out", "acc.in"], ["acc.out", "mult.in"], ["acc.out", "print.in"]), "nothing");
  assert.equal(w(go, ["table.out", "acc.in"], ["acc.out", "mult.in"], ["mult.out", "print.in"], ["mult.out", "control.in"]), null);
});

check("skipping leaves the same purse as playing it well", () => {
  const g = new Game(), cash = g.state.economy.cash;
  endPrologue(g, true);
  const played = ROOM.tables.reduce((a, d) => a + d.pay, 0) + ROOM.machinePay - ROOM.calculator.cost;
  assert.equal(g.state.economy.cash - cash, played);
});
