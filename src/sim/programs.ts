import { MODULE_MAP } from "./content";
import type { Game, Result } from "./sim";
import type { Library, RoutineId, StepKind } from "./types";

// Stored programs, 1949 to 1958. A program is a loop of cards on a magnetic drum that never stops turning. The machine
// reads one card, works for a while, and then needs the next one. If that card has just gone past, it waits a whole turn.
// All programs share the drum, so a good place for one card may already be taken by another.

/** Places around the drum. */
export const DRUM = 40;
/** Every drum in the hall is one ring of places. More than two would leave nothing to think about. */
export const MAX_RINGS = 2;

/** How far the drum turns while the machine is busy with a card. */
export const WORK: Record<StepKind, number> = { read: 5, find: 7, add: 3, multiply: 9, compare: 4, keep: 2, print: 8 };

export interface RoutineDef { id: RoutineId; steps: StepKind[] }
export const ROUTINES: RoutineDef[] = [
  { id: "sum", steps: ["read", "add", "keep", "print"] },
  { id: "match", steps: ["read", "find", "compare", "print"] },
  { id: "sort", steps: ["read", "compare", "keep", "compare", "keep", "compare", "keep"] },
  { id: "table", steps: ["read", "find", "multiply", "keep", "print"] },
  { id: "curve", steps: ["find", "multiply", "add", "multiply", "add", "multiply", "add", "keep", "print"] },
  { id: "grid", steps: ["find", "multiply", "add", "find", "multiply", "add", "find", "multiply", "add", "keep"] },
];
export const ROUTINE_MAP = Object.fromEntries(ROUTINES.map((r) => [r.id, r])) as Record<RoutineId, RoutineDef>;

const OK: Result = { ok: true };
const fail = (reason: string): Result => ({ ok: false, reason });
const mod = (a: number) => ((a % DRUM) + DRUM) % DRUM;

export const freshLibrary = (): Library => ({ cards: {}, core: [], perfect: [] });

/** Where on the turn a place lies. Places 40 to 79 are the second ring, behind the same angles. */
export const angle = (place: number) => place % DRUM;

export interface Leg { from: number; work: number; wait: number }
/** The way of the reading head through a program: it works, then waits, card after card, until it is back at the first. */
export function legs(id: RoutineId, places: number[]): Leg[] {
  return ROUTINE_MAP[id].steps.map((k, i) => {
    const from = angle(places[i]), work = 1 + WORK[k];
    return { from, work, wait: mod(angle(places[(i + 1) % places.length]) - from - work) };
  });
}
/** Turns of the drum for one pass through the program. Always a whole number, because the pass ends where it began. */
export const turnsFor = (id: RoutineId, places: number[]) => Math.round(legs(id, places).reduce((a, l) => a + l.work + l.wait, 0) / DRUM);
/** The fewest turns any arrangement could need. */
export const bestTurns = (id: RoutineId) => Math.ceil(ROUTINE_MAP[id].steps.reduce((a, k) => a + 1 + WORK[k], 0) / DRUM);

export const turns = (g: Game, id: RoutineId): number | null => { const p = g.state.library.cards[id]; return p ? turnsFor(id, p) : null; };
export const inCore = (g: Game, id: RoutineId) => g.state.library.core.slice(0, coreRoom(g)).includes(id);

const count = (g: Game, store: "drum" | "core") => Object.values(g.state.facility.live.modules).filter((m) => MODULE_MAP[m.defId].store === store).length;
export const rings = (g: Game) => Math.max(1, Math.min(MAX_RINGS, count(g, "drum")));
/** Programs that fit into core memory, one for each unit in the hall. */
export const coreRoom = (g: Game) => count(g, "core");

/** Share of the machine's time that goes into work rather than waiting. A program in core memory never waits. */
export function programSpeed(g: Game, id: RoutineId): number {
  if (inCore(g, id)) return 1;
  const n = turns(g, id) ?? ROUTINE_MAP[id].steps.length; // not written yet: as slow as an untouched one
  return bestTurns(id) / n;
}
/** Several programs in one job take their turns one after the other. */
export const programFactor = (g: Game, ids: RoutineId[]) => (ids.length ? ids.length / ids.reduce((a, id) => a + 1 / programSpeed(g, id), 0) : 1);

// ---------- the drum as a whole ----------

/** Which card lies where. */
export function drumMap(lib: Library): Map<number, { id: RoutineId; i: number }> {
  const out = new Map<number, { id: RoutineId; i: number }>();
  for (const r of ROUTINES) lib.cards[r.id]?.forEach((p, i) => out.set(p, { id: r.id, i }));
  return out;
}
const free = (lib: Library, room: number) => { const used = drumMap(lib); return Array.from({ length: room * DRUM }, (_, p) => p).filter((p) => !used.has(p)); };

/** A program arrives as a stack of cards and goes into the first free places, in order. It works, and it is slow. */
export function install(g: Game, ids: RoutineId[]) {
  const lib = g.state.library;
  for (const id of ids) {
    if (lib.cards[id]) continue;
    lib.cards[id] = free(lib, rings(g)).slice(0, ROUTINE_MAP[id].steps.length);
    g.emit("PROGRAM_ADDED", { routine: id }, "info");
  }
}

