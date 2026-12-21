import type { EventDef } from '../schema';

export const CH3_EVENTS = [
  {
    id: 'ch3-clock-race-event',
    nameKey: 'event.ch3.clock-race-event.name',
    descKey: 'event.ch3.clock-race-event.desc',
    eraRange: { from: 'ch3-g1', to: 'ch3-g1' },
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:cpu', stat: 'compute', mul: 1.12, durationSec: 75 },
      { type: 'tempModStat', target: 'tag:cpu', stat: 'heat', mul: 1.18, durationSec: 75 },
    ],
  },
  {
    id: 'ch3-sdram-yield',
    nameKey: 'event.ch3.sdram-yield.name',
    descKey: 'event.ch3.sdram-yield.desc',
    eraRange: { from: 'ch3-g1', to: 'ch3-g2' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch3-sdram-bank', stat: 'bandwidth', mul: 0.7, durationSec: 70 }],
  },
  {
    id: 'ch3-web-boom',
    nameKey: 'event.ch3.web-boom.name',
    descKey: 'event.ch3.web-boom.desc',
    eraRange: { from: 'ch3-g2', to: 'ch3-g2' },
    weight: 2,
    effects: [
      { type: 'cash', amount: 4_000 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch3-y2k-deadline',
    nameKey: 'event.ch3.y2k-deadline.name',
    descKey: 'event.ch3.y2k-deadline.desc',
    eraRange: { from: 'ch3-g2', to: 'ch3-g3' },
    weight: 2,
    effects: [
      { type: 'researchData', amount: 24 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch3-dotcom-crash-event',
    nameKey: 'event.ch3.dotcom-crash-event.name',
    descKey: 'event.ch3.dotcom-crash-event.desc',
    eraRange: { from: 'ch3-g3', to: 'ch3-g3' },
    weight: 1,
    effects: [
      { type: 'cash', amount: -5_000 },
      { type: 'reputation', amount: -2 },
    ],
  },
  {
    id: 'ch3-search-demand',
    nameKey: 'event.ch3.search-demand.name',
    descKey: 'event.ch3.search-demand.desc',
    eraRange: { from: 'ch3-g3', to: 'ch3-g3' },
    weight: 2,
    effects: [
      { type: 'researchData', amount: 22 },
      { type: 'tempModStat', target: 'tag:storage', stat: 'bandwidth', mul: 0.82, durationSec: 80 },
    ],
  },
  {
    id: 'ch3-3d-demand',
    nameKey: 'event.ch3.3d-demand.name',
    descKey: 'event.ch3.3d-demand.desc',
    eraRange: { from: 'ch3-g3', to: 'ch3-g3' },
    weight: 2,
    effects: [
      { type: 'cash', amount: 3_500 },
      { type: 'researchData', amount: 16 },
    ],
  },
  {
    id: 'ch3-y2k-rollover',
    nameKey: 'event.ch3.y2k-rollover.name',
    descKey: 'event.ch3.y2k-rollover.desc',
    eraRange: { from: 'ch3-g3', to: 'ch3-g3' },
    weight: 1,
    effects: [
      { type: 'reputation', amount: 2 },
      { type: 'cash', amount: 2_000 },
    ],
  },
  {
    id: 'ch3-frequency-wall-event',
    nameKey: 'event.ch3.frequency-wall-event.name',
    descKey: 'event.ch3.frequency-wall-event.desc',
    eraRange: { from: 'ch3-g4', to: 'ch3-g4' },
    weight: 1,
    effects: [
      { type: 'tempModStat', target: 'tag:cpu', stat: 'heat', mul: 1.25, durationSec: 90 },
      { type: 'researchData', amount: 20 },
    ],
  },
] as const satisfies readonly EventDef[];
