import type { SimEra } from './content';
import type { SimContext } from './systems';
import type { GameState } from './state';

export const TICK_MS = 100;
export const TICK_SECONDS = TICK_MS / 1000;
export const DAYS_PER_YEAR = 365;

export function findEra(eras: readonly SimEra[], eraId: string): SimEra | undefined {
  return eras.find((era) => era.id === eraId);
}

export function findEraByYear(eras: readonly SimEra[], year: number): SimEra | undefined {
  return eras.find((era) => year >= era.startYear && year <= era.endYear);
}

/** Advances the calendar by `dt` sim seconds. Past `endYear` the calendar stays in the era and emits `calendar/era-overdue` once. */
export function stepClock(state: GameState, ctx: SimContext, dt: number): void {
  const era = findEra(ctx.content.eras, state.calendar.eraId);
  if (!era) throw new Error(`unknown era: ${state.calendar.eraId}`);
  const cal = state.calendar;

  cal.dayOfYear += era.daysPerSecond * dt;
  while (cal.dayOfYear >= DAYS_PER_YEAR + 1) {
    cal.dayOfYear -= DAYS_PER_YEAR;
    cal.year += 1;
  }

  if (cal.year > era.endYear && !cal.overdue) {
    cal.overdue = true;
    ctx.emit('calendar/era-overdue', { eraId: era.id, year: cal.year });
  }
}
