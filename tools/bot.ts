// Headless balance bot: plays the vertical slice with a simple deterministic policy and reports milestones.
import { Game } from "../src/sim/sim";
import { TASK_MAP } from "../src/sim/content";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue, ROOM } from "../src/sim/prologue";
import { hand } from "./carry";
import type { Rotation } from "../src/sim/types";

const verbose = process.argv.includes("-v");
const policy = process.argv.find((a) => a.startsWith("--policy="))?.split("=")[1] ?? "baseline";
const g = new Game();
const s = g.state;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const milestones: [string, number][] = [];
const mark = (name: string) => { if (!milestones.some((m) => m[0] === name)) { milestones.push([name, s.tick]); if (verbose) console.log(fmt(s.tick), name); } };
let lastProgressTick = 0, maxDead = 0;

// the prologue has its own clock and its own test, so the bot starts in the empty hall with a good player's pay
endPrologue(g, true);
s.economy.cash += 1800 - 300 - ROOM.skipPay;

type P = [string, number, number, Rotation?];
const plans: { name: string; cond: () => boolean; mods: P[] }[] = [
  { name: "starter", cond: () => true, mods: [["mains-feed", 2, 6], ["master-programmer", 4, 6], ["tube-accumulator", 5, 6], ["function-table", 7, 6]] },
  { name: "fans", cond: () => !!s.tasks.instances.length, mods: [["ventilation-fan", 5, 8, 270], ["ventilation-fan", 6, 8, 270]] },
  { name: "io", cond: () => s.tasks.completedDefs.includes("task-weather-pilot"), mods: [["card-reader", 8, 6]] },
  { name: "acc2", cond: () => s.tasks.completedDefs.includes("task-weather-pilot"), mods: [["tube-accumulator", 9, 6], ["ventilation-fan", 9, 8, 270], ["ventilation-fan", 10, 8, 270]] },
  { name: "mercury", cond: () => s.campaign.reputation >= 2, mods: [["mercury-delay-line", 5, 5]] },
  { name: "feed2", cond: () => s.economy.cash > 2500, mods: [["mains-feed", 2, 9]] },
  { name: "acc3", cond: () => s.economy.cash > 4000, mods: [["tube-accumulator", 11, 6], ["ventilation-fan", 11, 8, 270], ["ventilation-fan", 12, 8, 270]] },
  { name: "air", cond: () => g.isModuleUnlocked("air-handler") && s.economy.cash > 3000, mods: [["air-handler", 14, 2]] },
  { name: "mult", cond: () => g.isModuleUnlocked("tube-multiplier") && s.economy.cash > 6000, mods: [["tube-multiplier", 13, 6], ["ventilation-fan", 13, 8, 270], ["ventilation-fan", 14, 8, 270], ["ventilation-fan", 15, 8, 270], ["mains-feed", 2, 12]] },
  { name: "mult2", cond: () => g.isModuleUnlocked("tube-multiplier") && s.economy.cash > 8000 && s.campaign.year >= 1947, mods: [["tube-multiplier", 16, 6], ["ventilation-fan", 16, 8, 270], ["ventilation-fan", 17, 8, 270], ["ventilation-fan", 18, 8, 270], ["mains-feed", 19, 9]] },
];
let planIdx = 0;
const researchOrder = ["res-modular-chassis", "res-tube-burn-in", "res-benchmark-method", "res-multiplier", "res-ventilation", "res-stored-program", "res-transistor-theory", "res-cable-discipline", "res-error-checking"];

function tryBuild(): void {
  const p = plans[planIdx];
  if (!p || !p.cond()) return;
  g.enterDesign();
  for (const [d, x, y, r] of p.mods) {
    const res = g.placeModule(d, x, y, r ?? 0);
    if (!res.ok && verbose) console.log("  place fail", d, res.reason);
  }
  g.autoRoute(); g.autoRoute(); g.autoRoute();
  const pv = g.previewApply()!;
  if (pv.canAfford && s.economy.cash - pv.total > 500) {
    g.applyDesign();
    mark("build:" + p.name);
    planIdx++;
    if (verbose) console.log("   cost", pv.total.toFixed(0), "issues", pv.issues.join(","));
  } else g.cancelDesign();
}

