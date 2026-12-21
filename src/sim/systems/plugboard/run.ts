import { jackKinds } from './board';
import type { Cable, Digits, JackId, JackName, UnitId } from './board';
import type { Puzzle } from './puzzles';

export type Diagnosis = { step: number } & (
  | { kind: 'unconnected-jack'; key: 'plugboard.diagnosis.unconnected'; jack: JackId }
  | { kind: 'loop-without-exit'; key: 'plugboard.diagnosis.loop'; jack: JackId }
  | { kind: 'wrong-operand-order'; key: 'plugboard.diagnosis.notReady'; jack: JackId; source: JackId }
  | { kind: 'wrong-operand-order'; key: 'plugboard.diagnosis.reversed'; jack: JackId }
  | { kind: 'value-mismatch'; key: 'plugboard.diagnosis.mismatch' | 'plugboard.diagnosis.noPrint'; expected: readonly number[]; actual: number[] }
);

export interface PulseTrace {
  /** One-based printed row expected at this step, across all input cases. */
  step: number;
  from: JackId;
  to: JackId | null;
  reads: { jack: JackId; source: JackId; value: number }[];
  writes: Digits;
  printed?: number[];
}

export interface RunResult {
  printed: number[][];
  trace: PulseTrace[];
  diagnosis: Diagnosis | null;
}

/** A pulse reads the current values on its digit trunks before publishing any writes. */
export function runPuzzle(puzzle: Puzzle, cables: readonly Cable[]): RunResult {
  const cableInto = new Map(cables.map(({ from, to }) => [to, from]));
  const programTo = new Map(
    cables.filter(({ from }) => jackKinds[from.split('/')[1] as JackName] === 'program-out')
      .map(({ from, to }) => [from, to]),
  );
  const result: RunResult = { printed: [], trace: [], diagnosis: null };
  const fail = (diagnosis: Diagnosis): RunResult => ({ ...result, diagnosis });
  let step = 0;

  for (const input of puzzle.cases) {
    const digits = { ...input.initial };
    const sources = { ...puzzle.constants, ...input.inputs };

    for (let cycle = 0; cycle < puzzle.repeatCount; cycle++) {
      step++;
      const expected = input.expected[cycle] ?? [];
      const visited = new Set<JackId>();
      let from: JackId = 'initiator/start';
      let printed = false;

      while (true) {
        const to = programTo.get(from) ?? null;
        const pulse: PulseTrace = { step, from, to, reads: [], writes: {} };
        result.trace.push(pulse);
        if (to === null) {
          return fail({ step, kind: 'unconnected-jack', key: 'plugboard.diagnosis.unconnected', jack: from });
        }
        if (visited.has(to)) {
          return fail({ step, kind: 'loop-without-exit', key: 'plugboard.diagnosis.loop', jack: to });
        }
        visited.add(to);

        const [unit, action] = to.split('/') as [UnitId, JackName];
        if (action === 'repeat') break;
        from = `${unit}/next`;
        if (action === 'send') {
          for (const [jack, value] of Object.entries(sources) as [JackId, number][]) {
            if (jack.startsWith(`${unit}/`)) pulse.writes[jack] = value;
          }
          Object.assign(digits, pulse.writes);
          continue;
        }

        const inputs = action === 'print'
          ? puzzle.units.printer?.filter((name) => jackKinds[name] === 'digit-in') ?? []
          : ['left', 'right'] as const;
        for (const name of inputs) {
          const jack: JackId = `${unit}/${name}`;
          const source = cableInto.get(jack);
          if (source === undefined) {
            return fail({ step, kind: 'unconnected-jack', key: 'plugboard.diagnosis.unconnected', jack });
          }
          const value = digits[source];
          if (value === undefined) {
            return fail({ step, kind: 'wrong-operand-order', key: 'plugboard.diagnosis.notReady', jack, source });
          }
          pulse.reads.push({ jack, source, value });
        }

        const values = pulse.reads.map(({ value }) => value);
        if (action === 'print') {
          pulse.printed = values;
          result.printed.push(values);
          printed = true;
          if (values.length !== expected.length || values.some((value, i) => value !== expected[i])) {
            const subtraction = puzzle.subtraction;
            if (subtraction) {
              const { unit, leftSource, rightSource } = subtraction;
              const jack = `${unit}/subtract` as const;
              if (visited.has(jack) && cableInto.get(`${unit}/left`) === rightSource
                && cableInto.get(`${unit}/right`) === leftSource) {
                return fail({ step, kind: 'wrong-operand-order', key: 'plugboard.diagnosis.reversed', jack });
              }
            }
            return fail({ step, kind: 'value-mismatch', key: 'plugboard.diagnosis.mismatch', expected, actual: values });
          }
          if (!puzzle.units.printer?.includes('next')) break;
        } else {
          const [left, right] = values as [number, number];
          const value = action === 'add' ? left + right : action === 'subtract' ? left - right : left * right;
          digits[`${unit}/value`] = value;
          pulse.writes[`${unit}/value`] = value;
        }
      }

      if (!printed) {
        return fail({ step, kind: 'value-mismatch', key: 'plugboard.diagnosis.noPrint', expected, actual: [] });
      }
    }
  }
  return result;
}
