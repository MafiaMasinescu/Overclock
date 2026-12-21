import type { EventDef } from '../schema';

export const CH6_EVENTS = [
  {
    id: 'ch6-optical-supply',
    nameKey: 'event.ch6.optical-supply.name',
    descKey: 'event.ch6.optical-supply.desc',
    eraRange: { from: 'ch6-g1', to: 'ch6-g2' }, // 2032–2035
    weight: 3,
    // Pending module pricing: tag:optical cost ×1.22 for 120 s.
    effects: [],
  },
  {
    id: 'ch6-critical-materials',
    nameKey: 'event.ch6.critical-materials.name',
    descKey: 'event.ch6.critical-materials.desc',
    eraRange: { from: 'ch6-g1', to: 'ch6-g2' }, // 2033–2038
    weight: 3,
    // Pending module pricing: tag:3d cost ×1.18 for 150 s.
    effects: [],
  },
  {
    id: 'ch6-grid-rationing',
    nameKey: 'event.ch6.grid-rationing.name',
    descKey: 'event.ch6.grid-rationing.desc',
    eraRange: { from: 'ch6-g1', to: 'ch6-g3' }, // 2034–2040
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:facility', stat: 'powerSupply', mul: 0.78, durationSec: 120 },
    ],
  },
  {
    id: 'ch6-climate-renewal',
    nameKey: 'event.ch6.climate-renewal.name',
    descKey: 'event.ch6.climate-renewal.desc',
    eraRange: { from: 'ch6-g1', to: 'ch6-g2' }, // 2035–2038
    weight: 2,
    effects: [
      { type: 'cash', amount: 1_250_000 },
      { type: 'researchData', amount: 24 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch6-cold-cycle-fault',
    nameKey: 'event.ch6.cold-cycle-fault.name',
    descKey: 'event.ch6.cold-cycle-fault.desc',
    eraRange: { from: 'ch6-g3', to: 'ch6-g4' }, // 2039–2042
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:cryogenic', stat: 'reliability', mul: 0.82, durationSec: 90 },
    ],
  },
  {
    id: 'ch6-water-allocation',
    nameKey: 'event.ch6.water-allocation.name',
    descKey: 'event.ch6.water-allocation.desc',
    eraRange: { from: 'ch6-g3', to: 'ch6-g4' }, // 2040–2044
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:water', stat: 'cooling', mul: 0.8, durationSec: 120 },
      { type: 'researchData', amount: 14 },
    ],
  },
  {
    id: 'ch6-wafer-yield-review',
    nameKey: 'event.ch6.wafer-yield-review.name',
    descKey: 'event.ch6.wafer-yield-review.desc',
    eraRange: { from: 'ch6-g3', to: 'ch6-g4' }, // 2041–2044
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:wafer-scale', stat: 'compute', mul: 0.86, durationSec: 100 },
    ],
  },
  {
    id: 'ch6-sovereign-compute',
    nameKey: 'event.ch6.sovereign-compute.name',
    descKey: 'event.ch6.sovereign-compute.desc',
    eraRange: { from: 'ch6-g4', to: 'ch6-g5' }, // 2043–2047
    weight: 2,
    effects: [
      { type: 'cash', amount: 2_400_000 },
      { type: 'reputation', amount: 2 },
      { type: 'researchData', amount: 20 },
    ],
  },
  {
    id: 'ch6-energy-audit',
    nameKey: 'event.ch6.energy-audit.name',
    descKey: 'event.ch6.energy-audit.desc',
    eraRange: { from: 'ch6-g5', to: 'ch6-g5' }, // 2045–2047
    weight: 2,
    // Pending upkeep modifier: +10% for 120 s.
    effects: [
      { type: 'researchData', amount: 22 },
      { type: 'reputation', amount: 1 },
    ],
  },
] as const satisfies readonly EventDef[];
