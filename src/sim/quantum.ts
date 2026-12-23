import { BENCHMARK_MAP, MODULE_MAP, TASK_MAP } from "./content";
import { dynPower, ocRatios, type Game, type Result } from "./sim";
import type { ClusterInfo, QuantumSetting } from "./types";

// A quantum chip forgets. The longer a circuit runs, the fewer of its results are still right, and the loss follows
// one curve. Three ways out: cut the circuit into pieces and let classical processors stitch the results together,
// correct errors while it runs, which keeps a decoder busy, or make the chip forget more slowly: cold, still, shielded.

const TPS = 10;
export const QUANTUM = {
  pieces: [1, 2, 3, 4, 6, 8, 12],
  shake: 0.62, // what is left of a chip's memory for every compressor that reaches it
  unread: 0.85, // right answers that survive being read without an amplifier
  stitch: 0.16, // classical effort for every cut, as a share of the chip's output
  decode: 0.9, // the same for correcting errors
  correct: 8, // how much longer a corrected circuit may run
  spare: 0.6, // output that is left when the other qubits only watch for errors
  drift: 0.16, // how far a chip strays from its best setting
  loop: 1.5, // helium from the same compressor once it runs in a loop
  gates: 0.8, // length of a circuit with fast gates
  typical: 60, // circuit shown while a cluster has nothing to do
};
export const FRESH: QuantumSetting = { pieces: 1, correct: false };

export interface Coherence {
  qpus: number;
  cold: number; // chips that hang in a cryostat
  memory: number; // microseconds until two thirds of the results are wrong, errors corrected if that is on
  length: number; // the whole circuit
  piece: number; // one piece of it
  valid: number; // share of results that are right
  stitching: number; decoding: number; // classical work asked for
  classic: number; decodes: number; // what processors can do, and what decoders can; decoders do nothing else
  spare: number; // share of the output left after setting qubits aside for correction
  keeps: number; // share of the results the classical side keeps up with
  chill: number; // helium delivered over helium needed
  shaken: number; // chips within reach of a compressor, with nothing in between
  read: boolean;
}
export const settingOf = (g: Game, id: string): QuantumSetting => g.state.quantum[id] ?? FRESH;

/** Every chip strays from its best setting and back again, each at its own time. */
const stray = (g: Game, id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 1 - QUANTUM.drift * (g.hasFeature("drift-watch") ? 0.4 : 1) * (0.5 + 0.5 * Math.sin(g.state.tick / (TPS * 23) + h)); };

/** Helium in the whole laboratory: chips that can be kept cold against chips that ask for it. */
export function helium(g: Game): { have: number; need: number } {
  const f = g.state.facility, loop = g.hasFeature("helium-loop") ? QUANTUM.loop : 1;
  let have = 0, need = 0;
  for (const m of Object.values(f.live.modules)) {
    const d = MODULE_MAP[m.defId], r = f.runtime[m.id];
    if (!r || m.status !== "online") continue;
    have += d.helium * r.powerFactor * loop;
    if (d.coherence) need += dynPower(m.oc);
  }
  return { have, need };
}

interface Survey { chips: { flops: number; keep: number }[]; q: number; clock: number; cold: number; shaken: number; classic: number; decodes: number; drives: number; chill: number; read: boolean; fix: boolean; gates: number }
/** Everything about a cluster that does not depend on how its circuit is cut. */
function survey(g: Game, c: ClusterInfo): Survey {
  const f = g.state.facility, topo = g.topology(), He = helium(g), chill = He.need > 0 ? Math.min(1, He.have / He.need) : 1;
  const v: Survey = { chips: [], q: 0, clock: 0, cold: 0, shaken: 0, classic: 0, decodes: 0, drives: 0, chill, read: c.parts.includes("readout-amplifier"), fix: canCorrect(g, c), gates: g.hasFeature("fast-gates") ? QUANTUM.gates : 1 };
  for (const id of c.moduleIds) {
    const m = f.live.modules[id], r = f.runtime[id];
    if (!m || !r || m.status !== "online") continue;
    const d = MODULE_MAP[m.defId];
    v.classic += d.classic * r.powerFactor * r.thermalFactor; v.decodes += d.decodes * r.powerFactor * r.thermalFactor;
    v.drives += d.drives;
    if (!d.coherence) continue;
    const reach = topo.shaken[id]?.filter((x) => !x.shielded).length ?? 0, hangs = !!topo.cryo[id];
    if (hangs) v.cold++;
    if (reach) v.shaken++;
    v.chips.push({ flops: r.theoreticalFlops, keep: hangs ? d.coherence * Math.pow(QUANTUM.shake, reach) * chill * chill * stray(g, id) : 0 });
    v.q += r.theoreticalFlops; v.clock += ocRatios(m.oc).freq;
  }
  return v;
}

