import type { SimContent } from './content';
import type { CommandHandler } from './commands';
import type { GameState } from './state';

export interface SimContext {
  content: SimContent;
  /** Appends to the state's event log (capped) at the current tick. */
  emit(kind: string, data?: unknown): void;
}

export interface SimSystem {
  id: string;
  /** Advances this system by `dt` sim seconds. Own state lives in `state.systems[id]`. */
  step(state: GameState, ctx: SimContext, dt: number): void;
  /** Optional command handlers this system contributes, keyed by command `type`. */
  commands?: Record<string, CommandHandler>;
}
