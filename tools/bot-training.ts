// Plays the fifth era with a plain policy and reports when things happen.
import { TASK_MAP } from "../src/sim/content";
import { TRAINING_ERA } from "../src/sim/eras/training";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";
import { syncOf } from "../src/sim/sync";

const g = new Game(newGameState("training-bot", "Bot", TRAINING_ERA)), s = g.state;
const lively = process.argv.includes("--active");
endPrologue(g, true); s.economy.cash = TRAINING_ERA.budget; s.tutorial.done = true;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const mark = (name: string) => console.log(fmt(s.tick).padStart(6), name.padEnd(46), `$${(s.economy.cash / 1e6).toFixed(1)}M  rd ${Math.round(s.research.rd)}  rep ${s.campaign.reputation.toFixed(1)}  ${(s.facility.usefulTotal / 1e9).toFixed(0)}G  year ${s.campaign.year}`);
type P = [string, number, number];
interface Plan { name: string; when: () => boolean; add: P[]; replace?: [number, number][] }
const has = (id: string) => g.isModuleUnlocked(id), done = (id: string) => s.tasks.completedDefs.includes(id), cash = (m: number) => s.economy.cash > m * 1e6;
const plans: Plan[] = [
  { name: "two racks", when: () => true, add: [["substation", 1, 5], ["cpu-host", 3, 5], ["hbm-rack", 4, 5], ["gpu-rack", 5, 5], ["fast-switch", 6, 5], ["gpu-rack", 7, 5], ["liquid-distributor", 5, 7], ["liquid-distributor", 7, 7]] },
  { name: "full island", when: () => done("task-small-model"), add: [["gpu-rack", 6, 3], ["gpu-rack", 6, 6], ["liquid-distributor", 5, 4], ["liquid-distributor", 7, 4]] },
  { name: "more memory", when: () => cash(3), add: [["hbm-rack", 4, 3], ["hbm-rack", 8, 5]] },
  { name: "answers", when: () => has("inference-node"), add: [["substation", 1, 11], ["cpu-host", 3, 11], ["hbm-rack", 4, 11], ["inference-node", 5, 11], ["inference-node", 6, 11], ["liquid-distributor", 5, 13], ["liquid-distributor", 6, 13]] },
  { name: "exchanger", when: () => has("heat-exchanger"), add: [["heat-exchanger", 8, 13]] },
  { name: "matrix island", when: () => has("matrix-rack"), add: [["cpu-host", 12, 5], ["hbm-rack", 13, 5], ["matrix-rack", 14, 5], ["fast-switch", 15, 5], ["matrix-rack", 16, 5], ["liquid-distributor", 14, 7], ["liquid-distributor", 16, 7], ["liquid-distributor", 14, 4], ["liquid-distributor", 16, 4], ["substation", 21, 8]] },
  { name: "full matrix island", when: () => has("matrix-rack"), add: [["matrix-rack", 15, 3], ["matrix-rack", 15, 6], ["hbm-rack", 13, 3], ["hbm-rack", 17, 5], ["heat-exchanger", 11, 2]] },
  { name: "more answers", when: () => done("task-voices") || cash(14), add: [["hbm-rack", 7, 11], ["inference-node", 8, 11], ["inference-node", 9, 11], ["liquid-distributor", 7, 13], ["liquid-distributor", 10, 13]] },
  { name: "second matrix island", when: () => has("photonic-link") && cash(30), add: [["substation", 21, 11], ["matrix-rack", 18, 5], ["fast-switch", 19, 5], ["matrix-rack", 20, 5], ["matrix-rack", 19, 3], ["matrix-rack", 19, 6], ["photonic-link", 17, 7], ["liquid-distributor", 18, 7], ["liquid-distributor", 20, 7], ["liquid-distributor", 18, 4], ["liquid-distributor", 20, 4], ["heat-exchanger", 21, 5], ["model-store", 12, 7]] },
  { name: "last answers", when: () => cash(40), add: [["hbm-rack", 10, 11], ["hbm-rack", 11, 11], ["inference-node", 12, 11], ["inference-node", 13, 11], ["inference-node", 14, 11], ["heat-exchanger", 12, 13], ["liquid-distributor", 14, 13]] },
];
let step = 0;
const order = ["res-lower-precision", "res-serving", "res-warm-water", "res-matrix-chips", "res-shared-fleet", "res-step-tests", "res-light-links", "res-overlap", "res-spare-links", "res-self-design", "res-quantum-accelerator"];
const prefs = ["task-small-model", "task-qubit-pulses", "task-fusion", "task-large-model", "task-climate", "task-driving", "task-code-model", "task-antibodies", "task-step-traces", "task-tutors", "task-voices", "task-assistant"];
const service = (id: string) => TASK_MAP[id].category === "service";
const stops = ["sla-risk", "insufficient-memory", "memory-phase", "precision-emulation", "no-accelerator"];
let quiet = 0, longest = 0;

function build() {
  const p = plans[step];
  if (!p || !p.when()) return;
  g.enterDesign();
  for (const [x, y] of p.replace ?? []) { const m = Object.values(s.design!.draft.modules).find((k) => k.x === x && k.y === y); if (m) g.removeModule(m.id); }
  for (const [d, x, y] of p.add) { const q = g.placeModule(d, x, y, 0); if (!q.ok) throw new Error(`cannot place ${p.name} ${d} ${x},${y} ${q.reason}`); }
  while (g.autoRoute().ok);
  const v = g.previewApply()!;
  if (s.economy.cash - v.total > 200000) { g.applyDesign(); step++; mark("build: " + p.name); } else g.cancelDesign();
}

