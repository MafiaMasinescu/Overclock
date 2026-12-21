import { findEraByYear } from './clock';
import type { GameState } from './state';
import type { SimContext } from './systems';

export const NORMAL_SPEEDS = [1, 3, 10] as const;
export const MAX_FREE_SPEED = 1000;
export const MAX_DEV_BALANCE = 1e15;

export function validDevBalances(resources: GameState['resources']): boolean {
  return Object.values(resources).every((value) => Number.isFinite(value) && Math.abs(value) <= MAX_DEV_BALANCE);
}

export type CoreCommand =
  | { type: 'setSpeed'; speed: number }
  | { type: 'setPaused'; paused: boolean }
  | { type: 'dev/enable' }
  | { type: 'dev/addResources'; cash?: number; researchData?: number; reputation?: number }
  | { type: 'dev/setSpeedFree'; speed: number }
  | { type: 'dev/jumpToYear'; year: number };

/** Commands contributed by systems: any object with a string `type`, handled by the system's own handler. */
export interface ExtensionCommand {
  type: string;
  [key: string]: unknown;
}

export type Command = CoreCommand | ExtensionCommand;
export type CommandResult = { ok: true } | { ok: false; error: string };
// `cmd` is loosely typed so registries can mix core and system handlers; handlers validate their own input.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CommandHandler = (state: GameState, cmd: any, ctx: SimContext) => CommandResult;
export type CommandHandlers = Record<string, CommandHandler>;

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });
const isPositiveFinite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function setSpeedChecked(state: GameState, speed: unknown, max: number): CommandResult {
  if (!isPositiveFinite(speed) || speed > max) return fail(`invalid speed: ${String(speed)}`);
  state.speed = speed;
  return OK;
}

export const coreHandlers: CommandHandlers = {
  setSpeed: (state, cmd: Extract<CoreCommand, { type: 'setSpeed' }>) => {
    if (state.flags.dev) return setSpeedChecked(state, cmd.speed, MAX_FREE_SPEED);
    if (!(NORMAL_SPEEDS as readonly number[]).includes(cmd.speed)) return fail(`speed must be 1, 3 or 10: ${cmd.speed}`);
    state.speed = cmd.speed;
    return OK;
  },
  setPaused: (state, cmd: Extract<CoreCommand, { type: 'setPaused' }>) => {
    if (typeof cmd.paused !== 'boolean') return fail('paused must be a boolean');
    state.paused = cmd.paused;
    return OK;
  },
  'dev/enable': (state, _cmd, ctx) => {
    if (!state.flags.dev) ctx.emit('dev/enabled');
    state.flags.dev = true; // never turned back off: the save stays marked dev
    return OK;
  },
  'dev/addResources': (state, cmd: Extract<CoreCommand, { type: 'dev/addResources' }>) => {
    const keys = ['cash', 'researchData', 'reputation'] as const;
    const resources = { ...state.resources };
    for (const key of keys) {
      const value = cmd[key];
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) return fail(`invalid ${key}`);
      resources[key] += value ?? 0;
    }
    if (!validDevBalances(resources)) return fail('resource balance out of range');
    Object.assign(state.resources, resources);
    return OK;
  },
  'dev/setSpeedFree': (state, cmd: Extract<CoreCommand, { type: 'dev/setSpeedFree' }>) =>
    setSpeedChecked(state, cmd.speed, MAX_FREE_SPEED),
  'dev/jumpToYear': (state, cmd: Extract<CoreCommand, { type: 'dev/jumpToYear' }>, ctx) => {
    if (typeof cmd.year !== 'number' || !Number.isFinite(cmd.year)) return fail('invalid year');
    const year = Math.floor(cmd.year);
    const era = findEraByYear(ctx.content.eras, year);
    if (!era) return fail(`no era contains year ${year}`);
    state.calendar = { eraId: era.id, year, dayOfYear: 1, overdue: false };
    ctx.emit('calendar/jumped', { eraId: era.id, year });
    return OK;
  },
};

/** Applies a command. `dev/*` commands (except `dev/enable`) are rejected unless the save is in dev mode. */
export function applyCommand(
  state: GameState,
  cmd: Command,
  ctx: SimContext,
  handlers: CommandHandlers = coreHandlers,
): CommandResult {
  const handler = Object.hasOwn(handlers, cmd.type) ? handlers[cmd.type] : undefined;
  if (!handler) return fail(`unknown command: ${cmd.type}`);
  if (cmd.type.startsWith('dev/') && cmd.type !== 'dev/enable' && !state.flags.dev) {
    return fail(`dev mode is off: ${cmd.type}`);
  }
  return handler(state, cmd, ctx);
}