/** The same cluster with one way of running the circuit. */
function judge(v: Survey, micros: number, set: QuantumSetting): Coherence {
  const qpus = v.chips.length, corrects = set.correct && v.fix, longer = corrects ? QUANTUM.correct : 1;
  // too few generators, and the chips take turns
  const length = qpus ? ((micros * v.gates) / (v.clock / qpus)) * Math.max(1, v.drives > 0 ? qpus / v.drives : 1) : micros, piece = length / set.pieces;
  let right = 0, memory = 0;
  for (const k of v.chips) { memory += k.keep * longer; if (k.keep > 0) right += k.flops * Math.exp(-piece / (k.keep * longer)); }
  const spare = corrects ? QUANTUM.spare : 1, stitching = v.q * spare * QUANTUM.stitch * (set.pieces - 1), decoding = corrects ? v.q * QUANTUM.decode : 0;
  // processors help out with whatever the decoders leave
  const need = stitching + Math.max(0, decoding - v.decodes);
  return { qpus, cold: v.cold, memory: qpus ? memory / qpus : 0, length, piece, valid: v.q > 0 ? (right / v.q) * (v.read ? 1 : QUANTUM.unread) : 0, stitching, decoding, classic: v.classic, decodes: v.decodes, spare, keeps: need > 0 ? Math.min(1, v.classic / need) : 1, chill: v.chill, shaken: v.shaken, read: v.read };
}

/** What becomes of a circuit of `micros` on this cluster. */
export const coherenceOf = (g: Game, c: ClusterInfo, micros: number, set: QuantumSetting = settingOf(g, c.id)): Coherence => judge(survey(g, c), micros, set);
export const canCorrect = (g: Game, c: ClusterInfo) => g.hasFeature("error-correction") && c.parts.includes("syndrome-memory");

/** The setting that gets the most out of a cluster for this circuit. */
export function bestSetting(g: Game, c: ClusterInfo, micros: number): QuantumSetting {
  const v = survey(g, c);
  let best = FRESH, top = -1;
  for (const correct of v.fix ? [false, true] : [false]) for (const pieces of QUANTUM.pieces) { const y = judge(v, micros, { pieces, correct }), out = y.valid * y.keeps * y.spare; if (out > top * 1.0001) { top = out; best = { pieces, correct }; } }
  return best;
}

/** The losses of quantum work, as factors; all 1 in every other era. */
export function quantumPace(g: Game, c: ClusterInfo | undefined, micros: number, best = g.hasFeature("compiler")): { valid: number; keeps: number; spare: number } {
  if (!micros || !c) return { valid: 1, keeps: 1, spare: 1 };
  const y = coherenceOf(g, c, micros, best ? bestSetting(g, c, micros) : undefined);
  return { valid: y.valid, keeps: y.keeps, spare: y.spare };
}

/** The longest circuit this cluster is running; 0 while it is idle. */
export function circuitOn(g: Game, c: ClusterInfo): number {
  const b = g.state.benchmarks.active;
  if (b?.clusterId === c.id) return BENCHMARK_MAP[b.benchmarkId].circuit; // contracts wait outside meanwhile
  let v = 0;
  for (const t of g.activeTasks()) if (t.status === "active" && t.clusterId === c.id) v = Math.max(v, TASK_MAP[t.defId].phases[t.phase].circuit);
  return c.valid ? v : 0;
}

/** Share of right results over everything that runs, weighted by output: what a client asks to see. */
export function validNow(g: Game): number {
  let q = 0, v = 0;
  for (const c of g.state.facility.clusters) { const m = circuitOn(g, c); if (!m) continue; q += c.available; v += c.available * quantumPace(g, c, m).valid; }
  return q > 0 ? v / q : 0;
}

export function setPieces(g: Game, clusterId: string, pieces: number): Result {
  if (!g.clusterById(clusterId)) return { ok: false, reason: "unknown-cluster" };
  if (!QUANTUM.pieces.includes(pieces)) return { ok: false, reason: "invalid" };
  g.state.quantum[clusterId] = { ...settingOf(g, clusterId), pieces };
  return { ok: true };
}
export function setCorrection(g: Game, clusterId: string, correct: boolean): Result {
  const c = g.clusterById(clusterId);
  if (!c) return { ok: false, reason: "unknown-cluster" };
  if (correct && !canCorrect(g, c)) return { ok: false, reason: g.hasFeature("error-correction") ? "needs-syndrome-memory" : "feature" };
  g.state.quantum[clusterId] = { ...settingOf(g, clusterId), correct };
  return { ok: true };
}

/** Once a second: settings of clusters that no longer exist go, the compiler sets the rest, and one award. */
export function bookQuantum(g: Game) {
  const s = g.state;
  if (s.tick % TPS) return;
  for (const id of Object.keys(s.quantum)) if (!g.clusterById(id)) delete s.quantum[id];
  for (const c of s.facility.clusters) {
    const m = circuitOn(g, c);
    if (!m) continue;
    if (g.hasFeature("compiler")) s.quantum[c.id] = bestSetting(g, c, m);
    if (m >= 200 && coherenceOf(g, c, m).valid >= 0.9) g.unlock("still-right");
  }
}
