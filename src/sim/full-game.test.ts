import { expect, it } from 'vitest';
import { loadContent } from '../content';
import { createMemoryStore } from '../persistence/store';
import { loadFromSlot, saveToSlot } from '../persistence/saves';
import { createFullGame, createFullGameSystems, LoadGameError, loadGame, startNextRun } from './index';
import type { Command, Engine } from './index';
import { getNetworkState } from './systems/network';
import type { HardwareState } from './systems/hardware';
import { getPrologue, PROLOGUE_TUNING } from './systems/prologue';
import { readResearchState } from './systems/research';
import { readTaskState, TASK_TUNING } from './systems/tasks';
import { META_ERRORS, META_TUNING, readMeta, type MetaProfile } from './systems/meta';
import { readAchievementMeta } from './systems/achievements';
import { readQuantumState } from './systems/quantum';

const content = loadContent();
const firstEra = content.eras.find((era) => era.chapter === 0)!;
const entryDate = { eraId: firstEra.id, year: firstEra.startYear, dayOfYear: 1, overdue: false };

function dispatch(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

it('plays Quantum and Singularity Data through Boundary Reset and enforces No Overclock after loading', () => {
  const taskId = 'ch8-landauer-suite';
  const profile: MetaProfile = {
    insights: 2, paidBest: { standard: 19 }, ownedUpgrades: {}, resetCount: 1,
    completedChallenges: ['compute-cup'], localBest: { 'compute-cup': { score: 100, seed: 42, completedTick: 50 } },
  };
  // The dev run can spend Insights from a previous run. It cannot earn ranked results or new Insights.
  const game = createFullGame(7, content, { metaProfile: profile, achievementMeta: { unlocked: ['chal-01'] } });
  const reload = (engine: Engine, catalog = content): Engine => {
    const store = createMemoryStore();
    expect(saveToSlot(store, 'slot-1', engine).ok).toBe(true);
    const loaded = loadFromSlot(store, 'slot-1', catalog, createFullGameSystems(catalog));
    if (!loaded.ok) throw new Error(loaded.detail ?? loaded.error);
    expect(loaded.engine.snapshot()).toBe(engine.snapshot());
    return loaded.engine;
  };
  const stage = (current: Engine, play: (run: Engine) => void, catalog = content) => {
    const loaded = reload(current, catalog);
    play(current);
    play(loaded);
    expect(loaded.snapshot()).toBe(current.snapshot());
  };
  const place = (run: Engine, defId: string, x: number, y: number, type = 'hw/place') =>
    dispatch(run, { type, defId, x, y });
  const hardware = (run: Engine) => run.getState().systems.hardware as HardwareState;
  const q = (run: Engine) => readQuantumState(run.getState())!;

  dispatch(game, { type: 'dev/enable' });
  stage(game, (run) => {
    dispatch(run, { type: 'dev/jumpToEra', eraId: 'ch7-g1' });
    expect(run.dispatch({ type: 'quantum/chooseTechnology', technology: 'photonic' }).ok).toBe(false);
    dispatch(run, { type: 'dev/completeResearch', id: 'ch7-qubit-charter' });
  });
  stage(game, (run) => {
    dispatch(run, { type: 'quantum/chooseTechnology', technology: 'photonic' });
    expect(run.dispatch({ type: 'research/start', id: 'ch7-superconducting-circuits' }))
      .toEqual({ ok: false, error: 'quantum.error.technology' });
    dispatch(run, { type: 'dev/completeResearch', id: 'all' });
    expect(readResearchState(run.getState()).completed.filter((id) =>
      content.research?.find((def) => def.id === id)?.exclusiveGroup === 'qubit-technology'))
      .toEqual(['ch7-photonic-circuits']);
    place(run, 'ch5-grid-dispatch', 0, 0);
    place(run, 'ch6-hybrid-node', 2, 0);
    place(run, 'ch6-immersion-cryo', 0, 2);
    place(run, 'ch7-cryostat-dilution', 0, 0);
    place(run, 'ch7-photonic-qpu', 2, 0, 'quantum/place');
    place(run, 'ch7-classical-control-rack', 4, 0, 'quantum/place');
    place(run, 'ch7-coherence-monitor', 6, 0, 'quantum/place');
    run.advance(100);
    expect(hardware(run).metrics.powerSupplyW).toBe(460_000);
    expect(q(run).metrics.powerFraction).toBe(0);
    dispatch(run, { type: 'hw/remove', uid: hardware(run).modules[0]!.uid });
    place(run, 'ch6-global-orchestrator', 0, 0);
    run.advance(100);
    expect(hardware(run).modules).toHaveLength(3);
    expect(q(run).grid.modules).toHaveLength(4);
    expect(hardware(run).metrics).toMatchObject({ powerSupplyW: 22_460_000, powerDemandW: 12_300_000 });
    expect(q(run).metrics).toMatchObject({ powerDemandW: 9_010_000, powerFraction: 1, zone: 'green', telemetry: true });
    expect(q(run).metrics.cryogenic.some(({ temperatureK }) => temperatureK === 4)).toBe(true);
  });
  let hybridId = '';
  stage(game, (run) => {
    const offer = readTaskState(run.getState())!.offers.find(({ taskId: id }) =>
      content.tasks?.some((def) => def.id === id && def.tags.includes('CH7-G1-HYBRID')))!;
    hybridId = offer.taskId;
    dispatch(run, { type: 'task/accept', taskId: hybridId });
    run.advance(200);
    expect(readTaskState(run.getState())?.active[0]).toMatchObject({ limitingFactor: 'classical' });
    expect(readTaskState(run.getState())!.active[0]!.stageProgress).toBeGreaterThan(0);
  });
  stage(game, (run) => {
    for (let i = 0; i < 170 && !readTaskState(run.getState())?.completed.includes(hybridId); i++) run.advance(30_000);
    expect(readTaskState(run.getState())?.completed).toContain(hybridId);
  });
  stage(game, (run) => {
    dispatch(run, { type: 'dev/jumpToEra', eraId: 'epilog' });
    expect(startNextRun(run)).toBeUndefined();
    expect(run.dispatch({ type: 'meta/confirmReset' })).toEqual({ ok: false, error: META_ERRORS.locked });
    expect(run.dispatch({ type: 'campaign/advance' })).toEqual({ ok: false, error: META_ERRORS.locked });
    place(run, 'ch6-global-orchestrator', 0, 4);
    place(run, 'ch6-global-orchestrator', 2, 4);
    place(run, 'ch6-global-orchestrator', 4, 0);
    place(run, 'ch6-immersion-cryo', 4, 1);
    place(run, 'ch7-reversible-logic', 0, 2, 'quantum/place');
    place(run, 'ch7-thermal-recovery-plant', 2, 2, 'quantum/place');
    run.advance(100);
    expect(q(run).metrics.landauer).toMatchObject({ heatBalanced: true });
    expect(readTaskState(run.getState())?.offers.map((offer) => offer.taskId)).toEqual([taskId]);
    dispatch(run, { type: 'task/accept', taskId });
    run.advance(200);
    expect(readTaskState(run.getState())!.active[0]!.stageProgress, JSON.stringify(hardware(run).metrics)).toBeGreaterThan(0);
  });
  stage(game, (run) => {
    dispatch(run, { type: 'dev/freezeHeat', enabled: true });
    for (const x of [4, 6, 8, 10, 12, 14]) place(run, 'ch6-global-orchestrator', x, 3);
    for (const x of [6, 8, 10, 12, 14]) place(run, 'ch6-hybrid-node', x, 4);
    for (const x of [6, 8]) place(run, 'ch6-hybrid-node', x, 6);
    dispatch(run, { type: 'net/autoRouteAll' });
    for (let i = 0; i < 600 && !readMeta(run.getState())?.run.singularity; i++) run.advance(30_000);
    expect(readMeta(run.getState())?.run.singularity).toMatchObject({
      taskId, stageIds: ['measure', 'reverse', 'balance'], facilityPowerW: expect.any(Number), provenance: 'observed',
    });
    expect(run.getState().eventLog.some(({ kind }) => kind === 'meta/boundary-unlocked')).toBe(true);
  });
  stage(game, (run) => {
    dispatch(run, { type: 'meta/confirmReset' });
    expect(run.getState().paused).toBe(true);
  });
  stage(game, (run) => dispatch(run, { type: 'meta/buyUpgrade', id: 'starting-grant' }));

  // Put only the automation unlock in the first generation, so exercising guard behavior needs no dev commands.
  const challengeContent = { ...content, research: [...content.research!, {
    ...content.research!.find(({ id }) => id === 'ch1-if-then-automation')!,
    id: 'test-early-automation', era: firstEra.id, prerequisites: [], requiresEvidence: [], costRD: 0, costCash: 0, timeSec: 0.1,
  }] };
  const start = { challengeId: 'no-overclock', content: challengeContent } as const;
  const next = startNextRun(game, start)!;
  expect(startNextRun(reload(game).getState(), start)?.snapshot()).toBe(next.snapshot());
  expect(readMeta(next.getState())).toMatchObject({
    profile: { ...profile, insights: 0, resetCount: 2, ownedUpgrades: { 'starting-grant': 1 } },
    run: { challenge: { id: 'no-overclock', status: 'active' }, singularity: null, resetConfirmed: false },
  });
  expect(next.getState().resources.cash).toBe(META_TUNING.startingCash);
  expect(next.getState().flags.dev).toBe(false);
  expect(readAchievementMeta(next.getState())?.unlocked).toEqual(['chal-01']);
  stage(next, (run) => {
    dispatch(run, { type: 'prologue/skip' });
    dispatch(run, { type: 'research/start', id: 'test-early-automation' });
    run.advance(100);
    expect(run.dispatch({ type: 'hw/setProfile', profile: 'boost' }))
      .toEqual({ ok: false, error: META_ERRORS.challengeOverclock });
    dispatch(run, { type: 'automation/add', rule: {
      id: 'try-boost', enabled: true, cooldownSec: 1,
      when: { kind: 'compare', metric: { kind: 'cash' }, op: '>', value: 0 },
      then: [{ type: 'hw/setProfile', profile: 'boost' }],
    } });
  }, challengeContent);
  stage(next, (run) => {
    run.advance(1_000);
    expect(run.getState().eventLog).toContainEqual(expect.objectContaining({
      kind: 'automation/failed', data: { id: 'try-boost', action: 'hw/setProfile', reason: META_ERRORS.challengeOverclock },
    }));
    expect(hardware(run).profile).toBe('balanced');
    expect(readMeta(run.getState())?.run.challenge?.status).toBe('active');
  }, challengeContent);
});

it('projects low-power commands against the whole layout before the next hardware tick', () => {
  const catalog = { ...content, modules: content.modules!.map((def) => {
    if (def.id === 'ch0-tube-bank') return { ...def, stats: { ...def.stats, powerDraw: 100 } };
    if (def.id === 'ch0-fan') return { ...def, stats: { ...def.stats, powerDraw: 50 } };
    return def;
  }) };
  const game = createFullGame(7, catalog, { challengeId: 'low-power' });
  dispatch(game, { type: 'prologue/skip' });
  dispatch(game, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 1 });
  dispatch(game, { type: 'hw/place', defId: 'ch0-tube-bank', x: 0, y: 0 });
  dispatch(game, { type: 'hw/place', defId: 'ch0-fan', x: 1, y: 1 });
  const before = game.snapshot();
  for (const command of [
    { type: 'hw/setProfile', profile: 'boost' },
    { type: 'hw/place', defId: 'ch0-tube-bank', x: 4, y: 0 },
  ]) expect(game.dispatch(command)).toEqual({ ok: false, error: META_ERRORS.challengePower });
  expect(game.snapshot()).toBe(before);
  game.advance(100);
  expect(readMeta(game.getState())?.run.stats.peakPowerW).toBe(META_TUNING.lowPowerCapW);
  expect(readMeta(game.getState())?.run.challenge?.status).toBe('active');

});

