import { nextRandom } from "./rng";
import type { Game, Result } from "./sim";

// The prologue, before the machine hall exists. First a room of people fills in firing tables by hand, desk by desk.
// Then a borrowed machine does the same work, once the player has cabled its units in the order the desks had.
// It has its own clock: the calendar starts with the first machine of our own.

export const STATIONS = ["lookup", "multiply", "add", "check"] as const;
export type Station = (typeof STATIONS)[number];
export const PEOPLE = ["ruth", "edna", "walt", "frances", "harold"] as const;
export type PersonId = (typeof PEOPLE)[number];

/** Speed and care are relative to an average person. `good` is the desk where someone works half as fast again. */
export const PERSON: Record<PersonId, { speed: number; slips: number; good?: Station }> = {
  ruth: { speed: 1, slips: 1 },
  edna: { speed: 0.8, slips: 0.3 },
  walt: { speed: 1.3, slips: 2.4 },
  frances: { speed: 1, slips: 1, good: "multiply" },
  harold: { speed: 0.85, slips: 0.5, good: "check" },
};

export const ROOM = {
  seats: { lookup: 2, multiply: 2, add: 1, check: 2 } as Record<Station, number>,
  seconds: { lookup: 1.4, multiply: 4.8, add: 1.8, check: 1.8 } as Record<Station, number>, // for one row
  slipChance: { lookup: 0.01, multiply: 0.03, add: 0.01, check: 0 } as Record<Station, number>,
  calculator: { cost: 300, speed: 2, slips: 0.3 },
  stepSec: 2.5, // time between two rows of a table
  tables: [
    { rows: 5, v0: 61, pay: 300, dueSec: null, slips: false },
    { rows: 16, v0: 196, pay: 900, dueSec: 95, slips: true },
  ] as { rows: number; v0: number; pay: number; dueSec: number | null; slips: boolean }[],
  firstSlipRow: 5, // the first slip is certain, so everybody gets to see one spread, and none comes before it
  wrongPay: 0.4,
  latePay: 0.75,
  order: 2000, // tables the Army asks for at the end
  machinePay: 600,
  skipPay: 1500,
};

/** `stage` counts finished desks: 0 waits for Look up, 3 is written into the table. */
export interface RowState { stage: number; by: PersonId | null; slip: { at: Station; value: number } | null; checked: boolean; redone: boolean }
export interface PersonState { at: Station | null; row: number | null; left: number } // ticks left on the current row

// ---------- the borrowed machine ----------

export const JACKS = {
  "mains.out": { kind: "power", dir: "out" }, "bus.in": { kind: "power", dir: "in" },
  "control.out": { kind: "data", dir: "out" }, "control.in": { kind: "data", dir: "in" },
  "table.in": { kind: "data", dir: "in" }, "table.out": { kind: "data", dir: "out" },
  "mult.in": { kind: "data", dir: "in" }, "mult.out": { kind: "data", dir: "out" },
  "acc.in": { kind: "data", dir: "in" }, "acc.out": { kind: "data", dir: "out" },
  "print.in": { kind: "data", dir: "in" },
} as const;
export type JackId = keyof typeof JACKS;
export interface PanelCable { from: JackId; to: JackId } // always from an output to an input

/** What the wiring does. `prints` lists the units a number passed on its way to the printer. */
export interface Wiring { prints: string[] | null; right: boolean; loops: boolean; fault: "no-start" | "nothing" | "speeds" | "steps" | "speed-sum" | "one-row" | null }

export interface PrologueState {
  phase: "room" | "offer" | "panel" | "won" | "done";
  tick: number;
  table: number;
  startedTick: number | null; // when the first person sat down at this table
  rows: RowState[];
  people: Partial<Record<PersonId, PersonState>>;
  calculator: boolean;
  tableTicks: number; // how long the last delivered table took
  clean: boolean; // the last table went out without a mistake
  slipSeen: boolean;
  cables: PanelCable[];
  run: { startTick: number; wiring: Wiring } | null;
  lastFault: Wiring["fault"];
  arrivedTick: number; // when the borrowed machine was rolled in
}

