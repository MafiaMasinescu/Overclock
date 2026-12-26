import { endPrologue } from "./prologue";
import { Game, newGameState, type Result } from "./sim";
import type { Rotation } from "./types";

/** From the transistor on paper to transistors in the hall. Everything the company has comes along. */
export function startSolidEra(g: Game): Result {
  const s = g.state, c = s.campaign, t = s.tutorial;
  if (c.era !== "tube" || !c.revealed) return { ok: false, reason: "no-change" };
  Object.assign(c, { era: "transistor", eraTick: s.tick, year: 1949, repBase: c.reputation, revealed: false, endTick: null });
  // programs are new to everybody, so the memos come back even for a player who skipped the first ones
  if (t.mode !== "off") Object.assign(t, { step: 0, done: false, skipped: false, stepStartedTick: s.tick });
  Object.assign(s.stats, { peakTempC: 22, peakUseful: 0, sumPowerW: 0, sumTempC: 0, samples: 0, peakPowerW: 0 });
  s.telemetry = [];
  g.reconcileOffers();
  g.emit("ERA_STARTED", {}, "info");
  g.emit("AUTOSAVE_REQUESTED");
  return { ok: true };
}

/** The tube machine a company usually owns by the end of 1948. */
const HALL_1949: [string, number, number, Rotation?][] = [
  ["mains-feed", 2, 6], ["mains-feed", 2, 9], ["mains-feed", 2, 12], ["master-programmer", 4, 6], ["tube-accumulator", 5, 6], ["function-table", 7, 6], ["card-reader", 8, 6],
  ["tube-accumulator", 9, 6], ["tube-accumulator", 11, 6], ["mercury-delay-line", 5, 5], ["tube-multiplier", 13, 6], ["air-handler", 14, 2],
  ["ventilation-fan", 5, 8, 270], ["ventilation-fan", 6, 8, 270], ["ventilation-fan", 9, 8, 270], ["ventilation-fan", 10, 8, 270], ["ventilation-fan", 11, 8, 270], ["ventilation-fan", 12, 8, 270],
  ["ventilation-fan", 13, 8, 270], ["ventilation-fan", 14, 8, 270], ["ventilation-fan", 15, 8, 270],
];

/** A new company that begins in 1949, with the first era behind it. */
export function solidGame(seed?: string, name?: string): Game {
  const g = new Game(newGameState(seed, name)), s = g.state;
  endPrologue(g, true);
  Object.assign(s.tutorial, { done: true, skipped: true });
  g.debug("research all");
  s.research.status["res-transistor-theory"] = "completed";
  s.research.evidence = ["matrix-methods", "monte-carlo", "wiring-data"];
  s.tasks.completedDefs = ["task-weather-pilot"];
  g.enterDesign();
  for (const [id, x, y, rot] of HALL_1949) g.placeModule(id, x, y, rot ?? 0);
  g.autoRoute(); g.autoRoute();
  s.economy.cash = 1e6;
  g.applyDesign();
  s.economy = { ...s.economy, cash: 26000, totalSpent: 0, totalEarned: 0 };
  s.research.rd = 60;
  s.campaign.reputation = 30;
  s.campaign.revealed = true;
  g.step(80);
  startSolidEra(g);
  return g;
}
