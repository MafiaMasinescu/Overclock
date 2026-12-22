import { expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { HardwareState } from '../hardware';
import { doneWork, readTaskState } from '../tasks';
import { readChapter } from './state';

const TRAIN = 'gpu-training-civ';
const STRICT = 'data-pipeline-civ';
const LATENCY = 'inference-serving-civ';
const FABRIC = 'fabric-topology-civ';
const INFER = 'kv-cache-civ';
const PEER = 'kv-cache-mil';
const CHIP = 'chiplet-package-mil';

function send(game: Engine, cmd: Command) {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

function setup(generation: number, ...tasks: string[]) {
  const content = { ...CONTENT, tasks: CONTENT.tasks.filter(({ id }) => tasks.some((task) => id === `ch5-${task}`)) };
  const game = createFullGame(7, content);
  send(game, { type: 'dev/enable' });
  send(game, { type: 'dev/jumpToEra', eraId: `ch5-g${generation}` });
  send(game, { type: 'dev/unlockAll' });
  send(game, { type: 'dev/freezeHeat', enabled: true });
  return { game, content };
}

const hw = (game: Engine) => game.getState().systems.hardware as HardwareState;
const stats = (game: Engine) => hw(game).metrics;
const config = (game: Engine) => readChapter(game.getState())!;
const research = (game: Engine, name: string) => send(game, { type: 'dev/completeResearch', id: `ch5-${name}` });
const policy = (name: string) => ({ type: 'ch5/setPolicy', feature: `ch5-${name}`, enabled: true });
const pdu = (game: Engine, x = 0, y = 2) => place(game, 'campus-pdu', x, y, 4);
const gpu = (game: Engine, x = 0) => place(game, 'ai-gpu-node', x, 0);

function place(game: Engine, name: string, x: number, y: number, chapter = 5, rot = 0) {
  send(game, { type: 'hw/place', defId: `ch${chapter}-${name}`, x, y, rot });
  return hw(game).modules.at(-1)!.uid;
}

function accept(game: Engine, ...tasks: string[]) {
  game.advance(100);
  for (const task of tasks) send(game, { type: 'task/accept', taskId: `ch5-${task}` });
  game.advance(100);
}

const active = (game: Engine, name: string) => readTaskState(game.getState())!.active.find((task) => task.taskId === `ch5-${name}`)!;
function work(game: Engine, task: string, ms = 100) {
  const before = doneWork(active(game, task));
  game.advance(ms);
  return doneWork(active(game, task)) - before;
}

it('HBM bandwidth feeds a connected accelerator only after research', () => {
  const { game } = setup(1, TRAIN);
  pdu(game); pdu(game, 2);
  gpu(game); place(game, 'hbm-stack', 2, 0);
  accept(game, TRAIN);
  const locked = work(game, TRAIN);
  research(game, 'hbm-basics');
  expect(work(game, TRAIN)).toBeGreaterThan(locked);
});

it('data pipeline uses a powered host to reduce training feed overhead', () => {
  const { game } = setup(1, TRAIN);
  pdu(game); pdu(game, 2);
  gpu(game); place(game, 'host-cpu', 2, 0);
  accept(game, TRAIN);
  const locked = work(game, TRAIN);
  research(game, 'data-pipeline');
  expect(work(game, TRAIN)).toBeGreaterThan(locked);
});

it('small lots unlock p95 telemetry and exchange inference throughput for shorter tail latency', () => {
  const { game } = setup(1, LATENCY);
  pdu(game); place(game, 'inference-edge', 0, 0); place(game, 'inference-edge', 1, 0);
  accept(game, LATENCY);
  const locked = work(game, LATENCY);
  expect(config(game).p95Sec).toBeNull();
  expect(game.dispatch(policy('inference-p95')).ok).toBe(false);
  research(game, 'inference-serving');
  expect(work(game, LATENCY)).toBeCloseTo(locked, 5);
  const baseline = config(game).p95Sec!;
  send(game, policy('inference-p95'));
  expect(work(game, LATENCY)).toBeLessThan(locked);
  expect(config(game).p95Sec).toBeLessThan(baseline);
});

it('mixed precision accelerates training and penalizes strict numerical work', () => {
  const { game } = setup(1, TRAIN, STRICT);
  pdu(game); gpu(game);
  accept(game, TRAIN, STRICT);
  expect(game.dispatch(policy('mixed-precision')).ok).toBe(false);
  const training = work(game, TRAIN);
  const strict = work(game, STRICT);
  research(game, 'precision-mix');
  send(game, policy('mixed-precision'));
  expect(work(game, TRAIN)).toBeGreaterThan(training);
  expect(work(game, STRICT)).toBeLessThan(strict);
});

it('HBM sourcing discounts purchases during the shortage and leaves general hardware prices alone', () => {
  const { game } = setup(2);
  const buy = (name: string, x: number) => {
    const before = game.getState().resources.cash;
    place(game, name, x, 0);
    return before - game.getState().resources.cash;
  };
  const normal = buy('hbm-stack', 0);
  send(game, { type: 'dev/triggerEvent', id: 'ch5-hbm-shortage' });
  const locked = buy('hbm-stack', 1);
  const cpu = buy('host-cpu', 4);
  research(game, 'hbm-supply');
  const discounted = buy('hbm-stack', 2);
  expect(locked).toBeGreaterThan(normal);
  expect(discounted).toBeLessThan(locked);
  expect(discounted).toBeGreaterThan(normal);
  expect(buy('host-cpu', 6)).toBe(cpu);
});

it('fabric topology uses a powered switch to relieve two training workers', () => {
  const { game } = setup(2, FABRIC);
  for (const x of [0, 2, 4]) pdu(game, x);
  gpu(game); gpu(game, 2); place(game, 'fabric-switch', 4, 0);
  accept(game, FABRIC);
  const locked = work(game, FABRIC);
  research(game, 'fabric-topology');
  const uncongested = work(game, FABRIC);
  expect(uncongested).toBeGreaterThan(locked);
  send(game, { type: 'dev/triggerEvent', id: 'ch5-interconnect-congestion' });
  expect(work(game, FABRIC)).toBeLessThan(uncongested);
});

it('network offload speeds inference with a connected DPU', () => {
  const { game } = setup(2, INFER);
  pdu(game);
  place(game, 'inference-edge', 0, 0); place(game, 'dpu', 1, 0);
  accept(game, INFER);
  const locked = work(game, INFER);
  research(game, 'network-offload');
  expect(work(game, INFER)).toBeGreaterThan(locked);
});

it('air optimization cools the same rack more and excludes both liquid branches', () => {
  const { game } = setup(2);
  send(game, { type: 'dev/freezeHeat', enabled: false });
  pdu(game); gpu(game); place(game, 'free-cooling', 2, 2, 4);
  const measure = () => {
    hw(game).temps.fill(60);
    game.advance(100);
    return hw(game).temps[0]!;
  };
  const locked = measure();
  research(game, 'air-optimization');
  expect(measure()).toBeLessThan(locked);
  for (const id of ['ch5-direct-liquid', 'ch5-immersion-cooling']) {
    expect(game.dispatch({ type: 'dev/completeResearch', id }).ok).toBe(false);
  }
});

it('KV cache reuses a powered linked cache for inference contexts', () => {
  const { game } = setup(2, INFER);
  pdu(game); pdu(game, 2);
  place(game, 'inference-edge', 1, 0); place(game, 'inference-cache', 2, 1);
  accept(game, INFER);
  const locked = work(game, INFER);
  research(game, 'kv-cache');
  expect(work(game, INFER)).toBeGreaterThan(locked);
});

it('batch scheduling raises concurrent throughput, increases p95 and replaces small lots', () => {
  const { game } = setup(2, INFER, PEER);
  pdu(game); place(game, 'inference-edge', 0, 0); place(game, 'inference-edge', 1, 0);
  accept(game, INFER, PEER);
  send(game, policy('inference-p95'));
  expect(game.dispatch(policy('inference-concurrency')).ok).toBe(false);
  const small = work(game, INFER);
  const p95 = config(game).p95Sec!;
  research(game, 'batch-scheduling');
  send(game, policy('inference-concurrency'));
  expect(work(game, INFER)).toBeGreaterThan(small);
  expect(config(game).p95Sec).toBeGreaterThan(p95);
  expect(config(game).policies['ch5-inference-p95']).toBeUndefined();
});

it('grid reserve sets aside normal capacity and releases it into a grid shortfall', () => {
  const { game } = setup(3);
  // The substation serves six GPUs without auxiliary supplies.
  place(game, 'campus-substation', 2, 2);
  for (const [x, y, rot] of [[0, 2, 3], [5, 2, 1], [1, 0, 0], [3, 0, 0], [1, 4, 2], [3, 4, 2]] as const) {
    place(game, 'ai-gpu-node', x, y, 5, rot);
  }
  send(game, { type: 'hw/setProfile', profile: 'boost' });
  game.advance(100);
  const normal = stats(game).powerSupplyW;
  expect(game.dispatch(policy('grid-reserve')).ok).toBe(false);
  research(game, 'grid-capacity');
  send(game, policy('grid-reserve'));
  game.advance(100);
  expect(stats(game).powerSupplyW).toBeLessThan(normal);
  send(game, { type: 'dev/triggerEvent', id: 'ch5-grid-queue' });
  game.advance(100);
  const reserved = stats(game).factors.power;
  send(game, { ...policy('grid-reserve'), enabled: false });
  game.advance(100);
  expect(stats(game).factors.power).toBeLessThan(reserved);
});

it('on-site storage bills charging from spare capacity and discharges into a peak', () => {
  const { game } = setup(3);
  const battery = place(game, 'onsite-generation', 2, 2);
  place(game, 'ai-gpu-node', 0, 2, 5, 3);
  place(game, 'ai-gpu-node', 4, 2, 5, 1);
  gpu(game, 2);
  game.advance(100);
  const idleDemand = stats(game).powerDemandW;
  expect(readChapter(game.getState())?.chargeWs[battery]).toBeUndefined();
  research(game, 'onsite-power');
  game.advance(2_000);
  expect(stats(game).powerDemandW).toBeGreaterThan(idleDemand);
  const charge = config(game).chargeWs[battery]!;
  expect(charge).toBeGreaterThan(0);
  send(game, { type: 'hw/setProfile', profile: 'boost' });
  game.advance(100);
  expect(config(game).chargeWs[battery]).toBeLessThan(charge);
  expect(stats(game).factors.power).toBeCloseTo(1);
});

function waterRack(game: Engine) {
  pdu(game);
  gpu(game);
  place(game, 'direct-liquid-cooling', 2, 2);
  place(game, 'water-reclaim', 4, 2);
}

it('water accounting meters gross withdrawal and reduces net use with reclamation', () => {
  const { game } = setup(3);
  waterRack(game);
  game.advance(100);
  expect(readChapter(game.getState())?.water.drawnL ?? 0).toBe(0);
  research(game, 'water-reuse');
  game.advance(100);
  const water = config(game).water;
  expect(water.consumedL).toBeGreaterThan(0);
  expect(water.drawnL).toBeGreaterThan(water.consumedL);
});

it('die-to-die bandwidth uses a nearby interposer to feed a chiplet', () => {
  const { game } = setup(3, CHIP);
  pdu(game); pdu(game, 2);
  place(game, 'chiplet-accelerator', 0, 0); place(game, 'advanced-package', 2, 0);
  accept(game, CHIP);
  const locked = work(game, CHIP);
  research(game, 'chiplet-package');
  expect(work(game, CHIP)).toBeGreaterThan(locked);
});

it('all-reduce exchanges coordination cost for useful bandwidth under contention', () => {
  const { game } = setup(3, CHIP);
  pdu(game); pdu(game, 2);
  gpu(game); gpu(game, 2);
  accept(game, CHIP);
  expect(game.dispatch(policy('all-reduce')).ok).toBe(false);
  const locked = work(game, CHIP);
  research(game, 'fabric-collectives');
  send(game, policy('all-reduce'));
  expect(work(game, CHIP)).toBeGreaterThan(locked);
});

it('charges to activate export compliance, so only a large contract recovers the fee on its own', () => {
  const recover = (name: string) => {
    const { game, content } = setup(3, name);
    send(game, { type: 'dev/triggerEvent', id: 'ch5-export-controls' });
    const toggle = policy('export-compliance');
    expect(game.dispatch(toggle).ok).toBe(false);
    research(game, 'export-compliance');
    const before = game.getState().resources.cash;
    send(game, toggle);
    send(game, toggle);
    accept(game, name);
    const fee = before - game.getState().resources.cash;
    const def = content.tasks[0]!;
    expect(fee).toBe(25_000);
    return def.pay * (active(game, name).marketFactor! - 0.7) - fee;
  };
  expect(recover(CHIP)).toBeGreaterThan(0);
  expect(recover(INFER)).toBeLessThan(0);
});

it('energy dispatch transfers spare watts to a linked, overloaded power pool', () => {
  const { game } = setup(4);
  const receiver = pdu(game, 1);
  const donor = place(game, 'grid-dispatch', 5, 2);
  gpu(game); gpu(game, 2);
  send(game, { type: 'net/autoRoute', net: 'data', from: { uid: receiver, side: 'e' }, to: { uid: donor, side: 'w' } });
  send(game, { type: 'hw/setProfile', profile: 'boost' });
  game.advance(100);
  const locked = stats(game).factors.power;
  research(game, 'grid-orchestration');
  game.advance(100);
  expect(locked).toBeLessThan(1);
  expect(stats(game).factors.power).toBeGreaterThan(locked);
  expect(stats(game).factors.power).toBeLessThan(1);
});

it('multi-cluster fabric raises collective bandwidth across distinct power pools', () => {
  const { game } = setup(4, CHIP);
  pdu(game); pdu(game, 2); pdu(game, 5);
  place(game, 'chiplet-accelerator', 0, 0);
  place(game, 'cluster-fabric', 2, 0);
  // The bridge spans the gap between the separately fed accelerators.
  place(game, 'chiplet-accelerator', 5, 0);
  accept(game, CHIP);
  const locked = work(game, CHIP);
  research(game, 'multicluster-fabric');
  expect(work(game, CHIP)).toBeGreaterThan(locked);
});

it('water audit pays reputation once for measured, efficient operation', () => {
  const { game } = setup(4, CHIP);
  waterRack(game);
  accept(game, CHIP);
  game.advance(31_000);
  const audit = { type: 'ch5/auditWater' };
  expect(game.dispatch(audit).ok).toBe(false);
  research(game, 'water-reporting');
  const { cash, reputation } = game.getState().resources;
  send(game, audit);
  expect(game.getState().resources.reputation).toBeGreaterThan(reputation);
  expect(game.getState().resources.cash).toBeLessThan(cash);
  expect(game.dispatch(audit).ok).toBe(false);
});

it('model ops reduces actual downtime on a switch to inference', () => {
  const switched = (unlocked: boolean) => {
    const { game } = setup(4, CHIP, INFER);
    pdu(game);
    place(game, 'chiplet-accelerator', 0, 0); place(game, 'inference-edge', 1, 3, 5, 2);
    if (unlocked) research(game, 'model-ops');
    accept(game, CHIP);
    game.advance(100);
    send(game, { type: 'task/hold', taskId: `ch5-${CHIP}` });
    accept(game, INFER);
    return work(game, INFER, 2_000);
  };
  expect(switched(false)).toBe(0);
  expect(switched(true)).toBeGreaterThan(0);
});

it('scripted G1 jump favors HBM for training and the edge node for inference', () => {
  function run(strategy: 'hbm-stack' | 'inference-edge') {
    const { game, content } = setup(1, TRAIN, LATENCY);
    pdu(game); pdu(game, 2);
    gpu(game); place(game, strategy, 2, 0);
    research(game, 'hbm-basics');
    research(game, 'inference-serving');
    accept(game, TRAIN);
    const training = work(game, TRAIN, 3_000);
    send(game, { type: 'task/hold', taskId: `ch5-${TRAIN}` });
    accept(game, LATENCY);
    const saved = loadGame(game.snapshot(), content, createFullGameSystems(content));
    const inference = work(game, LATENCY, 8_000);
    expect(work(saved, LATENCY, 8_000)).toBe(inference);
    return { training, inference };
  }
  const hbm = run('hbm-stack');
  const edge = run('inference-edge');
  expect(hbm.training).toBeGreaterThan(edge.training * 1.2);
  expect(edge.inference).toBeGreaterThan(hbm.inference * 1.2);
});

it('allows the G2 immersion route to install its cooler after researching it', () => {
  const game = createFullGame(7, CONTENT);
  send(game, { type: 'dev/enable' });
  send(game, { type: 'dev/jumpToEra', eraId: 'ch5-g2' });
  send(game, { type: 'dev/grantEvidence', id: 'evidence:thermal-stability' });
  send(game, { type: 'dev/addResources', researchData: 38 });
  const cooler = { type: 'hw/place', defId: 'ch5-immersion-tank', x: 0, y: 0 };
  expect(game.dispatch(cooler).ok).toBe(false);
  send(game, { type: 'research/start', id: 'ch5-immersion-cooling' });
  game.advance(30_000);
  game.advance(1_000);
  send(game, cooler);
});

it('refuses a water audit after AI work cooled by air alone', () => {
  const { game } = setup(4, CHIP);
  pdu(game);
  gpu(game);
  place(game, 'raised-floor-cooling', 2, 0, 3);
  const modules = hw(game).modules;
  send(game, { type: 'net/autoRoute', net: 'power',
    from: { uid: modules[0]!.uid, side: 'e' }, to: { uid: modules.at(-1)!.uid, side: 's' } });
  research(game, 'water-reporting');
  accept(game, CHIP);
  game.advance(30_000);
  game.advance(1_500);
  expect(config(game).water.sampledSec).toBeGreaterThan(30);
  expect(game.dispatch({ type: 'ch5/auditWater' })).toEqual({ ok: false, error: 'ch5.error.water' });
});
