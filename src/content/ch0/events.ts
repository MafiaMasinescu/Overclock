/** PLACEHOLDER sample events for Ch0 generation 1. Real chapter content comes later. */
import type { EventDef } from '../schema';

const G1 = { from: 'ch0-g1', to: 'ch0-g1' } as const;

export const CH0_EVENTS = [
  {
    id: 'ch0-tube-burnout',
    nameKey: 'event.ch0.tube-burnout.name',
    descKey: 'event.ch0.tube-burnout.desc',
    eraRange: G1,
    weight: 3,
    effects: [{ type: 'tempModStat', target: 'ch0-tube-bank', stat: 'compute', mul: 0.7, durationSec: 60 }],
  },
  {
    id: 'ch0-small-grant',
    nameKey: 'event.ch0.small-grant.name',
    descKey: 'event.ch0.small-grant.desc',
    eraRange: G1,
    weight: 1,
    effects: [{ type: 'cash', amount: 800 }],
  },
] as const satisfies readonly EventDef[];
