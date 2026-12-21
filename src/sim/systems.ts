import type { SimContent } from './content';
import type { CommandHandler } from './commands';
import type { GameState } from './state';

export interface SimContext {
  readonly content: Readonly<Required<SimContent>>;
  /** Appends to the state's event log (capped) at the current tick. */
  emit(kind: string, data?: unknown): void;
}

export interface SimSystem {
  id: string;
  after?: readonly string[];
  /** While true, sim ticks run with the calendar stopped. */
  offCalendar?(state: GameState): boolean;
  /** Checks this system's saved state against the same definitions used at runtime. */
  validateSave?(state: GameState, validateCheckpoint: (value: unknown) => GameState): void;
  /** Captures state once the engine and all active systems have finished updating it. */
  afterUpdate?(state: GameState): void;
  /** Advances this system by `dt` sim seconds. Own state lives in `state.systems[id]`. */
  step(state: GameState, ctx: SimContext, dt: number): void;
  /** Optional command handlers this system contributes, keyed by command `type`. */
  commands?: Record<string, CommandHandler>;
}

export function orderSystems(systems: readonly SimSystem[]): SimSystem[] {
  const byId = new Map<string, SimSystem>();
  for (const system of systems) {
    if (byId.has(system.id)) throw new Error(`duplicate system id: ${system.id}`);
    byId.set(system.id, system);
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const ordered: SimSystem[] = [];

  function visit(system: SimSystem): void {
    if (visited.has(system.id)) return;
    if (visiting.has(system.id)) throw new Error(`system dependency cycle at: ${system.id}`);
    visiting.add(system.id);
    for (const id of system.after ?? []) {
      const dependency = byId.get(id);
      if (!dependency) throw new Error(`unknown system dependency: ${system.id} after ${id}`);
      visit(dependency);
    }
    visiting.delete(system.id);
    visited.add(system.id);
    ordered.push(system);
  }

  for (const system of systems) visit(system);
  return ordered;
}
