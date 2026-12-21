import { applyCommand, coreHandlers } from './commands';
import type { Command, CommandHandlers, CommandResult } from './commands';
import { stepClock, TICK_MS, TICK_SECONDS } from './clock';
import type { SimContent } from './content';
import { createInitialState, initialCalendar, pushEvent } from './state';
import type { GameState } from './state';
import type { CashFlow, SimContext, SimSystem } from './systems';
import { orderSystems } from './systems';
import { LoadGameError, validateSave } from './save-validation';

export const MAX_TICKS_PER_ADVANCE = 300;
/** At most five minutes of unprocessed sim time, in addition to the current call's work. */
export const MAX_BACKLOG_TICKS = 3000;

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

export function createGame(seed: number, content: SimContent, systems: readonly SimSystem[]): Engine {
  return buildEngine(createInitialState(seed, content), content, systems);
}

export function loadGame(json: string, content: SimContent, systems: readonly SimSystem[]): Engine {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new LoadGameError('invalid-json', 'save is not valid JSON');
  }
  return buildEngine(validateSave(parsed, content, systems), content, systems);
}

function buildEngine(state: GameState, content: SimContent, registry: readonly SimSystem[]): Engine {
  const systems = orderSystems(registry);
  const handlers: CommandHandlers = Object.assign(Object.create(null), coreHandlers);
  for (const system of systems) {
    for (const [type, handler] of Object.entries(system.commands ?? {})) {
      if (Object.hasOwn(handlers, type)) throw new Error(`duplicate command handler: ${type}`);
      handlers[type] = handler;
    }
  }

  const guards = systems.filter((system) => system.checkCommand);
  const coreObservers = systems.filter((system) => system.observeCoreEvent);
  const timeConsumers = systems.filter((system) => system.onAdvance);
  const cashObservers = systems.filter((system) => system.recordCashFlow || system.canPostCashFlow);
  const ctx: SimContext = {
    content: {
      eras: content.eras,
      modules: content.modules ?? [],
      tasks: content.tasks ?? [],
      research: content.research ?? [],
      benchmarks: content.benchmarks ?? [],
    },
    emit: (kind, data) => pushEvent(state, kind, data),
    dispatch: dispatchCommand,
    recordCashFlow: (flow) => {
      for (const system of cashObservers) system.recordCashFlow?.(state, ctx, flow);
    },
    canPostCashFlow: (flow) => cashObservers.every((system) => system.canPostCashFlow?.(state, flow) ?? true),
  };
  const coreContext: SimContext = { ...ctx, emit(kind, data) {
    ctx.emit(kind, data);
    for (const system of coreObservers) system.observeCoreEvent!(state, ctx, kind, data);
  } };

  function dispatchCommand(cmd: Command): CommandResult {
    for (const system of guards) {
      const allowed = system.checkCommand!(state, cmd, () => {
        const projected = structuredClone(state);
        const flow: CashFlow = {};
        const result = applyCommand(projected, cmd, {
          content: ctx.content,
          projecting: true,
          emit() {},
          recordCashFlow(entry) {
            if (entry.spent !== undefined) flow.spent = (flow.spent ?? 0) + entry.spent;
            if (entry.extraGrants !== undefined) flow.extraGrants = (flow.extraGrants ?? 0) + entry.extraGrants;
          },
        }, handlers);
        return { state: projected, result, flow };
      });
      if (!allowed.ok) return allowed;
    }
    return applyCommand(state, cmd, Object.hasOwn(coreHandlers, cmd.type) ? coreContext : ctx, handlers);
  }
  const listeners = new Set<() => void>();
  const stats = { droppedTicks: 0 };
  const offCalendar = (): boolean => systems.some((system) => system.offCalendar?.(state));
  const checkpointSystems = systems.filter((system) => system.afterUpdate);
  const afterUpdate = () => {
    for (const system of checkpointSystems) system.afterUpdate!(state);
  };
  afterUpdate();

  const notify = (): void => {
    for (const fn of [...listeners]) fn();
  };

  const runTick = (): void => {
    state.tick += 1;
    state.simSeconds = state.tick * TICK_SECONDS;
    const wasOffCalendar = offCalendar();
    if (!wasOffCalendar) stepClock(state, coreContext, TICK_SECONDS);
    for (const system of systems) {
      system.step(state, ctx, TICK_SECONDS);
      if (state.paused) break;
    }
    if (wasOffCalendar && !offCalendar()) state.calendar = initialCalendar(content);
    afterUpdate();
  };

  return {
    stats,
    advance(realMs) {
      if (state.paused || !Number.isFinite(realMs) || realMs < 0) return;
      for (const system of timeConsumers) system.onAdvance!(state, realMs);
      const totalMs = (state.pendingMs ?? 0) + realMs * state.speed;
      const wholeTicks = Math.floor(totalMs / TICK_MS);
      const ticks = Math.min(wholeTicks, MAX_TICKS_PER_ADVANCE);
      const queued = Math.min(wholeTicks - ticks, MAX_BACKLOG_TICKS);
      const dropped = wholeTicks - ticks - queued;
      stats.droppedTicks = Math.min(Number.MAX_SAFE_INTEGER, stats.droppedTicks + dropped);
      const pendingMs = queued * TICK_MS + (Number.isFinite(totalMs) ? totalMs % TICK_MS : 0);
      if (pendingMs === 0) delete state.pendingMs;
      else state.pendingMs = pendingMs;
      if (ticks === 0) return;
      for (let i = 0; i < ticks; i++) {
        runTick();
        if (state.paused) {
          delete state.pendingMs;
          break;
        }
      }
      notify();
    },
    dispatch(cmd) {
      const wasOffCalendar = offCalendar();
      const calendar = state.calendar;
      const result = dispatchCommand(cmd);
      if (result.ok) {
        if (state.calendar === calendar && wasOffCalendar && !offCalendar()) state.calendar = initialCalendar(content);
        afterUpdate();
        notify();
      }
      return result;
    },
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot() {
      return JSON.stringify(state);
    },
  };
}