it('charges gross Fixed Budget spending and rejects a grant without changing the saved state', () => {
  const game = createFullGame(7, content, { challengeId: 'fixed-budget' });
  game.advance(100);
  const before = game.snapshot();
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: false, error: META_ERRORS.challengeGrants });
  expect(game.snapshot()).toBe(before);
  const spent = readMeta(game.getState())!.run.stats.spent;
  dispatch(game, { type: 'prologue/hire', operatorId: 'frances' });
  expect(readMeta(game.getState())?.run.stats).toMatchObject({ spent: spent + PROLOGUE_TUNING.hireFee, extraGrants: 0 });
});

it('records supplied unpaused milliseconds across saves and observes core dev commands', () => {
  const game = createFullGame(7, content, { challengeId: 'speedrun-generation' });
  game.advance(30);
  const loaded = loadGame(game.snapshot(), content, createFullGameSystems(content));
  for (const run of [game, loaded]) {
    dispatch(run, { type: 'setPaused', paused: true });
    run.advance(1_000);
    dispatch(run, { type: 'setPaused', paused: false });
    dispatch(run, { type: 'setSpeed', speed: 10 });
    run.advance(15);
    expect(run.getState().tick).toBe(1);
    expect(readMeta(run.getState())?.run.stats.elapsedActiveMs).toBe(45);
    dispatch(run, { type: 'dev/enable' });
    expect(readMeta(run.getState())?.run.challenge).toMatchObject({ status: 'failed', failure: 'dev' });
  }
  expect(loaded.snapshot()).toBe(game.snapshot());
});

