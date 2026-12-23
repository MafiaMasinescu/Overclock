// Plays the fourth era with a plain policy and reports when things happen.
import { TASK_MAP } from "../src/sim/content";
import { DATACENTRE_ERA } from "../src/sim/eras/datacentre";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { endPrologue } from "../src/sim/prologue";
import { Game, newGameState } from "../src/sim/sim";
import { peakOn, worstCase } from "../src/sim/traffic";

const g = new Game(newGameState("datacentre-bot", "Bot", DATACENTRE_ERA)), s = g.state;
const lively = process.argv.includes("--active");
endPrologue(g, true); s.economy.cash = DATACENTRE_ERA.budget; s.tutorial.done = true;
const fmt = (t: number) => `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`;
const mark = (name: string) => console.log(fmt(s.tick).padStart(6), name.padEnd(46), `$${Math.round(s.economy.cash / 1000)}k  rd ${Math.round(s.research.rd)}  rep ${s.campaign.reputation.toFixed(1)}  ${(s.facility.usefulTotal / 1e6).toFixed(0)}M  up ${(s.traffic.smooth * 100).toFixed(0)}%`);
type P = [string, number, number];
interface Plan { name: string; when: () => boolean; add: P[]; replace?: [number, number][] }
const has = (id: string) => g.isModuleUnlocked(id), done = (id: string) => s.tasks.completedDefs.includes(id), rep = () => s.campaign.reputation;
const plans: Plan[] = [
  { name: "first row", when: () => true, add: [["ups", 1, 4], ["rack-pdu", 3, 4], ["load-balancer", 4, 4], ["gateway", 5, 4], ["storage-array", 6, 4], ["web-rack", 7, 4], ["web-rack", 8, 4], ["floor-cooler", 7, 2]] },
  { name: "second row", when: () => done("task-first-pages"), add: [["ups", 1, 6], ["rack-pdu", 3, 6], ["load-balancer", 4, 6], ["gateway", 5, 6], ["storage-array", 6, 6], ["web-rack", 7, 6], ["web-rack", 8, 6]] },
  { name: "more storage", when: () => rep() >= 3, add: [["storage-array", 9, 4], ["storage-array", 9, 6], ["floor-cooler", 7, 8]] },
  { name: "web racks", when: () => rep() >= 4, add: [["web-rack", 10, 4], ["web-rack", 10, 6]] },
  { name: "multicore 1", when: () => has("multicore-rack"), add: [["multicore-rack", 11, 4], ["multicore-rack", 11, 6], ["floor-cooler", 11, 2], ["ups", 1, 8]] },
  { name: "multicore 2", when: () => has("multicore-rack"), add: [["multicore-rack", 12, 4], ["multicore-rack", 12, 6], ["floor-cooler", 11, 8]] },
  { name: "flash", when: () => has("flash-cache"), add: [["flash-cache", 13, 4], ["flash-cache", 13, 6], ["ups", 1, 2]] },
  { name: "retire the web racks", when: () => has("multicore-rack") && s.economy.cash > 700000, add: [["multicore-rack", 7, 4], ["multicore-rack", 7, 6], ["multicore-rack", 8, 4], ["multicore-rack", 8, 6]], replace: [[7, 4], [7, 6], [8, 4], [8, 6]] },
  { name: "batch hall", when: () => has("compute-node"), add: [["ups", 1, 11], ["ups", 1, 13], ["rack-pdu", 3, 11], ["load-balancer", 4, 11], ["storage-array", 5, 11], ["storage-array", 6, 11], ["storage-array", 7, 11], ["compute-node", 8, 11], ["compute-node", 8, 13], ["floor-cooler", 10, 11], ["floor-cooler", 10, 13], ["floor-cooler", 6, 13]] },
  { name: "more batch", when: () => has("compute-node") && s.economy.cash > 1600000, add: [["storage-array", 5, 13], ["ups", 14, 11], ["compute-node", 12, 11], ["compute-node", 12, 13], ["floor-cooler", 14, 13]] },
];
let step = 0;
const order = ["res-monitoring", "res-many-cores", "res-cold-aisle", "res-load-test", "res-flash", "res-cluster-software", "res-virtual-machines", "res-deep-networks", "res-checksums", "res-attention", "res-fabric"];
const prefs = ["task-first-pages", "task-translation", "task-folding", "task-street-photos", "task-genome", "task-film", "task-web-index", "task-access-logs", "task-friends", "task-december", "task-auction", "task-search"];
const service = (id: string) => TASK_MAP[id].category === "service";
const stops = ["sla-risk", "insufficient-memory", "memory-phase", "precision-emulation"];
let quiet = 0, longest = 0, up = 0, upN = 0;

function build() {
  const p = plans[step];
  if (!p || !p.when()) return;
  g.enterDesign();
  for (const [x, y] of p.replace ?? []) { const m = Object.values(s.design!.draft.modules).find((k) => k.x === x && k.y === y); if (m) g.removeModule(m.id); }
  for (const [d, x, y] of p.add) { const q = g.placeModule(d, x, y, 0); if (!q.ok) throw new Error(`cannot place ${p.name} ${d} ${x},${y} ${q.reason}`); }
  while (g.autoRoute().ok);
  const v = g.previewApply()!;
  if (s.economy.cash - v.total > 8000) { g.applyDesign(); step++; mark("build: " + p.name); } else g.cancelDesign();
}

