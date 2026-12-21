import type { SimContent } from './content';
import { SIM_VERSION } from './version';
import { seedToRngState } from './rng';

export const EVENT_LOG_LIMIT = 200;

export interface GameEvent {
  tick: number;
  kind: string;
  data: unknown;
}

export interface Calendar {
  eraId: string;
  year: number;
  /** 1-based, fractional, always in [1, 366). */
  dayOfYear: number;
  /** True once `calendar/era-overdue` has been emitted for the current era. */
  overdue: boolean;
}

/** Plain JSON-serializable game state: no classes, Maps or functions. */
export interface GameState {
  version: number;
  seed: number;
  rng: number;
  tick: number;
  simSeconds: number;
  calendar: Calendar;
  speed: number;
  paused: boolean;
  resources: { cash: number; researchData: number; reputation: number };
  flags: { dev: boolean };
  eventLog: GameEvent[];
  /** Open bag: each future system keeps its own state under its own id. */
  systems: Record<string, unknown>;
}

export function createInitialState(seed: number, content: SimContent): GameState {
  const era = content.eras[0];
  if (!era) throw new Error('content has no eras');
  return {
    version: SIM_VERSION,
    seed,
    rng: seedToRngState(seed),
    tick: 0,
    simSeconds: 0,
    calendar: { eraId: era.id, year: era.startYear, dayOfYear: 1, overdue: false },
    speed: 1,
    paused: false,
    resources: { cash: 0, researchData: 0, reputation: 0 },
    flags: { dev: false },
    eventLog: [],
    systems: {},
  };
}

export function pushEvent(state: GameState, kind: string, data: unknown): void {
  state.eventLog.push({ tick: state.tick, kind, data });
  if (state.eventLog.length > EVENT_LOG_LIMIT) state.eventLog.splice(0, state.eventLog.length - EVENT_LOG_LIMIT);
}