function starter(game: Engine): void {
  dispatch(game, { type: 'prologue/skip' });
  for (const [defId, x, y] of [
    ['ch0-generator', 0, 1],
    ['ch0-tube-bank', 0, 0],
    ['ch0-tube-bank', 2, 0],
    ['ch0-drum', 1, 1],
  ] as const) {
    dispatch(game, { type: 'hw/place', defId, x, y });
  }
  dispatch(game, { type: 'net/autoRouteAll' });
  expect(getNetworkState(game.getState())?.cables.length).toBeGreaterThan(0);
  game.advance(100);
}

function finishProject(game: Engine, taskId: string, limitSec: number): number {
  const start = game.getState().tick;
  dispatch(game, { type: 'task/accept', taskId });
  for (let i = 0; i < limitSec * 10 && !readTaskState(game.getState())?.completed.includes(taskId); i++) {
    game.advance(100);
  }
  expect(readTaskState(game.getState())?.completed).toContain(taskId);
  return (game.getState().tick - start) / 10;
}

it('provides readonly content catalogs to the engine context', () => {
  const game = createFullGame(7, content);
  const probe = loadGame(game.snapshot(), content, [{
    id: 'probe',
    step(_state, ctx) {
      expect(ctx.content.eras).toBe(content.eras);
      expect(ctx.content.modules).toBe(content.modules);
      expect(ctx.content.tasks).toBe(content.tasks);
      expect(ctx.content.research).toBe(content.research);
      expect(ctx.content.benchmarks).toBe(content.benchmarks);
    },
  }]);
  probe.advance(100);
});

