import { RESEARCH, TASK_MAP } from "../sim/content";
import { Game, newGameState } from "../sim/sim";
import { arrangement, install } from "../sim/programs";
import type { OcProfile, RoutineId, Rotation, RouteKind, TaskPhaseDef } from "../sim/types";

// Worked examples for the wiki. Each one is a small hall run by the real simulation, so the pictures and the
// numbers cannot disagree with the game. Texts are in i18n/examples.ts; tools/examples.ts checks the outcomes.

export const EXAMPLE_W = 14, EXAMPLE_H = 6;

type Part = [defId: string, x: number, y: number, rot?: Rotation];
export type Readout = "output" | "temp" | "room" | "power" | "memory" | "bandwidth" | "latency" | "errors" | "bonus" | "research" | "digits" | "program";

export interface Variant {
  parts: Part[];
  cables?: [kind: RouteKind, a: number, b: number][]; // indexes into parts
  work?: Partial<TaskPhaseDef>;
  oc?: OcProfile | [freq: number, volt: number];
  research?: number; // share of compute reserved for research
  stored?: boolean; // Stored-Program research done
  program?: "loose" | "good" | "core"; // how "Add up a list" is written
}
/** `probe`: the part whose temperature is read, when it is not the tubes. `solid`: plays in the 1950s. */
export interface Example { focus?: string; heat?: boolean; probe?: string; solid?: boolean; show: Readout[]; variants: Record<string, Variant> }

const F = "mains-feed", BUS = "distribution-panel", RELAY = "relay-calculator", ACC = "tube-accumulator", MULT = "tube-multiplier", MP = "master-programmer";
const FT = "function-table", MERC = "mercury-delay-line", WILL = "williams-tube", CARDS = "card-reader", FAN = "ventilation-fan", AIR = "air-handler";
const DRUM_ = "magnetic-drum", GE = "germanium-board", SEQ = "transistor-sequencer", TAPE = "tape-unit", WALL = "partition", JUNC = "junction-processor", CORE = "core-memory", SI = "silicon-processor";
const UP: Rotation = 270, DOWN: Rotation = 90;

const fans = (y: number, rot: Rotation, ...xs: number[]): Part[] => xs.map((x) => [FAN, x, y, rot]);
/** A small transistor machine with its drum. */
const solid = (x: number, y = 2): Part[] => [[F, x, y], [SEQ, x + 2, y], [DRUM_, x + 3, y], [GE, x + 5, y], [GE, x + 6, y]];
const sum = { routines: ["sum"] as RoutineId[], memRec: 3000, bandwidth: 3000 };
/** Transformer, control, one tube bank and a function table, all touching. */
const computer = (x: number, y = 2): Part[] => [[F, x, y], [MP, x + 2, y], [ACC, x + 3, y], [FT, x + 5, y]];

const banks: Part[] = [[F, 0, 2], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2], [ACC, 10, 2], [ACC, 12, 2], ...fans(4, UP, 3, 5, 7, 10, 12), [AIR, 12, 0]];
const hall: Part[] = [[F, 0, 2], [F, 0, 4], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2], [ACC, 10, 2]];
const hallFans = fans(4, UP, 3, 4, 5, 6, 7, 8, 10);
const big = { memMin: 400, memRec: 2400 };