function accept() {
  const act = g.activeTasks();
  if (act.length < s.tasks.slots) for (const id of prefs) {
    if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    if (id === "task-step-traces" && s.research.evidence.includes("step-traces") && s.research.rd > 120) continue;
    const list = s.facility.clusters.filter((c) => c.valid).map((c) => ({ c, p: g.predictTask(id, c.id), jobs: act.filter((t) => t.clusterId === c.id).length }));
    list.sort((a, b) => a.jobs - b.jobs || b.p.useful - a.p.useful);
    const fit = list.find((x) => !x.p.warnings.some((w) => stops.includes(w) || w.startsWith("needs-")) && !(x.p.margin !== null && x.p.margin < 0 && id !== "task-small-model") && (service(id) || (x.p.etaSec ?? 0) < 1500)); // nobody signs up for an hour
    if (!fit) continue;
    if (g.acceptTask(id, fit.c.id).ok) { mark(`accept ${id} on ${fit.c.label}, ${Math.round(fit.p.etaSec ?? 0)}s`); break; }
  }
  for (const t of act) { // answers move to the racks made for them
    const from = t.clusterId ? g.clusterById(t.clusterId) : undefined, to = s.facility.clusters.find((c) => c.valid && c.parts.includes("inference-node"));
    if (service(t.defId) && from && to && from !== to && !g.predictTask(t.defId, to.id).warnings.length && g.abandonTask(t.id).ok && g.acceptTask(t.defId, to.id).ok) mark(`move ${t.defId} to ${to.label}`);
  }
  for (const id of ["task-tutors", "task-voices"]) {
    const cur = act.find((t) => service(t.defId));
    if (!cur || TASK_MAP[cur.defId].windowPay >= TASK_MAP[id].windowPay || !s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    const c = s.facility.clusters.find((x) => x.valid && !g.predictTask(id, x.id).warnings.length && x.available > TASK_MAP[id].slaFlops * 1.1);
    if (c) { g.abandonTask(cur.id); g.acceptTask(id, c.id); mark("switch to " + id); }
  }
}

while (s.tick < 130 * 600 && !s.campaign.revealed) {
  if (s.tick % 10 === 0) {
    build();
    accept();
    const act = g.activeTasks();
    for (const c of s.facility.clusters) {
      const pr = g.clusterProfile(c.id), late = act.some((t) => t.clusterId === c.id && t.atRisk), want = late && c.maxTempC < 58 ? "boost" : "balanced";
      if (pr && !s.benchmarks.active && pr.profile !== want) g.setClusterProfile(c.id, want);
    }
    if (lively) { if (s.incidents.telegram && s.incidents.telegram.kind !== "surplus") answerTelegram(g, true); if (s.incidents.moth) catchMoth(g); }
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.3).ok) { mark("research " + id); break; }
    if (!s.benchmarks.active && s.tick % 1800 === 0 && g.hasFeature("step-tests")) for (const b of TRAINING_ERA.benchmarks) {
      if (s.benchmarks.best[b.id]?.passed) continue;
      const c = s.facility.clusters.filter((x) => x.valid).sort((x, y) => y.available * syncOf(g, y, b.sync).pace - x.available * syncOf(g, x, b.sync).pace)[0];
      if (c && c.available * (b.sync ? syncOf(g, c, b.sync).pace : 1) > b.minAvgFlops * 1.05) { g.startBenchmark(b.id, c.id); mark("start " + b.id); break; }
    }
  }
  g.step(1);
  quiet++;
  for (const e of g.drainEvents()) if (["TASK_COMPLETED", "TASK_FAILED", "RESEARCH_COMPLETED", "BENCHMARK_COMPLETED", "BENCHMARK_FAILED", "MODULE_SHUTDOWN", "RECOVERY_LOAN", "DIRECTIVE_DONE", "DIRECTIVE_FAILED"].includes(e.kind)) {
    longest = Math.max(longest, quiet);
    quiet = 0;
    mark(e.kind + " " + Object.values(e.params ?? {}).join(","));
  }
}
console.log(`end ${fmt(s.tick)} year ${s.campaign.year} revealed=${s.campaign.revealed} longest quiet stretch ${(longest / 10).toFixed(0)}s peak ${s.stats.peakTempC.toFixed(0)}C shutdowns ${s.stats.shutdowns} stage ${step}/${plans.length}`);
console.log("bench", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed}(${Math.round(b.avgFlops / 1e9)}G,${b.maxTempC.toFixed(0)}C ${b.failures.join("/")})`).join(" "));
if (!s.campaign.revealed) for (const id of order) if (s.research.status[id] !== "completed") console.log(id, s.research.status[id], g.researchBlockers(id).join(" "));
for (const c of s.facility.clusters) { const y = syncOf(g, c, 0.2); console.log("cluster", c.label, c.valid, c.issues.join(","), Math.round(c.available / 1e9) + "G", "mem", c.memoryBytes / 1024 ** 3, "bw", c.bandwidthBps / 1e12, c.maxTempC.toFixed(0) + "C", "runners", y.runners.length, "islands", y.islands, "pace", y.pace.toFixed(2), "power", Math.round(s.facility.demandW / 1000), "/", s.facility.supplyW / 1000, "heat", Math.round(s.facility.totalHeatW / 1000), "/", Math.round(s.facility.extractionW / 1000), "room", s.facility.roomTempC.toFixed(0)); }
for (const t of g.activeTasks()) console.log("active", t.defId, "phase", t.phase, "share", t.share.toFixed(2), "output", Math.round(t.delivered / 1e9) + "G", "blocked", t.blocked, "since", fmt(t.acceptedTick));
