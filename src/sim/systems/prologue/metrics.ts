import { CHECKED, DONE, WORKING, getCell, isChained, status } from './cells';
import { machineSeconds, workSeconds } from './rates';
import { getOperatorCard, PROLOGUE_TUNING } from './tuning';
import type { OperatorState, PrologueMetrics, PrologueState, StageId, StageMetrics } from './types';

const T = PROLOGUE_TUNING;
const round2 = (n: number): number => Math.round(n * 100) / 100;

interface Capacity {
  sum: number;
  max: number;
}

function addCapacity(cap: Capacity, rate: number): void {
  cap.sum += rate;
  cap.max = Math.max(cap.max, rate);
}

const effective = (cap: Capacity, stage: StageId): number => (isChained(stage) ? cap.max : cap.sum);

/**
 * Derived numbers the UI shows. Pure: reads the prologue state only (hidden error bits are never read).
 * Floaters are allocated greedily to the stage that would otherwise take longest.
 */
export function computeMetrics(p: PrologueState): PrologueMetrics {
  const span = Math.max(10, Math.min(T.windowSeconds, p.elapsed));
  const checks = p.windows.checks.length;
  const base = {
    validRowsPerMinute: round2((p.windows.rows.length / span) * 60),
    errorRate: checks > 0 ? round2(p.windows.caught.length / checks) : 0,
    errorRateSample: checks,
    errorRateReliable: checks >= T.errorRateMinSample,
    unpaid: p.unpaid,
  };
  const c = p.contract;
  if (!c) return { ...base, stages: [], bottleneck: null, projectedFinishAt: null, deadlineAt: null, slackSeconds: null };

  const stages = p.stages;
  const last = stages.length - 1;
  const machineStage = p.tabulator.owned ? T.tabulator.automatedStage : null;

  const remaining: number[] = [];
  const queue: number[] = [];
  const working: number[] = [];
  for (let k = 0; k < stages.length; k++) {
    let rem = 0;
    let q = 0;
    let w = 0;
    for (let row = 0; row < c.rows; row++) {
      const s = status(getCell(c, row, k));
      if (s === DONE) continue;
      rem += 1;
      if (s === WORKING) w += 1;
      if (k === 0 || status(getCell(c, row, k - 1)) === DONE) q += 1;
    }
    remaining.push(rem);
    queue.push(q);
    working.push(w);
  }

  // Capacity per stage from specialists and the machine.
  const caps: Capacity[] = stages.map(() => ({ sum: 0, max: 0 }));
  const floaters: OperatorState[] = [];
  for (const op of p.roster) {
    if (!op.post || op.post.kind !== 'work') continue;
    if (op.post.stage === 'any') {
      floaters.push(op);
      continue;
    }
    const k = stages.indexOf(op.post.stage);
    const cap = caps[k];
    if (cap && k >= 0 && op.post.stage !== machineStage) addCapacity(cap, 60 / workSeconds(p, op, op.post.stage, c.id));
  }
  if (machineStage) {
    const cap = caps[stages.indexOf(machineStage)];
    if (cap) addCapacity(cap, 60 / machineSeconds(c.id));
  }
  // Floaters go where the work is: their rate is shared evenly among the stages that have something to do.
  const withFloaters = (active: (k: number) => boolean): Capacity[] => {
    const out = caps.map((cap) => ({ ...cap }));
    const open = stages.map((stage, k) => k).filter((k) => active(k) && stages[k] !== machineStage);
    for (const op of floaters) {
      for (const k of open) {
        addCapacity(out[k] as Capacity, 60 / workSeconds(p, op, stages[k] as StageId, c.id) / open.length);
      }
    }
    return out;
  };
  const queueCaps = withFloaters((k) => (queue[k] as number) > 0);
  const projectCaps = withFloaters((k) => (remaining[k] as number) > 0);

  // Verification: checkers on the last stage, rows per minute.
  const lastStage = stages[last] as StageId;
  let verifyRate = 0;
  let verifyBest = 0;
  let verifyWorking = 0;
  for (const op of p.roster) {
    if (op.post?.kind !== 'check' || op.post.stage !== lastStage) continue;
    const card = getOperatorCard(op.id);
    if (!card) continue;
    verifyRate += card.checkSpeed;
    verifyBest = Math.max(verifyBest, card.checkSpeed);
    if (op.target) verifyWorking += 1;
  }
  let verifyRemaining = 0;
  let verifyQueue = 0;
  for (let row = 0; row < c.rows; row++) {
    const v = getCell(c, row, last);
    if ((v & CHECKED) !== 0 && status(v) === DONE) continue;
    verifyRemaining += 1;
    if (status(v) === DONE) verifyQueue += 1;
  }

  const metrics: StageMetrics[] = stages.map((stage, k) => {
    const cap = effective(queueCaps[k] as Capacity, stage);
    const q = queue[k] as number;
    return {
      stage,
      queue: q,
      working: working[k] as number,
      remaining: remaining[k] as number,
      capacity: round2(cap),
      drainSeconds: cap > 0 ? round2((q / cap) * 60) : q > 0 ? null : 0,
    };
  });
  metrics.push({
    stage: 'verify',
    queue: verifyQueue,
    working: verifyWorking,
    remaining: verifyRemaining,
    capacity: round2(verifyRate),
    drainSeconds: verifyRate > 0 ? round2((verifyQueue / verifyRate) * 60) : verifyQueue > 0 ? null : 0,
  });

  return {
    ...base,
    stages: metrics,
    bottleneck: detectBottleneck(metrics),
    ...project(p, metrics, projectCaps, verifyBest),
  };
}

