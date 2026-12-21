import type { ModuleDef } from '../../../content/schema';
import type { CommandHandler, CommandResult } from '../../commands';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { validateNetwork } from '../../system-saves';
import type { Connectivity, HardwareState, LayoutModule, PlacedModule } from '../hardware/types';
import { addCableLink, buildGraph, component, createNetworkConnectivity } from './connectivity';
import { buildGrid, portsTouch, reserveCable, resolveLayout, SIDES } from './grid';
import type { Grid } from './grid';
import { addExits, shortestRoute } from './routing';
import type { Exits } from './routing';
import { ensureNetworkState, getNetworkState, NETWORK_SYSTEM_ID, reconcile } from './state';
import type { Reconciliation } from './state';
import type { Cable, Net, Port } from './types';

export const NETWORK_TUNING = { costPerCell: 1, refundRate: 0.5 } as const;
const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

function isPort(value: unknown): value is Port {
  if (!value || typeof value !== 'object') return false;
  const port = value as Port;
  return Number.isInteger(port.uid) && SIDES.includes(port.side);
}

function placedPose({ uid, defId, x, y, rot }: LayoutModule): PlacedModule {
  return { uid, defId, x, y, rot };
}

export interface NetworkSystem extends SimSystem {
  connectivity: Connectivity;
  /** Checks endpoint moves and the current footprints using this system's module catalog. */
  reconcile(state: GameState): Reconciliation;
}