export const EXAMPLES = {
  loop: { heat: false, show: ["output", "temp", "power"], variants: { whole: { parts: [...computer(3), [CARDS, 9, 2], ...fans(4, UP, 6, 7)] } } },
  feed: { focus: F, show: ["output"], variants: {
    apart: { parts: [[F, 1, 2], [MP, 6, 2], [ACC, 7, 2], [FT, 9, 2]] },
    touching: { parts: computer(4) },
    cable: { parts: [[F, 1, 2], [MP, 6, 2], [ACC, 7, 2], [FT, 9, 2]], cables: [["power", 0, 1]] },
  } },
  power: { focus: F, show: ["output", "power"], variants: { one: { parts: banks }, two: { parts: [...banks, [F, 0, 0]] }, eco: { parts: banks, oc: "eco" } } },
  panel: { focus: BUS, show: ["output"], variants: { without: { parts: [[F, 2, 2], [MP, 5, 2], [ACC, 6, 2], [FT, 8, 2]] }, with: { parts: [[F, 2, 2], [MP, 5, 2], [ACC, 6, 2], [FT, 8, 2], [BUS, 4, 2]] } } },
  relay: { focus: RELAY, show: ["output", "digits"], variants: { simple: { parts: [...computer(3), [RELAY, 9, 2]], work: { precision: 8 } }, precise: { parts: [...computer(3), [RELAY, 9, 2]], work: { precision: 10, tags: ["high-precision"] } } } },
  precision: { focus: RELAY, show: ["output", "digits"], variants: { with: { parts: [...computer(3), [RELAY, 9, 2]], work: { precision: 10, tags: ["high-precision"] } }, without: { parts: computer(3), work: { precision: 10, tags: ["high-precision"] } } } },
  bank: { focus: ACC, heat: true, show: ["output", "temp"], variants: { one: { parts: computer(3) }, two: { parts: [[F, 2, 2], [MP, 4, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2]] }, cooled: { parts: [[F, 2, 2], [MP, 4, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2], ...fans(4, UP, 5, 6, 7, 8)] } } },
  multiplier: { focus: MULT, show: ["output", "bonus"], variants: { bank: { parts: [...computer(3), ...fans(4, UP, 6, 7)], work: { tags: ["parallel"] } }, multiplier: { parts: [[F, 3, 2], [MP, 5, 2], [MULT, 6, 2], [FT, 9, 2], ...fans(4, UP, 6, 7, 8)], work: { tags: ["parallel"] } } } },
  control: { focus: MP, show: ["output"], variants: { without: { parts: [[F, 4, 2], [ACC, 6, 2], [FT, 8, 2]] }, with: { parts: computer(4) } } },
  serial: { focus: MP, show: ["output", "bonus"], variants: { conductor: { parts: computer(4), work: { tags: ["serial"] } }, stored: { parts: computer(4), work: { tags: ["serial"] }, stored: true } } },
  table: { focus: FT, show: ["output", "memory"], variants: { small: { parts: computer(4) }, large: { parts: computer(4), work: big } } },
  distance: { focus: FT, show: ["output", "latency"], variants: {
    near: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 6, 2]], work: { tags: ["latency"], latencyTolUs: 60 } },
    far: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 12, 2]], cables: [["data", 2, 3], ["power", 2, 3]], work: { tags: ["latency"], latencyTolUs: 60 } },
  } },
  memory: { focus: MERC, show: ["output", "memory"], variants: {
    table: { parts: computer(3), work: { tags: ["memory-heavy"], memMin: 500, memRec: 4000, bandwidth: 2400 } },
    mercury: { parts: [[F, 3, 2], [MP, 5, 2], [ACC, 6, 2], [MERC, 8, 2]], work: { tags: ["memory-heavy"], memMin: 500, memRec: 4000, bandwidth: 2400 } },
  } },
  bandwidth: { focus: WILL, show: ["output", "bandwidth"], variants: {
    mercury: { parts: [[F, 3, 2], [MP, 5, 2], [ACC, 6, 2], [MERC, 8, 2]], work: { tags: ["bandwidth"], memRec: 2000, bandwidth: 14000 } },
    williams: { parts: [[F, 3, 2], [MP, 5, 2], [ACC, 6, 2], [WILL, 8, 2]], work: { tags: ["bandwidth"], memRec: 2000, bandwidth: 14000 } },
  } },
  cards: { focus: CARDS, show: ["output"], variants: { without: { parts: computer(4), work: { tags: ["io"] } }, with: { parts: [...computer(4), [CARDS, 10, 2]], work: { tags: ["io"] } } } },
  fan: { focus: FAN, heat: true, show: ["temp", "output"], variants: {
    none: { parts: computer(3), oc: "boost" },
    away: { parts: [...computer(3), ...fans(4, DOWN, 6)], oc: "boost" },
    toward: { parts: [...computer(3), ...fans(4, UP, 6)], oc: "boost" },
    four: { parts: [...computer(3), ...fans(4, UP, 6, 7), ...fans(1, DOWN, 6, 7)], oc: "boost" },
  } },
  air: { focus: AIR, heat: true, show: ["room", "temp", "output"], variants: {
    fans: { parts: [...hall, ...hallFans] },
    handler: { parts: [...hall, [AIR, 12, 4]], cables: [["power", 7, 8]] },
    both: { parts: [...hall, [AIR, 12, 4], ...hallFans], cables: [["power", 7, 8]] },
  } },
  cluster: { show: ["output"], variants: {
    touching: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 6, 2], [ACC, 7, 2]] },
    gap: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 6, 2], [ACC, 10, 2]], cables: [["power", 3, 4]] },
    cable: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 6, 2], [ACC, 10, 2]], cables: [["power", 3, 4], ["data", 3, 4]] },
    two: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [FT, 6, 2], [MP, 9, 2], [ACC, 10, 2], [FT, 12, 2]], cables: [["power", 3, 4]] },
  } },
  overclock: { show: ["output", "temp", "power"], variants: Object.fromEntries((["eco", "balanced", "boost"] as const).map((oc) => [oc, { parts: [...computer(4), ...fans(4, UP, 7)], oc }])) as Record<"eco" | "balanced" | "boost", Variant> },
  stability: { show: ["output", "errors", "temp"], variants: { low: { parts: [...computer(4), ...fans(4, UP, 7, 8), ...fans(1, DOWN, 7, 8)], oc: [1.35, 1] }, high: { parts: [...computer(4), ...fans(4, UP, 7, 8), ...fans(1, DOWN, 7, 8)], oc: [1.35, 1.2] } } },
  research: { show: ["output", "research"], variants: { off: { parts: computer(4) }, on: { parts: computer(4), research: 0.35 } } },
  balance: { show: ["output", "memory"], variants: { start: { parts: computer(3), work: big }, bank: { parts: [...computer(3), [ACC, 9, 2]], work: big }, memory: { parts: [...computer(3), [MERC, 9, 2]], work: big } } },
  phases: { show: ["output", "memory"], variants: { first: { parts: computer(4), work: { tags: ["parallel", "multi-phase"] } }, second: { parts: computer(4), work: { tags: ["memory-heavy", "multi-phase"], ...big } } } },
  drum: { solid: true, focus: DRUM_, show: ["output", "memory"], variants: {
    without: { parts: [[F, 3, 2], [SEQ, 5, 2], [FT, 6, 2], [GE, 7, 2], [GE, 8, 2]], work: sum, program: "good" },
    with: { parts: solid(3), work: sum, program: "good" },
  } },
  program: { solid: true, focus: DRUM_, show: ["output", "program"], variants: {
    loose: { parts: [...solid(3), [CORE, 10, 2]], work: sum, program: "loose" }, good: { parts: [...solid(3), [CORE, 10, 2]], work: sum, program: "good" }, core: { parts: [...solid(3), [CORE, 10, 2]], work: sum, program: "core" },
  } },
  germanium: { solid: true, focus: GE, heat: true, probe: GE, show: ["temp", "output"], variants: {
    beside: { parts: [[F, 0, 2], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [GE, 7, 2], [DRUM_, 8, 2], [FT, 3, 0]], work: sum, program: "good" },
    wall: { parts: [[F, 0, 2], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [GE, 8, 2], [DRUM_, 9, 2], [WALL, 7, 2], [WALL, 7, 3], [FT, 3, 0]], cables: [["power", 3, 5], ["data", 3, 5]], work: sum, program: "good" },
    apart: { parts: [[F, 0, 2], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [GE, 10, 2], [DRUM_, 11, 2], [FT, 3, 0]], cables: [["power", 3, 4], ["data", 3, 4]], work: sum, program: "good" },
  } },
  swap: { solid: true, show: ["output", "power"], variants: {
    tubes: { parts: [[F, 1, 2], [MP, 3, 2], [ACC, 4, 2], [ACC, 6, 2], [DRUM_, 8, 2], ...fans(4, UP, 4, 5, 6, 7)], work: sum, program: "good" },
    boards: { parts: solid(3), work: sum, program: "good" },
  } },
  sequencer: { solid: true, focus: SEQ, show: ["output", "power"], variants: {
    without: { parts: [[F, 3, 2], [DRUM_, 5, 2], [GE, 7, 2], [GE, 8, 2]], work: sum, program: "good" }, with: { parts: solid(3), work: sum, program: "good" },
  } },
  tape: { solid: true, focus: TAPE, show: ["output"], variants: {
    without: { parts: [...solid(3), [CARDS, 10, 2]], work: { ...sum, tags: ["files"] }, program: "good" }, with: { parts: [...solid(3), [TAPE, 10, 2]], work: { ...sum, tags: ["files"] }, program: "good" },
  } },
  junction: { solid: true, focus: JUNC, heat: true, probe: JUNC, show: ["temp", "output"], variants: {
    none: { parts: [[F, 2, 2], [SEQ, 4, 2], [DRUM_, 5, 2], [JUNC, 7, 2]], work: sum, program: "good", oc: "boost" },
    fans: { parts: [[F, 2, 2], [SEQ, 4, 2], [DRUM_, 5, 2], [JUNC, 7, 2], ...fans(4, UP, 7, 8)], work: sum, program: "good", oc: "boost" },
  } },
  silicon: { solid: true, focus: SI, heat: true, probe: SI, show: ["temp", "output"], variants: {
    calm: { parts: [[F, 2, 2], [SEQ, 4, 2], [DRUM_, 5, 2], [SI, 7, 2]], work: sum, program: "good" }, boost: { parts: [[F, 2, 2], [SEQ, 4, 2], [DRUM_, 5, 2], [SI, 7, 2]], work: sum, program: "good", oc: "boost" },
  } },
} satisfies Record<string, Example>;

