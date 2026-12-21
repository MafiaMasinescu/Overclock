import type { EventDef } from '../../../content/schema';
import type { SimContent } from '../../content';
import { finite, integer, list, record, ref, requireSave } from '../../save-validation';
import type { GameState } from '../../state';

export type DevContent = SimContent & { readonly events?: readonly EventDef[] };
export type DevFlags = GameState['flags'] & { readonly devEverUsed?: true };

export interface DevState {
  freezeHeat: boolean;
  infiniteMoney: boolean;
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
  const { dev, devEverUsed } = state.flags as DevFlags;
  requireSave(devEverUsed === undefined || (devEverUsed === true && dev), 'flags.devEverUsed');
  if (!Object.hasOwn(state.systems, 'dev')) return;
  requireSave(dev, 'flags.dev');
  const data = record(state.systems.dev, 'dev');
  for (const key of ['freezeHeat', 'infiniteMoney']) {
    requireSave(typeof data[key] === 'boolean', `dev.${key}`);
  }
  const modules = new Set(content.modules?.map(({ id }) => id));
  for (const id of list(data.unlockedModules, 'dev.unlockedModules')) ref(id, modules, 'dev.unlockedModules');
  const events = new Set(content.events?.map(({ id }) => id));
  for (const entry of list(data.events, 'dev.events')) {
    const event = record(entry, 'dev.event');
    ref(event.id, events, 'dev.event.id');
    integer(event.startedTick, 'dev.event.startedTick', 0, state.tick);
  }
  finite(data.ambientDelta, 'dev.ambientDelta');
}
