import { MODULE_MAP } from "./content";
import type { Game } from "./sim";
import type { Layout } from "./types";

export interface TutorialStepDef {
  id: string;
  /** data-tut anchors, most specific first; the first one on screen gets the spotlight */
  targets: string[] | ((g: Game) => string[]);
  done: (g: Game) => boolean;
}

const has = (l: Layout | undefined, defId: string | string[]) => {
  if (!l) return false;
  const ids = Array.isArray(defId) ? defId : [defId];
  return Object.values(l.modules).some((m) => ids.includes(m.defId));
};
const draftOrLive = (g: Game) => g.state.design?.draft ?? g.state.facility.live;
const weather = (g: Game) => g.state.tasks.instances.find((t) => t.defId === "task-weather-pilot");
const weatherDone = (g: Game) => g.state.tasks.completedDefs.includes("task-weather-pilot") || weather(g)?.status === "failed";
const anyBoost = (g: Game) => Object.values(g.state.facility.live.modules).some((m) => m.oc.profile === "boost" || m.oc.profile === "manual");

export const TUTORIAL: TutorialStepDef[] = [
  { id: "prologue-assign", targets: ["prologue-start"], done: (g) => g.state.prologue.phase !== "intro" },
  { id: "prologue-finish", targets: ["prologue-board"], done: (g) => g.state.prologue.phase === "done" },
  { id: "enter-build", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "place-power", targets: ["catalog-mains-feed", "enter-design"], done: (g) => has(draftOrLive(g), "mains-feed") },
  { id: "place-core", targets: ["catalog-next", "enter-design"], done: (g) => has(draftOrLive(g), "tube-accumulator") && has(draftOrLive(g), "master-programmer") && has(draftOrLive(g), ["function-table", "mercury-delay-line"]) },
  { id: "connect", targets: ["tool-autoroute", "enter-design"], done: (g) => {
    const d = g.state.design;
    if (!d) return g.state.facility.clusters.some((c) => c.computeIds.length > 0);
    const topo = g.draftTopology();
    return !!topo && g.structuralClusters(d.draft, topo).some((c) => c.ok);
  } },
  { id: "apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && g.structuralClusters(g.state.facility.live, g.topology()).some((c) => c.ok) },
  { id: "accept-project", targets: ["offer-task-weather-pilot", "rail-operations"], done: (g) => !!weather(g) },
  { id: "deadline-risk", targets: ["task-card-0"], done: (g) => !!weather(g)?.atRisk || anyBoost(g) || weatherDone(g) || (weather(g)?.totalOps ?? 0) > 18000 },
  { id: "boost", targets: ["oc-boost", "panel-control"], done: (g) => anyBoost(g) || weatherDone(g) },
  { id: "temperature", targets: ["header-temp"], done: (g) => Object.values(g.state.facility.runtime).some((r) => r.tempC > 58) || has(g.state.facility.live, "ventilation-fan") || weatherDone(g) },
  { id: "install-fan", targets: ["tool-apply-fan", "catalog-ventilation-fan", "enter-design"], done: (g) => has(g.state.facility.live, "ventilation-fan") },
  { id: "complete-project", targets: ["task-card-0"], done: (g) => weatherDone(g) },
  { id: "start-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
  { id: "save-blueprint", targets: (g) => (g.hasFeature("blueprints") ? ["tool-blueprint", "enter-design"] : ["research-mini", "rail-research"]), done: (g) => g.state.blueprints.list.length > 0 },
];

/** Advances at most one step per call; returns the completed step id. */
export function checkTutorial(g: Game): string | null {
  const t = g.state.tutorial;
  if (t.done) return null;
  const step = TUTORIAL[t.step];
  if (!step) { t.done = true; return null; }
  if (step.done(g)) {
    t.step++;
    t.stepStartedTick = g.state.tick;
    if (t.step >= TUTORIAL.length) t.done = true;
    return step.id;
  }
  return null;
}

export function moduleName(defId: string) { return MODULE_MAP[defId]?.id ?? defId; }