function accept() {
  const act = g.activeTasks();
  if (act.length < s.tasks.slots) for (const id of prefs) {
    if (!s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    if (service(id) && act.some((t) => service(t.defId))) continue;
    if (!service(id) && id !== "task-first-pages" && !act.some((t) => service(t.defId)) && act.length >= s.tasks.slots - 1) continue; // one slot belongs to the visitors
    const list = s.facility.clusters.filter((c) => c.valid).map((c) => ({ c, p: g.predictTask(id, c.id), jobs: act.filter((t) => t.clusterId === c.id).length }));
    list.sort((a, b) => a.jobs - b.jobs || b.p.useful - a.p.useful);
    const fit = list.find((x) => !x.p.warnings.some((w) => stops.includes(w) || w.startsWith("needs-")) && !(x.p.margin !== null && x.p.margin < 0 && id !== "task-first-pages"));
    if (!fit) continue;
    if (id === "task-access-logs" && s.research.evidence.includes("access-logs") && s.research.rd > 150) continue;
    if (g.acceptTask(id, fit.c.id).ok) { mark(`accept ${id} on ${fit.c.label}`); break; }
  }
  for (const id of ["task-friends", "task-december", "task-auction"]) {
    const cur = act.find((t) => service(t.defId));
    if (!cur || TASK_MAP[cur.defId].windowPay >= TASK_MAP[id].windowPay || !s.tasks.offers.includes(id) || g.taskLockReason(id)) continue;
    const c = s.facility.clusters.find((x) => x.valid && !g.predictTask(id, x.id).warnings.length && worstCase(g, x).left * x.available > TASK_MAP[id].slaFlops * 0.55);
    if (c) { g.abandonTask(cur.id); g.acceptTask(id, c.id); mark("switch to " + id); }
  }
}

while (s.tick < 130 * 600 && !s.campaign.revealed) {
  if (s.tick % 10 === 0) {
    build();
    accept();
    const act = g.activeTasks();
    for (const c of s.facility.clusters) {
      const pr = g.clusterProfile(c.id), late = act.some((t) => t.clusterId === c.id && t.atRisk) || (s.traffic.demand > 0 && s.traffic.served < s.traffic.demand * 0.98 && peakOn(g, c.id) > 0), want = late && c.maxTempC < 52 ? "boost" : "balanced";
      if (pr && !s.benchmarks.active && pr.profile !== want) g.setClusterProfile(c.id, want);
    }
    if (lively) { if (s.incidents.telegram && s.incidents.telegram.kind !== "surplus") answerTelegram(g, true); if (s.incidents.moth) catchMoth(g); }
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.3).ok) { mark("research " + id); break; }
    if (!s.benchmarks.active && s.tick % 1800 === 0 && g.hasFeature("load-test")) for (const b of DATACENTRE_ERA.benchmarks) {
      if (s.benchmarks.best[b.id]?.passed) continue;
      const c = s.facility.clusters.filter((x) => x.valid).sort((x, y) => (b.plug ? worstCase(g, y).left * y.available - worstCase(g, x).left * x.available : y.available - x.available))[0];
      if (c && c.available > b.minAvgFlops * 1.05) { g.startBenchmark(b.id, c.id); mark("start " + b.id); break; }
    }
  }
  g.step(1);
  quiet++;
  if (s.traffic.demand > 0) { up += s.traffic.served / s.traffic.demand; upN++; }
  for (const e of g.drainEvents()) if (["TASK_COMPLETED", "TASK_FAILED", "RESEARCH_COMPLETED", "BENCHMARK_COMPLETED", "BENCHMARK_FAILED", "MODULE_SHUTDOWN", "RECOVERY_LOAN", "DIRECTIVE_DONE", "DIRECTIVE_FAILED", "OUTAGE_ENDED"].includes(e.kind)) {
    longest = Math.max(longest, quiet);
    quiet = 0;
    mark(e.kind + " " + Object.values(e.params ?? {}).join(","));
  }
}
console.log(`end ${fmt(s.tick)} year ${s.campaign.year} revealed=${s.campaign.revealed} longest quiet stretch ${(longest / 10).toFixed(0)}s peak ${s.stats.peakTempC.toFixed(0)}C shutdowns ${s.stats.shutdowns} answered ${((up / Math.max(1, upN)) * 100).toFixed(2)}% survived ${s.traffic.survived} stage ${step}/${plans.length}`);
console.log("bench", Object.values(s.benchmarks.best).map((b) => `${b.benchmarkId}:${b.passed}(${Math.round(b.avgFlops / 1e6)}M,${b.maxTempC.toFixed(0)}C ${b.failures.join("/")})`).join(" "));
if (!s.campaign.revealed) for (const id of order) if (s.research.status[id] !== "completed") console.log(id, s.research.status[id], g.researchBlockers(id).join(" "));
for (const c of s.facility.clusters) console.log("cluster", c.label, c.valid, c.issues.join(","), Math.round(c.available / 1e6) + "M", "mem", c.memoryBytes / 1024 ** 3, c.maxTempC.toFixed(0) + "C", "worst case", worstCase(g, c).left.toFixed(2), "power", Math.round(s.facility.demandW / 1000), "/", s.facility.supplyW / 1000, "heat", Math.round(s.facility.totalHeatW / 1000), "/", Math.round(s.facility.extractionW / 1000));
for (const t of g.activeTasks()) console.log("active", t.defId, "phase", t.phase, "share", t.share.toFixed(2), "output", Math.round(t.delivered / 1e6) + "M", "blocked", t.blocked, "since", fmt(t.acceptedTick));
