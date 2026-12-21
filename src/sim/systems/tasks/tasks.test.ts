import { describe, expect, it, vi } from 'vitest';
import { ERAS } from '../../../content/campaign';
import { CH0_MODULES } from '../../../content/ch0/modules';
import { CH0_TASKS } from '../../../content/ch0/tasks';
import type { ModuleDef, TaskDef } from '../../../content/schema';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { pushEvent } from '../../state';
import { createHardwareSystem, ensureHardwareState } from '../hardware';
import { createTaskSystem, estimateFinish, readTaskState, TASK_TUNING, taskProgress } from './index';
import type { TaskSystemOptions, TasksState } from './index';

const content = { eras: [...ERAS] };
const G1 = { from: 'ch0-g1', to: 'ch0-g1' } as const;

// Keep the hardware inputs for the synthetic workloads fixed as campaign content changes.
const hardwareFixtures: Partial<Record<string, Partial<ModuleDef>>> = {
  'ch0-generator': { stats: { powerSupply: 4, heat: 0.15 } },
  'ch0-tube-bank': { size: { w: 1, h: 1 }, stats: { compute: 1, powerDraw: 2.5, heat: 2.2, reliability: 0.95 } },
  'ch0-drum': { stats: { memory: 4, powerDraw: 0.8, heat: 0.5 } },
};
const testModules: readonly ModuleDef[] = CH0_MODULES.map((def) => ({ ...def, ...hardwareFixtures[def.id] }));
const starterLayout = [
  ['ch0-generator', 0, 0],
  ['ch0-tube-bank', 1, 0],
  ['ch0-tube-bank', 2, 0],
  ['ch0-drum', 1, 1],
] as const;

function def(over: Partial<TaskDef> & Pick<TaskDef, 'id'>): TaskDef {
  return {
    kind: 'project',
    nameKey: `task.${over.id}`,
    eraRange: G1,
    tags: [],
    work: 100,
    minCompute: 0,
    memory: 0,
    deadlineSec: 100,
    pay: 1000,
    researchData: 5,
    reputation: 2,
    military: false,
    ...over,
  };
}

function game(defs: readonly TaskDef[], opts: {
  seed?: number; starter?: boolean; tasks?: TaskSystemOptions;
  modules?: readonly ModuleDef[]; layout?: readonly (readonly [string, number, number])[];
} = {}): Engine {
  const e = createGame(opts.seed ?? 1, content, [
    createTaskSystem(defs, opts.tasks),
    createHardwareSystem(opts.modules ?? testModules),
  ]);
  e.dispatch({ type: 'dev/enable' });
  e.dispatch({ type: 'dev/addResources', cash: 100_000 });
  if (opts.starter !== false) {
    // generator + 2 tube banks + 1 drum
    for (const [defId, x, y] of opts.layout ?? starterLayout) {
      const r = e.dispatch({ type: 'hw/place', defId, x, y });
      if (!r.ok) throw new Error(r.error);
    }
  }
  e.advance(100); // first tick: initial offers
  return e;
}

const ts = (e: Engine): TasksState => readTaskState(e.getState()) as TasksState;
const board = (e: Engine): string[] => ts(e).offers.map((o) => o.taskId);
const run = (e: Engine, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 10); i++) e.advance(100);
};
const units = (e: Engine): number => ensureHardwareState(e.getState()).metrics.usefulFlops / TASK_TUNING.flopsPerUnit;
const events = (e: Engine, kind: string) => e.getState().eventLog.filter((ev) => ev.kind === kind);
const accept = (e: Engine, taskId: string) => e.dispatch({ type: 'task/accept', taskId });
const activeOf = (e: Engine, taskId: string) => ts(e).active.find((a) => a.taskId === taskId)!;

const many: TaskDef[] = Array.from({ length: 12 }, (_, i) => def({ id: `t${i}` }));

