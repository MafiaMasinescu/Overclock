// Lets the bots play one company through all eras: FROM names the state to go on from, TO where to leave the next era's.
import { readFileSync, writeFileSync } from "node:fs";
import type { EraDef } from "../src/sim/era";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";

export function begin(seed: string, era: EraDef): Game {
  const from = process.env.FROM, g = new Game(from ? JSON.parse(readFileSync(from, "utf8")) : newGameState(seed, "Bot", era));
  if (g.era.id !== era.id) throw new Error(`${from} is in ${g.era.id}, not in ${era.id}`);
  if (!from) { endPrologue(g, true); g.state.economy.cash = era.budget; }
  g.state.tutorial.done = true;
  return g;
}

export function hand(g: Game) {
  if (!process.env.TO) return;
  if (g.state.campaign.revealed) g.startNextEra();
  writeFileSync(process.env.TO, JSON.stringify(g.state));
}
