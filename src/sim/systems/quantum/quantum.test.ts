import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import { CH7_MODULES } from '../../../content/ch7/modules';
import { CH7_RESEARCH } from '../../../content/ch7/research';
import { CH7_TASKS } from '../../../content/ch7/tasks';
import { EPILOG_TASKS } from '../../../content/epilog/tasks';
import { createGame, loadGame } from '../../engine';
import { assertJson } from '../../json';
import type { SimContext } from '../../systems';
import { collectModifiers } from '../research';
import { ensureResearchState } from '../research/state';
import {
  createQuantumSystem, QUANTUM_TUNING as T, readCoherenceHistory, readQuantumState,
} from './index';
import type { QubitTechnology, QuantumState } from './index';

const molecule = CH7_TASKS[0];
const optimization = CH7_TASKS[3];
const distributed = CH7_TASKS.find(({ id }) => id === 'ch7-distributed-test')!;
const migration = CH7_TASKS.find(({ id }) => id === 'ch7-crypto-transition')!;
const landauer = EPILOG_TASKS[0];

function setup(seed = 7) {
  const features = new Set<string>(['quantum-canvas', 'qubit-technology-choice']);
  const unlocked = new Set<string>(CH7_MODULES.map(({ id }) => id));
  const host = { usefulFlops: 1e13, powerHeadroomW: 1e9, temperatureK: 297 };
  const system = createQuantumSystem({
    modules: CH7_MODULES,
    canPlaceModule: (_state, def) => unlocked.has(def.id),
    features: (state) => [...features, ...collectModifiers(state, CH7_RESEARCH).features],
    host: () => host,
  });
  const game = createGame(seed, CONTENT, [system]);
  const state = game.getState();
  state.resources.cash = 1e9;
  const choose = (technology: QubitTechnology) =>
    expect(game.dispatch({ type: 'quantum/chooseTechnology', technology })).toEqual({ ok: true });
  const place = (defId: string, x: number, y: number, rot = 0) =>
    expect(game.dispatch({ type: 'quantum/place', defId, x, y, rot }), defId).toEqual({ ok: true });
  const unlock = (research: string) => {
    expect(CH7_RESEARCH.some(({ id }) => id === research)).toBe(true);
    ensureResearchState(state).completed.push(research);
    game.advance(100);
  };
  const rig = (technology: QubitTechnology = 'superconducting') => {
    choose(technology);
    place(T.technologies[technology].moduleId, 0, 0);
    place('ch7-cryostat-dilution', 2, 0);
    place('ch7-classical-control-rack', 0, 2);
  };
  return { game, setupState: state, system, host, features, unlocked, choose, place, rig, unlock, q: () => readQuantumState(state)! };
}

