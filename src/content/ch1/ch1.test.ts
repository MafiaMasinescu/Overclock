import { expect, it } from 'vitest';
import { loadContent } from '..';
import { createFullGame } from '../../sim';
import { readTaskState } from '../../sim/systems/tasks';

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
