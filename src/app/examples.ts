import { eraById, MODULE_MAP, TASK_MAP } from "../sim/content";
import { Game, newGameState } from "../sim/sim";
import { circuitOn, coherenceOf } from "../sim/quantum";
import { shareOn, syncOf } from "../sim/sync";
import { cutZone, worstCase } from "../sim/traffic";
import type { OcProfile, Rotation, RouteKind, TaskPhaseDef } from "../sim/types";

// Worked examples for the wiki. Each one is a small hall run by the real simulation, so the pictures and the
// numbers cannot disagree with the game. Texts are in i18n/examples.ts; tools/examples.ts checks the outcomes.

export const EXAMPLE_W = 14, EXAMPLE_H = 6;

type Part = [defId: string, x: number, y: number, rot?: Rotation];
export type Readout = "output" | "temp" | "room" | "power" | "memory" | "bandwidth" | "latency" | "errors" | "bonus" | "research" | "digits" | "waiting" | "reads" | "hits" | "reserve" | "pace" | "valid" | "memory_us";

export interface Variant {
  parts: Part[];
  cables?: [kind: RouteKind, a: number, b: number][]; // indexes into parts
  work?: Partial<TaskPhaseDef>;
  oc?: OcProfile | [freq: number, volt: number];
  research?: number; // share of compute reserved for research
  stored?: boolean; // Stored-Program research done
  jobs?: number; // contracts taking turns on the machine
  pieces?: number; correct?: boolean; // how a quantum circuit is run
  cut?: number; // this distributor, counted from 0, stays dark
}
export interface Example { era?: "mainframe" | "personal" | "datacentre" | "training" | "quantum"; focus?: string; heat?: boolean; show: Readout[]; variants: Record<string, Variant> }

const F = "mains-feed", BUS = "distribution-panel", RELAY = "relay-calculator", ACC = "tube-accumulator", MULT = "tube-multiplier", MP = "master-programmer";
const FT = "function-table", MERC = "mercury-delay-line", WILL = "williams-tube", CARDS = "card-reader", FAN = "ventilation-fan", AIR = "air-handler";
const UP: Rotation = 270, DOWN: Rotation = 90;

const fans = (y: number, rot: Rotation, ...xs: number[]): Part[] => xs.map((x) => [FAN, x, y, rot]);
/** Transformer, control, one tube bank and a function table, all touching. */
const computer = (x: number, y = 2): Part[] => [[F, x, y], [MP, x + 2, y], [ACC, x + 3, y], [FT, x + 5, y]];

const banks: Part[] = [[F, 0, 2], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2], [ACC, 10, 2], [ACC, 12, 2], ...fans(4, UP, 3, 5, 7, 10, 12), [AIR, 12, 0]];
const hall: Part[] = [[F, 0, 2], [F, 0, 4], [MP, 2, 2], [ACC, 3, 2], [ACC, 5, 2], [ACC, 7, 2], [FT, 9, 2], [ACC, 10, 2]];
const hallFans = fans(4, UP, 3, 4, 5, 6, 7, 8, 10);
const big = { memMin: 400, memRec: 2400 };

/** Everything a chip needs on its left, two chips on a cryostat, and a compressor on a cable. */
const QPU = "superconducting-qpu", lab = (x = 12, y = 2): Part[] => [["filtered-supply", 0, 0], ["classical-processor", 2, 0], ["hybrid-scheduler", 3, 0], ["pulse-generator", 4, 0], [QPU, 5, 0], [QPU, 5, 1], ["cryostat", 6, 0], ["compressor", x, y]];
const helium: [kind: RouteKind, a: number, b: number][] = [["power", 6, 7]];
const corrected: Part[] = [...lab(), ["filtered-supply", 0, 2], ["syndrome-memory", 2, 2], ["error-decoder", 4, 2]];
const circuit = (micros: number) => ({ tags: ["parallel"], precision: 0, memMin: 32 * GIB, memRec: 64 * GIB, bandwidth: 1e8, latencyTolUs: 600, circuit: micros, needs: ["pulse-generator"] }) satisfies Partial<TaskPhaseDef>;