describe('quantum research features', () => {
  it('unlocks the canvas and technology choice independently and requires the chosen research branch', () => {
    const { features, game, q, choose, place, system, setupState, unlock } = setup();
    features.clear();
    game.advance(100);
    expect(q()).toBeUndefined();
    const command = { type: 'quantum/chooseTechnology', technology: 'photonic' };
    expect(game.dispatch(command).ok).toBe(false);
    features.add('qubit-technology-choice');
    expect(game.dispatch(command).ok).toBe(false);
    features.clear();
    features.add('quantum-canvas');
    expect(game.dispatch(command).ok).toBe(false);
    place('ch7-classical-control-rack', 0, 0);
    features.clear();
    unlock('ch7-qubit-charter');
    choose('photonic');
    expect(system.isTechnologyResearchAllowed(setupState, 'ch7-photonic-circuits')).toBe(true);
    expect(system.isTechnologyResearchAllowed(setupState, 'ch7-ion-trapping')).toBe(false);
    expect(system.isTechnologyResearchAllowed(setupState, 'ch7-gate-calibration')).toBe(true);
  });

  it('unlocks host coordination and unified scheduling as separate control improvements', () => {
    const { rig, q, unlock } = setup();
    rig();
    const base = q().metrics.controlWorkPerSec;
    unlock('ch7-classical-control');
    const coordinated = q().metrics.controlWorkPerSec;
    expect(coordinated).toBeGreaterThan(base);
    unlock('ch7-unified-hybrid-scheduler');
    expect(q().metrics.controlWorkPerSec).toBeGreaterThan(coordinated);
  });

  it('unlocks coherence samples, consumes control bandwidth and wraps the history buffer', () => {
    const { rig, place, q, game, unlock } = setup();
    rig();
    place('ch7-coherence-monitor', 0, 3);
    const base = q().metrics.controlWorkPerSec;
    game.advance(1_000);
    expect(q().metrics.telemetry).toBe(false);
    expect(q().history).toHaveLength(0);
    unlock('ch7-coherence-mapping');
    expect(q().metrics.controlWorkPerSec).toBeLessThan(base);
    for (let i = 0; i < T.historySize + 5; i++) game.advance(1_000);
    const history = readCoherenceHistory(q());
    expect(history).toHaveLength(T.historySize);
    expect(q().historyCursor).toBeGreaterThan(0);
    expect(history.map(({ tick }) => tick)).toEqual(history.map(({ tick }) => tick).sort((a, b) => a - b));
    expect(history.every(({ zone }) => zone === 'green')).toBe(true);
  });

  it('unlocks error correction and trades logical qubits and control throughput for lower error rates', () => {
    const { rig, place, game, q, unlock } = setup();
    rig();
    place('ch7-error-decoder', 2, 2);
    const setDistance = (distance: number) => game.dispatch({ type: 'quantum/setCodeDistance', distance });
    expect(setDistance(3).ok).toBe(false);
    const { gateErrorRate, physicalQubits } = q().metrics;
    expect(q().metrics.logicalQubits).toBe(0);
    unlock('ch7-syndrome-decoding');
    expect(setDistance(3).ok).toBe(true);
    const d3 = q().metrics;
    expect(d3.logicalQubits).toBe(Math.floor(physicalQubits / 17));
    expect(d3.gateErrorRate).toBeLessThan(gateErrorRate);
    expect(setDistance(5).ok).toBe(true);
    expect(q().metrics.logicalQubits).toBeLessThan(d3.logicalQubits);
    expect(q().metrics.gateErrorRate).toBeLessThan(d3.gateErrorRate);
    expect(q().metrics.controlWorkPerSec).toBeLessThan(d3.controlWorkPerSec);
  });

  it('unlocks chemistry and optimization throughput only for matching workloads', () => {
    const { rig, system, setupState, unlock } = setup();
    rig('trapped-ion');
    const rate = (def: typeof molecule | typeof optimization) => system.taskThroughput(setupState, def, 1e13, 1).rate;
    const base = rate(molecule);
    expect(rate(optimization)).toBe(base);
    unlock('ch7-quantum-chemistry');
    expect(rate(molecule)).toBeGreaterThan(base);
    expect(rate(optimization)).toBe(base);
    unlock('ch7-optimization-workflows');
    expect(rate(optimization)).toBe(rate(molecule));
  });

  it('unlocks distributed throughput with two QPUs and gateways while the local test remains possible', () => {
    const { rig, place, system, setupState, q, unlock } = setup();
    rig('photonic');
    place('ch7-photonic-qpu', 4, 0);
    place('ch7-quantum-network-gateway', 0, 3);
    place('ch7-quantum-network-gateway', 2, 3);
    const rate = () => system.taskThroughput(setupState, distributed, 1e13, 1).rate;
    const base = rate();
    expect(base).toBeGreaterThan(0);
    expect(q().metrics.networkWorkPerSec).toBe(0);
    unlock('ch7-distributed-entanglement');
    expect(q().metrics.networkWorkPerSec).toBeGreaterThan(0);
    expect(rate()).toBeGreaterThan(base);
  });

  it('unlocks post-quantum migration as a classical job', () => {
    const { system, setupState, unlock } = setup();
    expect(system.canOfferTask(setupState, migration)).toBe(false);
    expect(system.taskThroughput(setupState, migration, 10, 1).rate).toBe(0);
    unlock('ch7-cryptography-transition');
    expect(system.canOfferTask(setupState, migration)).toBe(true);
    expect(system.taskThroughput(setupState, migration, 10, 1)).toEqual({ rate: 10, limitingFactor: null });
  });

  it('unlocks Landauer instrumentation and certifications with separate requirements', () => {
    const { rig, place, q, game, system, setupState, unlock } = setup();
    rig();
    place('ch7-reversible-logic', 0, 3);
    place('ch7-error-decoder', 2, 3);
    place('ch7-thermal-recovery-plant', 4, 3);
    expect(q().metrics.landauer).toBeNull();
    expect(q().metrics.certification).toBeNull();
    expect(system.canOfferTask(setupState, landauer)).toBe(false);
    expect(system.taskThroughput(setupState, landauer, 10, 1).rate).toBe(0);
    unlock('ch7-reversible-circuits');
    expect(system.canOfferTask(setupState, landauer)).toBe(true);
    expect(system.taskThroughput(setupState, landauer, 10, 1).rate).toBe(10);
    expect(q().metrics.landauer?.minimumJPerBit).toBeCloseTo(T.landauer.boltzmann * 297 * Math.LN2, 23);
    expect(q().metrics.landauer!.measuredJPerBit).toBeGreaterThan(q().metrics.landauer!.minimumJPerBit);
    expect(q().metrics.certification).toBeNull();
    unlock('ch7-heat-rejection');
    expect(q().metrics.certification?.passed).toBe(false);
    unlock('ch7-syndrome-decoding');
    expect(game.dispatch({ type: 'quantum/setCodeDistance', distance: 3 }).ok).toBe(true);
    expect(q().metrics.certification?.passed).toBe(true);
  });
});