const freshRows = (table: number): RowState[] => Array.from({ length: ROOM.tables[table].rows }, () => ({ stage: 0, by: null, slip: null, checked: false, redone: false }));
const seat = (): PersonState => ({ at: null, row: null, left: 0 });

export function freshPrologue(): PrologueState {
  return {
    phase: "room", tick: 0, table: 0, startedTick: null, rows: freshRows(0), people: { ruth: seat(), edna: seat(), walt: seat() },
    calculator: false, tableTicks: 0, clean: true, slipSeen: false, cables: [], run: null, lastFault: null, arrivedTick: 0,
  };
}

const OK: Result = { ok: true };
const fail = (reason: string): Result => ({ ok: false, reason });
const round1 = (v: number) => Math.round(v * 10) / 10;

// ---------- the firing table itself ----------

/** Speed of the shell in the middle of a step, as printed in the reference book. */
export const speedAt = (table: number, row: number) => round1(ROOM.tables[table].v0 - 9.8 * ROOM.stepSec * (row + 0.5));

/** Two neighbouring digits swapped, the classic slip of the pen. The pair that hurts most is chosen. */
export function swapDigits(v: number): number {
  const s = Math.abs(v).toFixed(1).replace(".", "");
  let worst = v, gap = 0;
  for (let i = 0; i + 1 < s.length; i++) {
    const w = Number(s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)) / 10 * Math.sign(v);
    if (Math.abs(w - v) > gap) { gap = Math.abs(w - v); worst = w; }
  }
  return worst;
}

export interface SheetRow { speed: number; step: number; height: number; truth: number }
/** The numbers as they stand on paper, slips included, next to the true height. */
export function sheet(p: PrologueState): SheetRow[] {
  let height = 0, truth = 0;
  return p.rows.map((r, i) => {
    const v = speedAt(p.table, i), slip = r.slip;
    const speed = slip?.at === "lookup" ? slip.value : v;
    const step = slip?.at === "multiply" ? slip.value : round1(speed * ROOM.stepSec);
    height = slip?.at === "add" ? slip.value : round1(height + step);
    truth = round1(truth + round1(v * ROOM.stepSec));
    return { speed, step, height, truth };
  });
}

// ---------- the room ----------

export const crew = (p: PrologueState, at: Station) => PEOPLE.filter((id) => p.people[id]?.at === at);
export const filled = (p: PrologueState) => p.rows.every((r) => r.stage === 3);
export const wrongRows = (p: PrologueState) => sheet(p).filter((r, i) => p.rows[i].stage === 3 && Math.abs(r.height - r.truth) > 0.05).length;
/** Rows lying in front of a desk. */
export const pile = (p: PrologueState, at: Station) => p.rows.filter((r) => r.by === null && (at === "check" ? r.stage === 3 && !r.checked : r.stage === STATIONS.indexOf(at))).length;

/** Seconds one person needs for one row at a desk. */
export function rowSeconds(p: PrologueState, id: PersonId, at: Station): number {
  const d = PERSON[id];
  return ROOM.seconds[at] / (d.speed * (d.good === at ? 1.5 : 1) * (at === "multiply" && p.calculator ? ROOM.calculator.speed : 1));
}
/** Seconds between two rows leaving a desk with its present crew, or null when nobody sits there. */
export function stationPace(p: PrologueState, at: Station): number | null {
  const rate = crew(p, at).reduce((a, id) => a + 1 / rowSeconds(p, id, at), 0);
  return rate > 0 ? 1 / rate : null;
}

export function assignPerson(g: Game, id: PersonId, at: Station | null): Result {
  const p = g.state.prologue, who = p.people[id];
  if (p.phase !== "room" || !who) return fail("no-change");
  if (who.at === at) return OK;
  if (at === "check" && p.table === 0) return fail("pro-no-check");
  if (at && crew(p, at).length >= ROOM.seats[at]) return fail(at === "add" ? "pro-serial" : "pro-full");
  release(p, id);
  who.at = at;
  if (at && p.startedTick === null) p.startedTick = p.tick;
  return OK;
}