describe('offer board', () => {
  it('builds the era index once for initial draws, later refills and acceptance', () => {
    const eras = [...ERAS];
    const indexBuild = vi.spyOn(eras, 'map');
    const e = createGame(1, { eras }, [createTaskSystem(many)]);
    e.advance(100);
    e.advance(27_000);
    expect(board(e)).toHaveLength(TASK_TUNING.maxOffers);
    expect(accept(e, board(e)[0]!).ok).toBe(true);
    expect(indexBuild).toHaveBeenCalledTimes(1);
  });
  it('is deterministic for a seed, differs between seeds, and respects the maximum', () => {
    const a = board(game(many, { seed: 7 }));
    const b = board(game(many, { seed: 7 }));
    const c = board(game(many, { seed: 8 }));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(TASK_TUNING.initialOffers);
    expect(new Set(a).size).toBe(a.length);
  });

  it('refills over time up to the maximum and never duplicates', () => {
    const e = game(many);
    const first = board(e).length;
    run(e, TASK_TUNING.offerIntervalSec + 1);
    expect(board(e).length).toBe(first + 1);
    run(e, TASK_TUNING.offerIntervalSec * 10);
    expect(board(e)).toHaveLength(TASK_TUNING.maxOffers);
    expect(new Set(board(e)).size).toBe(TASK_TUNING.maxOffers);
    expect(events(e, 'task/offered').length).toBe(TASK_TUNING.maxOffers);
  });

  it('only offers tasks valid for the current era and drops them when the era moves on', () => {
    const later = def({ id: 'later', eraRange: { from: 'ch0-g2', to: 'ch0-g3' } });
    const e = game([def({ id: 'now' }), later]);
    expect(board(e)).toEqual(['now']);
    e.dispatch({ type: 'dev/jumpToYear', year: 1949 });
    e.advance(100);
    expect(board(e)).toEqual([]);
    run(e, TASK_TUNING.offerIntervalSec + 1);
    expect(board(e)).toEqual(['later']);
  });

  it('does not re-offer a completed project but offers a completed service again', () => {
    const e = game([def({ id: 'p', work: 1 }), def({ id: 's', kind: 'service', work: 1, pay: 10, deadlineSec: null })]);
    expect(accept(e, 'p').ok).toBe(true);
    expect(accept(e, 's').ok).toBe(true);
    run(e, 5);
    expect(ts(e).active).toHaveLength(0);
    expect(ts(e).completed).toEqual(['p']);
    run(e, TASK_TUNING.offerIntervalSec * 3);
    expect(board(e)).toEqual(['s']);
  });

  it('uses the definitions for ordinary offers at full pay', () => {
    const regular: readonly TaskDef[] = CH0_TASKS;
    const g1 = regular.filter((t) => t.eraRange.from === G1.from && !t.tags.includes('recovery'));
    const e = game(g1);
    expect(board(e).sort()).toEqual(g1.map((t) => t.id).sort());
    expect(Object.keys(ts(e).offers[0]!).sort()).toEqual(['offeredAt', 'taskId']);
  });
});