/** Register before hardware and pass `connectivity` to createHardwareSystem. */
export function createNetworkSystem(defs: readonly ModuleDef[], options: { costPerCell?: number } = {}): NetworkSystem {
  const catalog = new Map(defs.map((def) => [def.id, def]));
  const costPerCell = options.costPerCell ?? NETWORK_TUNING.costPerCell;
  if (!Number.isFinite(costPerCell) || costPerCell < 0) throw new RangeError('invalid cable cost per cell');

  const observed = new WeakMap<HardwareState, { game: GameState; rev: number }>();
  const connectivity = createNetworkConnectivity((hw) => {
    const entry = observed.get(hw);
    return entry ? getNetworkState(entry.game)?.cables ?? [] : [];
  });
  const hardware = (state: GameState) => state.systems.hardware as HardwareState | undefined;
  const gridFor = (hw: HardwareState) => buildGrid(hw, resolveLayout(hw, catalog));

  function topologyChanged(state: GameState, hw: HardwareState): void {
    const entry = observed.get(hw);
    if (entry?.rev === hw.layoutRev) entry.rev++;
    const network = getNetworkState(state);
    if (network?.autoRoutingRev === hw.layoutRev) network.autoRoutingRev++;
    hw.layoutRev++;
  }

  function install(state: GameState, ctx: SimContext, grid: Grid, route: Omit<Cable, 'id'>, cost: number): void {
    const network = ensureNetworkState(state);
    const id = network.nextId++;
    const { net, from, to, cells } = route;
    network.cables.push({
      id, net, from: { uid: from.uid, side: from.side }, to: { uid: to.uid, side: to.side },
      cells: cells.map(({ x, y }) => ({ x, y })),
    });
    network.installed[id] = {
      from: placedPose(grid.modules.get(from.uid)!), to: placedPose(grid.modules.get(to.uid)!), cost,
    };
    state.resources.cash -= cost;
    ctx.recordCashFlow?.({ spent: cost });
  }

  const connect: CommandHandler = (state, cmd, ctx) => {
    const { net, from, to } = cmd;
    if (net !== 'power' && net !== 'data') return fail('invalid network');
    if (!isPort(from) || !isPort(to) || from.uid === to.uid) return fail('invalid cable endpoints');
    const hw = hardware(state);
    if (!hw) return fail('hardware grid unavailable');
    const grid = gridFor(hw);
    const graph = buildGraph(grid, getNetworkState(state)?.cables ?? [], net);
    let route: Omit<Cable, 'id'>;
    if (cmd.type === 'net/connect') {
      if (!Array.isArray(cmd.cells)) return fail('invalid cable path');
      route = { net, from, to, cells: cmd.cells };
      if (!reserveCable(grid, route, graph.used)) return fail('invalid cable path');
    } else {
      if (portsTouch(grid, net, from, to)) return OK;
      const start: Exits = new Map();
      const end: Exits = new Map();
      addExits(start, grid, net, from);
      addExits(end, grid, net, to);
      const found = shortestRoute(grid, net, start, end, graph.used);
      if (!found) return fail('no cable route');
      route = found;
    }
    const cost = route.cells.length * costPerCell;
    if (!Number.isFinite(cost) || state.resources.cash < cost) return fail('not enough cash');
    install(state, ctx, grid, route, cost);
    topologyChanged(state, hw);
    return OK;
  };

  function routeAll(state: GameState, hw: HardwareState, ctx: SimContext): void {
    const grid = gridFor(hw);
    const modules = [...grid.modules.values()].sort((a, b) => a.uid - b.uid);
    const compute = modules.filter(({ stats }) => (stats.compute ?? 0) > 0);
    let changed = false;
    for (const net of ['power', 'data'] as const) {
      const targets = modules.filter(({ stats }) => (net === 'power' ? stats.powerSupply ?? 0 : stats.memory ?? 0) > 0);
      if (targets.length === 0) continue;
      const graph = buildGraph(grid, getNetworkState(state)?.cables ?? [], net);
      const exitsFor = (uids: Iterable<number>): Exits => {
        const exits: Exits = new Map();
        for (const uid of uids) {
          for (const side of SIDES) addExits(exits, grid, net, { uid, side });
        }
        return exits;
      };
      const end = exitsFor(targets.map(({ uid }) => uid));
      for (const { uid } of compute) {
        const reachable = component(graph.links, uid);
        if (targets.some((target) => reachable.has(target.uid))) continue;
        const start = exitsFor([uid]);
        let route = shortestRoute(grid, net, start, end, graph.used);
        if (!route || route.cells.length * costPerCell > state.resources.cash) {
          // A target's component can still expose usable ports after its own ports fill up.
          const supplied = new Set<number>();
          for (const target of targets) {
            if (supplied.has(target.uid)) continue;
            for (const member of component(graph.links, target.uid)) supplied.add(member);
          }
          route = shortestRoute(grid, net, exitsFor(reachable), exitsFor(supplied), graph.used);
        }
        if (!route) continue;
        const cost = route.cells.length * costPerCell;
        if (!Number.isFinite(cost) || state.resources.cash < cost || ctx.canPostCashFlow?.({ spent: cost }) === false) continue;
        if (addCableLink(graph, route, grid)) {
          install(state, ctx, grid, route, cost);
          changed = true;
        }
      }
    }
    if (changed) topologyChanged(state, hw);
  }

  const remove: CommandHandler = (state, cmd) => {
    const network = getNetworkState(state);
    const index = network?.cables.findIndex(({ id }) => id === cmd.id) ?? -1;
    if (!network || index < 0) return fail('unknown cable');
    const [cable] = network.cables.splice(index, 1);
    const { id, cells } = cable!;
    state.resources.cash += (network.installed[id]?.cost ?? cells.length * costPerCell) * NETWORK_TUNING.refundRate;
    delete network.installed[id];
    const hw = hardware(state);
    if (hw) topologyChanged(state, hw);
    return OK;
  };

  return {
    id: NETWORK_SYSTEM_ID,
    validateSave: (state) => validateNetwork(state, catalog),
    connectivity,
    reconcile: (state) => reconcile(state, defs),
    step(state, ctx) {
      const hw = hardware(state);
      if (!hw || observed.get(hw)?.rev === hw.layoutRev) return;
      const result = reconcile(state, defs);
      if (result.removedIds.length > 0) {
        state.systems[NETWORK_SYSTEM_ID] = result.network;
        for (const { kind, data } of result.events) ctx.emit(kind, data);
      }
      observed.set(hw, { game: state, rev: hw.layoutRev });
      if (result.network?.autoRouting && result.network.autoRoutingRev !== hw.layoutRev) {
        routeAll(state, hw, ctx);
        result.network.autoRoutingRev = hw.layoutRev;
      }
    },
    commands: {
      'net/connect': connect,
      'net/autoRoute': connect,
      'net/autoRouteAll': (state, _cmd, ctx) => {
        const hw = hardware(state);
        if (hw) routeAll(state, hw, ctx);
        return OK;
      },
      'net/remove': remove,
      'net/setAutoRouting': (state, cmd, ctx) => {
        if (typeof cmd.on !== 'boolean') return fail('auto-routing must be a boolean');
        const network = ensureNetworkState(state);
        const hw = hardware(state);
        if (hw && cmd.on && !network.autoRouting) {
          routeAll(state, hw, ctx);
          network.autoRoutingRev = hw.layoutRev;
        }
        network.autoRouting = cmd.on;
        return OK;
      },
    },
  };
}