function release(p: PrologueState, id: PersonId) {
  const who = p.people[id]!;
  if (who.row !== null) p.rows[who.row].by = null;
  who.row = null;
}

export function buyCalculator(g: Game): Result {
  const p = g.state.prologue;
  if (p.phase !== "room" || p.table === 0 || p.calculator) return fail("no-change");
  p.calculator = true;
  g.spend(ROOM.calculator.cost);
  g.emit("PRO_CALCULATOR", {}, "info");
  return OK;
}

export function deliverTable(g: Game): Result {
  const s = g.state, p = s.prologue, d = ROOM.tables[p.table];
  if (p.phase !== "room" || !filled(p)) return fail("pro-unfinished");
  const wrong = wrongRows(p), late = secondsLeft(p) === 0;
  p.tableTicks = p.tick - p.startedTick!;
  p.clean = wrong === 0;
  const pay = Math.round(d.pay * (wrong ? ROOM.wrongPay : 1) * (late ? ROOM.latePay : 1));
  g.earn(pay);
  g.emit(wrong ? "PRO_RETURNED" : "PRO_DELIVERED", { pay, n: wrong }, wrong ? "warn" : "good");
  for (const id of PEOPLE) if (p.people[id]) { release(p, id); if (p.table > 0) p.people[id]!.at = null; }
  if (p.table + 1 < ROOM.tables.length) {
    p.table++;
    p.rows = freshRows(p.table);
    p.startedTick = p.tick;
    p.people.frances = seat();
    p.people.harold = seat();
  } else {
    if (p.clean) s.campaign.reputation += 1;
    p.phase = "offer";
  }
  return OK;
}

/** Seconds until the courier leaves, or null when the table has no deadline. */
export function secondsLeft(p: PrologueState): number | null {
  const due = ROOM.tables[p.table].dueSec;
  return due === null || p.startedTick === null ? null : Math.max(0, due - (p.tick - p.startedTick) / 10);
}

/** Years the room would need for the Army's order, at the pace of its last table and by the game's own calendar. */
export const yearsByHand = (p: PrologueState, secondsPerYear: number) => (ROOM.order * p.tableTicks) / 10 / secondsPerYear;

function nextRow(p: PrologueState, at: Station): number {
  const k = STATIONS.indexOf(at);
  if (at === "check") return p.rows.findIndex((r) => r.stage === 3 && !r.checked && r.by === null);
  if (at === "add") { // each height starts from the one above it
    const i = p.rows.findIndex((r) => r.stage < 3);
    return i >= 0 && p.rows[i].stage === 2 && p.rows[i].by === null ? i : -1;
  }
  return p.rows.findIndex((r) => r.stage === k && r.by === null);
}

function finishRow(g: Game, id: PersonId, at: Station, i: number) {
  const s = g.state, p = s.prologue, r = p.rows[i];
  if (at === "check") {
    if (!r.slip) { r.checked = true; return; }
    // back to the desk that slipped, and every height after it has to be added again
    const from = STATIONS.indexOf(r.slip.at);
    g.emit("PRO_SLIP_FOUND", { row: i + 1, station: r.slip.at }, "warn");
    p.slipSeen = true;
    r.slip = null; r.redone = true; r.stage = from;
    for (const later of p.rows.slice(i + 1)) if (later.stage === 3) { later.stage = 2; later.checked = false; }
    for (const who of PEOPLE) { const w = p.people[who]; if (w && w.row !== null && w.row > i && (w.at === "check" || w.at === "add")) release(p, who); }
    return;
  }
  r.stage++;
  if (!ROOM.tables[p.table].slips || r.redone || r.slip || i < ROOM.firstSlipRow) return;
  const chance = ROOM.slipChance[at] * PERSON[id].slips * (at === "multiply" && p.calculator ? ROOM.calculator.slips : 1);
  const certain = at === "multiply" && i === ROOM.firstSlipRow;
  if (nextRandom(s) >= chance && !certain) return;
  const now = sheet(p)[i];
  r.slip = { at, value: swapDigits(at === "lookup" ? now.speed : at === "multiply" ? now.step : now.height) };
}