it('parks the calendar until a skip or machine arrival without the plugboard tutorial', () => {
  const skipped = createFullGame(7, content);
  skipped.advance(30_000);
  expect(skipped.getState().calendar).toEqual(entryDate);
  expect(skipped.getState().systems.hardware).toBeUndefined();
  expect(skipped.dispatch({ type: 'plugboard/run' }).ok).toBe(false);
  expect(skipped.dispatch({ type: 'bench/start', id: 'peak' }).ok).toBe(false);
  dispatch(skipped, { type: 'prologue/skip' });
  expect(skipped.getState().calendar).toEqual(entryDate);
  expect(skipped.dispatch({ type: 'prologue/skip' }).ok).toBe(false);
  skipped.advance(100);
  expect(skipped.getState().calendar.dayOfYear).toBeGreaterThan(1);

  const arrived = createFullGame(7, content, { plugboard: false });
  const end = PROLOGUE_TUNING.machine.autoArrivalSeconds;
  while (arrived.getState().simSeconds < end - 30) arrived.advance(30_000);
  expect(arrived.getState().calendar).toEqual(entryDate);
  while (getPrologue(arrived.getState())?.phase === 'room' && arrived.getState().simSeconds <= end) {
    arrived.advance(100);
  }
  expect(getPrologue(arrived.getState())?.phase).toBe('machine');
  expect(arrived.getState().calendar).toEqual(entryDate);
  const restored = loadGame(arrived.snapshot(), content, createFullGameSystems(content));
  expect(restored.dispatch({ type: 'plugboard/run' }).ok).toBe(false);
  dispatch(restored, { type: 'econ/takeLoan', amount: 900 });
  dispatch(restored, { type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 });
  restored.advance(100);
  expect(restored.getState().calendar.dayOfYear).toBeGreaterThan(1);
  arrived.advance(100);
  expect(arrived.getState().calendar.dayOfYear).toBeGreaterThan(1);
});

