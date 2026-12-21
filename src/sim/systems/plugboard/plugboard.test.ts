import { describe, expect, it } from 'vitest';
import { createFullGame, createGame, loadGame } from '../../index';
import type { Engine } from '../../index';
import { testContent } from '../../testkit';
import { estimateRecabling, plugboardKeys, plugboardSystem, puzzles } from './index';
import type { JackId, PlugboardCommand, PlugboardState } from './index';

type Link = readonly [from: JackId, to: JackId];

const addition: readonly Link[] = [
  ['transmitter/a', 'A1/left'],
  ['transmitter/b', 'A1/right'],
  ['A1/value', 'printer/first'],
  ['A1/next', 'printer/print'],
];

const integration: readonly Link[] = [
  ['initiator/start', 'transmitter/send'],
  ['transmitter/next', 'functionTable/send'],
  ['functionTable/next', 'multiplier/multiply'],
  ['multiplier/next', 'A1/add'],
  ['A1/next', 'printer/print'],
  ['transmitter/v', 'multiplier/left'],
  ['functionTable/dt', 'multiplier/right'],
  ['transmitter/x', 'A1/left'],
  ['multiplier/value', 'A1/right'],
  ['A1/value', 'printer/first'],
];

const trajectory: readonly Link[] = [
  ['initiator/start', 'transmitter/send'],
  ['transmitter/next', 'functionTable/send'],
  ['functionTable/next', 'multiplier/multiply'],
  ['multiplier/next', 'A1/add'],
  ['A1/next', 'A2/subtract'],
  ['A2/next', 'printer/print'],
  ['printer/next', 'initiator/repeat'],
  ['A2/value', 'multiplier/left'],
  ['transmitter/dt', 'multiplier/right'],
  ['A1/value', 'A1/left'],
  ['multiplier/value', 'A1/right'],
  ['A2/value', 'A2/left'],
  ['functionTable/gravityStep', 'A2/right'],
  ['A1/value', 'printer/first'],
  ['A2/value', 'printer/second'],
];

function state(game: Engine): PlugboardState {
  return game.getState().systems.plugboard as PlugboardState;
}

function dispatch(game: Engine, command: PlugboardCommand) {
  expect(game.dispatch(command)).toEqual({ ok: true });
}

function wire(game: Engine, links: readonly Link[]) {
  for (const [from, to] of links) dispatch(game, { type: 'plugboard/connect', from, to });
}

function run(game: Engine) {
  dispatch(game, { type: 'plugboard/run' });
  return state(game).lastRun;
}

function gameAt(puzzleIndex = 0): Engine {
  const game = createGame(1946, testContent, [plugboardSystem]);
  for (const links of [addition, integration].slice(0, puzzleIndex)) {
    wire(game, links);
    expect(run(game)?.diagnosis).toBeNull();
  }
  return game;
}