describe('accept / hold / resume / abandon / decline', () => {
  it('accepts only offered tasks and respects the slot count', () => {
    const e = game(many);
    const [a, b, c] = board(e) as [string, string, string];
    expect(accept(e, 'nope')).toEqual({ ok: false, error: 'unknown task: nope' });
    expect(accept(e, a).ok).toBe(true);
    expect(accept(e, a).ok).toBe(false); // no longer on the board
    expect(accept(e, b).ok).toBe(true);
    expect(accept(e, c)).toEqual({ ok: false, error: 'no free slot' });
    expect(board(e)).not.toContain(a);
    expect(events(e, 'task/accepted')).toHaveLength(2);
    ts(e).slots = 3; // research raises the slots
    expect(accept(e, c).ok).toBe(true);
  });

  it('sets the deadline at accept time', () => {
    const e = game([def({ id: 'p', deadlineSec: 80 })]);
    run(e, 3);
    accept(e, 'p');
    expect(activeOf(e, 'p').deadlineAt).toBeCloseTo(e.getState().simSeconds + 80, 6);
  });

  it('hold frees the slot and compute; the deadline keeps running for projects', () => {
    const e = game(many);
    const [a, b, c] = board(e) as [string, string, string];
    accept(e, a);
    accept(e, b);
    expect(e.dispatch({ type: 'task/hold', taskId: a }).ok).toBe(true);
    expect(e.dispatch({ type: 'task/hold', taskId: a }).ok).toBe(false);
    expect(accept(e, c).ok).toBe(true); // slot is free again
    expect(e.dispatch({ type: 'task/resume', taskId: a })).toEqual({ ok: false, error: 'no free slot' });
    const deadline = activeOf(e, a).deadlineAt;
    const before = activeOf(e, a).stageProgress;
    run(e, 5);
    expect(activeOf(e, a).deadlineAt).toBe(deadline);
    expect(activeOf(e, a).stageProgress).toBe(before);
    e.dispatch({ type: 'task/hold', taskId: b });
    expect(e.dispatch({ type: 'task/resume', taskId: a }).ok).toBe(true);
    expect(activeOf(e, a).held).toBe(false);
    expect(e.dispatch({ type: 'task/resume', taskId: a }).ok).toBe(false);
  });

  it('pauses the deadline without penalty for services and volunteer tasks', () => {
    const defs = [
      def({ id: 'svc', kind: 'service', deadlineSec: 100, work: 1e6 }),
      def({ id: 'vol', tags: ['volunteer'], deadlineSec: 100, work: 1e6 }),
      def({ id: 'prj', deadlineSec: 100, work: 1e6 }),
    ];
    const e = game(defs);
    ts(e).slots = 3;
    for (const id of ['svc', 'vol', 'prj']) accept(e, id);
    const d0 = Object.fromEntries(ts(e).active.map((a) => [a.taskId, a.deadlineAt]));
    for (const id of ['svc', 'vol', 'prj']) e.dispatch({ type: 'task/hold', taskId: id });
    run(e, 10);
    expect(activeOf(e, 'svc').deadlineAt).toBeCloseTo(d0.svc! + 10, 6);
    expect(activeOf(e, 'vol').deadlineAt).toBeCloseTo(d0.vol! + 10, 6);
    expect(activeOf(e, 'prj').deadlineAt).toBe(d0.prj);
  });

  it('abandon costs reputation and, for projects, a cash fee; volunteer and service tasks are free to leave', () => {
    const defs = [
      def({ id: 'prj', pay: 2000, reputation: 4, work: 1e6 }),
      def({ id: 'exp', kind: 'experiment', pay: 2000, reputation: 4, work: 1e6 }),
      def({ id: 'vol', tags: ['volunteer'], reputation: 4, work: 1e6 }),
      def({ id: 'svc', kind: 'service', work: 1e6, deadlineSec: null }),
    ];
    const e = game(defs);
    ts(e).slots = 4;
    for (const id of ['prj', 'exp', 'vol', 'svc']) accept(e, id);
    e.dispatch({ type: 'dev/addResources', reputation: 10 });
    const s = e.getState().resources;
    const cash0 = s.cash;
    expect(e.dispatch({ type: 'task/abandon', taskId: 'prj' }).ok).toBe(true);
    expect(s.reputation).toBe(10 - 2);
    expect(s.cash).toBeCloseTo(cash0 - 200, 6);
    e.dispatch({ type: 'task/abandon', taskId: 'exp' });
    expect(s.reputation).toBe(10 - 4);
    e.dispatch({ type: 'task/abandon', taskId: 'vol' });
    e.dispatch({ type: 'task/abandon', taskId: 'svc' });
    expect(s.reputation).toBe(10 - 4);
    expect(events(e, 'task/abandoned')).toHaveLength(4);
    expect(ts(e).active).toHaveLength(0);
    expect(e.dispatch({ type: 'task/abandon', taskId: 'prj' }).ok).toBe(false);
    // an abandoned task stays off the board for a while, then may come back
    expect(board(e)).not.toContain('prj');
  });

  it('decline removes an offer; military ones never reappear, civil ones return after the cooldown', () => {
    const defs = [def({ id: 'mil', military: true }), def({ id: 'civ' })];
    const e = game(defs);
    expect(e.dispatch({ type: 'task/decline', taskId: 'mil' }).ok).toBe(true);
    expect(e.dispatch({ type: 'task/decline', taskId: 'civ' }).ok).toBe(true);
    expect(e.dispatch({ type: 'task/decline', taskId: 'civ' }).ok).toBe(false);
    expect(board(e)).toEqual([]);
    run(e, TASK_TUNING.cooldownSec + TASK_TUNING.offerIntervalSec + 1);
    expect(board(e)).toEqual(['civ']);
    run(e, TASK_TUNING.offerIntervalSec * 5);
    expect(board(e)).toEqual(['civ']);
    expect(ts(e).refused).toEqual(['mil']);
  });

  it('validates setWeight', () => {
    const e = game([def({ id: 'p', work: 1e6 })]);
    accept(e, 'p');
    expect(e.dispatch({ type: 'task/setWeight', taskId: 'p', weight: 3 }).ok).toBe(true);
    expect(activeOf(e, 'p').weight).toBe(3);
    expect(e.dispatch({ type: 'task/setWeight', taskId: 'p', weight: -1 }).ok).toBe(false);
    expect(e.dispatch({ type: 'task/setWeight', taskId: 'p', weight: Number.NaN }).ok).toBe(false);
    expect(e.dispatch({ type: 'task/setWeight', taskId: 'zz', weight: 1 }).ok).toBe(false);
  });
});

