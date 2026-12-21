import { expect, it } from 'vitest';
import { CH6_ENCYCLOPEDIA, CONTENT, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';

const inChapterSix = ({ id }: { id: string }) => id.startsWith('ch6-');

it('registers valid Chapter 6 content and Romanian text', () => {
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(inChapterSix)).toHaveLength(18);
  expect(CONTENT.tasks.filter(inChapterSix)).toHaveLength(20);
  expect(CONTENT.research.filter(inChapterSix)).toHaveLength(26);
  expect(CONTENT.events.filter(inChapterSix)).toHaveLength(9);
  expect(CONTENT.goals?.filter(({ eraId }) => eraId.startsWith('ch6-'))).toHaveLength(4);
  expect(CH6_ENCYCLOPEDIA).toHaveLength(25);

  const keys = [
    ...REQUIRED_KEYS.filter((key) => key.includes('.ch6.')),
    ...CH6_ENCYCLOPEDIA.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]),
  ];
  expect(keys).toHaveLength(232);
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('replaces Chapter 0 offers with every first-era Chapter 6 task after a dev jump', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  game.advance(100);
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-ballistic-tables');

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch6-g1' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('ch6-g1');
  const offeredIds = readTaskState(game.getState())?.offers.map(({ taskId }) => taskId).sort();
  const firstEraIds = CONTENT.tasks.filter(({ eraRange }) => eraRange.from === 'ch6-g1').map(({ id }) => id).sort();
  expect(firstEraIds).toHaveLength(4);
  expect(offeredIds).toEqual(firstEraIds);
});
