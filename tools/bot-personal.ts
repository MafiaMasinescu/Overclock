// Plays the third era with a plain policy and reports when things happen.
import { TASK_MAP } from "../src/sim/content";
import { PERSONAL_ERA } from "../src/sim/eras/personal";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";
import type { Rotation } from "../src/sim/types";

const g = new Game(newGameState("personal-bot", "Bot", PERSONAL_ERA)), s = g.state;
const lively = process.argv.includes("--active"), UP: Rotation = 270;
endPrologue(g, true); s.economy.cash = PERSONAL_ERA.budget; s.tutorial.done = true;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const mark = (name: string) => console.log(fmt(s.tick).padStart(6), name.padEnd(46), `$${Math.round(s.economy.cash)}  rd ${Math.round(s.research.rd)}  rep ${s.campaign.reputation.toFixed(1)}  ${(s.facility.usefulTotal / 1e6).toFixed(2)}M`);
type P = [string, number, number, Rotation?];
interface Plan { name: string; when: () => boolean; add: P[]; replace?: [number, number][] }
const has = (id: string) => g.isModuleUnlocked(id), done = (id: string) => s.tasks.completedDefs.includes(id);
const plans: Plan[] = [
  { name: "starter", when: () => true, add: PERSONAL_ERA.starter as P[] },
  { name: "floppy + fans", when: () => done("task-invoices"), add: [["floppy-drive", 5, 5], ["case-fan", 6, 8, UP], ["case-fan", 7, 8, UP]] },
  { name: "second machine", when: () => s.campaign.reputation >= 2, add: [["bus-controller", 13, 6], ["cisc-board", 14, 6], ["dram-board", 14, 5], ["switching-supply", 12, 6], ["floppy-drive", 13, 5]] },
  { name: "more memory", when: () => s.campaign.reputation >= 4, add: [["dram-board", 14, 4], ["dram-board", 6, 4]] },
  { name: "coprocessor", when: () => has("math-coprocessor"), add: [["math-coprocessor", 16, 6], ["case-fan", 14, 8, UP], ["case-fan", 15, 8, UP]] },
  { name: "hard disk", when: () => has("hard-disk"), add: [["hard-disk", 8, 5]] },
  { name: "risc 1", when: () => has("risc-board"), add: [["risc-board", 6, 6]], replace: [[6, 6]] },
  { name: "memory 1", when: () => has("risc-board"), add: [["dram-board", 6, 3], ["dram-board", 4, 4], ["dram-board", 8, 4]] },
  { name: "risc 2", when: () => has("risc-board"), add: [["risc-board", 14, 6], ["dram-board", 14, 3], ["hard-disk", 16, 5]], replace: [[14, 6]] },
  { name: "ethernet", when: () => has("ethernet-card"), add: [["ethernet-card", 9, 6]] },
  { name: "third machine", when: () => has("risc-board") && s.economy.cash > 9500, add: [["switching-supply", 4, 11], ["bus-controller", 5, 11], ["risc-board", 6, 11], ["sram-cache", 8, 11], ["dram-board", 6, 10], ["dram-board", 4, 10], ["dram-board", 8, 10], ["hard-disk", 9, 11], ["case-fan", 6, 13, UP], ["case-fan", 7, 13, UP]] },
  { name: "fourth machine", when: () => has("ethernet-card") && s.economy.cash > 12000, add: [["switching-supply", 12, 11], ["bus-controller", 13, 11], ["risc-board", 14, 11], ["math-coprocessor", 16, 11], ["dram-board", 14, 10], ["dram-board", 12, 10], ["dram-board", 16, 10], ["hard-disk", 17, 11], ["case-fan", 14, 13, UP], ["case-fan", 15, 13, UP]] },
];
let step = 0;
const order = ["res-floating-point", "res-winchester", "res-pc-suite", "res-layered-boards", "res-reduced-instructions", "res-ethernet", "res-window-system", "res-tagged-cache", "res-portable-system", "res-web", "res-parity-chips"];
const prefs = ["task-invoices", "task-linked-pages", "task-glass-ball", "task-compiler", "task-newspaper", "task-what-if", "task-bus-traces", "task-house-plans", "task-arcade", "task-bulletin-board", "task-mailing-list", "task-bookkeeping"];
const service = (id: string) => TASK_MAP[id].category === "service";
const stops = ["sla-risk", "insufficient-memory", "memory-phase", "precision-emulation"];
let quiet = 0, longest = 0;