describe('compute allocation', () => {
  it('splits the useful compute equally by default and by weight on request', () => {
    const e = game([def({ id: 'a', work: 1e6 }), def({ id: 'b', work: 1e6 })]);
    accept(e, 'a');
    accept(e, 'b');
    run(e, 10);
    const u = units(e);
    expect(u).toBeGreaterThan(0);
    const pa = activeOf(e, 'a').stageProgress;
    const pb = activeOf(e, 'b').stageProgress;
    expect(pa).toBeCloseTo(pb, 6);
    // roughly: half the compute each, for ~10 s
    expect(pa).toBeCloseTo((u / 2) * 10 * TASK_TUNING.workPerUnitSec, -1);

    e.dispatch({ type: 'task/setWeight', taskId: 'a', weight: 3 });
    const a0 = pa;
    const b0 = pb;
    run(e, 10);
    const da = activeOf(e, 'a').stageProgress - a0;
    const db = activeOf(e, 'b').stageProgress - b0;
    expect(da / db).toBeCloseTo(3, 2);
  });

  it('runs at 40% below minCompute', () => {
    const slow = def({ id: 'slow', work: 1e6, minCompute: 100 });
    const fast = def({ id: 'fast', work: 1e6, minCompute: 0 });
    const e = game([slow, fast]);
    accept(e, 'slow');
    accept(e, 'fast');
    run(e, 10);
    const ratio = activeOf(e, 'slow').stageProgress / activeOf(e, 'fast').stageProgress;
    expect(ratio).toBeCloseTo(TASK_TUNING.belowMinFactor, 5);
  });

  it('gives nothing when the hardware is offline or missing', () => {
    const e = game([def({ id: 'p', work: 1e6 })], { starter: false });
    accept(e, 'p');
    run(e, 5);
    expect(activeOf(e, 'p').stageProgress).toBe(0);
  });
});

describe('multi-stage tasks', () => {
  const staged = def({
    id: 'staged',
    work: 0,
    stages: [
      { id: 's1', nameKey: 'k1', work: 40, minCompute: 0, memory: 2 },
      { id: 's2', nameKey: 'k2', work: 60, minCompute: 100, memory: 4 },
    ],
  });

  it('advances stage by stage with each stage own minCompute and memory', () => {
    const e = game([staged]);
    accept(e, 'staged');
    const hw = ensureHardwareState(e.getState());
    run(e, 0.2);
    expect(hw.inputs.memoryDemand).toBe(2);
    run(e, 40 / (units(e) * TASK_TUNING.workPerUnitSec) + 1);
    expect(events(e, 'task/stage-completed')).toHaveLength(1);
    expect(activeOf(e, 'staged').stageIndex).toBe(1);
    expect(hw.inputs.memoryDemand).toBe(4);
    const p0 = activeOf(e, 'staged').stageProgress;
    run(e, 5);
    // stage 2 needs 100 units: runs at 40%
    expect(activeOf(e, 'staged').stageProgress - p0).toBeCloseTo(units(e) * TASK_TUNING.belowMinFactor * TASK_TUNING.workPerUnitSec * 5, 0);
    expect(taskProgress(e.getState(), 'staged')).toBeGreaterThan(0.4);
    // finish it
    run(e, 600);
    expect(events(e, 'task/completed')).toHaveLength(1);
    expect(ts(e).active).toHaveLength(0);
  });
});