function detectBottleneck(metrics: StageMetrics[]): PrologueMetrics['bottleneck'] {
  const B = T.bottleneck;
  const drain = (m: StageMetrics): number => (m.drainSeconds === null ? Infinity : m.drainSeconds);
  let best: StageMetrics | null = null;
  metrics.forEach((m, k) => {
    // The first stage's queue is just the table that has not been started yet; handled separately below.
    if (k === 0 || m.queue < B.minQueue || drain(m) < B.minDrainSeconds) return;
    if (!best || drain(m) >= drain(best)) best = m;
  });
  if (best) return (best as StageMetrics).stage;

  // First stage as a bottleneck only when everything behind it is starving.
  const first = metrics[0];
  if (!first || first.queue < B.minQueue || drain(first) < B.minDrainSeconds) return null;
  const downstream = metrics.slice(1, -1);
  const starving = downstream.length > 0 && downstream.every((m) => m.queue === 0);
  return starving ? first.stage : null;
}

function project(
  p: PrologueState,
  metrics: StageMetrics[],
  caps: Capacity[],
  verifyBest: number,
): Pick<PrologueMetrics, 'projectedFinishAt' | 'deadlineAt' | 'slackSeconds'> {
  const c = p.contract;
  if (!c) return { projectedFinishAt: null, deadlineAt: null, slackSeconds: null };
  let critical = -1;
  let worst = 0;
  let stalled = false;
  const capacityOf = (k: number): number => {
    const stage = p.stages[k];
    const cap = caps[k];
    return stage && cap ? effective(cap, stage) : (metrics[k]?.capacity ?? 0); // the last entry is the verification pseudo-stage
  };
  metrics.forEach((m, k) => {
    if (m.remaining === 0) return;
    const capacity = capacityOf(k);
    if (capacity <= 0) {
      stalled = true;
      return;
    }
    const t = (m.remaining / capacity) * 60;
    if (t >= worst) {
      worst = t;
      critical = k;
    }
  });
  if (stalled) return { projectedFinishAt: null, deadlineAt: c.deadlineAt, slackSeconds: null };

  // Latency: stages after the critical one add one cell's time for the last row; stages before it only count while it starves.
  const oneCell = (k: number): number => {
    if (k === metrics.length - 1) return verifyBest > 0 ? 60 / verifyBest : 0;
    const cap = caps[k];
    return cap && cap.max > 0 ? 60 / cap.max : 0;
  };
  let latency = 0;
  const starved = critical >= 0 && (metrics[critical]?.queue ?? 0) === 0;
  for (let k = 0; k < metrics.length; k++) {
    if ((metrics[k]?.remaining ?? 0) === 0 || k === critical) continue;
    if (k > critical || starved) latency += oneCell(k);
  }
  const finish = p.elapsed + worst + latency;
  return { projectedFinishAt: round2(finish), deadlineAt: c.deadlineAt, slackSeconds: round2(c.deadlineAt - finish) };
}