it('distinguishes all four technologies by gate speed, coherence, connectivity, errors and cryogenic load', () => {
  const metrics = (Object.keys(T.technologies) as QubitTechnology[]).map((technology) => {
    const { rig, q } = setup();
    rig(technology);
    return q().metrics;
  });
  const axes = ['gateRate', 'coherenceTimeSec', 'connectivity', 'gateErrorRate', 'cryoLoadW', 'physicalQubits'] as const;
  for (const axis of axes) expect(new Set(metrics.map((m) => m[axis])).size).toBe(4);
  for (const m of metrics) {
    expect(metrics.some((other) => other.gateRate > m.gateRate || other.coherenceTimeSec > m.coherenceTimeSec ||
      other.connectivity > m.connectivity || other.gateErrorRate < m.gateErrorRate || other.cryoLoadW < m.cryoLoadW)).toBe(true);
  }
});

it('charges to switch technologies, uses one family at a time and keeps command failures atomic', () => {
  const { game, rig, q, setupState, unlocked } = setup();
  rig();
  const bad = [
    { type: 'quantum/place', defId: 'constructor', x: 9, y: 0 },
    { type: 'quantum/place', defId: 'ch7-photonic-qpu', x: 9, y: 0 },
    { type: 'quantum/place', defId: 'ch7-classical-control-rack', x: '2', y: 2 },
    { type: 'quantum/place', defId: 'ch7-classical-control-rack', x: 12, y: 2 },
    { type: 'quantum/place', defId: 'ch7-classical-control-rack', x: 0, y: 0 },
    { type: 'quantum/place', defId: 'ch7-cryostat-dilution', x: 9, y: 0, rot: 1 },
    { type: 'quantum/chooseTechnology', technology: '__proto__' },
    { type: 'quantum/remove', uid: 99 },
    { type: 'quantum/run', kind: false },
    { type: 'quantum/cancel' },
  ];
  unlocked.delete('ch7-coherence-monitor');
  bad.push({ type: 'quantum/place', defId: 'ch7-coherence-monitor', x: 9, y: 0 });
  const snapshot = game.snapshot();
  for (const cmd of bad) expect(game.dispatch(cmd).ok, cmd.type).toBe(false);
  expect(game.snapshot()).toBe(snapshot);
  const switchCommand = { type: 'quantum/chooseTechnology', technology: 'photonic' };
  setupState.resources.cash = 0;
  expect(game.dispatch(switchCommand).ok).toBe(false);
  expect(q().technology).toBe('superconducting');
  setupState.resources.cash = 1e9;
  expect(game.dispatch(switchCommand).ok).toBe(true);
  expect(setupState.resources.cash).toBe(1e9 - 8_700_000 * T.switchCostFraction);
  expect(q().metrics.physicalQubits).toBe(0);
  expect(q().grid.modules).toHaveLength(3);
});

it('commissions the reference bench before owning a QPU and grants the evidence once', () => {
  const { choose, game, place, q, setupState } = setup();
  choose('photonic');
  place('ch7-classical-control-rack', 0, 0);
  expect(q().metrics.physicalQubits).toBe(0);
  expect(game.dispatch({ type: 'quantum/run' }).ok).toBe(false);
  for (let i = 0; i < 2; i++) {
    expect(game.dispatch({ type: 'quantum/run', kind: 'commissioning' }).ok).toBe(true);
    expect(game.dispatch({ type: 'quantum/run', kind: 'commissioning' }).ok).toBe(false);
    game.advance(11_000);
    expect(q().run).toBeNull();
  }
  expect(setupState.systems.evidence).toEqual({ owned: ['evidence-coherence', 'evidence-ion-fidelity', 'evidence-classical-control'] });
});

it('reports classical, QPU and control limits and reserves no hybrid progress without either side', () => {
  const { rig, system, setupState } = setup();
  rig('trapped-ion');
  const rate = (classicalRate: number, share = 1) => system.taskThroughput(setupState, molecule, classicalRate, share);
  expect(rate(0)).toEqual({ rate: 0, limitingFactor: 'classical' });
  expect(rate(1)).toEqual({ rate: 1, limitingFactor: 'classical' });
  const quantum = rate(1e13);
  expect(quantum.limitingFactor).toBe('quantum');
  expect(rate(1e13, 0.5).rate).toBe(quantum.rate / 2);
  const control = setup();
  control.rig();
  control.place('ch7-superconducting-qpu', 4, 0);
  control.place('ch7-superconducting-qpu', 2, 2);
  const controlRate = () => control.system.taskThroughput(control.setupState, molecule, 1e13, 1);
  expect(controlRate().limitingFactor).toBe('control');
  expect(control.game.dispatch({ type: 'quantum/remove', uid: 3 }).ok).toBe(true);
  expect(controlRate()).toEqual({ rate: 0, limitingFactor: 'control' });
});

