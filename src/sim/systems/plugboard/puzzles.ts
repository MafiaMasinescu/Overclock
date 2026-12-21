import { accumulatorJacks } from './board';
import type { Board, Cable, Digits, JackId, UnitId } from './board';

export type PuzzleId = 'addition' | 'integration' | 'trajectory';

interface PuzzleCase {
  inputs: Digits;
  initial?: Digits;
  expected: readonly (readonly number[])[];
}

export interface Puzzle {
  id: PuzzleId;
  titleKey: `plugboard.puzzle.${PuzzleId}.title`;
  formulaKey: `plugboard.puzzle.${PuzzleId}.formula`;
  hintKey: `plugboard.puzzle.${PuzzleId}.hint`;
  units: Board;
  startingCables?: readonly Cable[];
  constants?: Digits;
  repeatCount: number;
  cases: readonly PuzzleCase[];
  subtraction?: { unit: UnitId; leftSource: JackId; rightSource: JackId };
}

export const puzzles: readonly [Puzzle, ...Puzzle[]] = [
  {
    id: 'addition',
    titleKey: 'plugboard.puzzle.addition.title',
    formulaKey: 'plugboard.puzzle.addition.formula',
    hintKey: 'plugboard.puzzle.addition.hint',
    units: {
      initiator: ['start'],
      transmitter: ['send', 'a', 'b', 'next'],
      A1: accumulatorJacks,
      printer: ['print', 'first'],
    },
    startingCables: [
      { from: 'initiator/start', to: 'transmitter/send' },
      { from: 'transmitter/next', to: 'A1/add' },
    ],
    repeatCount: 1,
    cases: [
      { inputs: { 'transmitter/a': 2, 'transmitter/b': 3 }, expected: [[5]] },
      { inputs: { 'transmitter/a': 7, 'transmitter/b': -4 }, expected: [[3]] },
    ],
  },
  {
    id: 'integration',
    titleKey: 'plugboard.puzzle.integration.title',
    formulaKey: 'plugboard.puzzle.integration.formula',
    hintKey: 'plugboard.puzzle.integration.hint',
    units: {
      initiator: ['start'],
      transmitter: ['send', 'x', 'v', 'next'],
      functionTable: ['send', 'dt', 'next'],
      multiplier: ['multiply', 'left', 'right', 'value', 'next'],
      A1: accumulatorJacks,
      printer: ['print', 'first'],
    },
    constants: { 'functionTable/dt': 0.5 },
    repeatCount: 1,
    cases: [
      { inputs: { 'transmitter/x': 4, 'transmitter/v': 6 }, expected: [[7]] },
      { inputs: { 'transmitter/x': 10, 'transmitter/v': -2 }, expected: [[9]] },
    ],
  },
  {
    id: 'trajectory',
    titleKey: 'plugboard.puzzle.trajectory.title',
    formulaKey: 'plugboard.puzzle.trajectory.formula',
    hintKey: 'plugboard.puzzle.trajectory.hint',
    units: {
      initiator: ['start', 'repeat'],
      transmitter: ['send', 'dt', 'next'],
      functionTable: ['send', 'gravityStep', 'next'],
      multiplier: ['multiply', 'left', 'right', 'value', 'next'],
      A1: accumulatorJacks,
      A2: accumulatorJacks,
      A3: accumulatorJacks,
      A4: accumulatorJacks,
      printer: ['print', 'first', 'second', 'next'],
    },
    constants: { 'functionTable/gravityStep': 5 },
    repeatCount: 3,
    cases: [
      {
        inputs: { 'transmitter/dt': 0.5 },
        initial: { 'A1/value': 0, 'A2/value': 12 },
        expected: [[6, 7], [9.5, 2], [10.5, -3]],
      },
      {
        inputs: { 'transmitter/dt': 0.5 },
        initial: { 'A1/value': 8, 'A2/value': 4 },
        expected: [[10, -1], [9.5, -6], [6.5, -11]],
      },
    ],
    subtraction: { unit: 'A2', leftSource: 'A2/value', rightSource: 'functionTable/gravityStep' },
  },
];