describe('pay', () => {
  function finish(deadlineSec: number, delayBeforeAccept = 0, run0 = 0): { pay: number; late: boolean; payFactor: number; cash: number } {
    const p = def({ id: 'p', work: 100, deadlineSec, pay: 1000 });
    const e = game([p]);
    run(e, delayBeforeAccept);
    accept(e, 'p');
    const cash0 = e.getState().resources.cash;
    run(e, run0 || 200);
    const ev = events(e, 'task/completed')[0]!.data as { pay: number; late: boolean; payFactor: number };
    return { ...ev, cash: e.getState().resources.cash - cash0 };
  }

  it('pays in full on time', () => {
    const r = finish(100);
    expect(r.late).toBe(false);
    expect(r.payFactor).toBe(1);
    expect(r.pay).toBe(1000);
    expect(r.cash).toBeCloseTo(1000, 6);
  });

  it('reduces the pay proportionally to lateness, down to the floor', () => {
    // 100 work at ~7.5/s is ~13 s. Deadline 10 s -> ~3 s late over a 5 s window.
    const slightly = finish(12);
    expect(slightly.late).toBe(true);
    expect(slightly.payFactor).toBeLessThan(1);
    expect(slightly.payFactor).toBeGreaterThan(TASK_TUNING.lateFloor);
    expect(slightly.pay).toBeCloseTo(1000 * slightly.payFactor, 6);
    const very = finish(1);
    expect(very.payFactor).toBe(TASK_TUNING.lateFloor);
    expect(very.cash).toBeCloseTo(1000 * TASK_TUNING.lateFloor, 6);
    const mid = finish(9);
    expect(mid.payFactor).toBeLessThan(slightly.payFactor);
    expect(mid.payFactor).toBeGreaterThan(very.payFactor);
  });

  it('grants research data, reputation and a completion event', () => {
    const e = game([def({ id: 'p', work: 10, researchData: 12, reputation: 3 })]);
    accept(e, 'p');
    run(e, 5);
    expect(e.getState().resources.researchData).toBe(12);
    expect(e.getState().resources.reputation).toBe(3);
    expect(events(e, 'task/completed')).toHaveLength(1);
  });

  it('pays services continuously per operation done', () => {
    const e = game([def({ id: 's', kind: 'service', work: 1e6, pay: 1000, deadlineSec: null })]);
    accept(e, 's');
    const cash0 = e.getState().resources.cash;
    const samples: number[] = [];
    for (let i = 0; i < 4; i++) {
      run(e, 1);
      samples.push(e.getState().resources.cash - cash0);
    }
    expect(samples[0]).toBeGreaterThan(0);
    for (let i = 1; i < 4; i++) expect(samples[i]! - samples[i - 1]!).toBeCloseTo(samples[0]!, 3);
    const done = activeOf(e, 's').stageProgress;
    expect(e.getState().resources.cash - cash0).toBeCloseTo((1000 * done) / 1e6, 6);
    // holding stops the income
    e.dispatch({ type: 'task/hold', taskId: 's' });
    const c1 = e.getState().resources.cash;
    run(e, 3);
    expect(e.getState().resources.cash).toBe(c1);
  });

  it('a service that runs out of work completes, pays exactly its price and leaves no bonus', () => {
    const e = game([def({ id: 's', kind: 'service', work: 20, pay: 100, deadlineSec: null, researchData: 0, reputation: 0 })]);
    accept(e, 's');
    const cash0 = e.getState().resources.cash;
    run(e, 20);
    expect(e.getState().resources.cash - cash0).toBeCloseTo(100, 6);
    const ev = events(e, 'task/completed')[0]!.data as { pay: number };
    expect(ev.pay).toBeCloseTo(100, 6);
  });
});

describe('evidence', () => {
  it('creates and appends to state.systems.evidence.owned without duplicates', () => {
    const e = game([
      def({ id: 'a', work: 5, grantsEvidence: ['ev-1'] }),
      def({ id: 'b', work: 5, grantsEvidence: ['ev-1', 'ev-2'] }),
    ]);
    expect(e.getState().systems.evidence).toBeUndefined();
    accept(e, 'a');
    run(e, 3);
    expect((e.getState().systems.evidence as { owned: string[] }).owned).toEqual(['ev-1']);
    accept(e, 'b');
    run(e, 3);
    expect((e.getState().systems.evidence as { owned: string[] }).owned).toEqual(['ev-1', 'ev-2']);
    const evs = events(e, 'task/completed').map((x) => (x.data as { evidence: string[] }).evidence);
    expect(evs).toEqual([['ev-1'], ['ev-2']]);
  });

  it('keeps evidence another system already stored', () => {
    const e = game([def({ id: 'a', work: 5, grantsEvidence: ['ev-9'] })]);
    e.getState().systems.evidence = { owned: ['ev-0'] };
    accept(e, 'a');
    run(e, 3);
    expect((e.getState().systems.evidence as { owned: string[] }).owned).toEqual(['ev-0', 'ev-9']);
  });
});