const end = (globalThis as any).__STOP_AT ?? 75 * 60 * 10;
let bpSaved = false;
while (s.tick < end && !s.campaign.revealed) {
  if (s.tick % Number(process.env.CAD ?? 10) === 0) {
    tryBuild();
    // tasks
    const active = g.activeTasks();
    if (active.length < s.tasks.slots && s.facility.clusters.some((c) => c.valid)) {
      const prefs = ["task-weather-pilot", "task-reactor-diffusion", "task-firing-tables", "task-aero-load", "task-wiring-study", "task-actuarial", "task-census", "task-contract-k17"];
      for (const id of prefs) {
        if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
        if (id === "task-aero-load" && !g.isModuleUnlocked("williams-tube")) continue;
        if (id === "task-contract-k17") continue;
        if (TASK_MAP[id].category === "service" && active.some((t) => TASK_MAP[t.defId].category === "service")) continue;
        const pr = g.predictTask(id);
        if (verbose && s.tick % 600 === 0) console.log("   predictA", id, pr.margin?.toFixed(0), pr.useful.toFixed(0), pr.warnings.join(","));
        if (TASK_MAP[id].category !== "service" && pr.margin !== null && pr.margin < -TASK_MAP[id].deadlineSec! * 0.3) continue;
        if (verbose && s.tick % 600 === 0) console.log("   predict", id, pr.margin?.toFixed(0), pr.warnings.join(","));
        if (pr.warnings.includes("insufficient-memory") || pr.warnings.includes("memory-phase") || pr.warnings.includes("no-io")) continue;
        const ar = g.acceptTask(id); if (ar.ok) { mark("accept:" + id); break; } else if (verbose && s.tick % 600 === 0) console.log("   accept fail", id, ar.reason);
      }
    }
    // overclock: boost when at risk, balanced otherwise
    for (const c of s.facility.clusters) {
      const atRisk = active.some((t) => t.clusterId === c.id && t.atRisk);
      const prof = g.clusterProfile(c.id);
      const hot = c.maxTempC > 72;
      const dir = s.incidents.directive;
      const strained = (s.strain[c.id] ?? 0) > 85;
      const push = policy === "active" && (dir?.kind === "rush" || (!dir && (s.strain[c.id] ?? 0) < (prof?.profile === "boost" ? 80 : 15)));
      const want = s.benchmarks.active ? null : policy === "active" && dir && dir.kind !== "rush" ? "eco" : (atRisk || push) && !hot && !strained ? "boost" : policy === "eco" && !atRisk ? "eco" : "balanced";
      if (want && prof && prof.profile !== want) g.setClusterProfile(c.id, want as any);
    }
    if (policy === "active") {
      if (s.incidents.telegram && (s.incidents.telegram.kind !== "surplus" || s.economy.cash > 15000)) answerTelegram(g, true);
      if (s.incidents.moth) catchMoth(g);
    }
    // research
    if (!s.research.active) {
      for (const id of researchOrder) {
        if (s.research.status[id] === "completed") continue;
        if (id === "res-cable-discipline" || id === "res-error-checking") { if (s.research.status["res-transistor-theory"] !== "completed" && s.research.rd < 300) continue; }
        if (g.startResearch(id, 0.35).ok) { mark("research-start:" + id); break; }
      }
    }
    // benchmarks
    if (!s.benchmarks.active) {
      const c = s.facility.clusters.filter((x) => x.valid).sort((a, b) => b.available - a.available)[0];
      if (c) {
        if (!s.benchmarks.best["bench-sustained"]?.passed && c.available > 1500 && s.tick % 600 === 0) { g.startBenchmark("bench-sustained", c.id); mark("bench-sustained-start"); }
        else if (!s.benchmarks.best["bench-peak"]?.passed && g.hasFeature("peak-benchmark") && c.available > 2000 && s.tick % 600 === 300) {
          g.setClusterProfile(c.id, "boost");
          g.startBenchmark("bench-peak", c.id); mark("bench-peak-start");
        }
      }
    }
    if (!bpSaved && g.hasFeature("blueprints")) {
      const ids = Object.values(s.facility.live.modules).filter((m) => m.y >= 6 && m.y <= 8 && m.x >= 4 && m.x <= 7).map((m) => m.id);
      if (g.saveBlueprint("CPU-S1", ids).ok) { bpSaved = true; mark("blueprint"); }
    }
  }
  const before = s.facility.usefulTotal;
  g.step(1);
  for (const e of g.drainEvents()) {
    if (["TASK_COMPLETED", "RESEARCH_COMPLETED", "BENCHMARK_COMPLETED", "BENCHMARK_FAILED", "TASK_FAILED", "MODULE_SHUTDOWN", "YEAR_CHANGED", "RECOVERY_LOAN"].includes(e.kind)) {
      mark(e.kind + ":" + Object.values(e.params ?? {}).join(","));
      lastProgressTick = s.tick;
    }
    if (e.kind === "TUTORIAL_STEP_COMPLETED") mark("tut:" + e.params!.step);
  }
  if (before > 0) lastProgressTick = Math.max(lastProgressTick, s.tick - 0);
  maxDead = Math.max(maxDead, s.tick - lastProgressTick);
}

