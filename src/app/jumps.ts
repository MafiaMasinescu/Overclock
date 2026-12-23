import { eraById, TASK_MAP } from "../sim/content";
import { DATACENTRE_ERA } from "../sim/eras/datacentre";
import { MAINFRAME_ERA } from "../sim/eras/mainframe";
import { PERSONAL_ERA } from "../sim/eras/personal";
import { QUANTUM_ERA } from "../sim/eras/quantum";
import { TRAINING_ERA } from "../sim/eras/training";
import { TUBE_ERA } from "../sim/eras/tube";
import { endPrologue } from "../sim/prologue";
import { Game, newGameState } from "../sim/sim";
import type { EraDef } from "../sim/era";
import type { Rotation } from "../sim/types";

// Developer mode's shortcuts through the campaign. Each one builds the game a decent player would have at that point.

type Part = EraDef["starter"][number];
const UP: Rotation = 270;
const HALL_1947: Part[] = [...TUBE_ERA.starter, ["tube-accumulator", 9, 6], ["ventilation-fan", 9, 8, UP], ["ventilation-fan", 10, 8, UP], ["mercury-delay-line", 5, 5], ["mains-feed", 2, 9], ["tube-accumulator", 11, 6], ["ventilation-fan", 11, 8, UP], ["ventilation-fan", 12, 8, UP], ["air-handler", 14, 2]];
const HALL_1948: Part[] = [...HALL_1947, ["tube-multiplier", 13, 6], ["ventilation-fan", 13, 8, UP], ["ventilation-fan", 14, 8, UP], ["ventilation-fan", 15, 8, UP], ["mains-feed", 2, 12], ["tube-multiplier", 16, 6], ["ventilation-fan", 16, 8, UP], ["ventilation-fan", 17, 8, UP], ["ventilation-fan", 18, 8, UP], ["mains-feed", 19, 9]];