it('runs the starter project, funds research, and resumes identically from a persisted slot', () => {
  const game = createFullGame(7, content);
  starter(game);
  const first = readTaskState(game.getState())!.offers[0]!.taskId;
  expect(first).toBe('ch0-ballistic-tables');
  expect(game.getState().speed).toBe(1);
  const projectSec = finishProject(game, first, 60);
  expect(projectSec).toBeGreaterThanOrEqual(30);
  expect(projectSec).toBeLessThanOrEqual(60);
  expect(game.getState().systems.evidence).toEqual({ owned: ['evidence-tube-failure-log'] });

  // The first project's 14 RD doesn't cover the 15 RD node. Fund it with the census.
  expect(game.getState().resources.researchData).toBe(14);
  finishProject(game, 'ch0-census-sort', 600);
  expect(game.getState().resources.researchData).toBe(32);
  const id = 'ch0-improved-vacuum';
  dispatch(game, { type: 'research/start', id });
  expect(readResearchState(game.getState()).computeFactor).toBe(1);
  game.advance(19_900);
  expect(readResearchState(game.getState()).completed).not.toContain(id);
  game.advance(100);
  expect(readResearchState(game.getState()).completed).toContain(id);

  dispatch(game, { type: 'bench/start', id: 'peak' });
  const store = createMemoryStore();
  expect(saveToSlot(store, 'slot-1', game)).toEqual({ ok: true, slotId: 'slot-1' });
  const result = loadFromSlot(store, 'slot-1', content, createFullGameSystems(content));
  if (!result.ok) throw new Error(result.detail ?? result.error);
  expect(result.engine.snapshot()).toBe(game.snapshot());
  for (let i = 0; i < 60; i++) {
    game.advance(1000);
    result.engine.advance(1000);
  }
  expect(result.engine.snapshot()).toBe(game.snapshot());
  expect(game.getState().eventLog.some(({ kind }) => kind === 'bench/failed')).toBe(true);
});

