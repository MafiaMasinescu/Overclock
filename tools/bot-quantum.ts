// Plays the sixth era with a plain policy and reports when things happen.
import { TASK_MAP } from "../src/sim/content";
import { QUANTUM_ERA } from "../src/sim/eras/quantum";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";
import { bestSetting, circuitOn, coherenceOf, helium, setCorrection, setPieces } from "../src/sim/quantum";

const g = new Game(newGameState("quantum-bot", "Bot", QUANTUM_ERA)), s = g.state;
const lively = process.argv.includes("--active");
endPrologue(g, true); s.economy.cash = QUANTUM_ERA.budget; s.tutorial.done = true;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const mark = (name: string) => console.log(fmt(s.tick).padStart(6), name.padEnd(46), `$${(s.economy.cash / 1e6).toFixed(1)}M  rd ${Math.round(s.research.rd)}  rep ${s.campaign.reputation.toFixed(1)}  ${(s.facility.usefulTotal / 1e6).toFixed(1)}M  year ${s.campaign.year}`);
type P = [string, number, number];
interface Plan { name: string; when: () => boolean; add: P[]; replace?: [number, number][] }
const has = (id: string) => g.isModuleUnlocked(id), done = (id: string) => s.tasks.completedDefs.includes(id), rep = () => s.campaign.reputation, cash = (m: number) => s.economy.cash > m * 1e6;
const chips = (id: string, ...at: [number, number][]): Pick<Plan, "add" | "replace"> => ({ add: at.map(([x, y]): P => [id, x, y]), replace: at });
const plans: Plan[] = [
  { name: "two chips", when: () => true, add: [["filtered-supply", 1, 5], ["classical-processor", 3, 5], ["hybrid-scheduler", 4, 5], ["pulse-generator", 5, 5], ["superconducting-qpu", 6, 5], ["superconducting-qpu", 6, 6], ["cryostat", 7, 5], ["compressor", 14, 5]] },
  { name: "four chips", when: () => done("task-hydrogen"), add: [["hybrid-scheduler", 6, 4], ["superconducting-qpu", 7, 4], ["superconducting-qpu", 8, 4]] },
  { name: "processors", when: () => rep() >= 3, add: [["classical-processor", 3, 7], ["classical-processor", 4, 7]] },
  { name: "amplifier", when: () => has("readout-amplifier"), add: [["readout-amplifier", 5, 4]] },
  { name: "second cryostat", when: () => cash(22), add: [["filtered-supply", 1, 7], ["hybrid-scheduler", 5, 7], ["pulse-generator", 5, 8], ["cryostat", 7, 8], ["superconducting-qpu", 6, 8], ["superconducting-qpu", 6, 9], ["compressor", 15, 5]] },
  { name: "correction", when: () => has("error-decoder"), add: [["syndrome-memory", 4, 9], ["error-decoder", 3, 11], ["filtered-supply", 1, 3]] },
  { name: "eight chips", when: () => cash(24), add: [["hybrid-scheduler", 6, 10], ["superconducting-qpu", 7, 10], ["superconducting-qpu", 8, 10], ["error-decoder", 1, 11]] },
  { name: "modular 1", when: () => has("modular-qpu") && cash(55), ...chips("modular-qpu", [6, 5], [6, 6]) },
  { name: "decoders", when: () => cash(30), add: [["error-decoder", 5, 12], ["error-decoder", 7, 13], ["filtered-supply", 1, 1], ["compressor", 16, 5]] },
  { name: "modular 2", when: () => cash(60), ...chips("modular-qpu", [7, 4], [8, 4]) },
  { name: "memory", when: () => cash(30), add: [["syndrome-memory", 9, 12], ["error-decoder", 11, 12], ["error-decoder", 13, 12]] },
  { name: "modular 3", when: () => cash(110), ...chips("modular-qpu", [6, 8], [6, 9], [7, 10], [8, 10]) },
];
let step = 0;
const order = ["res-drift-watch", "res-readout", "res-helium-loop", "res-error-correction", "res-shared-lab", "res-compiler", "res-couplers", "res-lab-tests", "res-fast-gates", "res-logical-qubits", "res-fault-tolerance"];
const prefs = ["task-hydrogen", "task-lossless", "task-secrets", "task-gravity", "task-medicine", "task-battery", "task-catalyst", "task-routes", "task-drift-log", "task-harvest", "task-hourly", "task-dice"];
const service = (id: string) => TASK_MAP[id].category === "service";
const stops = ["sla-risk", "insufficient-memory", "memory-phase", "precision-emulation", "needs-pulse-generator"];
let quiet = 0, longest = 0;

