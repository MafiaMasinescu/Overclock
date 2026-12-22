import { expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { BenchmarkState } from '../benchmark';
import type { HardwareState } from '../hardware';
import { doneWork, readTaskState } from '../tasks';

const CLIMATE = 'civ-climate-forecast';
const DRUG = 'drug-screen';
const FUSION = 'civ-fusion-stability';
const TRIAGE = 'neuro-triage';
const ORBIT = 'civ-orbit-sim';
const COLD = 'cold-start-trial';
const CALIBRATION = 'fusion-calibration';
const SERVICE = 'sovereign-service';
const CERTIFICATION = 'ch6-post-silicon-certification';

function send(game: Engine, cmd: Command) {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

/** A G1 game whose tasks stay valid without jumping past the research under test. */
function setup(...tasks: string[]) {
  const content = {
    ...CONTENT,
    tasks: CONTENT.tasks.filter(({ id }) => tasks.some((task) => id === `ch6-${task}`))
      .map((task) => ({ ...task, eraRange: { from: 'ch6-g1' as const, to: 'ch6-g5' as const } })),
  };
  const game = createFullGame(7, content);
  send(game, { type: 'dev/enable' });
  send(game, { type: 'dev/jumpToEra', eraId: 'ch6-g1' });
  send(game, { type: 'dev/unlockAll' });
  send(game, { type: 'dev/freezeHeat', enabled: true });
  return { game, content };
}

const hw = (game: Engine) => game.getState().systems.hardware as HardwareState;
const research = (game: Engine, name: string) => send(game, { type: 'dev/completeResearch', id: `ch6-${name}` });
const policy = (feature: string, enabled = true) => ({ type: 'ch6/setPolicy', feature, enabled });
const primary = (architecture: string) => ({ type: 'ch6/choosePrimary', architecture });
const support = (architecture: string) => ({ type: 'ch6/addSupport', architecture });

function place(game: Engine, name: string, x: number, y = 2, chapter = 6) {
  send(game, { type: 'hw/place', defId: `ch${chapter}-${name}`, x, y, rot: 0 });
  return hw(game).modules.at(-1)!.uid;
}

/** Substations along the top rows power every module placed under them. */
function rail(game: Engine, count = 2) {
  for (let i = 0; i < count; i++) place(game, 'fusion-substation', i * 3, 0);
}

function accept(game: Engine, ...tasks: string[]) {
  game.advance(100);
  for (const task of tasks) send(game, { type: 'task/accept', taskId: `ch6-${task}` });
  game.advance(100);
}

const active = (game: Engine, name: string) => readTaskState(game.getState())!.active.find((task) => task.taskId === `ch6-${name}`)!;
function work(game: Engine, task: string, ms = 100) {
  const before = doneWork(active(game, task));
  game.advance(ms);
  return doneWork(active(game, task)) - before;
}

it('an irreversible primary architecture slows the unchosen hardware', () => {
  const { game } = setup(CLIMATE);
  rail(game); place(game, 'foton-gpu', 0);
  accept(game, CLIMATE);
  const locked = work(game, CLIMATE);
  expect(game.dispatch(primary('neuromorphic')).ok).toBe(false);
  research(game, 'architecture-charter');
  expect(work(game, CLIMATE)).toBeCloseTo(locked, 3);
  send(game, primary('neuromorphic'));
  expect(work(game, CLIMATE)).toBeLessThan(locked);
  expect(game.dispatch(primary('photonics')).ok).toBe(false);
});

it('two support slots restore full speed to the chosen branches only', () => {
  const { game } = setup(CLIMATE);
  rail(game); place(game, 'foton-gpu', 0);
  accept(game, CLIMATE);
  expect(game.dispatch(support('photonics')).ok).toBe(false);
  research(game, 'architecture-charter');
  expect(game.dispatch(support('photonics')).ok).toBe(false);
  send(game, primary('neuromorphic'));
  const unsupported = work(game, CLIMATE);
  expect(game.dispatch(support('neuromorphic')).ok).toBe(false);
  send(game, support('photonics'));
  expect(work(game, CLIMATE)).toBeGreaterThan(unsupported);
  send(game, support('3d-cim'));
  expect(game.dispatch(support('wafer-scale')).ok).toBe(false);
});

it('optical transport speeds photonic work through a switch and a converter', () => {
  const run = (converter: boolean) => {
    const { game } = setup(CLIMATE);
    rail(game, 3); place(game, 'foton-gpu', 0); place(game, 'optical-switch', 2);
    if (converter) place(game, 'eo-converter', 4);
    accept(game, CLIMATE);
    const locked = work(game, CLIMATE);
    research(game, 'photonic-interconnect');
    return work(game, CLIMATE) / locked;
  };
  expect(run(true)).toBeGreaterThan(1.2);
  expect(run(false)).toBeCloseTo(1, 3);
});

it('compute-in-memory trades matrix speed against verified precision', () => {
  const { game } = setup(DRUG, FUSION);
  rail(game); place(game, 'cim-tile', 0);
  accept(game, DRUG, FUSION);
  const lockedDrug = work(game, DRUG);
  const lockedFusion = work(game, FUSION);
  expect(game.dispatch(policy('ch6-cim-precision')).ok).toBe(false);
  research(game, 'cim-calibration');
  expect(work(game, DRUG)).toBeLessThan(lockedDrug);
  const fast = work(game, FUSION);
  expect(fast).toBeGreaterThan(lockedFusion);
  send(game, policy('ch6-cim-precision'));
  expect(work(game, DRUG)).toBeGreaterThan(lockedDrug);
  expect(work(game, FUSION)).toBeLessThan(fast);
});

it('neuromorphic arrays favor routed event work and lose dense work', () => {
  const { game } = setup(TRIAGE, CLIMATE);
  rail(game); place(game, 'neuro-array', 0); place(game, 'event-router', 2);
  accept(game, TRIAGE, CLIMATE);
  const triage = work(game, TRIAGE);
  const climate = work(game, CLIMATE);
  research(game, 'neuromorphic-circuits');
  expect(work(game, TRIAGE)).toBeGreaterThan(triage);
  expect(work(game, CLIMATE)).toBeLessThan(climate);
});

it('wafer defects cost output until a redundant router maps around them', () => {
  const { game } = setup(ORBIT);
  rail(game, 3); place(game, 'wafer-engine', 0);
  accept(game, ORBIT);
  const locked = work(game, ORBIT);
  research(game, 'wafer-redundancy');
  expect(work(game, ORBIT)).toBeLessThan(locked);
  place(game, 'wafer-router', 3);
  expect(work(game, ORBIT)).toBeGreaterThan(locked);
});

it('superconducting logic needs a cryogenic stage within reach', () => {
  const { game } = setup(COLD);
  rail(game, 3); place(game, 'superconducting-test', 0);
  accept(game, COLD);
  const locked = work(game, COLD);
  research(game, 'cryogenic-logic-study');
  expect(work(game, COLD)).toBeLessThan(locked);
  place(game, 'cryogenic-stage', 2);
  expect(work(game, COLD)).toBeGreaterThan(locked);
});

it('bonding yield research discounts 3D modules only', () => {
  const { game } = setup();
  const buy = (name: string, x: number) => {
    const before = game.getState().resources.cash;
    place(game, name, x);
    return before - game.getState().resources.cash;
  };
  const stack = buy('3d-stack', 0);
  const gpu = buy('foton-gpu', 2);
  research(game, 'bonding-yield');
  expect(buy('3d-stack', 4)).toBeLessThan(stack);
  expect(buy('foton-gpu', 6)).toBe(gpu);
});

it('site routing covers a starved rack and penalizes latency-bound work', () => {
  const { game } = setup(CLIMATE, CALIBRATION);
  const remote = place(game, 'global-orchestrator', 8, 0);
  place(game, 'fusion-substation', 10, 0); // the remote site's own power
  const gpu = place(game, 'foton-gpu', 0);
  place(game, 'regulated-supply', 0, 4, 0);
  send(game, { type: 'net/autoRoute', net: 'data', from: { uid: gpu, side: 'e' }, to: { uid: remote, side: 'w' } });
  accept(game, CLIMATE, CALIBRATION);
  const climate = work(game, CLIMATE);
  const calibration = work(game, CALIBRATION);
  expect(game.dispatch(policy('ch6-site-energy-routing')).ok).toBe(false);
  research(game, 'site-energy-routing');
  expect(hw(game).metrics.factors.power).toBeLessThan(1);
  send(game, policy('ch6-site-energy-routing'));
  const climateGain = work(game, CLIMATE) / climate;
  expect(hw(game).metrics.factors.power).toBeCloseTo(1);
  expect(climateGain).toBeGreaterThan(1.5);
  expect(work(game, CALIBRATION) / calibration).toBeLessThan(climateGain);
});

it('a scarcity audit buys reputation once per generation when the site keeps a power reserve', () => {
  const { game } = setup();
  const audit = { type: 'ch6/auditScarcity' };
  expect(game.dispatch(audit).ok).toBe(false);
  research(game, 'water-material-audit');
  game.advance(100);
  expect(game.dispatch(audit)).toEqual({ ok: false, error: 'ch6.error.reserve' });
  rail(game, 1); place(game, 'foton-gpu', 0);
  const isolated = place(game, 'foton-gpu', 8);
  game.advance(100);
  expect(hw(game).metrics.usefulFlops).toBeGreaterThan(0);
  expect(game.dispatch(audit)).toEqual({ ok: false, error: 'ch6.error.reserve' });
  send(game, { type: 'hw/remove', uid: isolated });
  game.advance(100);
  const { cash, reputation } = game.getState().resources;
  send(game, audit);
  expect(game.getState().resources.reputation).toBeGreaterThan(reputation);
  expect(game.getState().resources.cash).toBeLessThan(cash);
  expect(game.dispatch(audit).ok).toBe(false);
});

it('the hybrid scheduler pays off only for a mix of chosen architectures', () => {
  const { game } = setup(CLIMATE);
  rail(game, 3); place(game, 'foton-gpu', 0);
  research(game, 'architecture-charter');
  send(game, primary('photonics'));
  send(game, support('neuromorphic'));
  accept(game, CLIMATE);
  expect(game.dispatch(policy('architecture-scheduler')).ok).toBe(false);
  research(game, 'hybrid-scheduler');
  const gain = () => {
    send(game, policy('architecture-scheduler', false));
    const manual = work(game, CLIMATE);
    send(game, policy('architecture-scheduler'));
    return work(game, CLIMATE) / manual;
  };
  expect(gain()).toBeLessThan(1);
  place(game, 'neuro-array', 2);
  expect(gain()).toBeGreaterThan(1);
});

it('a grid flex contract pays more and waits out peak hours', () => {
  const { game } = setup(CLIMATE);
  rail(game); place(game, 'foton-gpu', 0);
  expect(game.dispatch(policy('grid-flex-contracts')).ok).toBe(false);
  research(game, 'grid-flex-contract');
  send(game, policy('grid-flex-contracts'));
  accept(game, CLIMATE);
  expect(active(game, CLIMATE).payFactor).toBeGreaterThan(1);
  expect(work(game, CLIMATE)).toBe(0);
  game.advance(30_000);
  expect(work(game, CLIMATE)).toBeGreaterThan(0);
});

it('post-silicon certification demands efficient hardware and raises energy-aware pay', () => {
  const { game } = setup(SERVICE);
  const start = { type: 'bench/start', id: CERTIFICATION };
  const certified = () => (game.getState().systems.benchmark as BenchmarkState).certified;
  rail(game, 4); place(game, 'foton-gpu', 0); place(game, 'memory-cube', 2); place(game, 'foton-gpu', 4);
  research(game, 'architecture-charter');
  send(game, primary('photonics'));
  expect(game.dispatch(start).ok).toBe(false);
  research(game, 'architecture-certification');
  const coolers = [place(game, 'immersion-cryo', 8), place(game, 'cryogenic-stage', 11)];
  // One engine call advances at most 30 s.
  const benchmark = () => {
    send(game, start);
    game.advance(30_000);
    game.advance(30_000);
    game.advance(1_000);
  };
  benchmark();
  expect(certified()).not.toContain(CERTIFICATION);
  for (const uid of coolers) send(game, { type: 'hw/remove', uid });
  benchmark();
  expect(certified()).toContain(CERTIFICATION);
  accept(game, SERVICE);
  expect(active(game, SERVICE).payFactor).toBeGreaterThan(1);
});

it('scripted G1 jump: the primary architecture decides which contract the same rack wins', () => {
  function run(architecture: 'photonics' | 'neuromorphic') {
    const { game, content } = setup(CLIMATE, TRIAGE);
    rail(game, 5);
    place(game, 'foton-gpu', 0); place(game, 'optical-switch', 2); place(game, 'eo-converter', 4);
    place(game, 'event-router', 5);
    for (const x of [6, 8, 10]) place(game, 'neuro-array', x);
    research(game, 'architecture-charter');
    research(game, 'photonic-interconnect');
    research(game, 'neuromorphic-circuits');
    send(game, primary(architecture));
    accept(game, CLIMATE);
    const climate = work(game, CLIMATE, 3_000);
    send(game, { type: 'task/hold', taskId: `ch6-${CLIMATE}` });
    accept(game, TRIAGE);
    const saved = loadGame(game.snapshot(), content, createFullGameSystems(content));
    const triage = work(game, TRIAGE, 3_000);
    expect(work(saved, TRIAGE, 3_000)).toBe(triage);
    return { climate, triage };
  }
  const photonic = run('photonics');
  const neuromorphic = run('neuromorphic');
  expect(photonic.climate).toBeGreaterThan(neuromorphic.climate * 1.1);
  expect(neuromorphic.triage).toBeGreaterThan(photonic.triage * 1.1);
});

it('a cooling loop fault makes a cooled processor run hotter', () => {
  const temperature = (fault: boolean) => {
    const { game } = setup();
    send(game, { type: 'dev/jumpToEra', eraId: 'ch6-g3' });
    send(game, { type: 'dev/freezeHeat', enabled: false });
    rail(game, 2);
    place(game, 'foton-gpu', 0);
    place(game, 'cryogenic-stage', 2);
    const hardware = hw(game);
    hardware.temps.fill(80);
    if (fault) send(game, { type: 'dev/triggerEvent', id: 'ch6-cold-cycle-fault' });
    game.advance(100);
    return hardware.temps[3 * hardware.w]!;
  };
  expect(temperature(true)).toBeGreaterThan(temperature(false));
});