describe('hardware inputs', () => {
  it('writes load and the summed memory demand of the running tasks; hold releases them', () => {
    const e = game([def({ id: 'a', work: 1e6, memory: 3 }), def({ id: 'b', work: 1e6, memory: 5 })]);
    const hw = ensureHardwareState(e.getState());
    run(e, 0.5);
    expect(hw.inputs.load).toBe(0);
    expect(hw.inputs.memoryDemand).toBe(0);
    accept(e, 'a');
    accept(e, 'b');
    run(e, 0.5);
    expect(hw.inputs.load).toBe(1);
    expect(hw.inputs.memoryDemand).toBe(8);
    e.dispatch({ type: 'task/hold', taskId: 'b' });
    run(e, 0.5);
    expect(hw.inputs.memoryDemand).toBe(3);
    e.dispatch({ type: 'task/hold', taskId: 'a' });
    run(e, 0.5);
    expect(hw.inputs.load).toBe(0);
    expect(hw.inputs.memoryDemand).toBe(0);
  });

  it('memory pressure slows the tasks (hardware memory factor reaches the progress)', () => {
    const enough = game([def({ id: 'a', work: 1e6, memory: 2 })]);
    const starved = game([def({ id: 'a', work: 1e6, memory: 40 })]);
    accept(enough, 'a');
    accept(starved, 'a');
    run(enough, 10);
    run(starved, 10);
    expect(activeOf(starved, 'a').stageProgress).toBeLessThan(activeOf(enough, 'a').stageProgress * 0.6);
  });
});

describe('thermal shutdown', () => {
  it('costs running projects 5% progress and a fixed intervention fee, once per shutdown', () => {
    const defs = [
      def({ id: 'prj', work: 1e6 }),
      def({ id: 'svc', kind: 'service', work: 1e6, deadlineSec: null }),
      def({ id: 'held', work: 1e6 }),
    ];
    const e = game(defs);
    ts(e).slots = 3;
    for (const id of ['prj', 'svc', 'held']) accept(e, id);
    e.dispatch({ type: 'task/hold', taskId: 'held' });
    activeOf(e, 'prj').stageProgress = 1000;
    activeOf(e, 'held').stageProgress = 1000;
    const cash0 = e.getState().resources.cash;
    pushEvent(e.getState(), 'hw/shutdown', { maxTempC: 118 });
    e.advance(100);
    expect(e.getState().resources.cash).toBeCloseTo(cash0 - TASK_TUNING.shutdownCost, 1);
    expect(activeOf(e, 'prj').stageProgress).toBeLessThan(1000 * 0.96);
    expect(activeOf(e, 'prj').stageProgress).toBeGreaterThan(1000 * 0.94);
    expect(activeOf(e, 'held').stageProgress).toBe(1000);
    // the same event is not charged again
    const p = activeOf(e, 'prj').stageProgress;
    run(e, 1);
    expect(e.getState().resources.cash).toBeCloseTo(cash0 - TASK_TUNING.shutdownCost, 1);
    expect(activeOf(e, 'prj').stageProgress).toBeGreaterThanOrEqual(p);
    expect(events(e, 'task/shutdown-penalty')).toHaveLength(1);
  });

  it('does not charge when only services are running', () => {
    const e = game([def({ id: 'svc', kind: 'service', work: 1e6, deadlineSec: null })]);
    accept(e, 'svc');
    const cash0 = e.getState().resources.cash;
    pushEvent(e.getState(), 'hw/shutdown', {});
    e.advance(100);
    expect(e.getState().resources.cash).toBeGreaterThanOrEqual(cash0);
  });

  it('reacts to a real thermal shutdown of the hardware', () => {
    const e = game([def({ id: 'prj', work: 1e9, deadlineSec: 1e6 })], { starter: false });
    // Same overheating layout as the hardware tests: 6 tubes, 7 generators, 2 drums, hot room, boost.
    const place = (defId: string, x: number, y: number): void => {
      expect(e.dispatch({ type: 'hw/place', defId, x, y }).ok).toBe(true);
    };
    for (let i = 0; i < 7; i++) place('ch0-generator', 0, i);
    for (let i = 0; i < 6; i++) place('ch0-tube-bank', 1 + (i % 3), 1 + Math.floor(i / 3));
    place('ch0-drum', 5, 1);
    place('ch0-drum', 5, 3);
    ensureHardwareState(e.getState()).ambientC = 36;
    e.dispatch({ type: 'hw/setProfile', profile: 'boost' });
    accept(e, 'prj');
    run(e, 600);
    expect(events(e, 'hw/shutdown').length).toBeGreaterThan(0);
    expect(events(e, 'task/shutdown-penalty').length).toBe(events(e, 'hw/shutdown').length);
  });
});