export type ExampleId = keyof typeof EXAMPLES;
export type VariantId<K extends ExampleId> = keyof (typeof EXAMPLES)[K]["variants"] & string;

/** Which example belongs on which wiki page, and the case to open with. */
export const PAGE_EXAMPLE: Record<string, { id: ExampleId; at?: string }> = {
  "guide:loop": { id: "loop" }, "guide:cluster": { id: "cluster" }, "guide:output": { id: "balance" }, "guide:tags": { id: "multiplier" }, "guide:power": { id: "power" },
  "guide:heat": { id: "fan" }, "guide:overclock": { id: "overclock" }, "guide:memory": { id: "memory" }, "guide:cables": { id: "distance" }, "guide:research": { id: "research" },
  "module:mains-feed": { id: "feed", at: "touching" }, "module:distribution-panel": { id: "panel", at: "with" }, "module:relay-calculator": { id: "relay" }, "module:tube-accumulator": { id: "bank" },
  "module:tube-multiplier": { id: "multiplier", at: "multiplier" }, "module:master-programmer": { id: "control", at: "with" }, "module:function-table": { id: "table" }, "module:mercury-delay-line": { id: "memory", at: "mercury" },
  "module:williams-tube": { id: "bandwidth", at: "williams" }, "module:card-reader": { id: "cards", at: "with" }, "module:ventilation-fan": { id: "fan", at: "toward" }, "module:air-handler": { id: "air", at: "both" },
  "tag:serial": { id: "serial" }, "tag:parallel": { id: "multiplier" }, "tag:vector": { id: "multiplier" }, "tag:memory-heavy": { id: "memory" }, "tag:bandwidth": { id: "bandwidth" }, "tag:latency": { id: "distance" },
  "tag:sustained": { id: "overclock" }, "tag:time-sensitive": { id: "overclock", at: "boost" }, "tag:multi-phase": { id: "phases" }, "tag:thermal": { id: "fan" }, "tag:high-precision": { id: "precision" }, "tag:io": { id: "cards" },
  "loss:power": { id: "power" }, "loss:thermal": { id: "fan" }, "loss:memory": { id: "memory" }, "loss:interconnect": { id: "distance", at: "far" }, "loss:suitability": { id: "multiplier" }, "loss:stability": { id: "stability" },
  "loss:precision": { id: "precision" }, "loss:research": { id: "research", at: "on" },
  "guide:programs": { id: "program" }, "guide:germanium": { id: "germanium" }, "guide:decade": { id: "swap" }, "loss:program": { id: "program" }, "tag:files": { id: "tape" },
  "module:magnetic-drum": { id: "drum", at: "with" }, "module:germanium-board": { id: "germanium" }, "module:transistor-sequencer": { id: "sequencer", at: "with" }, "module:tape-unit": { id: "tape", at: "with" }, "module:partition": { id: "germanium", at: "wall" },
  "module:junction-processor": { id: "junction" }, "module:core-memory": { id: "program", at: "core" }, "module:silicon-processor": { id: "silicon" },
};

