import { expect, it } from 'vitest';
import { nextFloat, nextInt } from './rng';

const make = (seed: number) => ({ rng: seed | 0 });

it('produces the same sequence for the same seed and different ones otherwise', () => {
  const a = make(42);
  const b = make(42);
  const c = make(43);
  const seqA = Array.from({ length: 20 }, () => nextFloat(a));
  const seqB = Array.from({ length: 20 }, () => nextFloat(b));
  const seqC = Array.from({ length: 20 }, () => nextFloat(c));
  expect(seqA).toEqual(seqB);
  expect(seqA).not.toEqual(seqC);
  expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
});

it('keeps its state in the object and resumes from it', () => {
  const a = make(7);
  nextFloat(a);
  const resumed = { rng: a.rng };
  expect(nextFloat(resumed)).toBe(nextFloat(a));
});

it('nextInt stays inside the inclusive range and hits both ends', () => {
  const s = make(1);
  const values = Array.from({ length: 500 }, () => nextInt(s, 3, 6));
  expect(Math.min(...values)).toBe(3);
  expect(Math.max(...values)).toBe(6);
});