/** Power, host and memory; then racks around a switch at x, with coolant at the corners. */
const site: Part[] = [["substation", 0, 2], ["cpu-host", 2, 2], ["hbm-rack", 3, 2]], GPU = "gpu-rack", MATRIX = "matrix-rack", SWITCH = "fast-switch", COOL = "liquid-distributor", GIB = 1024 ** 3;
const around = (x: number, ...chips: string[]): Part[] => [[SWITCH, x, 2], ...chips.map((d, i): Part => [d, [x - 1, x + 1, x, x][i], [2, 2, 0, 3][i]]), [COOL, x - 1, 1], [COOL, x + 1, 1], [COOL, x - 1, 4], [COOL, x + 1, 4]];
const learning = { tags: ["parallel"], precision: 6, memMin: 256 * GIB, memRec: 1024 * GIB, bandwidth: 6e11, latencyTolUs: 600, sync: 0.2 } satisfies Partial<TaskPhaseDef>;
const pair = [...site, [GPU, 4, 2], [SWITCH, 5, 2], [GPU, 6, 2]] satisfies Part[];

/** A row of racks behind its own distributor. */
const shelf = (y: number, ...racks: string[]): Part[] => [["ups", 0, y], ["rack-pdu", 2, y], ...["load-balancer", "gateway", "storage-array", ...racks].map((d, i): Part => [d, 3 + i, y])];
const WEB = "web-rack", visitors = { tags: ["serial"], memMin: 16 * 1024 ** 3, memRec: 48 * 1024 ** 3, bandwidth: 8e8 } satisfies Partial<TaskPhaseDef>;
const oneZone: Part[] = [...shelf(2, WEB, WEB, WEB, WEB), ["floor-cooler", 7, 0], ["floor-cooler", 7, 4]], twoZones: Part[] = [...shelf(1, WEB, WEB), ...shelf(3, WEB, WEB), ["floor-cooler", 8, 1], ["floor-cooler", 8, 3]];

/** Supply, controller, memory and a board whose fast socket is free on the right. */
const garage = (board = "cisc-board"): Part[] => [["switching-supply", 1, 2], ["bus-controller", 2, 2], [board, 3, 2], ["dram-board", 3, 1], ["dram-board", 3, 0], ["case-fan", 3, 4, UP], ["case-fan", 4, 4, UP]];
const KB = 1024, invoices = { tags: ["serial"], memMin: 128 * KB, memRec: 256 * KB, bandwidth: 400000, reads: 0.55, locality: 0.95, working: 24 * KB } satisfies Partial<TaskPhaseDef>, plans = { memMin: 256 * KB, memRec: 512 * KB, bandwidth: 700000, reads: 0.25, locality: 0.5, working: 96 * KB, math: 0.45 };
const inSlot = (part: string): Part => [part, 5, 2];