console.log(`policy=${policy} end=${fmt(s.tick)} revealed=${s.campaign.revealed} cash=${s.economy.cash.toFixed(0)} rd=${s.research.rd} rep=${s.campaign.reputation.toFixed(1)} year=${s.campaign.year}`);
console.log(`peakTemp=${s.stats.peakTempC.toFixed(1)} shutdowns=${s.stats.shutdowns} useful=${s.facility.usefulTotal.toFixed(0)} maxDead=${(maxDead / 10).toFixed(0)}s`);
console.log(`directives done=${s.incidents.directivesDone} failed=${s.incidents.directivesFailed} moths=${s.incidents.mothsCaught} spent=${s.economy.totalSpent.toFixed(0)} earned=${s.economy.totalEarned.toFixed(0)}`);
console.log("research:", g.era.research.filter((r) => s.research.status[r.id] === "completed").map((r) => r.id.replace("res-", "")).join(" "));
console.log("bench:", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed ? "PASS" : "FAIL"}(${b.avgFlops.toFixed(0)},${b.maxTempC.toFixed(0)}C,${b.failures.join("/")})`).join(" "));
if (!verbose) for (const [n, t] of milestones) console.log(fmt(t).padStart(6), n);

if ((globalThis as any).__STOP_AT) {
  const f = s.facility;
  for (const c of f.clusters) console.log("cluster", c.label, c.id, "valid", c.valid, c.issues.join(","), "theo", c.theoretical.toFixed(0), "avail", c.available.toFixed(0), "mem", c.memoryBytes, "lat", c.latencyUs, "T", c.maxTempC.toFixed(1), "mods", c.moduleIds.map((id) => f.live.modules[id].defId + ":" + f.live.modules[id].status).join(" "));
  for (const t of g.activeTasks()) console.log("task", t.defId, t.status, "cl", f.clusterLabels[t.clusterId ?? ""], "share", t.share.toFixed(2), "del", t.delivered.toFixed(0), "blocked", t.blocked, JSON.stringify(t.breakdown?.factors));
  console.log("research", JSON.stringify(s.research.active), "deliv", s.research.delivered.toFixed(0));
  for (const m of Object.values(f.live.modules)) { const r = f.runtime[m.id]; if (r.networkId < 0) console.log("unpowered", m.defId, m.x, m.y); }
  console.log("power", f.supplyW, f.demandW.toFixed(0), f.deliveredW.toFixed(0), "cash", s.economy.cash.toFixed(0), "op/min", s.economy.opCostPerMin.toFixed(1));
}
hand(g);
