import { expect, it } from 'vitest';
import { CONTENT, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';
import { CH1_ENCYCLOPEDIA } from './encyclopedia';

it('registers valid Chapter 1 content with Romanian text', () => {
  const isChapterOne = ({ id }: { id: string }) => id.startsWith('ch1-');
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(isChapterOne)).toHaveLength(16);
  expect(CONTENT.tasks.filter(isChapterOne)).toHaveLength(18);
  expect(CONTENT.research.filter(isChapterOne)).toHaveLength(24);
  expect(CONTENT.research.find(({ id }) => id === 'ch1-if-then-automation')?.effects).toEqual([
    { type: 'unlockFeature', feature: 'automation-rules' },
  ]);
  expect(CONTENT.events.filter(isChapterOne)).toHaveLength(8);
  expect(CONTENT.goals?.filter(({ eraId }) => eraId.startsWith('ch1-'))).toHaveLength(4);
  expect(CH1_ENCYCLOPEDIA).toHaveLength(25);
  const keys = [
    ...REQUIRED_KEYS.filter((key) => key.includes('.ch1.')),
    ...CH1_ENCYCLOPEDIA.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]),
  ];
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('replaces Chapter 0 offers when jumping to the first era of Chapter 1', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  game.advance(100);
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-ballistic-tables');

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch1-g1' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('ch1-g1');
  const offers = readTaskState(game.getState())?.offers.map(({ taskId }) => taskId);
  expect(offers).toEqual(expect.arrayContaining([
    'ch1-sage-radar-plot', 'ch1-air-traffic-correlation', 'ch1-core-plane-endurance', 'ch1-payroll-batch-close',
  ]));
  expect(offers).toHaveLength(4);
});

it('completes the opening civil project in 30 to 60 seconds at 1x', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch1-g1' })).toEqual({ ok: true });
  for (const [defId, x, y, rot] of [
    ['ch0-regulated-supply', 1, 1, 0],
    ['ch1-discrete-transistor-bank', 0, 0, 0],
    ['ch0-drum', 2, 0, 3],
  ] as const) {
    expect(game.dispatch({ type: 'hw/place', defId, x, y, rot })).toEqual({ ok: true });
  }
  expect(game.dispatch({ type: 'net/autoRouteAll' })).toEqual({ ok: true });
  game.advance(100);

  const taskId = 'ch1-air-traffic-correlation';
  expect(game.getState().speed).toBe(1);
  expect(game.dispatch({ type: 'task/accept', taskId })).toEqual({ ok: true });
  const start = game.getState().tick;
  for (let ticks = 0; ticks < 600 && !readTaskState(game.getState())?.completed.includes(taskId); ticks++) {
    game.advance(100);
  }
  expect(readTaskState(game.getState())?.completed).toContain(taskId);
  expect((game.getState().tick - start) / 10).toBeGreaterThanOrEqual(30);
});
