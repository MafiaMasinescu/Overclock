import { expect, it } from 'vitest';
import { CH5_ENCYCLOPEDIA, CONTENT, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';

const inChapterFive = ({ id }: { id: string }) => id.startsWith('ch5-');

it('registers valid Chapter 5 content with Romanian text and civil research evidence', () => {
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(inChapterFive)).toHaveLength(18);
  expect(CONTENT.tasks.filter(inChapterFive)).toHaveLength(22);
  expect(CONTENT.research.filter(inChapterFive)).toHaveLength(26);
  expect(CONTENT.events.filter(inChapterFive)).toHaveLength(9);
  expect(CONTENT.goals?.filter(({ eraId }) => eraId.startsWith('ch5-'))).toHaveLength(4);
  expect(CH5_ENCYCLOPEDIA).toHaveLength(25);

  const keys = [
    ...REQUIRED_KEYS.filter((key) => key.includes('.ch5.')),
    ...CH5_ENCYCLOPEDIA.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]),
  ];
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('replaces Chapter 0 offers with Chapter 5 offers after a dev jump', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  game.advance(100);
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-ballistic-tables');

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch5-g1' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('ch5-g1');
  const offers = readTaskState(game.getState())?.offers ?? [];
  const firstEraTasks = CONTENT.tasks.filter(({ eraRange }) => eraRange.from === 'ch5-g1');
  expect(offers).toHaveLength(4);
  for (const { taskId } of offers) {
    expect(firstEraTasks.map(({ id }) => id)).toContain(taskId);
  }
});