function build(g: Game, parts: Part[]) {
  g.state.economy.cash = 1e12;
  g.enterDesign();
  for (const [def, x, y, rot] of parts) { const r = g.placeModule(def, x, y, rot ?? 0); if (!r.ok) throw new Error(`jump: ${def} at ${x},${y}: ${r.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
}

const HALL_1964: Part[] = [
  ["regulated-supply", 1, 5], ["regulated-supply", 1, 7], ["batch-console", 3, 5], ["core-memory", 3, 6], ["core-memory", 3, 7], ["discrete-processor", 5, 6], ["discrete-processor", 5, 4], ["discrete-processor", 7, 4],
  ["io-channel", 7, 6], ["tape-drive", 8, 6], ["tape-drive", 7, 8], ["io-channel", 5, 8], ["tape-drive", 6, 8], ["tape-drive", 4, 8], ["magnetic-drum", 3, 4], ["chilled-air", 4, 1], ["chilled-air", 9, 3],
  ["io-channel", 9, 6], ["disk-file", 10, 6],
];
const HALL_1969: Part[] = [
  ["regulated-supply", 1, 5], ["regulated-supply", 1, 7], ["regulated-supply", 19, 4], ["batch-console", 3, 5], ["core-memory", 3, 6], ["core-memory", 9, 3], ["core-memory", 9, 5], ["core-memory", 9, 4], ["integrated-processor", 5, 6], ["integrated-processor", 5, 4],
  ["integrated-processor", 7, 4], ["io-channel", 7, 6], ["tape-drive", 8, 6], ["tape-drive", 7, 8], ["io-channel", 5, 8], ["tape-drive", 6, 8], ["magnetic-drum", 3, 4], ["chilled-air", 5, 2], ["chilled-air", 7, 2], ["chilled-air", 11, 2], ["chilled-air", 3, 7], ["chilled-air", 13, 3],
  ["integrated-processor", 11, 4], ["io-channel", 9, 6], ["disk-file", 10, 6], ["io-channel", 12, 6], ["disk-file", 13, 6], ["terminal", 9, 8], ["terminal", 9, 9],
];

function later(g: Game, o: { year: number; parts: Part[]; research: string[]; tasks: string[]; cash: number; rd: number; rep: number }) {
  const s = g.state, era = eraById(s.campaign.era);
  endPrologue(g, true);
  s.tutorial.done = s.tutorial.skipped = true;
  s.tick = s.campaign.eraTick + (o.year - era.years[0]) * era.yearSec * 10;
  s.campaign.year = o.year;
  for (const id of o.research) s.research.status[id] = "completed";
  s.tasks.completedDefs = [...o.tasks];
  s.research.evidence = [...new Set(o.tasks.flatMap((id) => TASK_MAP[id].evidence))].sort();
  build(g, o.parts);
  g.step(100);
  s.economy.cash = o.cash; s.research.rd = o.rd; s.campaign.reputation = o.rep;
}

const R47 = ["res-modular-chassis", "res-tube-burn-in", "res-ventilation", "res-benchmark-method"];
const T47 = ["task-weather-pilot", "task-wiring-study", "task-firing-tables"];

/** One machine on the bench: its board at x, y, the plug-in part on its right, memory above it, fans below. */
const desk = (x: number, y: number, board: string, plug: string, ram: number, ...more: Part[]): Part[] => [
  ["switching-supply", x - 2, y], ["bus-controller", x - 1, y], [board, x, y], [plug, x + 2, y], ...Array.from({ length: ram }, (_, i): Part => ["dram-board", x, y - 1 - i]), ["case-fan", x, y + 2, UP], ["case-fan", x + 1, y + 2, UP], ...more];
const BENCH_1982: Part[] = [...desk(5, 4, "cisc-board", "sram-cache", 2, ["floppy-drive", 4, 3], ["hard-disk", 7, 3]), ...desk(14, 4, "cisc-board", "math-coprocessor", 2, ["floppy-drive", 13, 3])];
const BENCH_1988: Part[] = [...desk(5, 5, "risc-board", "sram-cache", 4, ["floppy-drive", 4, 4], ["hard-disk", 7, 4], ["ethernet-card", 8, 5]), ...desk(14, 5, "risc-board", "math-coprocessor", 3, ["floppy-drive", 13, 4], ["hard-disk", 16, 4]), ...desk(5, 12, "risc-board", "sram-cache", 2, ["hard-disk", 7, 11], ["dram-board", 3, 11], ["ethernet-card", 8, 12])];

/** A row of racks behind its own distributor. */
const rack = (y: number, ...racks: string[]): Part[] => [["ups", 1, y], ["rack-pdu", 3, y], ...["load-balancer", "gateway", ...racks].map((d, i): Part => [d, 4 + i, y])];
const HALL_2005: Part[] = [...rack(5, "storage-array", "web-rack", "web-rack", "web-rack", "multicore-rack", "storage-array"), ...rack(7, "storage-array", "web-rack", "web-rack", "web-rack", "multicore-rack", "storage-array"), ["floor-cooler", 7, 3], ["floor-cooler", 10, 3], ["floor-cooler", 7, 9], ["floor-cooler", 10, 9]];
const HALL_2014: Part[] = [
  ...rack(4, "storage-array", "multicore-rack", "multicore-rack", "multicore-rack", "flash-cache", "multicore-rack", "storage-array"), ...rack(6, "storage-array", "multicore-rack", "multicore-rack", "multicore-rack", "flash-cache", "multicore-rack", "storage-array"),
  ["ups", 1, 2], ["ups", 1, 8], ["floor-cooler", 7, 2], ["floor-cooler", 10, 2], ["floor-cooler", 7, 8], ["floor-cooler", 10, 8],
  ["ups", 1, 11], ["ups", 1, 13], ["rack-pdu", 3, 11], ["load-balancer", 4, 11], ["storage-array", 5, 11], ["storage-array", 6, 11], ["storage-array", 7, 11], ["compute-node", 8, 11], ["compute-node", 8, 13], ["floor-cooler", 10, 11], ["floor-cooler", 10, 13], ["compute-node", 12, 11], ["compute-node", 12, 13], ["floor-cooler", 14, 12], ["storage-array", 7, 13],
];

const R64 = ["res-tape-control", "res-buffering", "res-clean-supply", "res-random-access", "res-timing-suite", "res-parity"];
const T64 = ["task-payroll", "task-queue-study", "task-orbit", "task-census-tapes"];

/** Four accelerators around one fast switch, with coolant at every corner. */
const island = (x: number, y: number, chip: string): Part[] => [["fast-switch", x, y], [chip, x - 1, y], [chip, x + 1, y], [chip, x, y - 2], [chip, x, y + 1], ["liquid-distributor", x - 1, y - 1], ["liquid-distributor", x + 1, y - 1], ["liquid-distributor", x - 1, y + 2], ["liquid-distributor", x + 1, y + 2]];
const ANSWERS: Part[] = [["substation", 1, 11], ["cpu-host", 3, 11], ["hbm-rack", 4, 11], ["inference-node", 5, 11], ["inference-node", 6, 11], ["hbm-rack", 7, 11], ["inference-node", 8, 11], ["inference-node", 9, 11], ["liquid-distributor", 5, 13], ["liquid-distributor", 6, 13], ["liquid-distributor", 7, 13], ["liquid-distributor", 10, 13], ["heat-exchanger", 8, 13]];
const HALL_2026: Part[] = [["substation", 1, 5], ["cpu-host", 3, 5], ["hbm-rack", 4, 5], ["hbm-rack", 4, 3], ["hbm-rack", 8, 5], ...island(6, 5, "gpu-rack"), ...ANSWERS.slice(0, 5), ["liquid-distributor", 5, 13], ["liquid-distributor", 6, 13], ["heat-exchanger", 8, 13]];
const HALL_2040: Part[] = [["substation", 1, 5], ["cpu-host", 3, 5], ["hbm-rack", 4, 5], ["hbm-rack", 4, 3], ["hbm-rack", 8, 5], ...island(6, 5, "gpu-rack"), ...ANSWERS,
  ["cpu-host", 12, 5], ["hbm-rack", 13, 5], ["hbm-rack", 13, 3], ["model-store", 12, 7], ...island(15, 5, "matrix-rack"), ["hbm-rack", 17, 5], ["photonic-link", 17, 7], ...island(19, 5, "matrix-rack"), ["heat-exchanger", 21, 5], ["heat-exchanger", 11, 2], ["substation", 21, 8], ["substation", 21, 11]];

/** A cryostat with four chips, and everything that talks to them from the left. */
const crown = (chip: string): Part[] => [["cryostat", 7, 5], [chip, 6, 5], [chip, 6, 6], [chip, 7, 4], [chip, 8, 4], ["hybrid-scheduler", 6, 4], ["pulse-generator", 5, 5], ["hybrid-scheduler", 4, 5], ["classical-processor", 3, 5], ["filtered-supply", 1, 5]];
const LAB_2053: Part[] = [...crown("superconducting-qpu"), ["readout-amplifier", 5, 4], ["classical-processor", 3, 7], ["classical-processor", 4, 7], ["compressor", 11, 4], ["magnetic-shield", 10, 4], ["magnetic-shield", 10, 5], ["filtered-supply", 1, 7]];
const LAB_2061: Part[] = [...crown("modular-qpu"), ["readout-amplifier", 5, 4], ["classical-processor", 3, 7], ["classical-processor", 4, 7], ["filtered-supply", 1, 7], ["filtered-supply", 1, 3], ["filtered-supply", 1, 1],
  ["hybrid-scheduler", 5, 7], ["pulse-generator", 5, 8], ["cryostat", 7, 8], ["modular-qpu", 6, 8], ["modular-qpu", 6, 9], ["hybrid-scheduler", 6, 10], ["modular-qpu", 7, 10], ["modular-qpu", 8, 10], ["syndrome-memory", 4, 9], ["syndrome-memory", 9, 12],
  ["error-decoder", 3, 11], ["error-decoder", 1, 11], ["error-decoder", 5, 12], ["error-decoder", 7, 13], ["error-decoder", 11, 12], ["error-decoder", 13, 12], ["compressor", 14, 5], ["compressor", 16, 5], ["compressor", 18, 5]];

export const JUMPS = {
  prologue: () => {},
  machine: (g: Game) => { Object.assign(g.state.prologue, { phase: "panel", table: 1, tableTicks: 600 }); },
  hall: (g: Game) => { endPrologue(g, true); },
  computer: (g: Game) => { g.skipTutorial(); g.step(60); },
  y1947: (g: Game) => later(g, { year: 1947, parts: HALL_1947, research: R47, tasks: T47, cash: 9000, rd: 120, rep: 9 }),
  y1948: (g: Game) => later(g, { year: 1948, parts: HALL_1948, research: TUBE_ERA.research.map((r) => r.id).filter((id) => id !== TUBE_ERA.capstone), tasks: [...T47, "task-reactor-diffusion", "task-aero-load"], cash: 30000, rd: 260, rep: 25 }),
  transistor: (g: Game) => { JUMPS.y1948(g); g.debug("reveal"); },
  mainframe: (g: Game) => { JUMPS.transistor(g); g.startNextEra(); g.drainEvents(); },
  y1964: (g: Game) => { JUMPS.mainframe(g); later(g, { year: 1964, parts: HALL_1964, research: R64, tasks: T64, cash: 380000, rd: 160, rep: 16 }); },
  y1969: (g: Game) => { JUMPS.mainframe(g); later(g, { year: 1969, parts: HALL_1969, research: MAINFRAME_ERA.research.map((r) => r.id).filter((id) => id !== MAINFRAME_ERA.capstone), tasks: [...T64, "task-bridge", "task-seismic", "task-forecast", "task-masks"], cash: 900000, rd: 320, rep: 34 }); },
  microprocessor: (g: Game) => { JUMPS.y1969(g); g.debug("reveal"); },
  garage: (g: Game) => { JUMPS.microprocessor(g); g.startNextEra(); g.drainEvents(); },
  y1982: (g: Game) => { JUMPS.garage(g); later(g, { year: 1982, parts: BENCH_1982, research: ["res-floating-point", "res-winchester", "res-layered-boards", "res-pc-suite"], tasks: ["task-invoices", "task-bus-traces", "task-arcade", "task-house-plans"], cash: 16000, rd: 150, rep: 12 }); },
  y1988: (g: Game) => { JUMPS.garage(g); later(g, { year: 1988, parts: BENCH_1988, research: PERSONAL_ERA.research.map((r) => r.id).filter((id) => id !== PERSONAL_ERA.capstone), tasks: ["task-invoices", "task-bus-traces", "task-arcade", "task-house-plans", "task-what-if", "task-newspaper", "task-glass-ball"], cash: 60000, rd: 280, rep: 26 }); g.state.tasks.slots = 3; },
  web: (g: Game) => { JUMPS.y1988(g); g.debug("reveal"); },
  portal: (g: Game) => { JUMPS.web(g); g.startNextEra(); g.drainEvents(); },
  y2005: (g: Game) => { JUMPS.portal(g); later(g, { year: 2005, parts: HALL_2005, research: ["res-monitoring", "res-many-cores", "res-cold-aisle", "res-load-test"], tasks: ["task-first-pages", "task-access-logs", "task-web-index", "task-film"], cash: 900000, rd: 150, rep: 14 }); },
  y2014: (g: Game) => { JUMPS.portal(g); later(g, { year: 2014, parts: HALL_2014, research: DATACENTRE_ERA.research.map((r) => r.id).filter((id) => id !== DATACENTRE_ERA.capstone), tasks: ["task-first-pages", "task-access-logs", "task-web-index", "task-film", "task-genome", "task-folding"], cash: 7000000, rd: 300, rep: 34 }); g.state.tasks.slots = 3; },
  attention: (g: Game) => { JUMPS.y2014(g); g.debug("reveal"); },
  campus: (g: Game) => { JUMPS.attention(g); g.startNextEra(); g.drainEvents(); },
  y2026: (g: Game) => { JUMPS.campus(g); later(g, { year: 2026, parts: HALL_2026, research: ["res-lower-precision", "res-serving", "res-warm-water", "res-step-tests"], tasks: ["task-small-model", "task-step-traces", "task-code-model"], cash: 16000000, rd: 160, rep: 14 }); },
  y2040: (g: Game) => { JUMPS.campus(g); later(g, { year: 2040, parts: HALL_2040, research: TRAINING_ERA.research.map((r) => r.id).filter((id) => id !== TRAINING_ERA.capstone), tasks: ["task-small-model", "task-step-traces", "task-code-model", "task-antibodies", "task-driving", "task-climate"], cash: 160000000, rd: 320, rep: 36 }); g.state.tasks.slots = 3; },
  quantum: (g: Game) => { JUMPS.y2040(g); g.debug("reveal"); },
  cavern: (g: Game) => { JUMPS.quantum(g); g.startNextEra(); g.drainEvents(); },
  y2053: (g: Game) => { JUMPS.cavern(g); later(g, { year: 2053, parts: LAB_2053, research: ["res-readout", "res-drift-watch", "res-helium-loop", "res-shared-lab"], tasks: ["task-hydrogen", "task-drift-log", "task-routes", "task-catalyst"], cash: 46000000, rd: 150, rep: 12 }); g.state.tasks.slots = 3; },
  y2061: (g: Game) => { JUMPS.cavern(g); later(g, { year: 2061, parts: LAB_2061, research: QUANTUM_ERA.research.map((r) => r.id).filter((id) => id !== QUANTUM_ERA.capstone && id !== "res-compiler"), tasks: ["task-hydrogen", "task-drift-log", "task-routes", "task-catalyst", "task-battery", "task-medicine"], cash: 340000000, rd: 320, rep: 40 }); g.state.tasks.slots = 3; },
  tolerant: (g: Game) => { JUMPS.y2061(g); g.debug("reveal"); },
} as const satisfies Record<string, (g: Game) => void>;
export type JumpId = keyof typeof JUMPS;
/** The jumps of each era, in order: its beginning, its middle, its end. */
export const JUMP_ROWS: Record<string, JumpId[]> = {
  tube: ["prologue", "machine", "hall", "computer", "y1947", "y1948", "transistor"], mainframe: ["mainframe", "y1964", "y1969", "microprocessor"], personal: ["garage", "y1982", "y1988", "web"],
  datacentre: ["portal", "y2005", "y2014", "attention"], training: ["campus", "y2026", "y2040", "quantum"], quantum: ["cavern", "y2053", "y2061", "tolerant"],
};

export function jumpTo(id: JumpId, seed: string, company: string): Game {
  const g = new Game(newGameState(seed, company));
  JUMPS[id](g);
  return g;
}