function build() {
  const p = plans[step];
  if (!p || !p.when()) return;
  g.enterDesign();
  for (const [x, y] of p.replace ?? []) { const m = Object.values(s.design!.draft.modules).find((k) => k.x === x && k.y === y); if (m) g.removeModule(m.id); }
  for (const [d, x, y, r] of p.add) { const q = g.placeModule(d, x, y, r ?? 0); if (!q.ok) throw new Error(`cannot place ${p.name} ${d} ${x},${y} ${q.reason}`); }
  while (g.autoRoute().ok);
  const v = g.previewApply()!;
  if (s.economy.cash - v.total > 250) { g.applyDesign(); step++; mark("build: " + p.name); } else g.cancelDesign();
}

function accept() {
  const act = g.activeTasks();
  if (act.length < s.tasks.slots) for (const id of prefs) {
    if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    const list = s.facility.clusters.filter((c) => c.valid).map((c) => ({ c, p: g.predictTask(id, c.id), jobs: act.filter((t) => t.clusterId === c.id).length }));
    list.sort((a, b) => a.jobs - b.jobs || b.p.useful - a.p.useful);
    const fit = list.find((x) => !x.p.warnings.some((w) => stops.includes(w) || w.startsWith("needs-")) && !(x.p.margin !== null && x.p.margin < 0 && id !== "task-invoices"));
    if (!fit || (service(id) && act.some((t) => service(t.defId)))) continue;
    if (id === "task-bus-traces" && s.research.evidence.includes("bus-traces") && s.research.rd > 150) continue;
    if (g.acceptTask(id, fit.c.id).ok) { mark(`accept ${id} on ${fit.c.label}`); break; }
  }
  for (const id of ["task-bulletin-board", "task-mailing-list"]) {
    const cur = act.find((t) => service(t.defId));
    if (cur && TASK_MAP[cur.defId].windowPay < TASK_MAP[id].windowPay && s.tasks.offers.includes(id) && !g.taskLockReason(id) && !g.predictTask(id).warnings.length) { g.abandonTask(cur.id); const rest = g.activeTasks(), on = s.facility.clusters.filter((c) => !g.predictTask(id, c.id).warnings.length).sort((x, y) => rest.filter((t) => t.clusterId === x.id).length - rest.filter((t) => t.clusterId === y.id).length)[0]; g.acceptTask(id, on?.id); mark("switch to " + id); }
  }
}

while (s.tick < 130 * 600 && !s.campaign.revealed) {
  if (s.tick % 10 === 0) {
    build();
    accept();
    const act = g.activeTasks();
    for (const c of s.facility.clusters) {
      const pr = g.clusterProfile(c.id), want = act.some((t) => t.clusterId === c.id && t.atRisk) && c.maxTempC < 62 ? "boost" : "balanced";
      if (pr && !s.benchmarks.active && pr.profile !== want) g.setClusterProfile(c.id, want);
    }
    if (lively) { if (s.incidents.telegram && s.incidents.telegram.kind !== "surplus") answerTelegram(g, true); if (s.incidents.moth) catchMoth(g); }
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.35).ok) { mark("research " + id); break; }
    if (!s.benchmarks.active && s.tick % 2400 === 0 && g.hasFeature("pc-suite")) for (const b of PERSONAL_ERA.benchmarks) {
      if (s.benchmarks.best[b.id]?.passed) continue;
      const c = s.facility.clusters.filter((x) => x.valid && x.cores.some((k) => (b.phase.math ? k.fpu : k.cache > 0))).sort((x, y) => y.available - x.available)[0];
      if (c && c.available > b.minAvgFlops * 0.9) { g.startBenchmark(b.id, c.id); mark("start " + b.id); break; }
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
console.log("bench", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed}(${Math.round(b.avgFlops)},${b.maxTempC.toFixed(0)}C ${b.failures.join("/")})`).join(" "));
if (!s.campaign.revealed) for (const id of order) if (s.research.status[id] !== "completed") console.log(id, s.research.status[id], g.researchBlockers(id).join(" "));
for (const c of s.facility.clusters) console.log("cluster", c.label, c.valid, c.issues.join(","), Math.round(c.available), "mem", c.memoryBytes / 1024, "cores", c.cores.map((k) => (k.cache ? "cache" : k.fpu ? "fpu" : "-")).join(","), c.maxTempC.toFixed(0) + "C", "power", Math.round(s.facility.demandW), "/", s.facility.supplyW);
for (const t of g.activeTasks()) console.log("active", t.defId, "on", s.facility.clusterLabels[t.clusterId ?? ""], "phase", t.phase, "share", t.share.toFixed(2), "output", Math.round(t.delivered), "blocked", t.blocked, "since", fmt(t.acceptedTick), JSON.stringify(t.breakdown?.factors));
for (const m of Object.values(s.facility.live.modules)) if (["ethernet-card", "hard-disk", "sram-cache"].includes(m.defId)) console.log("part", m.defId, m.x, m.y, m.status, s.facility.clusterLabels[s.facility.runtime[m.id].clusterId ?? ""], s.facility.runtime[m.id].tempC.toFixed(0) + "C");
