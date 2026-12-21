import type { ModulePorts, Side } from '../../../content/schema';
import type { PlacedModule } from '../hardware/types';

export type Net = keyof ModulePorts;
export interface Cell { x: number; y: number }
/** A side in grid coordinates, after rotation. All cells along that edge expose the port. */
export interface Port { uid: number; side: Side }

export interface Cable {
  id: number;
  net: Net;
  /** Ordered empty grid cells, starting outside `from` and ending outside `to`. */
  cells: Cell[];
  from: Port;
  to: Port;
}

export interface NetworkState {
  cables: Cable[];
  autoRouting: boolean;
  /** Hardware revision at the last automatic routing pass. */
  autoRoutingRev?: number;
  nextId: number;
  /** Installed poses and prices, used for route loss and refunds. */
  installed: Record<number, { from: PlacedModule; to: PlacedModule; cost: number }>;
}

export type NetworkCommand =
  | { type: 'net/connect'; net: Net; from: Port; to: Port; cells: Cell[] }
  | { type: 'net/autoRoute'; net: Net; from: Port; to: Port }
  | { type: 'net/autoRouteAll' }
  | { type: 'net/remove'; id: number }
  | { type: 'net/setAutoRouting'; on: boolean };
