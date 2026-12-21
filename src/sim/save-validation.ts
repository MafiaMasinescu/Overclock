import { TICK_MS, TICK_SECONDS, DAYS_PER_YEAR, findEra } from './clock';
import { MAX_FREE_SPEED, NORMAL_SPEEDS } from './commands';
import type { SimContent } from './content';
import { assertJson } from './json';
import { EVENT_LOG_LIMIT, type GameState } from './state';
import type { SimSystem } from './systems';
import { SIM_VERSION } from './version';

/** At most five minutes of unprocessed sim time, in addition to the current call's work. */
export const MAX_BACKLOG_TICKS = 3000;

export class LoadGameError extends Error {
  constructor(readonly code: 'invalid-json' | 'invalid-state' | 'unsupported-version', message: string) {
    super(message);
    this.name = 'LoadGameError';
  }
}

export function requireSave(condition: unknown, field: string): asserts condition {
  if (!condition) throw new LoadGameError('invalid-state', `invalid save field: ${field}`);
}

export function record(value: unknown, field: string): Record<string, unknown> {
  requireSave(value !== null && typeof value === 'object' && !Array.isArray(value), field);
  return value as Record<string, unknown>;
}

export function list(value: unknown, field: string): unknown[] {
  requireSave(Array.isArray(value), field);
  return value;
}

export function finite(value: unknown, field: string, min = -Infinity, max = Infinity): number {
  requireSave(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max, field);
  return value;
}

export function integer(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = finite(value, field, min, max);
  requireSave(Number.isSafeInteger(n), field);
  return n;
}

export function ref(value: unknown, catalog: { has(id: string): boolean }, field: string): string {
  requireSave(typeof value === 'string' && catalog.has(value), field);
  return value;
}

export function validateSave(value: unknown, content: SimContent, systems: readonly SimSystem[], checkpoint = false): GameState {
  const raw = record(value, 'state');
  const version = integer(raw.version, 'version', 1);
  if (version !== SIM_VERSION) {
    throw new LoadGameError('unsupported-version', `unsupported save version: ${version}`);
  }
  try {
    assertJson(raw);
  } catch (error) {
    throw new LoadGameError('invalid-state', String(error));
  }

  finite(raw.seed, 'seed');
  integer(raw.rng, 'rng', -(2 ** 31), 2 ** 31 - 1);
  const tick = integer(raw.tick, 'tick');
  requireSave(raw.simSeconds === tick * TICK_SECONDS, 'simSeconds');
  if (raw.pendingMs !== undefined) {
    requireSave(finite(raw.pendingMs, 'pendingMs', 0) < (MAX_BACKLOG_TICKS + 1) * TICK_MS, 'pendingMs');
  }
  requireSave(typeof raw.paused === 'boolean', 'paused');
  const flags = record(raw.flags, 'flags');
  requireSave(typeof flags.dev === 'boolean', 'flags.dev');
  if (flags.devEverUsed !== undefined) requireSave(typeof flags.devEverUsed === 'boolean', 'flags.devEverUsed');
  if (flags.skipPlugboard !== undefined) requireSave(typeof flags.skipPlugboard === 'boolean', 'flags.skipPlugboard');
  const speed = finite(raw.speed, 'speed', 0, MAX_FREE_SPEED);
  requireSave(speed > 0 && (flags.dev || NORMAL_SPEEDS.some((normal) => normal === speed)), 'speed');

  const calendar = record(raw.calendar, 'calendar');
  const era = typeof calendar.eraId === 'string' && findEra(content.eras, calendar.eraId);
  requireSave(era, 'calendar.eraId');
  const year = integer(calendar.year, 'calendar.year', era.startYear);
  requireSave(finite(calendar.dayOfYear, 'calendar.dayOfYear', 1) < DAYS_PER_YEAR + 1, 'calendar.dayOfYear');
  requireSave(calendar.overdue === (year > era.endYear), 'calendar.overdue');

  const resources = record(raw.resources, 'resources');
  for (const key of ['cash', 'researchData', 'reputation']) finite(resources[key], `resources.${key}`);
  const events = list(raw.eventLog, 'eventLog');
  requireSave(events.length <= EVENT_LOG_LIMIT, 'eventLog length');
  let lastTick = 0;
  for (const value of events) {
    const event = record(value, 'eventLog entry');
    lastTick = integer(event.tick, 'eventLog.tick', lastTick, tick);
    requireSave(typeof event.kind === 'string', 'eventLog.kind');
  }

  record(raw.systems, 'systems');
  const state = raw as unknown as GameState;
  for (const system of systems) {
    system.validateSave?.(state, (value) => {
      requireSave(!checkpoint, 'nested checkpoint');
      return validateSave(value, content, systems, true);
    });
  }
  return state;
}
