import type { EventDef } from '../schema';

export const CH0_EVENTS = [
  {
    id: 'ch0-tube-batch-shortage',
    nameKey: 'event.ch0.tube-batch-shortage.name',
    descKey: 'event.ch0.tube-batch-shortage.desc',
    eraRange: { from: 'ch0-g1', to: 'ch0-g1' },
    weight: 3,
    effects: [{ type: 'tempModStat', target: 'tag:tube', stat: 'reliability', mul: 0.8, durationSec: 90 }],
  },
  {
    id: 'ch0-utility-brownout',
    nameKey: 'event.ch0.utility-brownout.name',
    descKey: 'event.ch0.utility-brownout.desc',
    eraRange: { from: 'ch0-g1', to: 'ch0-g2' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch0-generator', stat: 'powerSupply', mul: 0.7, durationSec: 35 }],
  },
  {
    id: 'ch0-census-advance',
    nameKey: 'event.ch0.census-advance.name',
    descKey: 'event.ch0.census-advance.desc',
    eraRange: { from: 'ch0-g1', to: 'ch0-g1' },
    weight: 1,
    effects: [{ type: 'cash', amount: 700 }],
  },
  {
    id: 'ch0-meridian-rand-demo',
    nameKey: 'event.ch0.meridian-rand-demo.name',
    descKey: 'event.ch0.meridian-rand-demo.desc',
    eraRange: { from: 'ch0-g2', to: 'ch0-g2' },
    weight: 2,
    effects: [
      { type: 'reputation', amount: -1 },
      { type: 'researchData', amount: 8 },
    ],
  },
  {
    id: 'ch0-univac-census-installation',
    nameKey: 'event.ch0.univac-census-installation.name',
    descKey: 'event.ch0.univac-census-installation.desc',
    eraRange: { from: 'ch0-g2', to: 'ch0-g2' },
    weight: 1,
    effects: [{ type: 'researchData', amount: 10 }],
  },
  {
    id: 'ch0-summer-heat-wave',
    nameKey: 'event.ch0.summer-heat-wave.name',
    descKey: 'event.ch0.summer-heat-wave.desc',
    eraRange: { from: 'ch0-g3', to: 'ch0-g3' },
    weight: 2,
    effects: [{ type: 'ambientHeat', deltaC: 6, durationSec: 60 }],
  },
  {
    id: 'ch0-core-supply-contract',
    nameKey: 'event.ch0.core-supply-contract.name',
    descKey: 'event.ch0.core-supply-contract.desc',
    eraRange: { from: 'ch0-g3', to: 'ch0-g3' },
    weight: 2,
    effects: [
      { type: 'cash', amount: -350 },
      { type: 'researchData', amount: 12 },
    ],
  },
  {
    id: 'ch0-transistor-pilot-order',
    nameKey: 'event.ch0.transistor-pilot-order.name',
    descKey: 'event.ch0.transistor-pilot-order.desc',
    eraRange: { from: 'ch0-g4', to: 'ch0-g4' },
    weight: 1,
    effects: [{ type: 'researchData', amount: 16 }],
  },
] as const satisfies readonly EventDef[];
