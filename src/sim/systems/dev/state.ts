import type { EventDef } from '../../../content/schema';
import type { SimContent } from '../../content';
import { knownIds } from '../../save-validation';
import type { GameState } from '../../state';

export type DevContent = SimContent & { readonly events?: readonly EventDef[] };
export type DevFlags = GameState['flags'] & { readonly devEverUsed?: true };

export interface DevState {
  freezeHeat: boolean;
  infiniteMoney: boolean;
  disableBreakdowns?: boolean;
  unlockAll?: boolean;
  unlockedModules: string[];
  events: { id: string; startedTick: number }[];
  ambientDelta: number;
}

export function readDevState(state: GameState): Readonly<DevState> | undefined {
  return state.flags.dev ? state.systems.dev as DevState | undefined : undefined;
}

export function ensureDevState(state: GameState): DevState {
  return (state.systems.dev ??= {
    freezeHeat: false, infiniteMoney: false, unlockedModules: [], events: [], ambientDelta: 0,
  }) as DevState;
}

export function validateDevSave(state: GameState, content: DevContent): void {
  const dev = state.systems.dev as DevState | undefined;
  if (!dev) return;
  const modules = new Set(content.modules?.map(({ id }) => id));
  const events = new Set(content.events?.map(({ id }) => id));
  knownIds(dev.unlockedModules, modules, 'dev.unlockedModules');
  knownIds(dev.events.map((event) => event.id), events, 'dev.events');
}
