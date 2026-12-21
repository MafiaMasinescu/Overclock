import { expect, it } from 'vitest';
import { stepClock, TICK_SECONDS } from '../sim/clock';
import { CHAPTERS, ERAS } from './campaign';

/** Sim ticks that stepClock needs, from the era's first day at 1x, before the era is overdue. */
function ticksUntilOverdue(eraId: string): number {
  const era = ERAS.find((e) => e.id === eraId);
  if (!era) throw new Error(`unknown era ${eraId}`);
  // Only the fields stepClock reads: the calendar and the era list it looks the era up in.
  const state = { calendar: { eraId, year: era.startYear, dayOfYear: 1, overdue: false } };
  const ctx = { content: { eras: [era] }, emit: () => {} };
  for (let tick = 1; tick <= 100_000; tick += 1) {
    stepClock(state as Parameters<typeof stepClock>[0], ctx as unknown as Parameters<typeof stepClock>[1], TICK_SECONDS);
    if (state.calendar.overdue) return tick;
  }
  throw new Error(`era ${eraId} never becomes overdue`);
}

it('every era is consumed in exactly round(targetMinutes x 600) ticks, not one tick late', () => {
  for (const e of ERAS) {
    expect(ticksUntilOverdue(e.id), e.id).toBe(Math.round(e.targetMinutes * 600));
  }
});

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
