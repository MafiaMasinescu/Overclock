import { MODULE_MAP, RESEARCH_MAP, TASK_MAP } from "./content";
import { coolingTiles, fanHitsCompute } from "./layout";
import { ocRatios, type Game } from "./sim";
import { turns } from "./programs";
import type { Layout, TaskInstance } from "./types";

export interface TutorialStepDef {
  id: string;
  /** data-tut anchors, most specific first; the first one on screen gets the spotlight */
  targets: string[] | ((g: Game) => string[]);
  done: (g: Game) => boolean;
  /** An earlier step whose result is gone, for example a cancelled project. The guide shows that one until it is done again. */
  redo?: (g: Game) => string | null;
  /** Something else that has to happen first. It replaces the memo and the marker. */
  first?: (g: Game) => Detour | null;
  /** The project this step asks for, chosen for the player on the Research page */
  research?: string;
}
/** A memo of its own (`tut.<memo>.s`); ids in the parameters are turned into names by the interface. */
interface Detour { memo: string; params?: Guide["params"]; targets: string[] }

const has = (l: Layout | undefined, defId: string | string[]) => {
  if (!l) return false;
  const ids = Array.isArray(defId) ? defId : [defId];
  return Object.values(l.modules).some((m) => ids.includes(m.defId));
};
const draftOrLive = (g: Game) => g.state.design?.draft ?? g.state.facility.live;
const weather = (g: Game) => g.state.tasks.instances.filter((t) => t.defId === "task-weather-pilot").pop(); // the latest try
const weatherDone = (g: Game) => g.state.tasks.completedDefs.includes("task-weather-pilot") || weather(g)?.status === "failed";
const anyBoost = (g: Game) => { const w = weather(g); return !!w && boosted(g, w); };
const fanWorks = (g: Game, l = g.state.facility.live) => fanHitsCompute(l, g.state.facility.width, g.state.facility.height);
/** The largest cluster, as a target on the grid. */
const machine = (g: Game) => g.state.facility.clusters.filter((c) => c.moduleIds.length > 1).sort((a, b) => b.moduleIds.length - a.moduleIds.length).slice(0, 1).map((c) => "grid:" + c.moduleIds.join("+"));
/** The fan that blows past the tubes, as a target on the grid. */
const lostFan = (g: Game) => {
  const l = draftOrLive(g), { width, height } = g.state.facility;
  if (fanWorks(g, l)) return [];
  return Object.values(l.modules).filter((m) => m.defId === "ventilation-fan" && coolingTiles(m, width, height).length).map((m) => "grid:" + m.id);
};

/** A part in the hardware list. When the list shows another tier or tab, the marker leads there first. */
const part = (id: string) => ["catalog-" + id, "tier-" + MODULE_MAP[id].era, "tab-catalog"];

/** Everything about a step that asks for one certain research project. */
const project = (id: string, unlocked: (g: Game) => boolean): Pick<TutorialStepDef, "targets" | "done" | "first" | "research"> => ({
  research: id,
  // never the start button of another project: first the right one has to be selected
  targets: ["research-start-" + id, "res-" + id, "res-era-" + RESEARCH_MAP[id].era, "rail-research"],
  done: (g) => g.state.research.active?.id === id || unlocked(g),
  first: (g): Detour | null => {
    const other = g.state.research.active, short = g.researchBlockers(id).some((b) => b === "rd" || b === "cash");
    if (other) return { memo: "lab-busy", params: { research: other.id, next: id }, targets: [] };
    if (short) return { memo: "lab-short", params: { next: id, rd: String(RESEARCH_MAP[id].rd), cost: RESEARCH_MAP[id].cash }, targets: g.activeTasks().length ? [] : ["rail-operations"] };
    return null;
  },
});