function tickRoom(g: Game) {
  const p = g.state.prologue;
  for (const id of PEOPLE) {
    const who = p.people[id];
    if (!who?.at) continue;
    if (who.row === null) {
      const i = nextRow(p, who.at);
      if (i < 0) continue;
      who.row = i;
      p.rows[i].by = id;
      who.left = rowSeconds(p, id, who.at) * 10;
    }
    if (--who.left > 0) continue;
    const i = who.row;
    release(p, id);
    finishRow(g, id, who.at, i);
  }
}

// ---------- cables ----------

/** Plugs a cable between two jacks, in either order. An input holds one plug, an output as many as needed. */
export function plug(g: Game, a: JackId, b: JackId): Result {
  const p = g.state.prologue, A = JACKS[a], B = JACKS[b];
  if (p.phase !== "panel" || p.run) return fail("no-change");
  if (A.kind !== B.kind) return fail("pro-colour");
  if (A.dir === B.dir) return fail(A.dir === "out" ? "pro-two-out" : "pro-two-in");
  const [from, to] = A.dir === "out" ? [a, b] : [b, a];
  if (from.split(".")[0] === to.split(".")[0]) return fail("pro-itself");
  p.cables = [...p.cables.filter((c) => c.to !== to), { from, to }];
  return OK;
}
export function unplug(g: Game, to: JackId): Result {
  const p = g.state.prologue;
  if (p.phase !== "panel" || p.run) return fail("no-change");
  p.cables = p.cables.filter((c) => c.to !== to);
  return OK;
}

export const powered = (p: PrologueState) => p.cables.some((c) => c.to === "bus.in");

/** Units a number has passed when it reaches `unit`, or null when it never left the function table. */
export function trail(cables: PanelCable[], unit: string): string[] | null {
  const seen: string[] = [];
  for (let u = unit; ;) {
    const src = cables.find((c) => c.to === `${u}.in`)?.from.split(".")[0];
    if (!src || src === "control" || seen.includes(src)) return null;
    seen.unshift(src);
    if (src === "table") return seen;
    u = src;
  }
}

/** A row's number after it has passed the given units of the machine. */
export function valueAfter(units: string[], row: number): number {
  const last = ROOM.tables.length - 1, k = units.includes("mult") ? ROOM.stepSec : 1;
  if (!units.includes("acc")) return round1(speedAt(last, row) * k);
  let sum = 0;
  for (let i = 0; i <= row; i++) sum = round1(sum + round1(speedAt(last, i) * k));
  return sum;
}

export function readWiring(cables: PanelCable[]): Wiring {
  const starts = cables.some((c) => c.from === "control.out" && c.to === "table.in");
  const prints = starts ? trail(cables, "print") : null, loops = starts && trail(cables, "control") !== null;
  // the time step is a constant, so multiplying before or after adding gives the same height
  const right = !!prints && prints.includes("mult") && prints.includes("acc");
  const fault = !starts ? "no-start" : !prints ? "nothing" : right ? (loops ? null : "one-row") : prints.includes("mult") ? "steps" : prints.includes("acc") ? "speed-sum" : "speeds";
  return { prints, right, loops, fault };
}

/** What the printer types for a row of the last table. */
export const printed = (w: Wiring, row: number): number | null => (!w.prints || (row > 0 && !w.loops) ? null : valueAfter(w.prints, row));

export function startRun(g: Game): Result {
  const p = g.state.prologue;
  if (p.phase !== "panel" || p.run) return fail("no-change");
  if (!powered(p)) return fail("pro-no-power");
  p.run = { startTick: p.tick, wiring: readWiring(p.cables) };
  g.emit("PRO_RUN");
  return OK;
}

/** Ticks at which each printed row is ready. The first one is slow enough to follow, the last ones blur. */
export const PRINT_TICKS = Array.from({ length: ROOM.tables[ROOM.tables.length - 1].rows }, (_, i) => i).reduce<number[]>((a, i) => [...a, (a[i - 1] ?? 0) + Math.max(2, Math.round(24 * Math.pow(0.72, i)))], []);
export const ORDER_TICKS = 60; // the other tables of the order, after the first one is printed
const FAULT_TICKS = 34;