it('reconciles immediately on layout edits and applies real hardware shutdowns to tasks', () => {
  const game = createFullGame(7, content);
  starter(game);
  const state = game.getState();
  const hw = state.systems.hardware as HardwareState;
  const blockedCable = getNetworkState(state)!.cables[0]!;
  dispatch(game, { type: 'hw/place', defId: 'ch0-fan', ...blockedCable.cells[0]! });
  expect(getNetworkState(state)!.cables.some(({ id }) => id === blockedCable.id)).toBe(false);
  dispatch(game, { type: 'net/autoRouteAll' });
  dispatch(game, { type: 'task/accept', taskId: 'ch0-ballistic-tables' });
  game.advance(3000);
  expect(hw.inputs).toEqual({ load: 1, memoryDemand: 256 });
  const cash = state.resources.cash;
  hw.temps.fill(200);
  game.advance(100);
  expect(state.eventLog.slice(-2).map(({ kind }) => kind)).toEqual(['hw/shutdown', 'task/shutdown-penalty']);
  expect(state.resources.cash).toBe(cash - TASK_TUNING.shutdownCost);
  game.advance(100);
  expect(state.resources.cash).toBe(cash - TASK_TUNING.shutdownCost);

  const cable = getNetworkState(state)!.cables[0]!;
  dispatch(game, { type: 'hw/remove', uid: cable.from.uid });
  expect(getNetworkState(state)!.cables.some(({ id }) => id === cable.id)).toBe(false);
});

it('recompiles effective module stats on research completion and respec and honors unlocks', () => {
  // Keep the modifier deterministic and both upgrades available in the test era.
  const game = createFullGame(7, {
    ...content,
    research: content.research.map((def) => def.id === 'ch0-oxide-cathodes'
      ? { ...def, prerequisites: [], requiresEvidence: [], successChance: 1 }
      : def),
    modules: content.modules.map((def) => def.id === 'ch0-air-chiller' ? { ...def, era: firstEra.id } : def),
  });
  starter(game);
  const hw = game.getState().systems.hardware as HardwareState;
  const flops = hw.metrics.theoreticalFlops;
  const chiller = { type: 'hw/place', defId: 'ch0-air-chiller', x: 5, y: 1 };
  dispatch(game, { type: 'dev/enable' });
  dispatch(game, { type: 'dev/addResources', cash: 3000, researchData: 100 });
  expect(game.dispatch(chiller).ok).toBe(false);
  dispatch(game, { type: 'research/start', id: 'ch0-oxide-cathodes' });
  game.advance(30_000);
  game.advance(100);
  expect(hw.metrics.theoreticalFlops).toBeCloseTo(flops * 1.15);
  dispatch(game, { type: 'research/respec', id: 'ch0-oxide-cathodes' });
  game.advance(100);
  expect(hw.metrics.theoreticalFlops).toBeCloseTo(flops);
  dispatch(game, { type: 'research/start', id: 'ch0-improved-vacuum' });
  game.advance(20_000);
  dispatch(game, { type: 'research/start', id: 'ch0-air-conditioning' });
  game.advance(20_000);
  game.advance(20_000);
  dispatch(game, chiller);
});

it('rejects invalid saved system references and progress before the first tick', () => {
  const game = createFullGame(7, content);
  starter(game);
  dispatch(game, { type: 'task/accept', taskId: 'ch0-ballistic-tables' });
  const restore = (edit: (state: ReturnType<typeof JSON.parse>) => void) => {
    const state = JSON.parse(game.snapshot());
    edit(state);
    return () => loadGame(JSON.stringify(state), content, createFullGameSystems(content));
  };
  expect(restore((s) => { s.systems.hardware.modules[0].defId = 'unknown'; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.tasks.active[0].stageIndex = 99; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.research.active = [{ id: 'unknown', progressSec: 0 }]; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.benchmark.active = { id: 'unknown' }; })).toThrow(LoadGameError);
  expect(restore((s) => { s.systems.campaign.chapterStart.state.resources.cash = 'invalid'; })).toThrow(LoadGameError);
});
