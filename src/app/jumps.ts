import { RESEARCH, TASKS } from "../sim/content";
import { endPrologue } from "../sim/prologue";
import { Game, newGameState } from "../sim/sim";
import type { Rotation } from "../sim/types";

// Developer mode's shortcuts through the campaign. Each one builds the game a decent player would have at that point.

type Part = [defId: string, x: number, y: number, rot?: Rotation];
const UP: Rotation = 270;
const COMPUTER: Part[] = [["mains-feed", 2, 6], ["master-programmer", 4, 6], ["tube-accumulator", 5, 6], ["function-table", 7, 6], ["card-reader", 8, 6], ["ventilation-fan", 5, 8, UP], ["ventilation-fan", 6, 8, UP]];
const HALL_1947: Part[] = [...COMPUTER, ["tube-accumulator", 9, 6], ["ventilation-fan", 9, 8, UP], ["ventilation-fan", 10, 8, UP], ["mercury-delay-line", 5, 5], ["mains-feed", 2, 9], ["tube-accumulator", 11, 6], ["ventilation-fan", 11, 8, UP], ["ventilation-fan", 12, 8, UP], ["air-handler", 14, 2]];
const HALL_1948: Part[] = [...HALL_1947, ["tube-multiplier", 13, 6], ["ventilation-fan", 13, 8, UP], ["ventilation-fan", 14, 8, UP], ["ventilation-fan", 15, 8, UP], ["mains-feed", 2, 12], ["tube-multiplier", 16, 6], ["ventilation-fan", 16, 8, UP], ["ventilation-fan", 17, 8, UP], ["ventilation-fan", 18, 8, UP], ["mains-feed", 19, 9]];

function build(g: Game, parts: Part[]) {
  g.state.economy.cash = 1e6;
  g.enterDesign();
  for (const [def, x, y, rot] of parts) { const r = g.placeModule(def, x, y, rot ?? 0); if (!r.ok) throw new Error(`jump: ${def} at ${x},${y}: ${r.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
}

function later(g: Game, o: { year: number; parts: Part[]; research: string[]; tasks: string[]; cash: number; rd: number; rep: number }) {
  const s = g.state;
  endPrologue(g, true);
  s.tutorial.done = s.tutorial.skipped = true;
  s.tick = (o.year - 1946) * 12000;
  s.campaign.year = o.year;
  for (const id of o.research) s.research.status[id] = "completed";
  s.tasks.completedDefs = [...o.tasks];
  s.research.evidence = [...new Set(TASKS.filter((d) => o.tasks.includes(d.id)).flatMap((d) => d.evidence))].sort();
  build(g, o.parts);
  g.step(100);
  s.economy.cash = o.cash; s.research.rd = o.rd; s.campaign.reputation = o.rep;
}

const R47 = ["res-modular-chassis", "res-tube-burn-in", "res-ventilation", "res-benchmark-method"];
const T47 = ["task-weather-pilot", "task-wiring-study", "task-firing-tables"];

export const JUMPS = {
  prologue: () => {},
  machine: (g: Game) => { Object.assign(g.state.prologue, { phase: "panel", table: 1, tableTicks: 600 }); },
  hall: (g: Game) => { endPrologue(g, true); },
  computer: (g: Game) => { g.skipTutorial(); g.step(60); },
  y1947: (g: Game) => later(g, { year: 1947, parts: HALL_1947, research: R47, tasks: T47, cash: 9000, rd: 120, rep: 9 }),
  y1948: (g: Game) => later(g, { year: 1948, parts: HALL_1948, research: RESEARCH.map((r) => r.id).filter((id) => id !== "res-transistor-theory"), tasks: [...T47, "task-reactor-diffusion", "task-aero-load"], cash: 30000, rd: 260, rep: 25 }),
  transistor: (g: Game) => { JUMPS.y1948(g); g.debug("reveal"); },
} as const satisfies Record<string, (g: Game) => void>;
export type JumpId = keyof typeof JUMPS;

export function jumpTo(id: JumpId, seed: string, company: string): Game {
  const g = new Game(newGameState(seed, company));
  JUMPS[id](g);
  return g;
}
