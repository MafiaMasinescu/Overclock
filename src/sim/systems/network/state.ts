import type { ModuleDef } from '../../../content/schema';
import type { GameEvent, GameState } from '../../state';
import type { HardwareState, PlacedModule } from '../hardware/types';
import { buildGrid, reserveCable, resolveLayout } from './grid';
import type { Net, NetworkState } from './types';

export const NETWORK_SYSTEM_ID = 'network';

export function getNetworkState(state: GameState): NetworkState | undefined {
  return state.systems[NETWORK_SYSTEM_ID] as NetworkState | undefined;
}

export function ensureNetworkState(state: GameState): NetworkState {
  const existing = getNetworkState(state);
  if (existing) return existing;
  const network: NetworkState = { cables: [], autoRouting: false, nextId: 1, installed: {} };
  state.systems[NETWORK_SYSTEM_ID] = network;
  return network;
}

function samePose(placed: PlacedModule, installed: PlacedModule): boolean {
  return placed.defId === installed.defId && placed.x === installed.x && placed.y === installed.y && placed.rot === installed.rot;
}

export interface Reconciliation {
  network: NetworkState | undefined;
  removedIds: number[];
  events: GameEvent[];
}

/** Pure. Apply the returned network, bump hardware layoutRev and emit the events after a layout edit. */
export function reconcile(state: GameState, defs?: readonly ModuleDef[]): Reconciliation {
  const network = getNetworkState(state);
  const result: Reconciliation = { network, removedIds: [], events: [] };
  if (!network?.cables.length) return result;

  const hw = state.systems.hardware as HardwareState | undefined;
  const modules = new Map(hw?.modules.map((module) => [module.uid, module]));
  const grid = hw && defs ? buildGrid(hw, resolveLayout(hw, new Map(defs.map((def) => [def.id, def])))) : undefined;
  const used: Record<Net, Set<number>> = { power: new Set(), data: new Set() };
  const cables = network.cables.filter((cable) => {
    const from = modules.get(cable.from.uid);
    const to = modules.get(cable.to.uid);
    const installed = network.installed[cable.id];
    if (from && to && (!installed || (samePose(from, installed.from) && samePose(to, installed.to))) &&
        (!grid || reserveCable(grid, cable, used[cable.net]))) return true;
    result.removedIds.push(cable.id);
    result.events.push({ tick: state.tick, kind: 'net/route-lost', data: { id: cable.id, net: cable.net } });
    return false;
  });
  if (result.removedIds.length > 0) {
    const installed = { ...network.installed };
    for (const id of result.removedIds) delete installed[id];
    result.network = { ...network, cables, installed };
  }
  return result;
}
