import { describe, expect, it } from 'vitest';
import { EPILOG_CHALLENGES } from '../../../content/epilog/challenges';
import { EPILOG_META_UPGRADES } from '../../../content/epilog/meta-upgrades';
import { EPILOG_TASKS } from '../../../content/epilog/tasks';
import { createGame, loadGame } from '../../engine';
import { pushEvent, type GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import {
  buildNextRun, canPostCashFlow, CHALLENGE_IDS, collectMetaEffects, computeInsights, createMetaSystem,
  initMeta, META_ERRORS, META_FEATURES, META_TUNING, readMeta, readRunMetaEffects, recordActiveTime, recordCashFlow,
  type ChallengeId, type MetaProfile,
} from './index';

const capstone = EPILOG_TASKS[0];
const content = {
  eras: [
    { id: 'early', chapter: 0, startYear: 1946, endYear: 2064, daysPerSecond: 1 },
    { id: 'epilog', chapter: 8, startYear: 2065, endYear: 2099, daysPerSecond: 1 },
  ],
  tasks: [capstone], modules: [], research: [], benchmarks: [],
};
const taskId = capstone.id;
const accept = { type: 'task/accept', taskId };

function fixture(challengeId?: ChallengeId, metaProfile?: MetaProfile) {
  let era = 'early';
  let unlocked = true;
  let finished = false;
  let previousCapstone = false;
  const telemetry = { facilityPowerW: 900, stability: 0.75, overclocked: false };
  const meta = createMetaSystem({
    upgrades: EPILOG_META_UPGRADES, challenges: EPILOG_CHALLENGES, capstone,
    eraIds: content.eras.map(({ id }) => id), readEra: () => era, hasFeature: () => unlocked,
    readTelemetry: () => telemetry, campaignFinished: () => finished, capstonePreviouslyCompleted: () => previousCapstone,
  });
  const producer = meta.observe({
    id: 'producer',
    commands: {
      'test/event': (_state, cmd, ctx) => {
        ctx.emit(cmd.kind, cmd.data);
        return { ok: true };
      },
    },
    step() {},
  });
  const systems: SimSystem[] = [producer, meta];
  const game = createGame(META_TUNING.computeCupSeed, content, systems);
  const state = game.getState();
  const { profile, run } = initMeta(state, { challengeId, metaProfile });
  const ctx: SimContext = { content, emit: (kind, data) => pushEvent(state, kind, data) };
  const emit = (kind: string, data?: unknown) => game.dispatch({ type: 'test/event', kind, data });
  const earlyTransition = () => {
    era = 'epilog';
    emit('campaign/transition', { fromEraId: 'early', toEraId: 'epilog' });
  };
  const completeCapstone = (late = false) => emit('task/completed', { taskId, late });
  const finishCampaign = () => {
    finished = true;
    emit('campaign/transition', { fromEraId: 'epilog', toEraId: null });
    emit('campaign/finished');
  };
  return {
    meta, systems, game, state, ctx, profile, run, telemetry, emit, earlyTransition, completeCapstone, finishCampaign,
    setLocked: () => { unlocked = false; },
    setLegacyCapstone: () => { previousCapstone = true; },
  };
}

describe('Singularity Data and Boundary Reset', () => {
  it('gates the Landauer project, records its stages, and unlocks reset after validation', () => {
    const f = fixture();
    expect(f.meta.guardCommand(f.state, accept)).toEqual({ ok: false, error: META_ERRORS.locked });
    expect(f.meta.hasMetaFeature(f.state, META_FEATURES.reset)).toBe(false);
    expect(f.game.dispatch({ type: 'meta/confirmReset' }).ok).toBe(false);
    f.earlyTransition();
    expect(f.meta.guardCommand(f.state, { type: 'campaign/advance' }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, accept).ok).toBe(true);
    f.emit('task/accepted', { taskId });
    f.emit('task/stage-completed', { taskId, stageId: 'reverse' });
    expect(f.run.stageCount).toBe(0);
    f.emit('task/stage-completed', { taskId, stageId: 'measure' });
    f.emit('task/stage-completed', { taskId, stageId: 'reverse' });
    expect(f.run.stageCount).toBe(2);
    f.completeCapstone();
    f.completeCapstone();
    expect(f.run.singularity).toMatchObject({
      taskId, stageIds: ['measure', 'reverse', 'balance'], validatedWork: capstone.work, stability: 0.75, onTime: true,
    });
    expect(f.state.eventLog.filter(({ kind }) => kind === 'meta/singularity-completed')).toHaveLength(1);
    expect(f.meta.hasMetaFeature(f.state, META_FEATURES.reset)).toBe(true);
    expect(f.meta.guardCommand(f.state, { type: 'campaign/advance' }).ok).toBe(true);
    expect(buildNextRun(f.state)).toBeUndefined();
    expect(f.game.dispatch({ type: 'meta/confirmReset' }).ok).toBe(true);
    expect(f.game.dispatch({ type: 'meta/confirmReset' }).ok).toBe(false);
    expect(f.state.eventLog.at(-1)?.kind).toBe('meta/reset-confirmed');
  });

  it('requires the project feature even in the epilog and recovers old verified completions', () => {
    const locked = fixture();
    locked.earlyTransition();
    locked.setLocked();
    locked.completeCapstone();
    expect(locked.meta.canOfferSingularity(locked.state)).toBe(false);
    expect(locked.run.singularity).toBeNull();
    const legacy = fixture();
    legacy.earlyTransition();
    legacy.setLegacyCapstone();
    legacy.game.advance(100);
    expect(legacy.run.singularity).toMatchObject({ provenance: 'legacy', stability: 0, onTime: false });
  });

  it('awards only an improvement over the best paid result and preserves the profile on a new run', () => {
    const first = fixture();
    first.profile.ownedUpgrades['boundary-notebook'] = 1;
    Object.assign(first.state.systems.meta as object, { achievements: { unlocked: ['chal-01'] } });
    first.earlyTransition();
    first.completeCapstone();
    expect(computeInsights(first.state)).toEqual({
      category: 'standard', base: 9, validatedWork: 6, stability: 6, deadline: 3, score: 24, previousBest: 0, award: 24,
    });
    first.game.dispatch({ type: 'meta/confirmReset' });
    const reset = buildNextRun(first.state)!;
    expect(buildNextRun(first.state)).toEqual(reset);
    expect(first.profile.insights).toBe(0);
    expect(reset.profile).toMatchObject({ insights: 24, resetCount: 1, paidBest: { standard: 24 },
      ownedUpgrades: { 'boundary-notebook': 1 }, notebook: { taskId } });
    expect(reset.startOptions.achievementMeta).toEqual({ unlocked: ['chal-01'] });
    const second = fixture(undefined, reset.profile);
    expect(second.run.singularity).toBeNull();
    expect(second.run.stageCount).toBe(0);
    second.earlyTransition();
    second.completeCapstone();
    expect(computeInsights(second.state).award).toBe(0);
    const improved = fixture(undefined, reset.profile);
    improved.telemetry.stability = 1;
    improved.earlyTransition();
    improved.completeCapstone();
    expect(computeInsights(improved.state).award).toBe(2);
    improved.state.flags.dev = true;
    expect(computeInsights(improved.state).award).toBe(0);
  });
});

it('buys functional upgrades, enforces prerequisites, and caps the fixed endless increment', () => {
  const f = fixture();
  const buy = (id: string) => f.game.dispatch({ type: 'meta/buyUpgrade', id });
  expect(buy('starting-grant')).toEqual({ ok: false, error: META_ERRORS.insufficientInsights });
  f.profile.insights = 180;
  expect(buy('endless-insight')).toEqual({ ok: false, error: META_ERRORS.prerequisites });
  expect(buy('constructor')).toEqual({ ok: false, error: META_ERRORS.unknownUpgrade });
  for (const def of EPILOG_META_UPGRADES) {
    if (def.id !== 'endless-insight') expect(buy(def.id).ok).toBe(true);
  }
  expect(buy('starting-grant')).toEqual({ ok: false, error: META_ERRORS.maxUpgrade });
  expect(readRunMetaEffects(f.state).startingCash).toBe(0);
  expect(collectMetaEffects(f.profile)).toMatchObject({
    startingCash: META_TUNING.startingCash, extraTaskSlots: META_TUNING.extraTaskSlots, preserveBlueprints: true,
  });
  for (let i = 0; i < META_TUNING.endless.maxLevel; i += 1) expect(buy('endless-insight').ok).toBe(true);
  expect(buy('endless-insight')).toEqual({ ok: false, error: META_ERRORS.maxUpgrade });
  expect(collectMetaEffects(f.profile).sustainedComputeFactor).toBeCloseTo(1.025);
});

it('can buy an upgrade with confirmed reset Insights and pays the award only once', () => {
  const f = fixture();
  f.earlyTransition();
  f.completeCapstone();
  const award = computeInsights(f.state).award;
  expect(f.game.dispatch({ type: 'meta/confirmReset' }).ok).toBe(true);
  expect(f.meta.guardCommand(f.state, { type: 'meta/buyUpgrade', id: 'starting-grant' }).ok).toBe(true);
  expect(f.game.dispatch({ type: 'meta/buyUpgrade', id: 'starting-grant' }).ok).toBe(true);
  const restored = loadGame(f.game.snapshot(), content, f.systems);
  expect(buildNextRun(restored.getState())?.profile).toMatchObject({
    insights: award - 2, paidBest: { standard: award }, ownedUpgrades: { 'starting-grant': 1 },
  });
});

describe('challenge rules', () => {
  it('blocks developer actions in Compute Cup and uses a standard starting configuration', () => {
    const f = fixture('compute-cup');
    expect(f.meta.guardCommand(f.state, { type: 'dev/enable' }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, { type: 'bench/start', id: 'test' }).ok).toBe(true);
    const ordinary = fixture();
    ordinary.earlyTransition();
    ordinary.completeCapstone();
    ordinary.game.dispatch({ type: 'meta/confirmReset' });
    const next = buildNextRun(ordinary.state, { seed: 777, challengeId: 'compute-cup' })!;
    expect(next.startOptions).toMatchObject({ seed: META_TUNING.computeCupSeed, difficulty: 'normal', plugboard: true });
  });

  it('enforces Fixed Budget against borrowing, grants, and cumulative gross spending', () => {
    const f = fixture('fixed-budget');
    f.earlyTransition();
    const spend = { type: 'hw/place' };
    expect(f.meta.guardCommand(f.state, { type: 'econ/takeLoan', amount: 1 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, accept, { extraGrants: 1 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, accept).ok).toBe(true);
    const { fixedBudgetSpendCap } = META_TUNING;
    recordCashFlow(f.state, f.ctx, { spent: fixedBudgetSpendCap - 1 });
    expect(canPostCashFlow(f.state, { extraGrants: 1 })).toBe(false);
    expect(f.meta.guardCommand(f.state, spend, { spent: 2 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, spend, { spent: 1 }).ok).toBe(true);
    recordCashFlow(f.state, f.ctx, { spent: 2 });
    expect(f.run.challenge).toMatchObject({ status: 'failed', failure: 'spend-cap' });
  });

  it('rejects projected power violations and fails Low Power on measured breaches', () => {
    const f = fixture('low-power');
    f.earlyTransition();
    const cap = META_TUNING.lowPowerCapW;
    expect(f.meta.guardCommand(f.state, { type: 'hw/place' }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, accept, { powerW: cap + 1 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, accept, { powerW: cap }).ok).toBe(true);
    f.telemetry.facilityPowerW = cap + 1;
    f.game.advance(100);
    expect(f.run.challenge).toMatchObject({ status: 'failed', failure: 'power-cap' });
    expect(f.state.eventLog.at(-1)?.kind).toBe('challenge/failed');
  });

  it('rejects both hardware overclock commands and allows balanced settings', () => {
    const f = fixture('no-overclock');
    expect(f.meta.guardCommand(f.state, { type: 'hw/setProfile', profile: 'boost' }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, { type: 'hw/setProfile', profile: 'manual' }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, { type: 'hw/setManual', freq: 1, volt: 1 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, { type: 'hw/setProfile', profile: 'balanced' }).ok).toBe(true);
  });

  it('excludes pause time and speed scaling, blocks dev shortcuts and invalidates Speedrun on dev mode', () => {
    const f = fixture('speedrun-generation');
    expect(f.meta.guardCommand(f.state, { type: 'dev/jumpToYear', year: 2099 }).ok).toBe(false);
    expect(f.meta.guardCommand(f.state, { type: 'setSpeed', speed: 10 }).ok).toBe(true);
    f.game.dispatch({ type: 'setSpeed', speed: 10 });
    recordActiveTime(f.state, 500);
    f.earlyTransition();
    f.game.dispatch({ type: 'setPaused', paused: true });
    recordActiveTime(f.state, 1_000);
    expect(f.run.stats.transitionTimes).toEqual([{ eraId: 'early', elapsedActiveMs: 500 }]);
    expect(f.run.stats.elapsedActiveMs).toBe(500);
    expect(f.meta.guardCommand(f.state, { type: 'dev/enable' }).ok).toBe(true);
    f.game.dispatch({ type: 'dev/enable' });
    f.meta.observeEvent(f.state, f.ctx, 'dev/enabled');
    expect(f.run.challenge).toMatchObject({ status: 'failed', failure: 'dev' });
  });

  it.each(CHALLENGE_IDS)('certifies %s only after the required campaign and capstone events', (id) => {
    const f = fixture(id);
    if (id === 'speedrun-generation') recordActiveTime(f.state, 1_700);
    f.emit('bench/failed', { avgUsefulFlops: 9_000 });
    f.emit('bench/passed', { avgUsefulFlops: 3_000 });
    f.earlyTransition();
    if (id === 'speedrun-generation') recordActiveTime(f.state, 800);
    f.completeCapstone();
    expect(f.run.challenge?.status).toBe('active');
    expect(computeInsights(f.state).award).toBe(0);
    f.finishCampaign();
    expect(f.run.challenge?.status).toBe('completed');
    expect(f.profile.completedChallenges).toEqual([id]);
    const scores = { 'compute-cup': 3_000, 'fixed-budget': capstone.work * 0.75,
      'low-power': 900, 'no-overclock': 0.75, 'speedrun-generation': 2.5 };
    expect(f.profile.localBest[id]?.score).toBe(scores[id]);
    expect(f.state.eventLog.at(-1)).toMatchObject({ kind: 'challenge/completed', data: { id, isRecord: true } });
    expect(computeInsights(f.state).award).toBe(24);
    expect(() => loadGame(f.game.snapshot(), content, f.systems)).not.toThrow();
  });

  it('preserves the prior record when a valid run scores worse', () => {
    const first = fixture('compute-cup');
    first.emit('bench/passed', { avgUsefulFlops: 3_000 });
    first.earlyTransition();
    first.completeCapstone();
    first.finishCampaign();
    const next = fixture('compute-cup', first.profile);
    next.emit('bench/passed', { avgUsefulFlops: 2_000 });
    next.earlyTransition();
    next.completeCapstone();
    next.finishCampaign();
    expect(next.state.eventLog.at(-1)).toMatchObject({ data: { isRecord: false, recordUsefulFlops: 3_000 } });
    expect(next.profile.localBest['compute-cup']?.score).toBe(3_000);
  });
});

describe('save validation', () => {
  it('loads legacy achievements and preserves meta on a JSON round trip', () => {
    const f = fixture('low-power');
    f.earlyTransition();
    f.emit('task/stage-completed', { taskId, stageId: 'measure' });
    expect(readMeta(loadGame(f.game.snapshot(), content, f.systems).getState())).toEqual(readMeta(f.state));
    f.state.systems.meta = { achievements: { unlocked: ['chal-01'] } };
    const game = loadGame(f.game.snapshot(), content, f.systems);
    game.advance(100);
    expect(game.getState().systems.meta).toMatchObject({ achievements: { unlocked: ['chal-01'] }, profile: { insights: 0 } });
  });

  it.each([
    (state: GameState) => { readMeta(state)!.profile.insights = -1; },
    (state: GameState) => { readMeta(state)!.profile.ownedUpgrades['endless-insight'] = 1; },
    (state: GameState) => { readMeta(state)!.run.stageCount = 3; },
    (state: GameState) => { readMeta(state)!.run.resetConfirmed = true; },
    (state: GameState) => { readMeta(state)!.run.stats.peakPowerW = META_TUNING.lowPowerCapW + 1; },
    (state: GameState) => { readMeta(state)!.profile.completedChallenges.push('low-power'); },
  ])('rejects inconsistent meta checkpoints', (corrupt) => {
    const f = fixture('low-power');
    corrupt(f.state);
    expect(() => loadGame(f.game.snapshot(), content, f.systems)).toThrow('invalid save field: meta.');
  });
});