/** Tables finished by a correct run so far. */
export function tablesDone(p: PrologueState): number {
  if (p.phase === "won") return ROOM.order;
  if (!p.run || p.run.wiring.fault) return 0;
  const k = (p.tick - p.run.startTick - PRINT_TICKS[PRINT_TICKS.length - 1]) / ORDER_TICKS;
  return k < 0 ? 0 : Math.min(ROOM.order, Math.max(1, Math.round(ROOM.order * k * k)));
}

function tickPanel(g: Game) {
  const p = g.state.prologue, run = p.run;
  if (!run) return;
  const age = p.tick - run.startTick, w = run.wiring;
  if (w.fault) {
    // a wrong wiring that loops still types its whole wrong table
    const end = w.prints && w.loops ? PRINT_TICKS[PRINT_TICKS.length - 1] + 6 : FAULT_TICKS;
    if (age >= end) { p.run = null; p.lastFault = w.fault; g.emit("PRO_FAULT"); }
  } else if (age >= PRINT_TICKS[PRINT_TICKS.length - 1] + ORDER_TICKS) {
    p.run = null; p.phase = "won";
    g.earn(ROOM.machinePay);
    g.emit("PRO_WON", { pay: ROOM.machinePay }, "good");
  }
}

// ---------- the way through ----------

/** From the Army's order to the borrowed machine. */
export function openDoors(g: Game): Result {
  const p = g.state.prologue;
  if (p.phase !== "offer") return fail("no-change");
  p.phase = "panel";
  p.arrivedTick = p.tick;
  g.emit("PRO_MACHINE", {}, "info");
  return OK;
}

export function endPrologue(g: Game, skipped = false): Result {
  const s = g.state, p = s.prologue;
  if (p.phase === "done" || (!skipped && p.phase !== "won")) return fail("no-change");
  if (skipped) { g.earn(ROOM.skipPay); s.campaign.reputation += 1; }
  p.phase = "done"; p.run = null;
  g.emit("PROLOGUE_COMPLETE", {}, "good");
  g.reconcileOffers();
  return OK;
}

export function tickPrologue(g: Game) {
  const p = g.state.prologue;
  p.tick++;
  if (p.phase === "room") tickRoom(g);
  else if (p.phase === "panel") tickPanel(g);
}

/** The one thing the memo talks about right now. Texts are `pro.m.<id>`. */
export type Hint =
  | "assign" | "flow" | "deliver" | "more" | "pile" | "slip" | "checking" | "caught" | "unchecked" | "deliver2" | "offer"
  | "power" | "order" | "loop" | "start" | "running" | "won" | `fault-${NonNullable<Wiring["fault"]>}`;

export function prologueHint(p: PrologueState): Hint {
  if (p.phase === "offer") return "offer";
  if (p.phase === "won") return "won";
  if (p.phase === "panel") {
    if (p.run) return "running";
    if (!powered(p)) return "power";
    if (p.lastFault && readWiring(p.cables).fault === p.lastFault) return `fault-${p.lastFault}`;
    const f = readWiring(p.cables).fault;
    return f === null ? "start" : f === "one-row" ? "loop" : "order";
  }
  if (p.table === 0) return filled(p) ? "deliver" : crew(p, "lookup").length && crew(p, "multiply").length && crew(p, "add").length ? "flow" : "assign";
  const checkers = crew(p, "check").length > 0, wrong = wrongRows(p) > 0;
  if (filled(p) && p.rows.every((r) => r.checked)) return "deliver2";
  if (wrong && !checkers) return filled(p) ? "unchecked" : "slip";
  if (p.slipSeen && p.rows.some((r) => r.redone && r.stage < 3)) return "caught";
  if (pile(p, "multiply") >= 4 && (stationPace(p, "multiply") ?? 99) > 3) return "pile";
  if (filled(p)) return checkers ? "checking" : "unchecked";
  return checkers ? "checking" : "more";
}
