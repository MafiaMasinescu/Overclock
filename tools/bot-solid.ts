// Headless balance bot for 1949 to 1958: npx tsx tools/bot-solid.ts [--player=patient|lazy] [-v]
// "patient" arranges every program by hand, "lazy" leaves the cards as they came until the Assembler does it.
import { TASK_MAP } from "../src/sim/content";
import { solidGame } from "../src/sim/era";
import { gameDate } from "../src/sim/format";
import { answerTelegram, catchMoth } from "../src/sim/incidents";
import { arrangement, assemble, bestTurns, coreRoom, install, programSpeed, rings, ROUTINES, setCore, turnsFor } from "../src/sim/programs";
import type { Rotation, RoutineId } from "../src/sim/types";

const verbose = process.argv.includes("-v"), player = process.argv.find((a) => a.startsWith("--player="))?.split("=")[1] ?? "patient";
const g = solidGame("bot"), s = g.state, t0 = s.campaign.eraTick;
const at = () => { const t = s.tick - t0; return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}`; };
const say = (x: string) => { if (verbose) console.log(at().padStart(6), gameDate(s).label.padEnd(12), x); };

type P = [string, number, number, Rotation?];
const plans: { name: string; when: () => boolean; add: P[]; drop?: string[] }[] = [
  { name: "drum", when: () => true, add: [["magnetic-drum", 5, 3]] },
  { name: "small germanium machine", when: () => g.isModuleUnlocked("germanium-board"), add: [["transistor-sequencer", 17, 10], ["magnetic-drum", 18, 10], ["germanium-board", 20, 10], ["germanium-board", 21, 10]] },
  { name: "two more boards", when: () => s.economy.cash > 7000, add: [["germanium-board", 20, 12], ["germanium-board", 21, 12]] },
  { name: "tape", when: () => g.isModuleUnlocked("tape-unit"), add: [["tape-unit", 18, 12]] },
  { name: "tape for the tubes", when: () => s.economy.cash > 14000 && g.isModuleUnlocked("tape-unit"), add: [["tape-unit", 4, 3]] },
  { name: "junction", when: () => g.isModuleUnlocked("junction-processor"), add: [["junction-processor", 22, 10], ["ventilation-fan", 22, 9, 90]] },
  { name: "core", when: () => g.isModuleUnlocked("core-memory"), add: [["core-memory", 19, 12]] },
  { name: "second junction", when: () => g.isModuleUnlocked("junction-processor") && s.economy.cash > 26000, add: [["junction-processor", 22, 12], ["ventilation-fan", 22, 14, 270]] },
  { name: "second core", when: () => g.isModuleUnlocked("core-memory") && s.economy.cash > 40000, add: [["core-memory", 17, 11]] },
  { name: "silicon", when: () => g.isModuleUnlocked("silicon-processor"), add: [["silicon-processor", 18, 8]], drop: ["germanium-board"] }, // ten digits are no longer enough
  { name: "second silicon", when: () => g.isModuleUnlocked("silicon-processor") && s.economy.cash > 60000, add: [["silicon-processor", 18, 6]] },
];
const order = ["sol-point-contact", "sol-tape", "sol-assembler", "sol-junction", "sol-core", "sol-cold-air", "sol-silicon", "sol-fortran", "sol-printed", "sol-all-solid"];
let plan = 0, dead = 0, maxDead = 0, deadAt = "", learned: Record<string, number> = {}, busyUntil = 0;

const build = () => {
  const p = plans[plan];
  if (!p || !p.when()) return;
  g.enterDesign();
  for (const [d, x, y, r] of p.add) { const q = g.placeModule(d, x, y, r ?? 0); if (!q.ok) console.log("  cannot place", d, x, y, q.reason); }
  for (const m of Object.values(s.design!.draft.modules)) if (p.drop?.includes(m.defId)) g.removeModule(m.id);
  g.autoRoute(); g.autoRoute(); g.autoRoute();
  const v = g.previewApply()!;
  if (v.canAfford && s.economy.cash - v.total > 800) { g.applyDesign(); say("build " + p.name + " $" + Math.round(v.total)); plan++; } else g.cancelDesign();
};
const programs = () => {
  if (s.tick < busyUntil) return;
  // somebody patient writes the programs of the next contracts before accepting them
  if (player === "patient") install(g, s.tasks.offers.filter((id) => !g.taskLockReason(id)).flatMap((id) => TASK_MAP[id].phases.flatMap((p) => p.routines)));
  for (const r of ROUTINES) {
    const own = s.library.cards[r.id];
    if (!own || turnsFor(r.id, own) === bestTurns(r.id)) continue;
    if (g.hasFeature("assembler")) { if (assemble(g, r.id).ok) { say("assembler " + r.id + " " + turnsFor(r.id, s.library.cards[r.id]!)); busyUntil = s.tick + 50; return; } continue; }
    if (player === "lazy" || learned[r.id]) continue;
    const next = arrangement(s.library, r.id, rings(g)); // a player's hand, one program every 40 seconds
    if (turnsFor(r.id, next) < turnsFor(r.id, own)) s.library.cards[r.id] = next;
    learned[r.id] = 1; busyUntil = s.tick + 400; say("by hand " + r.id + " " + turnsFor(r.id, own) + " -> " + turnsFor(r.id, s.library.cards[r.id]!));
    return;
  }
  const slow = ROUTINES.map((r) => r.id).filter((id) => s.library.cards[id] && programSpeed(g, id) < 1).sort((a, b) => programSpeed(g, a) - programSpeed(g, b))[0] as RoutineId | undefined;
  if (slow && s.library.core.length < coreRoom(g) && setCore(g, slow, true).ok) say("into core: " + slow);
};
const work = () => {
  const open = s.tasks.offers.filter((id) => !g.taskLockReason(id)).map((id) => ({ id, d: TASK_MAP[id], p: g.predictTask(id) })).filter((x) => x.p.useful > 0 && (x.p.margin === null || x.p.margin > 20) && !(x.d.category === "service" && x.p.useful < x.d.slaFlops) && x.id !== "job-radar");
  const value = (x: (typeof open)[number]) => (x.d.category === "service" ? 1e4 : ((g.taskReward(x.id).payout + g.taskReward(x.id).rd * 60) / Math.max(20, x.p.etaSec ?? 1e9)) * 60 * (s.tasks.completedDefs.includes(x.id) ? 0.3 : 1));
  open.sort((a, b) => value(b) - value(a));
  for (const x of open) if (g.activeTasks().length < s.tasks.slots) { if (g.acceptTask(x.id, x.p.cluster?.id).ok) { say("accept " + x.id + " on " + x.p.cluster?.label + " " + Math.round(x.p.useful) + " FLOPS " + Math.round(x.p.etaSec ?? 0) + "s"); break; } }
};
const seen = () => { for (const e of g.drainEvents()) if (["TASK_COMPLETED", "TASK_FAILED", "RESEARCH_COMPLETED", "BENCHMARK_COMPLETED", "BENCHMARK_FAILED", "MODULE_SHUTDOWN", "YEAR_CHANGED", "RECOVERY_LOAN", "ERA_ENDED"].includes(e.kind)) { say(e.kind + " " + Object.values(e.params ?? {}).join(",")); dead = s.tick; } };

dead = s.tick;
const end = t0 + 66 * 600;
while (s.tick < end && !s.campaign.revealed) {
  if (s.tick % 10 === 0) {
    const before = JSON.stringify([plan, s.research.active?.id, g.activeTasks().length, s.library.cards]);
    if (s.incidents.telegram) answerTelegram(g, false);
    if (s.incidents.moth) catchMoth(g);
    build(); programs(); work();
    if (!s.research.active) for (const id of order) if (s.research.status[id] !== "completed" && g.startResearch(id, 0.35).ok) { say("research " + id); break; }
    if (!s.benchmarks.active) { const c = s.facility.clusters.filter((x) => x.valid && x.solid && x.store).sort((a, b) => b.available - a.available)[0]; for (const b of ["bench-solid", "bench-suite"]) if (c && !s.benchmarks.best[b]?.passed && c.available > 12500 && s.tick % 600 === 0 && g.startBenchmark(b, c.id).ok) break; }
    if (JSON.stringify([plan, s.research.active?.id, g.activeTasks().length, s.library.cards]) !== before) dead = s.tick;
    if (s.tick - dead > maxDead) { maxDead = s.tick - dead; deadAt = at(); }
  }
  g.step(1); seen();
}
const f = s.facility;
console.log(`player=${player} end=${at()} ${gameDate(s).label} finished=${s.campaign.revealed} cash=${Math.round(s.economy.cash)} rd=${Math.round(s.research.rd)} rep=${s.campaign.reputation.toFixed(0)} longest wait=${Math.round(maxDead / 10)}s at ${deadAt}`);
console.log("clusters", f.clusters.filter((c) => c.valid).map((c) => `${c.label} ${Math.round(c.available)} ${c.maxTempC.toFixed(0)}°C${c.solid ? " solid" : ""}`).join(", "), "| programs", ROUTINES.map((r) => (s.library.cards[r.id] ? `${r.id} ${turnsFor(r.id, s.library.cards[r.id]!)}/${bestTurns(r.id)}` : r.id + " -")).join(", "), "| core", s.library.core.join(","));
console.log("done", Object.entries(s.tasks.completions).map(([k, n]) => k.replace("job-", "") + "×" + n).join(" "), "| research", order.filter((r) => s.research.status[r] === "completed").length + "/" + order.length, "| tests", Object.values(s.benchmarks.best).map((b) => b.benchmarkId + " " + Math.round(b.avgFlops) + (b.passed ? " ok" : " " + b.failures)).join(", "));
