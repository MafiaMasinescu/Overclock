import { expect, it } from 'vitest';
import { CH2_ENCYCLOPEDIA, CONTENT, REQUIRED_KEYS, loadContent, validateContent } from '..';
import { ro } from '../../i18n/ro';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';

it('registers valid Chapter 2 content with Romanian text', () => {
  const isChapterTwo = ({ id }: { id: string }) => id.startsWith('ch2-');
  expect(validateContent(CONTENT)).toEqual([]);
  expect(CONTENT.modules.filter(isChapterTwo)).toHaveLength(19);
  expect(CONTENT.tasks.filter(isChapterTwo)).toHaveLength(20);
  expect(CONTENT.research.filter(isChapterTwo)).toHaveLength(26);
  expect(CONTENT.events.filter(isChapterTwo)).toHaveLength(9);
  expect(CONTENT.goals?.filter(({ eraId }) => eraId.startsWith('ch2-'))).toHaveLength(5);
  expect(CH2_ENCYCLOPEDIA).toHaveLength(25);
  const keys = [
    ...REQUIRED_KEYS.filter((key) => key.includes('.ch2.')),
    ...CH2_ENCYCLOPEDIA.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]),
  ];
  for (const key of keys) {
    expect(ro[key as keyof typeof ro], key).toBeTruthy();
  }
});

it('replaces Chapter 0 offers after jumping to the first era of Chapter 2', () => {
  const game = createFullGame(7, loadContent());
  expect(game.dispatch({ type: 'dev/enable' })).toEqual({ ok: true });
  expect(game.dispatch({ type: 'prologue/skip' })).toEqual({ ok: true });
  game.advance(100);
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId)).toContain('ch0-ballistic-tables');

  expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'ch2-g1' })).toEqual({ ok: true });
  game.advance(100);
  expect(game.getState().calendar.eraId).toBe('ch2-g1');
  expect(readTaskState(game.getState())?.offers.map(({ taskId }) => taskId).sort()).toEqual([
    'ch2-dram-refresh-test',
    'ch2-floppy-software-load',
    'ch2-guidance-microcode',
    'ch2-industrial-controller',
  ]);
});
