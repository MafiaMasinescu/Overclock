import type { CommandResult } from '../../commands';
import { integer, list, record, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { jackKinds } from './board';
import type { Cable, JackId, JackName, UnitId } from './board';
import type { plugboardKeys } from './keys';
import { puzzles } from './puzzles';
import type { Puzzle, PuzzleId } from './puzzles';
import { runPuzzle } from './run';
import type { RunResult } from './run';

export { jackKinds } from './board';
export type { Board, Cable, JackId, JackName, UnitId } from './board';
export { plugboardKeys } from './keys';
export { puzzles } from './puzzles';
export type { Puzzle, PuzzleId } from './puzzles';
export type { Diagnosis, PulseTrace, RunResult } from './run';

export type PlugboardCommand =
  | ({ type: 'plugboard/connect' } & Cable)
  | ({ type: 'plugboard/disconnect' } & Cable)
  | { type: 'plugboard/run' }
  | { type: 'plugboard/reset' };

export interface PlugboardState {
  puzzleIndex: number;
  cables: Cable[];
  solved: PuzzleId[];
  /** Kept on success so the UI can show the trace even when the next board opens. */
  lastRun: (RunResult & { puzzleId: PuzzleId }) | null;
}

function startingCables(puzzle: Puzzle): Cable[] {
  return puzzle.startingCables?.map((cable) => ({ ...cable })) ?? [];
}

function boardState(state: GameState): PlugboardState {
  return state.systems.plugboard as PlugboardState | undefined
    ?? { puzzleIndex: 0, cables: startingCables(puzzles[0]), solved: [], lastRun: null };
}

function findJack(puzzle: Puzzle, id: unknown) {
  if (typeof id !== 'string') return;
  const [unit, name] = id.split('/') as [UnitId, JackName];
  if (id === `${unit}/${name}` && Object.hasOwn(puzzle.units, unit) && puzzle.units[unit]?.includes(name)) {
    return { id: id as JackId, kind: jackKinds[name] };
  }
}

const ok: CommandResult = { ok: true };
const error = (key: keyof typeof plugboardKeys): CommandResult => ({ ok: false, error: key });

export const plugboardSystem: SimSystem = {
  id: 'plugboard',
  validateSave(state) {
    if (!Object.hasOwn(state.systems, 'plugboard')) return;
    const board = record(state.systems.plugboard, 'plugboard');
    const index = integer(board.puzzleIndex, 'plugboard.puzzleIndex', 0, puzzles.length - 1);
    const puzzle = puzzles[index]!;
    const solved = list(board.solved, 'plugboard.solved');
    requireSave((solved.length === index || (index === puzzles.length - 1 && solved.length === puzzles.length)) &&
      solved.every((id, i) => id === puzzles[i]?.id), 'plugboard.solved');
    for (const value of list(board.cables, 'plugboard.cables')) {
      const cable = record(value, 'plugboard cable');
      const from = findJack(puzzle, cable.from);
      const to = findJack(puzzle, cable.to);
      requireSave((from?.kind === 'program-out' && to?.kind === 'program-in') ||
        (from?.kind === 'digit-out' && to?.kind === 'digit-in'), 'plugboard cable endpoints');
    }
    if (board.lastRun !== null) {
      const run = record(board.lastRun, 'plugboard.lastRun');
      requireSave(puzzles.some(({ id }) => id === run.puzzleId), 'plugboard.lastRun.puzzleId');
      list(run.printed, 'plugboard.lastRun.printed');
      list(run.trace, 'plugboard.lastRun.trace');
      if (run.diagnosis !== null) record(run.diagnosis, 'plugboard.lastRun.diagnosis');
    }
  },
  step(state) {
    state.systems.plugboard ??= boardState(state);
  },
  commands: {
    'plugboard/connect': (state, cmd: { from: unknown; to: unknown }) => {
      const board = boardState(state);
      const puzzle = puzzles[board.puzzleIndex] ?? puzzles[0];
      const from = findJack(puzzle, cmd.from);
      const to = findJack(puzzle, cmd.to);
      if (!from || !to) return error('plugboard.error.unknownJack');
      const program = from.kind === 'program-out' && to.kind === 'program-in';
      if (!program && !(from.kind === 'digit-out' && to.kind === 'digit-in')) {
        return error('plugboard.error.incompatible');
      }
      if (board.cables.some((cable) => cable.to === to.id || (program && cable.from === from.id))) {
        return error('plugboard.error.occupied');
      }
      board.cables.push({ from: from.id, to: to.id });
      board.lastRun = null;
      state.systems.plugboard = board;
      return ok;
    },
    'plugboard/disconnect': (state, cmd: { from: unknown; to: unknown }) => {
      const board = boardState(state);
      const index = board.cables.findIndex(({ from, to }) => from === cmd.from && to === cmd.to);
      if (index === -1) return error('plugboard.error.noCable');
      board.cables.splice(index, 1);
      board.lastRun = null;
      state.systems.plugboard = board;
      return ok;
    },
    'plugboard/run': (state, _cmd, ctx) => {
      const board = boardState(state);
      const puzzle = puzzles[board.puzzleIndex] ?? puzzles[0];
      const result = runPuzzle(puzzle, board.cables);
      board.lastRun = { ...result, puzzleId: puzzle.id };
      state.systems.plugboard = board;
      if (result.diagnosis === null && !board.solved.includes(puzzle.id)) {
        board.solved.push(puzzle.id);
        const next = puzzles[board.puzzleIndex + 1];
        if (next) {
          board.puzzleIndex++;
          board.cables = startingCables(next);
        }
        ctx.emit('plugboard/solved', { puzzleId: puzzle.id });
        if (!next) ctx.emit('plugboard/all-solved');
      }
      return ok;
    },
    'plugboard/reset': (state) => {
      const board = boardState(state);
      board.cables = startingCables(puzzles[board.puzzleIndex] ?? puzzles[0]);
      board.lastRun = null;
      state.systems.plugboard = board;
      return ok;
    },
  },
};

/** Illustrative setup ranges. Contemporary ENIAC reports distinguish patching downtime from full changeovers. */
export function estimateRecabling(puzzleId: PuzzleId) {
  // https://archive.computerhistory.org/resources/text/Knuth_Don_X4100/PDF_index/k-8-pdf/k-8-r5372-ENIAC.pdf#page=6
  const estimates = {
    addition: { key: 'plugboard.history.hours', min: 1, max: 2 },
    integration: { key: 'plugboard.history.hours', min: 4, max: 8 },
    trajectory: { key: 'plugboard.history.days', min: 1, max: 2 },
  } as const;
  const { key, min, max } = estimates[puzzleId];
  return { key, params: { min, max } };
}
