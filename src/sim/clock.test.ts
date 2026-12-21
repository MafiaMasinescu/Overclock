import { describe, expect, it } from 'vitest';
import { stepClock } from './clock';
import { testContent } from './testkit';
import { createInitialState } from './state';
import type { SimContext } from './systems';

function setup() {
  const state = createInitialState(1, testContent);
  const events: string[] = [];
  const ctx: SimContext = { content: testContent, emit: (kind) => events.push(kind) };
  return { state, ctx, events };
}

describe('stepClock', () => {
  it('advances days by daysPerSecond * dt', () => {
    const { state, ctx } = setup();
    stepClock(state, ctx, 0.1);
    expect(state.calendar.dayOfYear).toBeCloseTo(1 + 7.3);
    expect(state.calendar.year).toBe(1946);
  });

  it('rolls the year over, even across several years in one step', () => {
    const { state, ctx } = setup();
    state.calendar.dayOfYear = 364;
    stepClock(state, ctx, 0.1);
    expect(state.calendar.year).toBe(1947);
    expect(state.calendar.dayOfYear).toBeGreaterThanOrEqual(1);
    expect(state.calendar.dayOfYear).toBeLessThan(366);
    stepClock(state, ctx, 100);
    expect(state.calendar.year).toBe(1967);
    expect(state.calendar.dayOfYear).toBeCloseTo(6.3);
  });

  it('emits era-overdue once after endYear and stays in the era', () => {
    const { state, ctx, events } = setup();
    state.calendar.year = 1950;
    state.calendar.dayOfYear = 360;
    stepClock(state, ctx, 0.1);
    expect(state.calendar.year).toBe(1951);
    expect(state.calendar.eraId).toBe('e1');
    expect(events).toEqual(['calendar/era-overdue']);
    for (let i = 0; i < 100; i++) stepClock(state, ctx, 0.1);
    expect(events).toEqual(['calendar/era-overdue']);
    expect(state.calendar.eraId).toBe('e1');
  });
});