/** After a drum was taken out, the cards of its ring move to what is left. */
export function settleDrum(g: Game) {
  const lib = g.state.library, room = rings(g) * DRUM;
  for (const r of ROUTINES) {
    const own = lib.cards[r.id];
    if (own?.some((p) => p >= room)) lib.cards[r.id] = own.map((p) => (p < room ? p : -1)).map((p, i, all) => { if (p >= 0) return p; const spot = free(lib, rings(g)).find((x) => !all.includes(x)); if (spot === undefined) return own[i] % DRUM; all[i] = spot; return spot; });
  }
}

/** The first place the head can reach once the card before is done: where the green mark goes. */
export function readyAt(g: Game, id: RoutineId, i: number): number {
  const p = g.state.library.cards[id]!, n = p.length, before = (i + n - 1) % n;
  return mod(angle(p[before]) + 1 + WORK[ROUTINE_MAP[id].steps[before]]);
}

function judge(g: Game, id: RoutineId, before: number) {
  const lib = g.state.library, now = turnsFor(id, lib.cards[id]!), best = bestTurns(id);
  if (now < before) g.emit("PROGRAM_FASTER", { routine: id, n: now });
  if (now === best && !lib.perfect.includes(id)) {
    lib.perfect.push(id);
    g.state.research.rd += PERFECT_RD;
    g.emit("PROGRAM_PERFECT", { routine: id, n: now, rd: PERFECT_RD }, "good");
    g.unlock("one-turn");
    if (lib.perfect.length === ROUTINES.length) g.unlock("full-library");
  }
}
/** Research Data for the first arrangement of a program that cannot be beaten. */
export const PERFECT_RD = 15;

/** Moves one card. Whatever lies there takes the old place. */
export function moveCard(g: Game, id: RoutineId, i: number, place: number): Result {
  const lib = g.state.library, own = lib.cards[id];
  if (!own || own[i] === undefined || place < 0 || place >= rings(g) * DRUM) return fail("no-change");
  if (own[i] === place) return OK;
  const before = turnsFor(id, own), there = drumMap(lib).get(place), old = own[i];
  if (there) lib.cards[there.id]![there.i] = old;
  own[i] = place;
  judge(g, id, before);
  return OK;
}

/** Turns a whole program round the drum, card by card, when every new place is free. */
export function turnProgram(g: Game, id: RoutineId, by: number): Result {
  const lib = g.state.library, own = lib.cards[id];
  if (!own) return fail("no-change");
  const next = own.map((p) => Math.floor(p / DRUM) * DRUM + mod(angle(p) + by)), used = drumMap(lib);
  if (next.some((p) => { const t = used.get(p); return t && t.id !== id; })) return fail("drum-taken");
  const before = turnsFor(id, own);
  lib.cards[id] = next;
  judge(g, id, before);
  return OK;
}

/** What the Assembler finds: from every free start, each card as soon as the machine can take it. Other programs stay put. */
export function arrangement(lib: Library, id: RoutineId, room: number): number[] {
  const others: Library = { ...lib, cards: { ...lib.cards, [id]: undefined } }, open = new Set(free(others, room)), steps = ROUTINE_MAP[id].steps;
  let best: number[] = [], n = Infinity;
  for (const start of open) {
    const left = new Set(open), out = [start];
    left.delete(start);
    for (let i = 0; i + 1 < steps.length; i++) {
      let a = mod(angle(out[i]) + 1 + WORK[steps[i]]), spot = -1;
      for (let k = 0; k < DRUM && spot < 0; k++, a = mod(a + 1)) for (let r = 0; r < room; r++) if (left.has(r * DRUM + a)) { spot = r * DRUM + a; break; }
      if (spot < 0) break;
      out.push(spot); left.delete(spot);
    }
    if (out.length === steps.length && turnsFor(id, out) < n) { n = turnsFor(id, out); best = out; }
  }
  return best;
}
export function assemble(g: Game, id: RoutineId): Result {
  const lib = g.state.library, own = lib.cards[id];
  if (!g.hasFeature("assembler")) return fail("locked");
  if (!own) return fail("no-change");
  const next = arrangement(lib, id, rings(g)), before = turnsFor(id, own);
  if (!next.length || turnsFor(id, next) >= before) return fail("drum-no-better");
  lib.cards[id] = next;
  judge(g, id, before);
  return OK;
}

export function setCore(g: Game, id: RoutineId, on: boolean): Result {
  const lib = g.state.library, held = lib.core.slice(0, coreRoom(g)).filter((x) => x !== id);
  if (on && held.length >= coreRoom(g)) return fail("core-full");
  lib.core = on ? [...held, id] : held;
  return OK;
}

/** Puts the drum back to an earlier state, for Undo. */
export function restore(g: Game, cards: Library["cards"]): Result {
  g.state.library.cards = structuredClone(cards);
  return OK;
}
