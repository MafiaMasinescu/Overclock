import { expect, it } from 'vitest';
import { CHAPTERS, ERAS } from './campaign';

it('every era at 1x spans its target minutes', () => {
  for (const e of ERAS) {
    const seconds = ((e.endYear - e.startYear + 1) * 365) / e.daysPerSecond;
    expect(Math.abs(seconds / 60 - e.targetMinutes) / e.targetMinutes).toBeLessThan(0.01);
  }
});

it('chapters have 3-5 generations, epilog exactly 1, prolog none', () => {
  for (const c of CHAPTERS) {
    const edge = c.index === -1 || c.index === 8;
    if (c.index === -1) expect(c.generations.length).toBe(0);
    else if (c.index === 8) expect(c.generations.length).toBe(1);
    if (!edge) {
      expect(c.generations.length).toBeGreaterThanOrEqual(3);
      expect(c.generations.length).toBeLessThanOrEqual(5);
    }
  }
});
