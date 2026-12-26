import { TUBE_STEPS } from "../sim/tutorial";
import { MODULE_MAP } from "../sim/content";
import type { Game } from "../sim/sim";

// The interface arrives in pieces: every part of it appears at the tutorial step that first needs it.
// Nothing is stored. The state is read from the tutorial step, so old saves and skipped tutorials just work.

const AT = {
  cables: "connect",
  time: "accept-project",
  output: "accept-project", // power and compute readouts
  log: "accept-project",
  tasks: "accept-project",
  inspector: "accept-project",
  operations: "accept-project",
  control: "boost",
  heat: "temperature", // temperature readout and heatmap
  fan: "install-fan",
  telemetry: "complete-project",
  research: "start-research",
  catalog: "start-research", // the rest of the hardware list
  pulse: "start-research",
  blueprints: "save-blueprint",
  achievements: "save-blueprint",
  museum: "end",
} as const;

export type Feature = keyof typeof AT | "programs";
export const FEATURES = [...Object.keys(AT), "programs"] as Feature[];

const stepOf = (id: string | undefined) => (id === "end" ? TUBE_STEPS.length : TUBE_STEPS.findIndex((s) => s.id === id));
const STEP = Object.fromEntries(FEATURES.map((f) => [f, stepOf(AT[f as keyof typeof AT])])) as Record<Feature, number>;

export function unlocked(g: Game, f: Feature): boolean {
  const t = g.state.tutorial, p = g.state.prologue;
  if (p.phase !== "done") return f === "time" && p.table > 0;
  if (f === "programs") return Object.keys(g.state.library.cards).length > 0;
  if (g.state.campaign.era !== "tube") return true; // the player knows the interface by now
  return t.done || t.skipped || t.mode === "off" || t.step >= STEP[f];
}

/** Hardware shown during the first build; the full catalog follows once the first contract is delivered. */
const STARTER = ["mains-feed", "master-programmer", "tube-accumulator", "function-table"];
export function catalogShows(g: Game, defId: string): boolean {
  if (MODULE_MAP[defId].era !== "tube" && g.state.campaign.era === "tube") return false;
  return unlocked(g, "catalog") || STARTER.includes(defId) || (defId === "ventilation-fan" && unlocked(g, "fan"));
}