describe('estimateFinish', () => {
  it('predicts the completion time at the current allocation', () => {
    const p = def({ id: 'p', work: 300, deadlineSec: 1000 });
    const e = game([p]);
    accept(e, 'p');
    run(e, 1);
    const est = estimateFinish(e.getState(), 'p');
    const t0 = e.getState().simSeconds;
    while (events(e, 'task/completed').length === 0) run(e, 0.5);
    const actual = events(e, 'task/completed')[0]!.tick / 10 - t0;
    expect(est).toBeGreaterThan(5);
    expect(Math.abs(est - actual)).toBeLessThan(1);
  });

  it('accounts for the other running tasks, stages, offers and held tasks', () => {
    const a = def({ id: 'a', work: 600 });
    const b = def({ id: 'b', work: 600 });
    const e = game([a, b]);
    accept(e, 'a');
    run(e, 0.5);
    const alone = estimateFinish(e.getState(), 'a');
    expect(estimateFinish(e.getState(), 'b', b)).toBeGreaterThan(alone * 1.8); // as an offer, sharing with a
    accept(e, 'b');
    run(e, 0.5);
    expect(estimateFinish(e.getState(), 'a')).toBeGreaterThan(alone * 1.8);
    e.dispatch({ type: 'task/hold', taskId: 'b' });
    expect(estimateFinish(e.getState(), 'b')).toBeGreaterThan(alone * 1.8);
    expect(estimateFinish(e.getState(), 'unknown')).toBe(Infinity);
  });

  it('is Infinity with no compute', () => {
    const e = game([def({ id: 'p', work: 100 })], { starter: false });
    accept(e, 'p');
    run(e, 0.5);
    expect(estimateFinish(e.getState(), 'p')).toBe(Infinity);
  });
});

describe('save and load', () => {
  it('state survives a JSON round trip and continues identically', () => {
    const defs = [def({ id: 'a', work: 800 }), def({ id: 'b', work: 800 })];
    const e = game(defs, { seed: 3 });
    accept(e, 'a');
    run(e, 3);
    const json = e.snapshot();
    const e2 = loadGame(json, content, [createTaskSystem(defs), createHardwareSystem(testModules)]);
    run(e, 40);
    run(e2, 40);
    expect(e2.snapshot()).toEqual(e.snapshot());
  });
});

describe('Ch0 sample content with a starter layout', () => {
  it('the first project finishes in 30-60 s of game time at 1x', () => {
    const e = game(CH0_TASKS, {
      modules: CH0_MODULES,
      layout: [
        ['ch0-generator', 0, 1],
        ['ch0-tube-bank', 0, 0],
        ['ch0-tube-bank', 2, 0],
        ['ch0-drum', 6, 1],
      ],
    });
    expect(board(e)).toContain('ch0-ballistic-tables');
    const start = e.getState().simSeconds;
    expect(accept(e, 'ch0-ballistic-tables').ok).toBe(true);
    for (let i = 0; i < 100 * 10 && events(e, 'task/completed').length === 0; i++) e.advance(100);
    const done = events(e, 'task/completed')[0]!;
    const seconds = e.getState().simSeconds - start;
    expect(seconds).toBeGreaterThanOrEqual(30);
    expect(seconds).toBeLessThanOrEqual(60);
    const data = done.data as { late: boolean; pay: number };
    expect(data.late).toBe(false);
    expect(data.pay).toBe(1800);
    expect(e.getState().resources.researchData).toBe(14);
    expect((e.getState().systems.evidence as { owned: string[] }).owned).toContain('evidence-tube-failure-log');
  });
});
