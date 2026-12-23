// Plays the second era with a plain policy and reports when things happen, like bot.ts does for the first.
import { TASK_MAP } from "../src/sim/content";
import { MAINFRAME_ERA } from "../src/sim/eras/mainframe";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";

const g = new Game(newGameState("mainframe-bot", "Bot", MAINFRAME_ERA)), s = g.state;
const active = process.argv.includes("--active");
endPrologue(g, true); s.economy.cash = MAINFRAME_ERA.budget; s.tutorial.done = true;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const mark = (name: string) => console.log(fmt(s.tick).padStart(6), name.padEnd(44), `$${Math.round(s.economy.cash / 1000)}k  rd ${Math.round(s.research.rd)}  rep ${s.campaign.reputation.toFixed(1)}  ${Math.round(s.facility.usefulTotal / 1000)}k`);
type P = [string, number, number];
const has = (id: string) => g.isModuleUnlocked(id), done = (id: string) => s.tasks.completedDefs.includes(id);
const plans: [string, () => boolean, P[]][] = [
  ["starter", () => true, MAINFRAME_ERA.starter as P[]],
  ["second tape", () => s.tasks.instances.length > 0 && s.tick > 600, [["tape-drive", 9, 4]]],
  ["air", () => done("task-payroll"), [["chilled-air", 5, 3]]],
  ["cpu 2", () => done("task-payroll"), [["discrete-processor", 7, 4]]],
  ["channel 2", () => s.campaign.reputation >= 2, [["io-channel", 7, 8], ["tape-drive", 8, 8], ["tape-drive", 6, 8]]],
  ["supply 2", () => true, [["regulated-supply", 3, 8]]],
  ["cpu 3 + core", () => s.campaign.reputation >= 4, [["discrete-processor", 5, 10], ["core-memory", 7, 10]]],
  ["disk", () => has("disk-file"), [["io-channel", 9, 10], ["disk-file", 10, 10]]],
  ["air 2", () => true, [["chilled-air", 8, 12]]],
  ["ic 1", () => has("integrated-processor"), [["integrated-processor", 3, 10], ["regulated-supply", 1, 10], ["core-memory", 3, 12]]],
  ["ic 2", () => has("integrated-processor"), [["integrated-processor", 5, 12], ["core-memory", 3, 13], ["chilled-air", 1, 13]]],
  ["terminal + disk 2", () => has("terminal"), [["terminal", 7, 11], ["io-channel", 10, 8], ["disk-file", 11, 8]]],
  ["ic 3", () => has("integrated-processor") && s.economy.cash > 160000, [["integrated-processor", 5, 14], ["regulated-supply", 12, 12]]],
  ["chips for transistors 1", () => s.economy.cash > 180000, [["integrated-processor", 7, 6], ["integrated-processor", 7, 4]]],
  ["chips for transistors 2", () => s.economy.cash > 120000, [["integrated-processor", 5, 10], ["chilled-air", 1, 3]]],
];
let step = 0;
const order = ["res-buffering", "res-tape-control", "res-clean-supply", "res-random-access", "res-timing-suite", "res-integrated", "res-compatible-family", "res-multiprogramming", "res-time-sharing", "res-microprocessor", "res-parity"];
const prefs = ["task-payroll", "task-masks", "task-moonshot", "task-forecast", "task-seismic", "task-bridge", "task-census-tapes", "task-queue-study", "task-orbit", "task-time-sharing", "task-reservations", "task-ledger"];
let quiet = 0, longest = 0, waitSum = 0, waitN = 0;
while (s.tick < 130 * 600 && !s.campaign.revealed) {
  if (s.tick % 10 === 0) {
    const p = plans[step];
    if (p?.[1]()) {
      g.enterDesign();
      if (p[0].startsWith("chips for")) for (const [, x, y] of p[2]) { const old = Object.values(s.design!.draft.modules).find((m) => m.x === x && m.y === y && m.defId === "discrete-processor"); if (old) g.removeModule(old.id); }
      for (const [d, x, y] of p[2]) { const r = g.placeModule(d, x, y, 0); if (!r.ok) { console.log("  cannot place", d, x, y, r.reason); process.exit(1); } }
      while (g.autoRoute().ok);
      const v = g.previewApply()!;
      if (s.economy.cash - v.total > 4000) { g.applyDesign(); step++; mark("build: " + p[0]); } else g.cancelDesign();
    }
    const act = g.activeTasks();
    if (act.length < s.tasks.slots) for (const id of prefs) {
      if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
      const d = TASK_MAP[id], pr = g.predictTask(id);
      if (d.category === "service" && act.some((t) => TASK_MAP[t.defId].category === "service")) continue;
      if (id === "task-queue-study" && s.research.evidence.includes("queue-data") && s.research.rd > 150) continue;
      if (pr.warnings.some((w) => ["sla-risk", "insufficient-memory", "memory-phase", "no-data", "precision-emulation"].includes(w) || w.startsWith("needs-"))) continue;
      if (pr.margin !== null && pr.margin < 0 && id !== "task-payroll") continue;
      if (g.acceptTask(id).ok) { mark("accept " + id); break; }
    }
    // a better service replaces a poorer one
    for (const id of ["task-time-sharing", "task-reservations"]) {
      const cur = act.find((t) => TASK_MAP[t.defId].category === "service");
      if (cur && cur.defId !== id && TASK_MAP[cur.defId].windowPay < TASK_MAP[id].windowPay && s.tasks.offers.includes(id) && !g.taskLockReason(id) && !g.predictTask(id).warnings.length) { g.abandonTask(cur.id); g.acceptTask(id); mark("switch to " + id); }
    }
    for (const c of s.facility.clusters) {
      const pr = g.clusterProfile(c.id), risk = act.some((t) => t.clusterId === c.id && t.atRisk);
      const want = risk && c.maxTempC < 58 ? "boost" : "balanced";
      if (pr && !s.benchmarks.active && pr.profile !== want) g.setClusterProfile(c.id, want);
    }
    if (active) { if (s.incidents.telegram && s.incidents.telegram.kind !== "surplus") answerTelegram(g, true); if (s.incidents.moth) catchMoth(g); }
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.35).ok) { mark("research " + id); break; }
    if (!s.benchmarks.active && s.tick % 300 === 0 && g.hasFeature("timing-suite")) {
      const c = s.facility.clusters.filter((x) => x.valid).sort((a, b) => b.available - a.available)[0];
      const next = c && ["bench-commercial", "bench-scientific"].find((id) => !s.benchmarks.best[id]?.passed && c.available > MAINFRAME_ERA.benchmarks.find((b) => b.id === id)!.minAvgFlops * 1.02);
      if (next) { g.startBenchmark(next, c!.id); mark("start " + next); }
    }
  }
  g.step(1);
  quiet++;
  const f = Object.values(s.feed.clusters)[0]; if (f && f.need > 0) { waitSum += f.waiting; waitN++; }
  for (const e of g.drainEvents()) if (["TASK_COMPLETED", "TASK_FAILED", "RESEARCH_COMPLETED", "BENCHMARK_COMPLETED", "BENCHMARK_FAILED", "MODULE_SHUTDOWN", "YEAR_CHANGED", "RECOVERY_LOAN", "DIRECTIVE_DONE", "DIRECTIVE_FAILED", "MOTH_LANDED"].includes(e.kind)) {
    if (e.kind !== "YEAR_CHANGED") { longest = Math.max(longest, quiet); quiet = 0; }
    mark(e.kind + " " + Object.values(e.params ?? {}).join(","));
  }
}
console.log(`end ${fmt(s.tick)} revealed=${s.campaign.revealed} longest quiet stretch ${(longest / 10).toFixed(0)}s peak ${s.stats.peakTempC.toFixed(0)}C shutdowns ${s.stats.shutdowns} waiting ${((waitSum / Math.max(1, waitN)) * 100).toFixed(0)}% stage ${step}/${plans.length}`);
console.log("bench", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed}(${Math.round(b.avgFlops)},${b.maxTempC.toFixed(0)}C ${b.failures.join("/")})`).join(" "));
if (!s.campaign.revealed) for (const id of order) if (s.research.status[id] !== "completed") console.log(id, s.research.status[id], g.researchBlockers(id).join(" "));
for (const c of s.facility.clusters) console.log("cluster", c.label, c.valid, c.issues.join(","), Math.round(c.available), "mem", c.memoryBytes, "drum", c.bufferChars, "lines", c.lines, c.maxTempC.toFixed(0) + "C", "power", Math.round(s.facility.demandW), "/", s.facility.supplyW);
