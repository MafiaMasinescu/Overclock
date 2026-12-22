import type { EventDef } from '../schema';

export const CH5_EVENTS = [
  {
    id: 'ch5-hbm-shortage',
    nameKey: 'event.ch5.hbm-shortage.name',
    descKey: 'event.ch5.hbm-shortage.desc',
    eraRange: { from: 'ch5-g1', to: 'ch5-g2' }, // 2021–2024
    weight: 3,
    effects: [{ type: 'moduleCost', target: 'tag:hbm', mul: 1.25, durationSec: 120 }],
  },
  {
    id: 'ch5-model-lab-contract',
    nameKey: 'event.ch5.model-lab-contract.name',
    descKey: 'event.ch5.model-lab-contract.desc',
    eraRange: { from: 'ch5-g1', to: 'ch5-g2' }, // 2022–2025
    weight: 2,
    effects: [
      { type: 'researchData', amount: 18 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch5-export-controls',
    nameKey: 'event.ch5.export-controls.name',
    descKey: 'event.ch5.export-controls.desc',
    eraRange: { from: 'ch5-g1', to: 'ch5-g3' }, // 2022–2028
    weight: 2,
    effects: [{ type: 'moduleCost', target: 'tag:gpu', mul: 1.30, durationSec: 150 }],
  },
  {
    id: 'ch5-interconnect-congestion',
    nameKey: 'event.ch5.interconnect-congestion.name',
    descKey: 'event.ch5.interconnect-congestion.desc',
    eraRange: { from: 'ch5-g2', to: 'ch5-g2' }, // 2024–2027
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:network', stat: 'bandwidth', mul: 0.75, durationSec: 90 },
    ],
  },
  {
    id: 'ch5-liquid-leak-review',
    nameKey: 'event.ch5.liquid-leak-review.name',
    descKey: 'event.ch5.liquid-leak-review.desc',
    eraRange: { from: 'ch5-g2', to: 'ch5-g3' }, // 2025–2028
    weight: 1,
    effects: [
      { type: 'tempModStat', target: 'tag:liquid', stat: 'cooling', mul: 0.8, durationSec: 60 },
    ],
  },
  {
    id: 'ch5-grid-queue',
    nameKey: 'event.ch5.grid-queue.name',
    descKey: 'event.ch5.grid-queue.desc',
    eraRange: { from: 'ch5-g3', to: 'ch5-g4' }, // 2027–2030
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:facility', stat: 'powerSupply', mul: 0.82, durationSec: 120 },
    ],
  },
  {
    id: 'ch5-water-scrutiny',
    nameKey: 'event.ch5.water-scrutiny.name',
    descKey: 'event.ch5.water-scrutiny.desc',
    eraRange: { from: 'ch5-g3', to: 'ch5-g4' }, // 2027–2031
    weight: 2,
    effects: [
      { type: 'reputation', amount: -2 },
      { type: 'researchData', amount: 12 },
    ],
  },
  {
    id: 'ch5-energy-review',
    nameKey: 'event.ch5.energy-review.name',
    descKey: 'event.ch5.energy-review.desc',
    eraRange: { from: 'ch5-g3', to: 'ch5-g4' }, // 2028–2031
    weight: 2,
    // Pending upkeep effects: upkeep ×1.08 for 90 s.
    effects: [
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch5-lab-capacity-renewal',
    nameKey: 'event.ch5.lab-capacity-renewal.name',
    descKey: 'event.ch5.lab-capacity-renewal.desc',
    eraRange: { from: 'ch5-g4', to: 'ch5-g4' }, // 2030–2031
    weight: 1,
    effects: [
      { type: 'cash', amount: 185_000 },
      { type: 'reputation', amount: 2 },
    ],
  },
] as const satisfies readonly EventDef[];
