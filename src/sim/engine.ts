import { applyCommand, coreHandlers } from './commands';
import type { Command, CommandHandlers, CommandResult } from './commands';
import { stepClock, TICK_MS, TICK_SECONDS } from './clock';
import type { SimContent } from './content';
import { createInitialState, pushEvent } from './state';
import type { GameState } from './state';
import type { SimContext, SimSystem } from './systems';
import { SIM_VERSION } from './version';

export const MAX_TICKS_PER_ADVANCE = 300;

export interface Engine {
  /** Feeds real elapsed milliseconds; runs whole ticks (at most 300 per call). */
  advance(realMs: number): void;
  /** Applies a command immediately (between ticks). Subscribers are notified when it succeeds. */
  dispatch(cmd: Command): CommandResult;
  /** The live state object. Callers must treat it as read-only. */
  getState(): GameState;
  /** Called after an advance that ran at least one tick, and after a successful dispatch. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void;
  /** JSON string of the state (a deep copy). */
  snapshot(): string;
  /** Runtime stats; not part of the saved state. */
  readonly stats: { droppedTicks: number };
}

export function createGame(seed: number, content: SimContent, systems: SimSystem[]): Engine {
  return buildEngine(createInitialState(seed, content), content, systems);
}

export function loadGame(json: string, content: SimContent, systems: SimSystem[]): Engine {
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('save is not an object');
  const state = parsed as GameState;
  if (state.version !== SIM_VERSION) throw new Error(`unsupported save version: ${String(state.version)}`);
  return buildEngine(state, content, systems);
}

function buildEngine(state: GameState, content: SimContent, systems: SimSystem[]): Engine {
  const ids = new Set<string>();
  const handlers: CommandHandlers = { ...coreHandlers };
  for (const system of systems) {
    if (ids.has(system.id)) throw new Error(`duplicate system id: ${system.id}`);
    ids.add(system.id);
    for (const [type, handler] of Object.entries(system.commands ?? {})) {
      if (Object.hasOwn(handlers, type)) throw new Error(`duplicate command handler: ${type}`);
      handlers[type] = handler;
    }
  }

  const ctx: SimContext = { content, emit: (kind, data) => pushEvent(state, kind, data) };
  const listeners = new Set<() => void>();
  const stats = { droppedTicks: 0 };
  let accumulatorMs = 0;

  const notify = (): void => {
    for (const fn of [...listeners]) fn();
  };

  const runTick = (): void => {
    state.tick += 1;
    state.simSeconds = state.tick * TICK_SECONDS;
    stepClock(state, ctx, TICK_SECONDS);
    for (const system of systems) system.step(state, ctx, TICK_SECONDS);
  };

  return {
    stats,
    advance(realMs) {
      if (state.paused || !(realMs > 0)) return;
      accumulatorMs += realMs * state.speed;
      let ticks = Math.floor(accumulatorMs / TICK_MS);
      if (ticks === 0) return;
      accumulatorMs -= ticks * TICK_MS;
      if (ticks > MAX_TICKS_PER_ADVANCE) {
        stats.droppedTicks += ticks - MAX_TICKS_PER_ADVANCE;
        ticks = MAX_TICKS_PER_ADVANCE;
      }
      for (let i = 0; i < ticks; i++) runTick();
      notify();
    },
    dispatch(cmd) {
      const result = applyCommand(state, cmd, ctx, handlers);
      if (result.ok) notify();
      return result;
    },
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot: () => JSON.stringify(state),
  };
}