function build() {
  const p = plans[step];
  if (!p || !p.when()) return;
  g.enterDesign();
  for (const [x, y] of p.replace ?? []) { const m = Object.values(s.design!.draft.modules).find((k) => k.x === x && k.y === y); if (m) g.removeModule(m.id); }
  for (const [d, x, y] of p.add) { const q = g.placeModule(d, x, y, 0); if (!q.ok) throw new Error(`cannot place ${p.name} ${d} ${x},${y} ${q.reason}`); }
  while (g.autoRoute().ok);
  const v = g.previewApply()!;
  if (s.economy.cash - v.total > 500000) { g.applyDesign(); step++; mark("build: " + p.name); } else g.cancelDesign();
}

function accept() {
  const act = g.activeTasks();
  if (act.length < s.tasks.slots) for (const id of prefs) {
    if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    if (id === "task-drift-log" && s.research.evidence.includes("drift-log") && s.research.rd > 120) continue;
    const list = s.facility.clusters.filter((c) => c.valid).map((c) => ({ c, p: g.predictTask(id, c.id), jobs: act.filter((t) => t.clusterId === c.id).length }));
    list.sort((a, b) => a.jobs - b.jobs || b.p.useful - a.p.useful);
    const fit = list.find((x) => !x.p.warnings.some((w) => stops.includes(w) || w.startsWith("needs-")) && !(x.p.margin !== null && x.p.margin < 0 && id !== "task-hydrogen") && (service(id) || (x.p.etaSec ?? 0) < 1500)); // nobody signs up for an hour
    if (!fit) continue;
    if (g.acceptTask(id, fit.c.id).ok) { mark(`accept ${id} on ${fit.c.label}, ${Math.round(fit.p.etaSec ?? 0)}s`); break; }
  }
  for (const id of ["task-harvest", "task-hourly"]) {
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
      const pr = g.clusterProfile(c.id), late = act.some((t) => t.clusterId === c.id && t.atRisk), want = late && c.maxTempC < 46 && helium(g).have > helium(g).need * 1.4 ? "boost" : "balanced";
      if (pr && !s.benchmarks.active && pr.profile !== want) g.setClusterProfile(c.id, want);
    }
    for (const c of s.facility.clusters) { const m = circuitOn(g, c); if (!c.valid || !m) continue; const b = bestSetting(g, c, m); setPieces(g, c.id, b.pieces); setCorrection(g, c.id, b.correct); }
    if (lively) { if (s.incidents.telegram && s.incidents.telegram.kind !== "surplus") answerTelegram(g, true); if (s.incidents.moth) catchMoth(g); }
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.3).ok) { mark("research " + id); break; }
    if (!s.benchmarks.active && s.tick % 1800 === 0 && g.hasFeature("lab-tests")) for (const b of QUANTUM_ERA.benchmarks) {
      if (s.benchmarks.best[b.id]?.passed) continue;
      const c = s.facility.clusters.find((x) => x.valid);
      if (!c) break;
      const y = coherenceOf(g, c, b.circuit, bestSetting(g, c, b.circuit));
      if (c.available * y.valid * y.keeps * y.spare > b.minAvgFlops * 1.05) { g.startBenchmark(b.id, c.id); mark("start " + b.id); break; }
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
console.log("bench", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed}(${Math.round(b.avgFlops / 1e6)}M,${b.maxTempC.toFixed(0)}C ${Math.round(b.avgPowerW / 1000)}kW ${b.failures.join("/")})`).join(" "));
if (!s.campaign.revealed) for (const id of order) if (s.research.status[id] !== "completed") console.log(id, s.research.status[id], g.researchBlockers(id).join(" "));
for (const c of s.facility.clusters) { const y = coherenceOf(g, c, circuitOn(g, c) || 60); console.log("cluster", c.label, c.valid, c.issues.join(","), (c.available / 1e6).toFixed(1) + "M", "mem", c.memoryBytes / 1024 ** 3, c.maxTempC.toFixed(0) + "C", JSON.stringify(y, (_, v) => (typeof v === "number" ? +v.toPrecision(3) : v)), "power", Math.round(s.facility.demandW / 1000), "/", s.facility.supplyW / 1000, "heat", Math.round(s.facility.totalHeatW / 1000), "/", Math.round(s.facility.extractionW / 1000), "room", s.facility.roomTempC.toFixed(0)); }
for (const t of g.activeTasks()) console.log("active", t.defId, "phase", t.phase, "share", t.share.toFixed(2), "output", (t.delivered / 1e6).toFixed(1) + "M", "blocked", t.blocked, "since", fmt(t.acceptedTick));