it('warms a saturated cryostat through amber and red, increases errors and can lose a circuit', () => {
  const { rig, game, q, place, unlock } = setup(15);
  rig('trapped-ion');
  place('ch7-coherence-monitor', 0, 3);
  unlock('ch7-coherence-mapping');
  const cool = q().metrics;
  place('ch7-ion-vacuum-trap', 4, 0);
  expect(q().metrics.zone).toBe('amber');
  place('ch7-ion-vacuum-trap', 2, 2);
  const hot = q().metrics;
  expect(hot.zone).toBe('red');
  expect(hot.cryoLoadW).toBeGreaterThan(hot.cryostatCapacityW);
  expect(hot.cryogenic.find(({ uid }) => uid === 2)!.temperatureK).toBeGreaterThan(0.015);
  expect(hot.coherenceTimeSec).toBeLessThan(cool.coherenceTimeSec);
  expect(hot.gateErrorRate).toBeGreaterThan(cool.gateErrorRate);
  expect(game.dispatch({ type: 'quantum/run' }).ok).toBe(true);
  game.advance(30_000);
  expect(game.getState().eventLog).toContainEqual(expect.objectContaining({ kind: 'quantum/run-lost' }));
  expect(game.getState().eventLog).toContainEqual(expect.objectContaining({
    kind: 'quantum/coherence-zone', data: expect.objectContaining({ zone: 'red' }),
  }));
});

it('reports a lost task circuit through the task progress hook', () => {
  const { rig, game, system, setupState } = setup(15);
  rig();
  expect(game.dispatch({ type: 'quantum/remove', uid: 2 }).ok).toBe(true);
  const emit = (kind: string, data?: unknown) => setupState.eventLog.push({ tick: setupState.tick, kind, data });
  const ctx: SimContext = { content: { ...CONTENT, benchmarks: [] }, emit };
  const result = system.advanceTask(setupState, ctx, molecule, 1e13, 1, 100);
  expect(result).toMatchObject({ rate: 0, lostCircuit: true });
  expect(setupState.eventLog.at(-1)).toMatchObject({ kind: 'quantum/run-lost', data: { taskId: molecule.id } });
});

it('uses the saved sim RNG and round-trips both an in-progress run and a missing quantum state', () => {
  const first = setup(15);
  expect(loadGame(first.game.snapshot(), CONTENT, [first.system]).snapshot()).toBe(first.game.snapshot());
  first.rig();
  expect(first.game.dispatch({ type: 'quantum/remove', uid: 2 }).ok).toBe(true);
  expect(first.game.dispatch({ type: 'quantum/run' }).ok).toBe(true);
  first.game.advance(300);
  expect(first.q().run).not.toBeNull();
  const snapshot = first.game.snapshot();
  const resumed = loadGame(snapshot, CONTENT, [first.system]);
  expect(resumed.snapshot()).toBe(snapshot);
  first.game.advance(25_000);
  resumed.advance(25_000);
  expect(resumed.snapshot()).toBe(first.game.snapshot());
  expect(() => assertJson(first.q())).not.toThrow();
});

it.each([
  ['overlapping modules', (q) => Object.assign(q.grid.modules[1]!, { x: 0 })],
  ['unknown module', (q) => Object.assign(q.grid.modules[0]!, { defId: 'missing' })],
  ['duplicate uid', (q) => Object.assign(q.grid.modules[0]!, { uid: 2 })],
  ['unsupported technology', (q) => Object.assign(q, { technology: 'other' })],
  ['invalid code distance', (q) => Object.assign(q, { codeDistance: 4 })],
  ['oversized history', (q) => Object.assign(q, { history: new Array(T.historySize + 1).fill(null) })],
  ['invalid temperature', (q) => Object.assign(q.metrics.cryogenic[0]!, { temperatureK: -1 })],
  ['invalid count', (q) => Object.assign(q.metrics, { physicalQubits: 0.5 })],
  ['invalid run progress', (q) => Object.assign(q, { run: { kind: 'circuit', progress: -1, limitingFactor: null } })],
] satisfies [string, (q: QuantumState) => unknown][])('rejects saves with %s', (_label, mutate) => {
  const { game, system, rig } = setup();
  rig();
  const snapshot = JSON.parse(game.snapshot());
  mutate(snapshot.systems.quantum);
  expect(() => loadGame(JSON.stringify(snapshot), CONTENT, [system])).toThrow('invalid save field: quantum');
});