/** Supply, console, core memory and a transistor processor, all touching. The processor's right side is free for a channel. */
const cabinet: Part[] = [["regulated-supply", 1, 2], ["batch-console", 3, 2], ["core-memory", 3, 3], ["discrete-processor", 5, 2]];
const CH = "io-channel", TAPE = "tape-drive", DISK = "disk-file";
const oneLine: Part[] = [...cabinet, [CH, 7, 2], [TAPE, 8, 2]], twoReels: Part[] = [...oneLine, [TAPE, 7, 4]];
const payroll: Partial<TaskPhaseDef> = { tags: ["serial"], memMin: 8192, memRec: 16384, bandwidth: 20000, data: 0.068 }, inAnyOrder = { memMin: 8192, memRec: 16384, bandwidth: 20000, data: 0.045, random: true };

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
  reels: { era: "mainframe", focus: CH, show: ["output", "waiting"], variants: {
    one: { parts: oneLine, work: payroll }, two: { parts: twoReels, work: payroll }, far: { parts: [...cabinet, [CH, 7, 2], [TAPE, 9, 2]], work: payroll },
  } },
  channels: { era: "mainframe", focus: CH, show: ["output", "waiting"], variants: {
    balanced: { parts: twoReels, work: payroll }, boost: { parts: [...twoReels, ["chilled-air", 5, 0]], work: payroll, oc: "boost" }, second: { parts: [...twoReels, [CH, 5, 4], [TAPE, 6, 4], [TAPE, 4, 4], ["chilled-air", 5, 0]], work: payroll, oc: "boost" },
  } },
  drum: { era: "mainframe", focus: "magnetic-drum", show: ["output", "waiting"], variants: {
    without: { parts: oneLine, work: { ...payroll, memMin: 30720, memRec: 32768, data: 0.04 } }, with: { parts: [...oneLine, ["magnetic-drum", 3, 1]], work: { ...payroll, memMin: 30720, memRec: 32768, data: 0.04 } },
  } },
  order: { era: "mainframe", focus: DISK, show: ["output", "waiting"], variants: {
    tape: { parts: twoReels, work: inAnyOrder }, disk: { parts: [...cabinet, [CH, 7, 2], [DISK, 8, 2]], work: inAnyOrder },
  } },
  chilled: { era: "mainframe", focus: "chilled-air", heat: true, show: ["output", "temp"], variants: {
    without: { parts: [...cabinet, ["discrete-processor", 5, 0]], oc: "boost" }, with: { parts: [...cabinet, ["discrete-processor", 5, 0], ["chilled-air", 7, 1]], oc: "boost" },
  } },
  chips: { era: "mainframe", focus: "integrated-processor", show: ["output", "digits"], variants: {
    cards: { parts: cabinet, work: { precision: 14, tags: ["high-precision"], memMin: 8192, memRec: 16384 } }, chips: { parts: [...cabinet.slice(0, 3), ["integrated-processor", 5, 2]], work: { precision: 14, tags: ["high-precision"], memMin: 8192, memRec: 16384 } },
    mixed: { parts: [...cabinet, ["integrated-processor", 5, 0]], work: { precision: 14, tags: ["high-precision"], memMin: 8192, memRec: 16384 } },
  } },
  closeby: { era: "personal", focus: "sram-cache", show: ["output", "hits", "waiting"], variants: {
    empty: { parts: garage(), work: invoices }, cache: { parts: [...garage(), inSlot("sram-cache")], work: invoices }, beside: { parts: [...garage(), ["sram-cache", 7, 2]], work: invoices },
  } },
  slot: { era: "personal", focus: "math-coprocessor", show: ["output"], variants: {
    empty: { parts: garage(), work: plans }, cache: { parts: [...garage(), inSlot("sram-cache")], work: plans }, math: { parts: [...garage(), inSlot("math-coprocessor")], work: plans },
  } },
  chipset: { era: "personal", focus: "risc-board", show: ["output", "waiting"], variants: {
    cisc: { parts: [...garage(), inSlot("sram-cache")], work: invoices }, bare: { parts: garage("risc-board"), work: invoices }, risc: { parts: [...garage("risc-board"), inSlot("sram-cache")], work: invoices },
  } },
  turns: { era: "personal", focus: "sram-cache", show: ["output", "hits"], variants: {
    one: { parts: [...garage(), inSlot("sram-cache")], work: invoices }, two: { parts: [...garage(), inSlot("sram-cache")], work: invoices, jobs: 2 },
  } },
  failure: { era: "datacentre", focus: "rack-pdu", show: ["output", "reserve"], variants: {
    single: { parts: oneZone, work: visitors }, dark: { parts: oneZone, work: visitors, cut: 0 }, twin: { parts: twoZones, work: visitors }, halfdark: { parts: twoZones, work: visitors, cut: 0 },
  } },
  coldair: { era: "datacentre", focus: "floor-cooler", heat: true, show: ["output", "temp"], variants: {
    none: { parts: shelf(2, WEB, WEB, WEB, WEB), work: visitors, oc: "boost" }, cooler: { parts: [...shelf(2, WEB, WEB, WEB, WEB), ["floor-cooler", 7, 0]], work: visitors, oc: "boost" }, aisle: { parts: [...shelf(2, WEB, WEB, WEB, WEB), ["containment", 10, 2, 180], ["containment", 10, 3, 180]], work: visitors, oc: "boost" },
  } },
  island: { era: "training", focus: SWITCH, show: ["output", "pace"], variants: {
    none: { parts: [...site, ...[4, 5, 6, 7].flatMap((x): Part[] => [[GPU, x, 2], [COOL, x, 1], [COOL, x, 4]])], work: learning }, two: { parts: [...site, [GPU, 4, 2], [SWITCH, 5, 2], [GPU, 5, 3], ["hbm-rack", 6, 2], [SWITCH, 7, 2], [GPU, 7, 3], [GPU, 8, 2], [COOL, 4, 1], [COOL, 4, 4], [COOL, 6, 4], [COOL, 8, 1], [COOL, 8, 4]], work: learning }, one: { parts: [...site, ...around(5, GPU, GPU, GPU, GPU)], work: learning },
  } },
  last: { era: "training", focus: GPU, show: ["output", "pace"], variants: {
    same: { parts: [...site, ...around(5, MATRIX, MATRIX, MATRIX, MATRIX)], work: learning }, mixed: { parts: [...site, ...around(5, MATRIX, MATRIX, MATRIX, GPU)], work: learning }, three: { parts: [...site, ...around(5, MATRIX, MATRIX, MATRIX)], work: learning },
  } },
  light: { era: "training", focus: "photonic-link", show: ["output", "pace"], variants: {
    single: { parts: [...site, ...around(5, GPU, GPU, GPU, GPU)], work: learning }, copper: { parts: [...site, ...around(5, GPU, GPU, GPU, GPU), ["hbm-rack", 7, 2], ...around(9, GPU, GPU, GPU, GPU)], work: learning }, light: { parts: [...site, ...around(5, GPU, GPU, GPU, GPU), ["hbm-rack", 7, 2], ["photonic-link", 7, 4], ...around(9, GPU, GPU, GPU, GPU)], work: learning },
  } },
  coolant: { era: "training", focus: COOL, heat: true, show: ["output", "temp", "pace"], variants: {
    none: { parts: pair, work: learning, oc: "boost" }, half: { parts: [...pair, [COOL, 6, 4]], work: learning, oc: "boost" }, both: { parts: [...pair, [COOL, 4, 4], [COOL, 6, 4]], work: learning, oc: "boost" },
  } },
  pieces: { era: "quantum", focus: QPU, show: ["output", "valid"], variants: {
    whole: { parts: lab(), cables: helium, work: circuit(150) }, three: { parts: lab(), cables: helium, work: circuit(150), pieces: 3 }, twelve: { parts: lab(), cables: helium, work: circuit(150), pieces: 12 },
  } },
  correcting: { era: "quantum", focus: "error-decoder", show: ["output", "valid"], variants: {
    short: { parts: corrected, cables: helium, work: circuit(30), pieces: 2 }, shortfix: { parts: corrected, cables: helium, work: circuit(30), pieces: 2, correct: true }, long: { parts: corrected, cables: helium, work: circuit(700), pieces: 2 }, longfix: { parts: corrected, cables: helium, work: circuit(700), pieces: 2, correct: true },
  } },
  shaking: { era: "quantum", focus: "compressor", show: ["memory_us", "valid"], variants: {
    near: { parts: lab(5, 3), cables: helium, work: circuit(80) }, far: { parts: lab(), cables: helium, work: circuit(80) }, shield: { parts: [...lab(5, 3), ["magnetic-shield", 5, 2]], cables: helium, work: circuit(80) },
  } },
  boosted: { era: "personal", focus: "cisc-board", heat: true, show: ["output", "temp", "waiting"], variants: {
    balanced: { parts: garage(), work: invoices }, boost: { parts: garage(), work: invoices, oc: "boost" }, cached: { parts: [...garage(), inSlot("sram-cache")], work: invoices, oc: "boost" },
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
};

/** The same for pages of a later era; a page without one there shows none, rather than a machine from another time. */
const ERA_EXAMPLE: Record<string, typeof PAGE_EXAMPLE> = {
  mainframe: {
    "guide:loop": { id: "reels", at: "two" }, "guide:feed": { id: "reels" }, "guide:cluster": { id: "reels", at: "far" }, "guide:heat": { id: "chilled" }, "guide:overclock": { id: "channels" }, "loss:feed": { id: "channels", at: "boost" }, "loss:thermal": { id: "chilled" },
    "module:io-channel": { id: "channels", at: "second" }, "module:tape-drive": { id: "reels", at: "two" }, "module:magnetic-drum": { id: "drum", at: "with" }, "module:disk-file": { id: "order", at: "disk" }, "module:chilled-air": { id: "chilled", at: "with" },
    "module:integrated-processor": { id: "chips", at: "chips" }, "module:discrete-processor": { id: "channels" }, "tag:high-precision": { id: "chips" }, "loss:precision": { id: "chips", at: "mixed" }, "module:batch-console": { id: "reels", at: "two" },
  },
  quantum: {
    "guide:loop": { id: "pieces" }, "guide:coherence": { id: "pieces", at: "three" }, "guide:cluster": { id: "shaking", at: "far" }, "guide:overclock": { id: "pieces", at: "three" }, "loss:valid": { id: "pieces" }, "loss:spare": { id: "correcting", at: "shortfix" }, "loss:keeps": { id: "pieces", at: "twelve" },
    "module:superconducting-qpu": { id: "pieces" }, "module:cryostat": { id: "shaking", at: "far" }, "module:compressor": { id: "shaking" }, "module:magnetic-shield": { id: "shaking", at: "shield" }, "module:classical-processor": { id: "pieces", at: "three" }, "module:syndrome-memory": { id: "correcting", at: "longfix" }, "module:error-decoder": { id: "correcting", at: "longfix" },
  },
  training: {
    "guide:loop": { id: "island", at: "one" }, "guide:step": { id: "last" }, "guide:cluster": { id: "island" }, "guide:heat": { id: "coolant" }, "guide:overclock": { id: "coolant", at: "both" }, "loss:sync": { id: "last", at: "mixed" }, "loss:thermal": { id: "coolant", at: "half" },
    "module:fast-switch": { id: "island" }, "module:gpu-rack": { id: "island", at: "one" }, "module:matrix-rack": { id: "last" }, "module:photonic-link": { id: "light" }, "module:liquid-distributor": { id: "coolant", at: "both" }, "module:hbm-rack": { id: "light", at: "copper" }, "module:cpu-host": { id: "island", at: "one" }, "module:substation": { id: "island", at: "one" },
  },
  datacentre: {
    "guide:loop": { id: "failure", at: "twin" }, "guide:zones": { id: "failure" }, "guide:cluster": { id: "failure", at: "twin" }, "guide:heat": { id: "coldair" }, "loss:thermal": { id: "coldair" }, "guide:overclock": { id: "coldair", at: "cooler" },
    "module:rack-pdu": { id: "failure", at: "dark" }, "module:load-balancer": { id: "failure", at: "halfdark" }, "module:gateway": { id: "failure", at: "twin" }, "module:web-rack": { id: "failure" }, "module:floor-cooler": { id: "coldair", at: "cooler" }, "module:containment": { id: "coldair", at: "aisle" }, "module:ups": { id: "failure" },
  },
  personal: {
    "guide:loop": { id: "closeby", at: "cache" }, "guide:cache": { id: "closeby" }, "guide:cluster": { id: "closeby", at: "beside" }, "guide:overclock": { id: "boosted" }, "guide:tags": { id: "slot" }, "guide:heat": { id: "boosted", at: "boost" },
    "loss:cache": { id: "closeby" }, "loss:math": { id: "slot" }, "tag:high-precision": { id: "slot", at: "math" },
    "module:cisc-board": { id: "closeby" }, "module:risc-board": { id: "chipset" }, "module:sram-cache": { id: "turns" }, "module:math-coprocessor": { id: "slot", at: "math" }, "module:bus-controller": { id: "closeby", at: "cache" }, "module:case-fan": { id: "boosted", at: "boost" },
  },
};
export const pageExample = (page: string, era: string) => (era === "tube" ? PAGE_EXAMPLE : ERA_EXAMPLE[era] ?? {})[page];
export const ALL_PAGE_EXAMPLES: [era: string, page: string, spec: { id: ExampleId; at?: string }][] = [["tube", PAGE_EXAMPLE] as const, ...Object.entries(ERA_EXAMPLE)].flatMap(([era, m]) => Object.entries(m).map(([page, spec]): [string, string, { id: ExampleId; at?: string }] => [era, page, spec]));

/** Ticks until temperatures have stopped moving. */
export const SETTLE = 2400;

/** Builds the hall, starts it and gives every working cluster an endless contract. */
export function buildExample(id: ExampleId, variant: string): Game {
  const ex: Example = EXAMPLES[id], v = ex.variants[variant];
  const era = eraById(ex.era ?? "tube"), st = newGameState(`example-${id}-${variant}`, "Wiki", era);
  Object.assign(st.facility, { width: EXAMPLE_W, height: EXAMPLE_H, temps: new Array<number>(EXAMPLE_W * EXAMPLE_H).fill(st.facility.roomTempC) });
  st.prologue.phase = "done";
  st.tutorial.done = st.tutorial.skipped = true;
  st.economy.cash = 1e9;
  for (const r of era.modules.flatMap((m) => m.unlock ?? [])) st.research.status[r] = "completed";
  if (v.correct !== undefined) st.research.status["res-error-correction"] = "completed";
  if (v.stored) st.research.status["res-stored-program"] = "completed";
  const g = new Game(st);
  g.enterDesign();
  const ids = v.parts.map(([def, x, y, rot]) => {
    const r = g.placeModule(def, x, y, rot ?? 0);
    if (!r.ok) throw new Error(`example ${id}/${variant}: ${def} at ${x},${y}: ${r.reason}`);
    return r.id!;
  });
  for (const [kind, a, b] of v.cables ?? []) { const r = g.connect(kind, ids[a], ids[b]); if (!r.ok) throw new Error(`example ${id}/${variant}: cable: ${r.reason}`); }
  g.applyDesign();
  for (const m of Object.values(st.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 }; // the data sheet, no luck
  g.step(80);
  const key = `example-${id}-${variant}`;
  TASK_MAP[key] = { ...TASK_MAP[era.firstTask], id: key, tutorial: false, deadlineSec: null, phases: [{ ops: 1e15, tags: [], memMin: 100, memRec: 600, bandwidth: 2000, latencyTolUs: 150, precision: 8, stabilityMin: 0, data: 0, random: false, needs: [], reads: 0, locality: 0, working: 0, math: 0, sync: 0, circuit: 0, ...v.work }] };
  // a hall that cannot run still gets its contract, so the page can say why nothing happens
  const all = st.facility.clusters, runs = all.filter((c) => c.valid), at = runs.length ? runs : all.slice(0, 1);
  st.tasks.slots = 9;
  for (let j = 0; j < (v.jobs ?? 1); j++) at.forEach((c, i) => {
    st.tasks.instances.push({
      id: "example-" + i + (j ? "-" + j : ""), defId: key, status: "active", phase: 0, phaseOps: 0, totalOps: 0, acceptedTick: st.tick, deadlineTick: null, clusterId: c.id, share: 1, weight: 1,
      delivered: 0, breakdown: null, blocked: null, windowStart: st.tick, windowOk: false, windowsPaid: 0, windowsMissed: 0, earned: 0, atRisk: false, etaTicks: null,
    });
    if (v.oc) { if (Array.isArray(v.oc)) g.setClusterProfile(c.id, "manual", v.oc[0], v.oc[1]); else g.setClusterProfile(c.id, v.oc); }
  });
  if (v.research) st.research.active = { id: era.capstone, progress: -1e15, share: v.research, startedTick: st.tick };
  if (v.pieces || v.correct) for (const c of all) st.quantum[c.id] = { pieces: v.pieces ?? 1, correct: !!v.correct };
  if (v.cut !== undefined) cutZone(g, g.topology().zoneList[v.cut], 0, 1e7, true);
  g.step(1);
  g.drainEvents();
  return g;
}

export interface Reading { output: number; blocked: string | null; temp: number; room: number; power: number; supply: number; memory: number; bandwidth: number; latency: number; errors: number; bonus: number; research: number; digits: number; waiting: number; reads: number; hits: number; reserve: number; pace: number; valid: number; memory_us: number }

export function readExample(g: Game): Reading {
  const s = g.state, f = s.facility, k = s.tasks.instances, cl = f.clusters.find((c) => c.id === k[0]?.clusterId);
  let temp = f.roomTempC;
  for (const [id, r] of Object.entries(f.runtime)) if (MODULE_MAP[f.live.modules[id].defId].computeFlops) temp = Math.max(temp, r.tempC);
  // reels come and go, so machines that read are judged by their average
  const b = k[0]?.breakdown, sec = (s.tick - (k[0]?.acceptedTick ?? 0)) / 10, feeds = (s.feed.clusters[cl?.id ?? ""]?.need ?? 0) > 0 && sec > 60;
  const output = k.reduce((a, t) => a + (feeds ? t.totalOps / sec : t.delivered), 0);
  const could = b ? Object.entries(b.factors).reduce((a, [f, v]) => (f === "feed" ? a : a * v), b.theoretical) : 0;
  return {
    output, blocked: k[0]?.blocked ?? null, temp, room: f.roomTempC, power: f.deliveredW, supply: f.supplyW,
    memory: cl?.memoryBytes ?? 0, bandwidth: cl?.bandwidthBps ?? 0, latency: cl?.latencyUs ?? 0, errors: cl ? cl.retryRate + cl.invalidRate : 0,
    bonus: (k[0]?.breakdown?.factors.suitability ?? 1) - 1, research: s.research.delivered, digits: cl?.precision ?? 0, hits: s.cache[cl?.id ?? ""]?.hit ?? 0, reserve: cl ? worstCase(g, cl).left : 0, pace: cl ? syncOf(g, cl, shareOn(g, cl)).rhythm : 0, valid: cl ? coherenceOf(g, cl, circuitOn(g, cl)).valid : 0, memory_us: cl ? coherenceOf(g, cl, circuitOn(g, cl)).memory : 0, waiting: cl?.cores.length ? s.cache[cl.id]?.wait ?? 0 : feeds && could > 0 ? Math.max(0, 1 - output / could) : 0, reads: s.feed.clusters[cl?.id ?? ""]?.need ?? 0,
  };
}