const CHASSIS = "res-modular-chassis", hasBlueprints = (g: Game) => g.hasFeature("blueprints");
const TUBE_STEPS: TutorialStepDef[] = [
  { id: "enter-build", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "place-power", targets: [...part("mains-feed"), "enter-design"], done: (g) => has(draftOrLive(g), "mains-feed") },
  { id: "place-core", targets: ["catalog-next", "tab-catalog", "enter-design"], done: (g) => has(draftOrLive(g), "tube-accumulator") && has(draftOrLive(g), "master-programmer") && has(draftOrLive(g), ["function-table", "mercury-delay-line"]) },
  { id: "connect", targets: ["tool-autoroute", "enter-design"], done: (g) => {
    const d = g.state.design;
    if (!d) return g.state.facility.clusters.some((c) => c.computeIds.length > 0);
    const topo = g.draftTopology();
    return !!topo && g.structuralClusters(d.draft, topo).some((c) => c.ok);
  } },
  { id: "apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && g.structuralClusters(g.state.facility.live, g.topology()).some((c) => c.ok) },
  { id: "accept-project", targets: ["offer-task-weather-pilot", "rail-operations"], done: (g) => !!weather(g) },
  { id: "deadline-risk", targets: ["task-card-0"], done: (g) => !!weather(g)?.atRisk || anyBoost(g) || weatherDone(g) || (weather(g)?.totalOps ?? 0) > 18000 },
  { id: "boost", targets: ["oc-boost", "panel-control", "leave-design"], done: (g) => anyBoost(g) || weatherDone(g) },
  { id: "temperature", targets: ["header-temp"], done: (g) => Object.values(g.state.facility.runtime).some((r) => r.tempC > 58) || fanWorks(g) || weatherDone(g) },
  { id: "install-fan", targets: (g) => ["tool-apply-fan", ...(g.state.design ? lostFan(g) : []), ...part("ventilation-fan"), "enter-design"], done: (g) => fanWorks(g) || weatherDone(g) },
  { id: "complete-project", targets: ["task-card-0"], done: (g) => weatherDone(g) },
  { id: "start-research", ...project(CHASSIS, hasBlueprints) },
  { id: "save-blueprint", targets: (g) => (hasBlueprints(g) ? ["tool-blueprint", ...(g.state.design ? machine(g) : []), "enter-design"] : ["research-mini"]), done: (g) => g.state.blueprints.list.length > 0,
    redo: (g) => (hasBlueprints(g) || g.state.research.active?.id === CHASSIS ? null : "start-research") },
];

const bakery = (g: Game) => g.state.tasks.completedDefs.includes("job-bakery");
const baking = (g: Game) => g.activeTasks().some((t) => t.defId === "job-bakery");
const store = (g: Game) => has(g.state.facility.live, ["magnetic-drum", "core-memory"]);
/** Contracts of the first era keep running. When they fill every slot, one has to go before the bakery can start. */
const slotsFull = (g: Game): Detour | null => {
  const jobs = g.activeTasks();
  if (jobs.length < g.state.tasks.slots) return null;
  const id = (jobs.find((t) => TASK_MAP[t.defId].category === "service") ?? jobs[0]).defId; // a service never ends by itself
  return { memo: "slots-full", params: { task: id, next: "job-bakery" }, targets: ["leave-design", "task-" + id] }; // in Design Mode the cards on the right do not open
};
const germanium = (g: Game) => g.isModuleUnlocked("germanium-board");
const boards = (g: Game) => Object.values(g.state.facility.live.modules).filter((m) => m.defId === "germanium-board");
/** 1949: programs on a drum, and parts that cannot stand heat. */
const SOLID_STEPS: TutorialStepDef[] = [
  { id: "s-drum", targets: (g) => ["modal-apply", ...(g.state.design && has(g.state.design.draft, "magnetic-drum") ? ["tool-apply"] : []), ...part("magnetic-drum"), "enter-design"], done: (g) => bakery(g) || g.state.facility.clusters.some((c) => c.valid && !!c.store) },
  { id: "s-accept", targets: ["offer-job-bakery", "rail-operations"], done: (g) => bakery(g) || baking(g), redo: (g) => (store(g) ? null : "s-drum"), first: slotsFull },
  { id: "s-order", targets: ["drum", "rail-programs"], done: (g) => bakery(g) || (baking(g) && turns(g, "sum") === 1), redo: (g) => (baking(g) ? null : "s-accept") },
  { id: "s-deliver", targets: ["task-job-bakery"], done: bakery, redo: (g) => (!baking(g) ? "s-accept" : store(g) ? null : "s-drum") },
  { id: "s-research", ...project("sol-point-contact", germanium) },
  { id: "s-board", targets: (g) => (germanium(g) ? ["modal-apply", ...(g.state.design && has(g.state.design.draft, "germanium-board") ? ["tool-apply"] : []), ...part("germanium-board"), "enter-design"] : ["research-mini"]), done: (g) => boards(g).length > 0,
    redo: (g) => (germanium(g) || g.state.research.active?.id === "sol-point-contact" ? null : "s-research") },
  { id: "s-cool", redo: (g) => (boards(g).length ? null : "s-board"), targets: (g) => (g.state.design ? part("partition") : boards(g).slice(0, 1).map((m) => "grid:" + m.id)), done: (g) => boards(g).some((m) => m.ageTicks > 250 && (g.state.facility.runtime[m.id]?.tempC ?? 99) < 36) },
];

/** The memos of the era being played. */
export const stepsOf = (g: Game): TutorialStepDef[] => (g.state.campaign.era === "tube" ? TUBE_STEPS : SOLID_STEPS);
export { TUBE_STEPS };

// ---------- the first contract cannot be lost ----------

const guiding = (g: Game) => { const t = g.state.tutorial; return !t.done && !t.skipped && t.mode !== "off"; };

/** True for the tutorial's own contract while the tutorial runs: it neither fails nor can be abandoned. */
export function isGuarded(g: Game, task: TaskInstance): boolean {
  return !!TASK_MAP[task.defId].tutorial && guiding(g);
}

/** Whether the contract's cluster runs at Boost speed. A cluster without tubes has nothing to boost and counts as done. */
export function boosted(g: Game, task: TaskInstance): boolean {
  const oc = task.clusterId ? g.clusterProfile(task.clusterId) : null;
  return !oc || ocRatios(oc).freq >= 1.2;
}

/** Tubes at this temperature lose more output than Boost adds. */
const TOO_HOT = 72;

export type Hold = "boost" | "reboost" | "fan" | "fan-turn";

/**
 * Why the clock should stand still. The tutorial never lets time run while the player still has to do the one
 * thing that saves the contract: switch Boost on, switch it back on, or cool the tubes.
 */
export function tutorialHold(g: Game): Hold | null {
  const job = weather(g);
  if (!job || job.status !== "active" || !guiding(g)) return null;
  const step = TUBE_STEPS[g.state.tutorial.step]?.id;
  if (step === "boost" && !boosted(g, job)) return "boost";
  if (g.state.tutorial.step <= TUBE_STEPS.findIndex((s) => s.id === "boost")) return null;
  if (job.atRisk && !boosted(g, job)) return "reboost";
  const plan = draftOrLive(g);
  if (!fanWorks(g) && (g.clusterById(job.clusterId)?.maxTempC ?? 0) >= TOO_HOT) return has(plan, "ventilation-fan") && !fanWorks(g, plan) ? "fan-turn" : "fan";
  return null;
}

export interface Guide {
  /** The step on show. It lies before the one reached when that one has lost its ground. */
  step: number;
  memo: string;
  params: Record<string, string | number>;
  /** What the amber marker points at, most specific first */
  targets: string[];
  research: string | null;
}

/** What the guide says and points at right now. Null once the memos are over. */
export function guide(g: Game, hold: Hold | null = null): Guide | null {
  const steps = stepsOf(g);
  let i = g.state.tutorial.step;
  if (!steps[i]) return null;
  for (let back = steps[i].redo?.(g); back; back = steps[i].redo?.(g)) i = steps.findIndex((s) => s.id === back);
  const step = steps[i], first = step.first?.(g);
  const own = typeof step.targets === "function" ? step.targets(g) : step.targets;
  let targets = first?.targets ?? own;
  // a fan being added in Design Mode is finished first; the clock stands still anyway
  if (hold === "reboost" && !(g.state.design && step.id === "install-fan")) targets = ["oc-boost", "panel-control", "leave-design"];
  if (hold === "fan" || hold === "fan-turn") targets = ["tool-apply-fan", ...(g.state.design ? lostFan(g) : []), ...part("ventilation-fan"), "enter-design"];
  return { step: i, memo: hold ? "hold." + hold : first?.memo ?? step.id, params: first?.params ?? {}, targets, research: step.research ?? null };
}

/** The project the guide asks for, so that the Research page opens on it. */
export const guidedResearch = (g: Game): string | null => (guiding(g) ? guide(g)?.research ?? null : null);

/** Advances at most one step per call; returns the completed step id. */
export function checkTutorial(g: Game): string | null {
  const t = g.state.tutorial;
  if (t.done) return null;
  const steps = stepsOf(g), step = steps[t.step];
  if (!step) { t.done = true; return null; }
  if (step.done(g)) {
    t.step++;
    t.stepStartedTick = g.state.tick;
    if (t.step >= steps.length) t.done = true;
    return step.id;
  }
  return null;
}

export function moduleName(defId: string) { return MODULE_MAP[defId]?.id ?? defId; }
