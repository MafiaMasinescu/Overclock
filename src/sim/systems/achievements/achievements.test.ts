import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, CONTENT, requiredKeys, validateContent } from '../../../content';
import type { AchievementDef, AchievementTrigger, Content } from '../../../content';
import { ro } from '../../../i18n/ro';
import type { Command } from '../../commands';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import { EVENT_LOG_LIMIT } from '../../state';
import { createAchievementSystem, initAchievements, readAchievementMeta } from './index';

function command(game: Engine, cmd: Command): void {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

function unlocked(game: Engine): readonly string[] {
  return readAchievementMeta(game.getState())?.unlocked ?? [];
}

function emit(game: Engine, kind: string, data?: unknown): void {
  command(game, { type: 'test/emit', kind, data });
}

function rule(id: string, trigger: AchievementTrigger): AchievementDef {
  return { ...ACHIEVEMENTS[0]!, id, trigger };
}

function interpreter(defs: readonly AchievementDef[] = ACHIEVEMENTS, snapshot?: string, legacy = false): Engine {
  const content = { ...CONTENT, achievements: defs };
  const achievements = createAchievementSystem(content);
  const systems = [achievements.observe({
    id: 'driver',
    commands: {
      'test/emit': (_state, cmd, ctx) => {
        ctx.emit(cmd.kind, cmd.data);
        return { ok: true };
      },
      'test/reputation': (state, cmd) => {
        state.resources.reputation = cmd.value;
        return { ok: true };
      },
      'test/challenge': (state, cmd) => {
        state.systems.challenge = cmd.challenge;
        return { ok: true };
      },
    },
    step() {},
  }), achievements];
  if (snapshot) return loadGame(snapshot, content, systems);
  const game = createGame(1, content, systems);
  if (!legacy) initAchievements(game.getState());
  return game;
}

describe('achievement trigger data', () => {
  it('has a translated and validated achievement in every grid cell', () => {
    expect(ACHIEVEMENTS).toHaveLength(60);
    expect(new Set(ACHIEVEMENTS.map(({ row, col }) => `${row},${col}`)).size).toBe(60);
    expect(validateContent(CONTENT)).toEqual([]);
    expect(requiredKeys(CONTENT).filter((key) => key.startsWith('achievement.') && !Object.hasOwn(ro, key))).toEqual([]);
  });

  it('reports malformed trigger data, rewards and duplicate grid cells', () => {
    const invalid: AchievementDef = {
      ...ACHIEVEMENTS[0]!,
      trigger: { type: 'any', triggers: [
        { type: 'all', triggers: [] },
        { type: 'event', event: { kind: 'task/completed', where: [{ field: 'event.taskId', op: 'eq', value: 'absent' }] }, count: -1 },
      ] },
      reward: { type: 'cash', amount: 1_000 },
    };
    expect(validateContent({ ...CONTENT, achievements: [ACHIEVEMENTS[0]!, invalid] })).toEqual(expect.arrayContaining([
      expect.stringContaining('duplicate achievement id'), expect.stringContaining('duplicate grid cell'),
      expect.stringContaining('empty all'), expect.stringContaining('unknown event.taskId'),
      expect.stringContaining('require an achievement scope'), expect.stringContaining('invalid achievement count'),
      expect.stringContaining('invalid cash reward'),
    ]));
  });

  it('filters event payloads, counts matching events and evaluates state thresholds and any/all', () => {
    const limit: AchievementTrigger = { type: 'state', where: [{ field: 'state.reputation', op: 'gte', value: 3 }] };
    const game = interpreter([
      rule('count-test', {
        type: 'all', triggers: [
          limit,
          { type: 'any', triggers: [
            { type: 'event', event: { kind: 'plugboard/all-solved' } },
            { type: 'event', scope: 'run', count: 2, event: {
              kind: 'task/completed', where: [{ field: 'event.late', op: 'eq', value: false }],
            } },
          ] },
        ],
      }),
      rule('state-test', limit),
    ]);
    emit(game, 'task/completed', { late: true });
    emit(game, 'task/completed', { late: false });
    command(game, { type: 'test/reputation', value: 3 });
    game.advance(100);
    expect(unlocked(game)).toEqual(['state-test']);
    emit(game, 'task/completed', { late: false });
    expect(unlocked(game)).toEqual(['state-test', 'count-test']);
  });

  it('keeps negative evidence across log eviction and save/load and clears it at scope boundaries', () => {
    let game = interpreter();
    emit(game, 'hw/shutdown');
    for (let i = 0; i < EVENT_LOG_LIMIT + 1; i++) emit(game, 'test/noise');
    expect(game.getState().eventLog.some(({ kind }) => kind === 'hw/shutdown')).toBe(false);
    game = interpreter(ACHIEVEMENTS, game.snapshot());
    emit(game, 'campaign/transition', { fromEraId: 'ch0-g3' });
    expect(unlocked(game)).not.toContain('eng-04');
    emit(game, 'campaign/chapter-complete', { chapter: 0 });
    expect(unlocked(game)).not.toContain('ch0-05');
    emit(game, 'campaign/transition', { fromEraId: 'ch4-g4' });
    emit(game, 'campaign/chapter-complete', { chapter: 4 });
    expect(unlocked(game)).toEqual(expect.arrayContaining(['eng-04', 'ch4-04']));
  });

  it('starts fresh absence windows after loading a save from before achievements', () => {
    const old = interpreter(ACHIEVEMENTS, undefined, true);
    const game = interpreter(ACHIEVEMENTS, old.snapshot());
    emit(game, 'campaign/transition', { fromEraId: 'ch0-g4' });
    emit(game, 'campaign/chapter-complete', { chapter: 0 });
    expect(unlocked(game)).not.toContain('eng-04');
    expect(unlocked(game)).not.toContain('ch0-05');
    emit(game, 'campaign/transition', { fromEraId: 'ch1-g1' });
    expect(unlocked(game)).toContain('eng-04');
  });

  it('requires distinct benchmarks in one chapter since the last shutdown', () => {
    const game = interpreter();
    const pass = (id: string) => emit(game, 'bench/passed', { id, chapter: 6, eraId: 'ch6-g1' });
    pass('peak');
    pass('peak');
    emit(game, 'hw/shutdown');
    pass('sustained');
    expect(unlocked(game)).not.toContain('ch6-04');
    pass('peak');
    expect(unlocked(game)).toContain('ch6-04');
  });

  it('does not combine benchmark certifications across different chapters', () => {
    const game = interpreter();
    emit(game, 'bench/passed', { id: 'peak' });
    emit(game, 'campaign/transition', { fromEraId: 'ch0-g3' });
    emit(game, 'campaign/chapter-complete', { chapter: 0 });
    emit(game, 'bench/passed', { id: 'sustained' });
    expect(unlocked(game)).not.toContain('ch2-04');
    emit(game, 'bench/passed', { id: 'peak' });
    expect(unlocked(game)).toContain('ch2-04');
  });

  it('pairs each military offer with a later matching decline', () => {
    const milestone = ACHIEVEMENTS.find(({ id }) => id === 'ch1-05')!;
    const taskIds = CONTENT.tasks.filter(({ military, id }) => military && id.startsWith('ch1-')).map(({ id }) => id);
    const game = interpreter([milestone]);
    for (const taskId of taskIds) emit(game, 'task/declined', { taskId, eraId: 'ch1-g1' });
    for (const taskId of taskIds) emit(game, 'task/offered', { taskId, eraId: 'ch1-g1' });
    for (const taskId of taskIds.slice(1)) emit(game, 'task/declined', { taskId, eraId: 'ch1-g1' });
    const imported = interpreter([milestone], game.snapshot());
    emit(imported, 'campaign/chapter-complete', { chapter: 1 });
    expect(unlocked(imported)).toEqual([]);
    emit(game, 'task/declined', { taskId: taskIds[0], eraId: 'ch1-g1' });
    emit(game, 'campaign/chapter-complete', { chapter: 1 });
    expect(unlocked(game)).toEqual(['ch1-05']);
  });

  it('requires the matching valid challenge and compares the score with its record', () => {
    const game = interpreter();
    const config = { id: 'compute-cup', recordUsefulFlops: 100 };
    const pass = (avgUsefulFlops: number) => emit(game, 'bench/passed', { id: 'peak', avgUsefulFlops });
    pass(150);
    command(game, { type: 'test/challenge', challenge: { ...config, valid: false } });
    pass(150);
    command(game, { type: 'test/challenge', challenge: { ...config, valid: true } });
    pass(100);
    expect(unlocked(game)).not.toContain('chal-01');
    pass(101);
    expect(unlocked(game)).toContain('chal-01');
  });

  it.each([
    ['fixed-budget', 'chal-02', {}],
    ['low-power', 'chal-03', { peakPower: 1, powerCap: 1 }],
    ['no-overclock', 'chal-04', {}],
    ['speedrun-generation', 'chal-05', { elapsedActiveSec: 1, targetSec: 1 }],
  ])('requires campaign completion in a valid %s run', (id, achievement, limits) => {
    const game = interpreter();
    command(game, { type: 'test/challenge', challenge: { id, ...limits, valid: false } });
    emit(game, 'campaign/finished');
    expect(unlocked(game)).not.toContain(achievement);
    command(game, { type: 'test/challenge', challenge: { id, ...limits, valid: true } });
    expect(unlocked(game)).not.toContain(achievement);
    emit(game, 'campaign/finished');
    expect(unlocked(game)).toContain(achievement);
  });
});

const firstTask = CONTENT.tasks.find(({ id }) => id === 'ch0-insurance-actuarial-tables')!;
const fixture: Content = {
  ...CONTENT,
  tasks: [firstTask],
  goals: [{ eraId: 'ch0-g1', nameKey: 'campaign.ch0.g1.goal', certifications: ['sustained'] }],
  benchmarks: [
    { id: 'peak', durationSec: 0.1, forbidShutdown: true },
    { id: 'sustained', durationSec: 0.1, forbidShutdown: true },
  ],
};
const testOptions = { testAchievementsInDev: true };

function play(game: Engine): void {
  command(game, { type: 'dev/enable' });
  command(game, { type: 'dev/jumpToEra', eraId: 'ch0-g1' });
  command(game, { type: 'dev/addCash', amount: 1_000 });
  game.advance(100);
  command(game, { type: 'task/accept', taskId: firstTask.id });
  const cash = game.getState().resources.cash;
  command(game, { type: 'dev/completeTask', id: firstTask.id });
  expect(game.getState().resources.cash - cash).toBe(firstTask.pay + 200);
  command(game, { type: 'bench/start', id: 'peak' });
  game.advance(100);
  command(game, { type: 'bench/start', id: 'sustained' });
  game.advance(100);
  command(game, { type: 'campaign/advance' });
  command(game, { type: 'dev/completeResearch', id: 'ch1-core-plane-weaving' });
}

describe('full game achievements', () => {
  it('unlocks over ten catalog achievements through normal systems and dev commands deterministically', () => {
    const a = createFullGame(7, fixture, testOptions);
    const b = createFullGame(7, fixture, testOptions);
    play(a);
    play(b);
    expect(a.snapshot()).toBe(b.snapshot());
    expect([...unlocked(a)].sort()).toEqual([
      'ch0-01', 'ch0-03', 'ch0-04', 'ch1-02', 'ch1-03', 'ch2-04', 'ch3-04', 'ch4-02',
      'eco-01', 'eng-01', 'eng-02', 'eng-03', 'eng-04', 'eng-05',
    ]);
    expect(a.getState().eventLog).toContainEqual({
      tick: 2, kind: 'achievement/unlocked', data: { id: 'ch0-03', row: 2, col: 3 },
    });
  });

  it('never grants rewards twice across repeated events, save/load and a fresh run carrying meta', () => {
    const game = createFullGame(7, fixture, testOptions);
    play(game);
    const restored = loadGame(game.snapshot(), fixture, createFullGameSystems(fixture, testOptions));
    expect(restored.snapshot()).toBe(game.snapshot());
    const reset = createFullGame(8, fixture, {
      ...testOptions, achievementMeta: readAchievementMeta(restored.getState())!,
    });
    command(reset, { type: 'dev/enable' });
    command(reset, { type: 'dev/jumpToEra', eraId: 'ch0-g1' });
    for (const run of [restored, reset]) {
      const before = run.getState().eventLog.filter(({ kind }) => kind === 'achievement/unlocked');
      const cash = run.getState().resources.cash;
      command(run, { type: 'bench/start', id: 'peak' });
      run.advance(100);
      expect(run.getState().eventLog.filter(({ kind }) => kind === 'achievement/unlocked')).toEqual(before);
      expect(unlocked(run)).toEqual(unlocked(game));
      expect(run.getState().resources.cash).toBe(cash);
    }
  });

  it('blocks new unlocks in ordinary dev saves and grants them in ordinary play', () => {
    const game = createFullGame(7, fixture);
    command(game, { type: 'prologue/skip' });
    command(game, { type: 'bench/start', id: 'peak' });
    game.advance(100);
    expect(unlocked(game)).toContain('ch0-03');
    command(game, { type: 'dev/enable' });
    command(game, { type: 'dev/completeResearch', id: 'ch1-core-plane-weaving' });
    expect(unlocked(game)).not.toContain('ch1-03');
  });
});
