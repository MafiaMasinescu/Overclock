import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, CONTENT, requiredKeys, validateContent } from '../../../content';
import type { AchievementDef, AchievementTrigger } from '../../../content';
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

function interpreter(defs: readonly AchievementDef[] = ACHIEVEMENTS, snapshot?: string): Engine {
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
    },
    step() {},
  }), achievements];
  if (snapshot) return loadGame(snapshot, content, systems);
  const game = createGame(1, content, systems);
  initAchievements(game.getState());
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
    const config = { id: 'compute-cup', recordUsefulFlops: 100, valid: true };
    emit(game, 'bench/passed', { ...config, avgUsefulFlops: 150 });
    emit(game, 'challenge/completed', { ...config, avgUsefulFlops: 150, valid: false });
    emit(game, 'challenge/completed', { ...config, avgUsefulFlops: 100 });
    expect(unlocked(game)).not.toContain('chal-01');
    emit(game, 'challenge/completed', { ...config, avgUsefulFlops: 101 });
    expect(unlocked(game)).toContain('chal-01');
  });

  it.each([
    ['fixed-budget', 'chal-02', {}],
    ['low-power', 'chal-03', { peakPower: 1, powerCap: 1 }],
    ['no-overclock', 'chal-04', {}],
    ['speedrun-generation', 'chal-05', { elapsedActiveSec: 1, targetSec: 1 }],
  ])('requires campaign completion in a valid %s run', (id, achievement, limits) => {
    const game = interpreter();
    emit(game, 'campaign/finished');
    emit(game, 'challenge/completed', { id, ...limits, valid: false });
    expect(unlocked(game)).not.toContain(achievement);
    emit(game, 'challenge/completed', { id, ...limits, valid: true });
    expect(unlocked(game)).toContain(achievement);
  });
});

const testOptions = { testAchievementsInDev: true };

/** A starter machine that passes the first Chapter 0 generation's benchmarks. */
function build(game: Engine): void {
  for (const [defId, x, y] of [
    ['ch0-generator', 0, 1], ['ch0-tube-bank', 0, 0], ['ch0-tube-bank', 2, 0], ['ch0-drum', 1, 1],
  ] as const) command(game, { type: 'hw/place', defId, x, y });
  command(game, { type: 'net/autoRouteAll' });
}

function certify(game: Engine, id: string, durationSec: number): void {
  command(game, { type: 'bench/start', id });
  for (let sec = 0; sec <= durationSec; sec++) game.advance(1000);
  expect(game.getState().eventLog).toContainEqual(expect.objectContaining({
    kind: 'bench/passed', data: expect.objectContaining({ id }),
  }));
}

describe('full game achievements', () => {
  it('unlocks the benchmark achievements from a real Chapter 0 run', () => {
    const game = createFullGame(7, CONTENT);
    command(game, { type: 'prologue/skip' });
    build(game);
    certify(game, 'ch0-g1-peak', 15);
    expect(unlocked(game)).toEqual(expect.arrayContaining(['ch0-03', 'eng-02']));
    certify(game, 'ch0-g1-sustained', 90);
    expect(unlocked(game)).toEqual(expect.arrayContaining(['ch0-04', 'eng-03', 'eng-05']));
    expect(unlocked(game)).not.toContain('ch4-02');
  });

  it('unlocks ch4-02 for a benchmark passed in Chapter 4', () => {
    const game = createFullGame(7, CONTENT, testOptions);
    command(game, { type: 'dev/enable' });
    command(game, { type: 'dev/jumpToEra', eraId: 'ch4-g1' });
    command(game, { type: 'dev/addResources', cash: 100_000 });
    for (const [id, y] of [['ch4-campus-pdu', 0], ['ch4-multicore-cpu', 1]] as const) {
      command(game, { type: 'dev/unlockModule', id });
      command(game, { type: 'hw/place', defId: id, x: 0, y });
    }
    command(game, { type: 'dev/freezeHeat', enabled: true });
    command(game, { type: 'net/autoRouteAll' });
    certify(game, 'ch0-g1-peak', 15);
    expect(unlocked(game)).toContain('ch4-02');
  });

  it('never grants rewards twice across repeated events, save/load and a fresh run carrying meta', () => {
    const game = createFullGame(7, CONTENT);
    command(game, { type: 'prologue/skip' });
    build(game);
    certify(game, 'ch0-g1-peak', 15);
    const restored = loadGame(game.snapshot(), CONTENT, createFullGameSystems(CONTENT));
    expect(restored.snapshot()).toBe(game.snapshot());
    const reset = createFullGame(8, CONTENT, { achievementMeta: readAchievementMeta(restored.getState())! });
    command(reset, { type: 'prologue/skip' });
    build(reset);
    for (const run of [restored, reset]) {
      const count = () => run.getState().eventLog.filter(({ kind }) => kind === 'achievement/unlocked').length;
      const before = count();
      certify(run, 'ch0-g1-peak', 15);
      expect(count()).toBe(before);
      expect(unlocked(run)).toEqual(unlocked(game));
    }
  });

  it('blocks new unlocks in ordinary dev saves', () => {
    const game = createFullGame(7, CONTENT);
    command(game, { type: 'prologue/skip' });
    build(game);
    command(game, { type: 'dev/enable' });
    certify(game, 'ch0-g1-peak', 15);
    expect(unlocked(game)).toEqual([]);
  });
});