/** Ticks until temperatures have stopped moving. */
export const SETTLE = 2400;

/** Builds the hall, starts it and gives every working cluster an endless contract. */
export function buildExample(id: ExampleId, variant: string): Game {
  const ex: Example = EXAMPLES[id], v = ex.variants[variant];
  const st = newGameState(`example-${id}-${variant}`, "Wiki");
  Object.assign(st.facility, { width: EXAMPLE_W, height: EXAMPLE_H, temps: new Array<number>(EXAMPLE_W * EXAMPLE_H).fill(st.facility.roomTempC) });
  st.prologue.phase = "done";
  st.tutorial.done = st.tutorial.skipped = true;
  st.economy.cash = 1e6;
  for (const r of ["res-multiplier", "res-williams-tube", "res-ventilation"]) st.research.status[r] = "completed";
  if (v.stored) st.research.status["res-stored-program"] = "completed";
  if (ex.solid) { st.campaign.era = "transistor"; for (const r of RESEARCH) if (r.era === "transistor") st.research.status[r.id] = "completed"; }
  const g = new Game(st);
  g.enterDesign();
  const ids = v.parts.map(([def, x, y, rot]) => {
    const r = g.placeModule(def, x, y, rot ?? 0);
    if (!r.ok) throw new Error(`example ${id}/${variant}: ${def} at ${x},${y}: ${r.reason}`);
    return r.id!;
  });
  for (const [kind, a, b] of v.cables ?? []) { const r = g.connect(kind, ids[a], ids[b]); if (!r.ok) throw new Error(`example ${id}/${variant}: cable: ${r.reason}`); }
  g.applyDesign();
  if (v.program) {
    install(g, ["sum"]);
    if (v.program !== "loose") st.library.cards.sum = arrangement(st.library, "sum", 1);
    if (v.program === "core") st.library.core = ["sum"];
  }
  for (const m of Object.values(st.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 }; // the data sheet, no luck
  g.step(80);
  const key = `example-${id}-${variant}`;
  TASK_MAP[key] = { ...TASK_MAP["task-weather-pilot"], id: key, tutorial: false, deadlineSec: null, phases: [{ ops: 1e15, tags: [], memMin: 100, memRec: 600, bandwidth: 2000, latencyTolUs: 150, precision: 8, stabilityMin: 0, routines: [], ...v.work }] };
  // a hall that cannot run still gets its contract, so the page can say why nothing happens
  const all = st.facility.clusters, runs = all.filter((c) => c.valid), at = runs.length ? runs : all.slice(0, 1);
  st.tasks.slots = 9;
  at.forEach((c, i) => {
    st.tasks.instances.push({
      id: "example-" + i, defId: key, status: "active", phase: 0, phaseOps: 0, totalOps: 0, acceptedTick: st.tick, deadlineTick: null, clusterId: c.id, share: 1, weight: 1,
      delivered: 0, breakdown: null, blocked: null, windowStart: st.tick, windowOk: false, windowsPaid: 0, windowsMissed: 0, earned: 0, atRisk: false, etaTicks: null,
    });
    if (v.oc) { if (Array.isArray(v.oc)) g.setClusterProfile(c.id, "manual", v.oc[0], v.oc[1]); else g.setClusterProfile(c.id, v.oc); }
  });
  if (v.research) st.research.active = { id: "res-transistor-theory", progress: -1e15, share: v.research, startedTick: st.tick };
  g.step(1);
  g.drainEvents();
  return g;
}

export interface Reading { output: number; blocked: string | null; temp: number; room: number; power: number; supply: number; memory: number; bandwidth: number; latency: number; errors: number; bonus: number; research: number; digits: number; program: number }

export function readExample(g: Game, probe = "tube-"): Reading {
  const s = g.state, f = s.facility, k = s.tasks.instances, cl = f.clusters.find((c) => c.id === k[0]?.clusterId);
  let temp = f.roomTempC;
  for (const [id, r] of Object.entries(f.runtime)) if (f.live.modules[id].defId.startsWith(probe)) temp = Math.max(temp, r.tempC);
  return {
    output: k.reduce((a, t) => a + t.delivered, 0), blocked: k[0]?.blocked ?? null, temp, room: f.roomTempC, power: f.deliveredW, supply: f.supplyW,
    memory: cl?.memoryBytes ?? 0, bandwidth: cl?.bandwidthBps ?? 0, latency: cl?.latencyUs ?? 0, errors: cl ? cl.retryRate + cl.invalidRate : 0,
    bonus: (k[0]?.breakdown?.factors.suitability ?? 1) - 1, research: s.research.delivered, digits: cl?.precision ?? 0, program: k[0]?.breakdown?.factors.program ?? 1,
  };
}