describe('plugboard', () => {
  it('starts the Chapter 0 calendar only after the final board is solved in a full game', () => {
    const game = createFullGame(1946, testContent);
    const entryDate = { ...game.getState().calendar };
    for (let i = 0; i < 25; i++) game.advance(30_000);
    expect(game.getState().calendar).toEqual(entryDate);
    expect(game.getState().systems.hardware).toBeUndefined();
    for (const links of [addition, integration, trajectory]) {
      wire(game, links);
      expect(run(game)?.diagnosis).toBeNull();
      expect(game.getState().calendar).toEqual(entryDate);
    }
    expect(game.dispatch({ type: 'plugboard/run' }).ok).toBe(false);
    game.advance(100);
    expect(game.getState().calendar.dayOfYear).toBeGreaterThan(1);
    expect(game.getState().systems.hardware).toBeDefined();
  });

  it('initializes the tutorial through the sim system tick', () => {
    const game = gameAt();
    game.advance(100);
    expect(state(game)).toEqual({
      puzzleIndex: 0, cables: puzzles[0].startingCables, solved: [], lastRun: null,
    });
  });

  it.each([
    { index: 0, links: addition, id: 'addition', rows: [[5], [3]] },
    { index: 1, links: integration, id: 'integration', rows: [[7], [9]] },
    { index: 2, links: trajectory, id: 'trajectory', rows: [[6, 7], [9.5, 2], [10.5, -3], [10, -1], [9.5, -6], [6.5, -11]] },
  ])('solves $id and advances the prologue progress', ({ index, links, id, rows }) => {
    const game = gameAt(index);
    wire(game, links);
    expect(run(game)).toMatchObject({ puzzleId: id, diagnosis: null, printed: rows });
    expect(state(game).solved).toHaveLength(index + 1);
    expect(state(game).puzzleIndex).toBe(Math.min(index + 1, 2));
    const events = game.getState().eventLog;
    expect(events).toContainEqual({ kind: 'plugboard/solved', tick: 0, data: { puzzleId: id } });
    expect(events.filter(({ kind }) => kind === 'plugboard/all-solved')).toHaveLength(index === 2 ? 1 : 0);
    if (index === 2) {
      expect(state(game).lastRun?.trace.filter(({ to }) => to === 'initiator/repeat')).toHaveLength(rows.length);
      run(game);
      expect(events.filter(({ kind }) => kind === 'plugboard/solved')).toHaveLength(3);
      expect(events.filter(({ kind }) => kind === 'plugboard/all-solved')).toHaveLength(1);
    }
  });

  it('validates cable type, direction, availability and occupied jacks', () => {
    const game = gameAt();
    const connect = (from: string, to: string) => game.dispatch({ type: 'plugboard/connect', from, to });
    expect(connect('multiplier/value', 'A1/left')).toEqual({ ok: false, error: 'plugboard.error.unknownJack' });
    expect(connect('A1/left', 'transmitter/a')).toEqual({ ok: false, error: 'plugboard.error.incompatible' });
    expect(connect('transmitter/a', 'printer/print')).toEqual({ ok: false, error: 'plugboard.error.incompatible' });
    expect(connect('initiator/start', 'printer/print')).toEqual({ ok: false, error: 'plugboard.error.occupied' });
    wire(game, [['transmitter/a', 'A1/left'], ['transmitter/a', 'A1/right']]);
    expect(connect('transmitter/b', 'A1/left')).toEqual({ ok: false, error: 'plugboard.error.occupied' });
    expect(game.dispatch({ type: 'plugboard/disconnect', from: 'transmitter/b', to: 'A1/left' }))
      .toEqual({ ok: false, error: 'plugboard.error.noCable' });
    expect(state(game).cables).toHaveLength(4);
  });

  it('reports an unplugged digit input and keeps the failed pulse in the trace', () => {
    const game = gameAt();
    wire(game, [['transmitter/a', 'A1/left']]);
    const result = run(game);
    expect(result?.diagnosis).toMatchObject({ kind: 'unconnected-jack', step: 1, jack: 'A1/right' });
    expect(result?.trace.at(-1)).toMatchObject({
      to: 'A1/add', reads: [{ jack: 'A1/left', source: 'transmitter/a', value: 2 }],
    });
  });

  it('reports an unplugged program output even after printing the first trajectory row', () => {
    const game = gameAt(2);
    wire(game, trajectory.filter(([from]) => from !== 'printer/next'));
    expect(run(game)).toMatchObject({
      printed: [[6, 7]],
      diagnosis: { kind: 'unconnected-jack', step: 1, jack: 'printer/next' },
    });
  });

  it('detects an unbounded program loop despite valid digit wiring', () => {
    const game = gameAt();
    wire(game, [...addition.slice(0, 3), ['A1/next', 'A1/subtract']]);
    const result = run(game);
    expect(result?.diagnosis).toMatchObject({ kind: 'loop-without-exit', step: 1, jack: 'A1/subtract' });
    expect(result?.trace.map(({ to }) => to)).toEqual(['transmitter/send', 'A1/add', 'A1/subtract', 'A1/subtract']);
  });

  it('reports a checked repeat that bypasses the printer as a missing row', () => {
    const game = gameAt(2);
    wire(game, [['initiator/start', 'initiator/repeat']]);
    expect(run(game)?.diagnosis).toMatchObject({ kind: 'value-mismatch', step: 1, key: 'plugboard.diagnosis.noPrint' });
  });

  it('reports an operand read before its producer has run', () => {
    const game = gameAt(1);
    wire(game, [
      ...integration.filter(([from]) => from !== 'functionTable/next' && from !== 'multiplier/next'),
      ['functionTable/next', 'A1/add'],
    ]);
    expect(run(game)?.diagnosis).toMatchObject({
      kind: 'wrong-operand-order', step: 1, jack: 'A1/right', source: 'multiplier/value',
    });
  });

  it('reports swapped subtraction operands', () => {
    const game = gameAt(2);
    wire(game, trajectory.map(([from, to]) => [
      from, to === 'A2/left' ? 'A2/right' : to === 'A2/right' ? 'A2/left' : to,
    ]));
    expect(run(game)?.diagnosis).toMatchObject({
      kind: 'wrong-operand-order', key: 'plugboard.diagnosis.reversed', step: 1, jack: 'A2/subtract',
    });
  });

  it('reports the first mismatching row after a correct print', () => {
    const game = gameAt(2);
    // Print the current displacement. It equals the position only for the first row.
    wire(game, trajectory.map(([from, to]) => [to === 'printer/first' ? 'multiplier/value' : from, to]));
    expect(run(game)).toMatchObject({
      printed: [[6, 7], [3.5, 2]],
      diagnosis: { kind: 'value-mismatch', step: 2, expected: [9.5, 2], actual: [3.5, 2] },
    });
  });

  it('produces the same trace after a save round-trip and with reversed cable insertion order', () => {
    const first = gameAt(2);
    wire(first, trajectory);
    const loaded = loadGame(first.snapshot(), testContent, [plugboardSystem]);
    const reversed = gameAt(2);
    wire(reversed, [...trajectory].reverse());
    const result = run(first);
    expect(run(loaded)).toEqual(result);
    expect(run(reversed)).toEqual(result);
    expect(run(first)).toEqual(result);
  });

  it('resets the current wiring and trace while keeping earned progress', () => {
    const game = gameAt();
    dispatch(game, { type: 'plugboard/disconnect', from: 'initiator/start', to: 'transmitter/send' });
    expect(run(game)?.diagnosis).toMatchObject({ jack: 'initiator/start' });
    dispatch(game, { type: 'plugboard/reset' });
    expect(state(game)).toMatchObject({ cables: puzzles[0].startingCables, lastRun: null });
    wire(game, addition);
    expect(run(game)?.diagnosis).toBeNull();
    wire(game, integration);
    dispatch(game, { type: 'plugboard/reset' });
    expect(state(game)).toEqual({ puzzleIndex: 1, cables: [], solved: ['addition'], lastRun: null });
  });

  it('provides Romanian text for the history estimates and puzzle copy', () => {
    for (const puzzle of puzzles) {
      const { key, params } = estimateRecabling(puzzle.id);
      expect(plugboardKeys[key]).toContain('{min}');
      expect(params.max).toBeGreaterThan(params.min);
      for (const copy of [puzzle.titleKey, puzzle.formulaKey, puzzle.hintKey]) expect(plugboardKeys[copy]).toBeTruthy();
    }
    expect(estimateRecabling('trajectory').key).toBe('plugboard.history.days');
  });
});
