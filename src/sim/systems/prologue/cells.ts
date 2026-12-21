import { PROLOGUE_TUNING } from './tuning';
import type { ContractState, StageId } from './types';

/** Cell bit layout. Status uses the two low bits. */
export const PENDING = 0;
export const WORKING = 1;
export const DONE = 2;
export const STATUS_MASK = 3;
/** The cell itself was computed wrongly. */
export const ERR = 4;
/** The cell's value is wrong: its own error or one inherited from a cell it depends on. */
export const BAD = 8;
/** Passed a check (rightly or not). */
export const CHECKED = 16;
/** An error was caught earlier: this cell must be redone (shown red until it is). */
export const REDO = 32;
/** A checker is checking it right now. */
export const CHECK_CLAIM = 64;

export type CellRef = readonly [row: number, stageIndex: number];

export const status = (v: number): number => v & STATUS_MASK;

export function getCell(c: ContractState, row: number, k: number): number {
  return c.cells[row]?.[k] ?? PENDING;
}

export function setCell(c: ContractState, row: number, k: number, value: number): void {
  const r = c.cells[row];
  if (r) r[k] = value;
}

export const isChained = (stage: StageId): boolean => PROLOGUE_TUNING.stages[stage].chained;

export function makeCells(rows: number, stageCount: number): number[][] {
  return Array.from({ length: rows }, () => new Array<number>(stageCount).fill(PENDING));
}

/** The cells a cell needs finished before it can start: the previous stage of its row and, for chained stages, the row above. */
export function depsOf(stages: readonly StageId[], row: number, k: number): CellRef[] {
  const out: CellRef[] = [];
  if (k > 0) out.push([row, k - 1]);
  const stage = stages[k];
  if (stage && isChained(stage) && row > 0) out.push([row - 1, k]);
  return out;
}

export function dependentsOf(stages: readonly StageId[], rows: number, row: number, k: number): CellRef[] {
  const out: CellRef[] = [];
  if (k + 1 < stages.length) out.push([row, k + 1]);
  const stage = stages[k];
  if (stage && isChained(stage) && row + 1 < rows) out.push([row + 1, k]);
  return out;
}

export function depsDone(c: ContractState, stages: readonly StageId[], row: number, k: number): boolean {
  return depsOf(stages, row, k).every(([r, s]) => status(getCell(c, r, s)) === DONE);
}

export function depsBad(c: ContractState, stages: readonly StageId[], row: number, k: number): boolean {
  return depsOf(stages, row, k).some(([r, s]) => (getCell(c, r, s) & BAD) !== 0);
}

/** Lowest row whose cell at stage index `k` is pending and startable, or -1. */
export function findReadyCell(c: ContractState, stages: readonly StageId[], k: number): number {
  for (let row = 0; row < c.rows; row++) {
    if (status(getCell(c, row, k)) === PENDING && depsDone(c, stages, row, k)) return row;
  }
  return -1;
}

/** Lowest row with a finished, unchecked, unclaimed cell at stage index `k`, or -1. */
export function findUncheckedCell(c: ContractState, k: number): number {
  for (let row = 0; row < c.rows; row++) {
    const v = getCell(c, row, k);
    if (status(v) === DONE && (v & (CHECKED | CHECK_CLAIM)) === 0) return row;
  }
  return -1;
}

const key = (stageCount: number, row: number, k: number): number => row * stageCount + k;

/** Cells with their own error among everything the given cell (transitively) depends on, itself included. */
export function collectRoots(c: ContractState, stages: readonly StageId[], row: number, k: number): CellRef[] {
  const seen = new Set<number>([key(stages.length, row, k)]);
  const queue: CellRef[] = [[row, k]];
  const roots: CellRef[] = [];
  while (queue.length > 0) {
    const [r, s] = queue.shift() as CellRef;
    if ((getCell(c, r, s) & ERR) !== 0) roots.push([r, s]);
    for (const dep of depsOf(stages, r, s)) {
      const id = key(stages.length, dep[0], dep[1]);
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(dep);
      }
    }
  }
  return roots;
}

/** The given cells plus everything that (transitively) depends on them. */
export function forwardClosure(c: ContractState, stages: readonly StageId[], from: readonly CellRef[]): CellRef[] {
  const seen = new Set<number>();
  const queue: CellRef[] = [];
  const out: CellRef[] = [];
  for (const ref of from) {
    const id = key(stages.length, ref[0], ref[1]);
    if (!seen.has(id)) {
      seen.add(id);
      queue.push(ref);
    }
  }
  while (queue.length > 0) {
    const ref = queue.shift() as CellRef;
    out.push(ref);
    for (const next of dependentsOf(stages, c.rows, ref[0], ref[1])) {
      const id = key(stages.length, next[0], next[1]);
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(next);
      }
    }
  }
  return out;
}

/**
 * Inserts a stage column before index `at`. `done(row)` says whether the new cell of that row counts as finished
 * (rows that are already past this point must not be sent back).
 */
export function insertStageColumn(c: ContractState, at: number, done: (row: number) => boolean): void {
  for (let row = 0; row < c.rows; row++) {
    const cells = c.cells[row];
    if (cells) cells.splice(at, 0, done(row) ? DONE : PENDING);
  }
}

/** Rows whose last stage is finished and checked. */
export function rowsVerified(c: ContractState, lastIndex: number): number {
  let n = 0;
  for (let row = 0; row < c.rows; row++) {
    const v = getCell(c, row, lastIndex);
    if (status(v) === DONE && (v & CHECKED) !== 0) n += 1;
  }
  return n;
}

export function rowsBad(c: ContractState, lastIndex: number): number {
  let n = 0;
  for (let row = 0; row < c.rows; row++) if ((getCell(c, row, lastIndex) & BAD) !== 0) n += 1;
  return n;
}

export type CellKind = 'pending' | 'working' | 'done' | 'redo' | 'verified';

/** What the player may see of a cell: hidden errors are never revealed, only caught ones (`redo`). */
export function cellKind(v: number): CellKind {
  const s = status(v);
  if (s === DONE) return (v & CHECKED) !== 0 ? 'verified' : 'done';
  if (s === WORKING) return 'working';
  return (v & REDO) !== 0 ? 'redo' : 'pending';
}
