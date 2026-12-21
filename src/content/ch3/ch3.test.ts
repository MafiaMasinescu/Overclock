import { expect, it } from 'vitest';
import { CH3_ENCYCLOPEDIA, CONTENT, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';

it('registers valid Chapter 3 content with Romanian text', () => {
  const isChapterThree = ({ id }: { id: string }) => id.startsWith('ch3-');
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(isChapterThree)).toHaveLength(18);
  expect(CONTENT.tasks.filter(isChapterThree)).toHaveLength(21);
  expect(CONTENT.research.filter(isChapterThree)).toHaveLength(26);
  expect(CONTENT.events.filter(isChapterThree)).toHaveLength(9);
  expect(CONTENT.goals?.filter(({ eraId }) => eraId.startsWith('ch3-'))).toHaveLength(4);
  expect(CH3_ENCYCLOPEDIA).toHaveLength(25);

  const keys = [
    ...REQUIRED_KEYS.filter((key) => key.includes('.ch3.')),
    ...CH3_ENCYCLOPEDIA.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]),
  ];
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('replaces Chapter 0 offers with Chapter 3 offers after a dev jump', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  game.advance(100);
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-ballistic-tables');

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch3-g1' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('ch3-g1');
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId).sort()).toEqual([
    'ch3-cache-benchmark',
    'ch3-radar-sort',
    'ch3-sdram-controller',
    'ch3-traffic-control',
  ]);
});
