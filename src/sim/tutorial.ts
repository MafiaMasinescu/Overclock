import { MODULE_MAP, TASK_MAP } from "./content";
import { coolingTiles, fanHitsCompute } from "./layout";
import { ocRatios, type Game } from "./sim";
import { worstCase } from "./traffic";
import type { Layout, TaskInstance } from "./types";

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

/** 1946: how to build and run a machine at all. */
export const TUTORIAL: TutorialStepDef[] = [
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
  { id: "boost", targets: ["oc-boost", "panel-control", "leave-design"], done: (g) => anyBoost(g) || weatherDone(g) },
  { id: "temperature", targets: ["header-temp"], done: (g) => Object.values(g.state.facility.runtime).some((r) => r.tempC > 58) || fanWorks(g) || weatherDone(g) },
  { id: "install-fan", targets: (g) => ["tool-apply-fan", ...(g.state.design ? lostFan(g) : []), "catalog-ventilation-fan", "enter-design"], done: (g) => fanWorks(g) || weatherDone(g) },
  { id: "complete-project", targets: ["task-card-0"], done: (g) => weatherDone(g) },
  { id: "start-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
  { id: "save-blueprint", targets: (g) => (g.hasFeature("blueprints") ? ["tool-blueprint", ...(g.state.design ? machine(g) : []), "enter-design"] : ["research-mini", "rail-research"]), done: (g) => g.state.blueprints.list.length > 0 },
];

const payroll = (g: Game) => g.state.tasks.instances.filter((t) => t.defId === "task-payroll").pop();
const paid = (g: Game) => g.state.tasks.completedDefs.includes("task-payroll");
/** Channels with at least `n` readers, in the plan if there is one. */
const lines = (g: Game, n: number, live = false) => Object.values((live ? null : g.draftTopology())?.lines ?? g.topology().lines).flat().filter((l) => l.readers.length >= n).length;
const catalog = (...ids: string[]) => (g: Game) => [...ids.filter((id) => !has(draftOrLive(g), id)).map((id) => "catalog-" + id), "enter-design"];

/** 1958: the same way to build, and one new worry. */
const MAINFRAME: TutorialStepDef[] = [
  { id: "m-enter", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "m-core", targets: catalog("regulated-supply", "batch-console", "discrete-processor", "core-memory"), done: (g) => ["regulated-supply", "batch-console", "discrete-processor", "core-memory"].every((id) => has(draftOrLive(g), id)) },
  { id: "m-tape", targets: catalog("io-channel", "tape-drive"), done: (g) => lines(g, 1) > 0 },
  { id: "m-apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && lines(g, 1, true) > 0 && g.structuralClusters(g.state.facility.live, g.topology()).some((c) => c.ok) },
  { id: "m-accept", targets: ["offer-task-payroll", "rail-operations"], done: (g) => !!payroll(g) },
  { id: "m-wait", targets: ["feed-wait"], done: (g) => paid(g) || Object.values(g.state.feed.clusters).some((f) => f.waiting > 0.55) },
  { id: "m-second", targets: (g) => [g.state.design && lines(g, 2) ? "tool-apply" : "catalog-tape-drive", "enter-design"], done: (g) => paid(g) || lines(g, 2, true) > 0 },
  { id: "m-boost", targets: ["oc-boost", "panel-control", "leave-design"], done: (g) => paid(g) || g.state.facility.clusters.some((c) => { const oc = g.clusterProfile(c.id); return !!oc && ocRatios(oc).freq >= 1.2; }) },
  { id: "m-deliver", targets: ["task-card-0"], done: paid },
  { id: "m-channel", targets: (g) => [g.state.design && lines(g, 1) > 1 ? "tool-apply" : "catalog-io-channel", "enter-design"], done: (g) => lines(g, 1, true) > 1 },
  { id: "m-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
];

const invoiced = (g: Game) => g.state.tasks.completedDefs.includes("task-invoices");
const plugged = (g: Game, live = false) => Object.keys((live ? null : g.draftTopology())?.sockets ?? g.topology().sockets).length;
const HOME = ["switching-supply", "bus-controller", "cisc-board", "dram-board"];
const machines = (g: Game, live = false) => { const topo = (live ? null : g.draftTopology()) ?? g.topology(), l = live ? g.state.facility.live : draftOrLive(g); return g.structuralClusters(l, topo).filter((c) => c.ok).length; };

/** 1975: one chip, one socket, and a memory that cannot keep up. */
const PERSONAL: TutorialStepDef[] = [
  { id: "p-enter", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "p-core", targets: catalog(...HOME), done: (g) => HOME.every((id) => has(draftOrLive(g), id)) },
  { id: "p-apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && machines(g, true) > 0 },
  { id: "p-accept", targets: ["offer-task-invoices", "rail-operations"], done: (g) => invoiced(g) || g.activeTasks().some((t) => t.defId === "task-invoices") },
  { id: "p-watch", targets: ["cache-trace"], done: (g) => invoiced(g) || plugged(g, true) > 0 || (g.state.tasks.instances.find((t) => t.defId === "task-invoices")?.phaseOps ?? 0) > 4.5e6 },
  { id: "p-cache", targets: (g) => [g.state.design && plugged(g) ? "tool-apply" : "catalog-sram-cache", "enter-design"], done: (g) => invoiced(g) || plugged(g, true) > 0 },
  { id: "p-hits", targets: ["cache-hit"], done: (g) => invoiced(g) || Object.values(g.state.cache).some((k) => k.hit > 0.8) },
  { id: "p-deliver", targets: ["task-card-0"], done: invoiced },
  { id: "p-second", targets: (g) => [g.state.design && machines(g) > 1 ? "tool-apply" : "enter-design"], done: (g) => machines(g, true) > 1 },
  { id: "p-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
];

const ROW = ["ups", "rack-pdu", "load-balancer", "gateway", "storage-array", "web-rack"];
const published = (g: Game) => g.state.tasks.completedDefs.includes("task-first-pages");
const searching = (g: Game) => g.activeTasks().some((t) => TASK_MAP[t.defId].wave > 0);
/** Whether some machine would keep running without its most important distributor. */
const spare = (g: Game) => g.state.facility.clusters.some((c) => c.valid && worstCase(g, c).left > 0.3);

/** 1996: a service, its visitors, and the first failure. */
const DATACENTRE: TutorialStepDef[] = [
  { id: "d-enter", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "d-core", targets: catalog(...ROW), done: (g) => ROW.every((id) => has(draftOrLive(g), id)) },
  { id: "d-apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && machines(g, true) > 0 },
  { id: "d-accept", targets: ["offer-task-first-pages", "rail-operations"], done: (g) => published(g) || g.activeTasks().some((t) => t.defId === "task-first-pages") },
  { id: "d-deliver", targets: ["task-card-0"], done: published },
  { id: "d-search", targets: ["offer-task-search", "rail-operations"], done: searching },
  { id: "d-reserve", targets: ["traffic-reserve"], done: (g) => spare(g) || g.state.tick - g.state.tutorial.stepStartedTick > 140 },
  { id: "d-second", targets: (g) => [g.state.design && (g.draftTopology()?.zoneList.length ?? 0) > 1 ? "tool-apply" : "catalog-rack-pdu", "enter-design"], done: spare },
  { id: "d-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
];

const ISLAND = ["substation", "cpu-host", "hbm-rack", "gpu-rack", "fast-switch", "liquid-distributor"];
const learned = (g: Game) => g.state.tasks.completedDefs.includes("task-small-model");
/** The most accelerators that share one switch. */
const together = (g: Game, live = false) => { const n: Record<string, number> = {}; for (const hub of Object.values(((live ? null : g.draftTopology()) ?? g.topology()).islands)) n[hub] = (n[hub] ?? 0) + 1; return Math.max(0, ...Object.values(n)); };

/** 2018: a switch, four racks around it, and the one everybody waits for. */
const TRAINING: TutorialStepDef[] = [
  { id: "t-enter", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "t-core", targets: catalog(...ISLAND), done: (g) => ISLAND.every((id) => has(draftOrLive(g), id)) && together(g) > 1 },
  { id: "t-apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && machines(g, true) > 0 },
  { id: "t-accept", targets: ["offer-task-small-model", "rail-operations"], done: (g) => learned(g) || g.activeTasks().some((t) => t.defId === "task-small-model") },
  { id: "t-watch", targets: ["sync-chart"], done: (g) => learned(g) || g.state.tick - g.state.tutorial.stepStartedTick > 160 },
  { id: "t-deliver", targets: ["task-card-0", "sync-pace"], done: learned },
  { id: "t-fill", targets: (g) => [g.state.design && together(g) > 3 ? "tool-apply" : "catalog-gpu-rack", "enter-design"], done: (g) => together(g, true) > 3 },
  { id: "t-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
];

const LAB = ["filtered-supply", "classical-processor", "hybrid-scheduler", "pulse-generator", "superconducting-qpu", "cryostat"];
const agreed = (g: Game) => g.state.tasks.completedDefs.includes("task-hydrogen");
const plan = (g: Game) => g.draftTopology() ?? g.topology();
/** The most chips around one cryostat. */
const crown = (g: Game, live = false) => { const n: Record<string, number> = {}; for (const id of Object.values((live ? g.topology() : plan(g)).cryo)) n[id] = (n[id] ?? 0) + 1; return Math.max(0, ...Object.values(n)); };
const still = (g: Game) => !Object.values(plan(g).shaken).some((l) => l.some((x) => !x.shielded));

/** 2048: a chip, the cold it needs, and what it forgets. */
const QUANTUM_STEPS: TutorialStepDef[] = [
  { id: "q-enter", targets: ["enter-design"], done: (g) => !!g.state.design || Object.keys(g.state.facility.live.modules).length > 0 },
  { id: "q-core", targets: catalog(...LAB), done: (g) => LAB.every((id) => has(draftOrLive(g), id)) && crown(g) > 1 },
  { id: "q-still", targets: catalog("compressor"), done: (g) => has(draftOrLive(g), "compressor") && still(g) },
  { id: "q-apply", targets: ["modal-apply", "tool-apply", "enter-design"], done: (g) => !g.state.design && machines(g, true) > 0 },
  { id: "q-accept", targets: ["offer-task-hydrogen", "rail-operations"], done: (g) => agreed(g) || g.activeTasks().some((t) => t.defId === "task-hydrogen") },
  { id: "q-watch", targets: ["scope"], done: (g) => agreed(g) || g.state.tick - g.state.tutorial.stepStartedTick > 160 || Object.values(g.state.quantum).some((q) => q.pieces > 1) },
  { id: "q-cut", targets: ["scope-more", "panel-control", "leave-design"], done: (g) => agreed(g) || Object.values(g.state.quantum).some((q) => q.pieces > 1) },
  { id: "q-deliver", targets: ["task-card-0"], done: agreed },
  { id: "q-chips", targets: (g) => [g.state.design && crown(g) > 3 ? "tool-apply" : "catalog-superconducting-qpu", "enter-design"], done: (g) => crown(g, true) > 3 },
  { id: "q-research", targets: ["research-start", "rail-research"], done: (g) => !!g.state.research.active || Object.values(g.state.research.status).includes("completed") },
];

const STEPS: Record<string, TutorialStepDef[]> = { tube: TUTORIAL, mainframe: MAINFRAME, personal: PERSONAL, datacentre: DATACENTRE, training: TRAINING, quantum: QUANTUM_STEPS };
/** The steps of the era being played. */
export const stepsOf = (g: Game): TutorialStepDef[] => STEPS[g.state.campaign.era] ?? [];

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
  const step = TUTORIAL[g.state.tutorial.step]?.id;
  if (step === "boost" && !boosted(g, job)) return "boost";
  if (g.state.tutorial.step <= TUTORIAL.findIndex((s) => s.id === "boost")) return null;
  if (job.atRisk && !boosted(g, job)) return "reboost";
  const plan = draftOrLive(g);
  if (!fanWorks(g) && (g.clusterById(job.clusterId)?.maxTempC ?? 0) >= TOO_HOT) return has(plan, "ventilation-fan") && !fanWorks(g, plan) ? "fan-turn" : "fan";
  return null;
}

/** What the amber marker points at. */
export function tutorialTargets(g: Game, hold: Hold | null): string[] {
  const step = stepsOf(g)[g.state.tutorial.step];
  if (!step) return [];
  const own = typeof step.targets === "function" ? step.targets(g) : step.targets;
  if (hold === "boost") return own;
  // a fan being added in Design Mode is finished first; the clock stands still anyway
  if (hold === "reboost" && !(g.state.design && step.id === "install-fan")) return ["oc-boost", "panel-control", "leave-design"];
  if (hold === "fan" || hold === "fan-turn") return ["tool-apply-fan", ...(g.state.design ? lostFan(g) : []), "catalog-ventilation-fan", "enter-design"];
  return own;
}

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
