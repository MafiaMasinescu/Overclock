import type { EventDef } from '../schema';

export const CH1_EVENTS = [
  {
    id: 'ch1-planar-wafer-contamination',
    nameKey: 'event.ch1.planar-wafer-contamination.name',
    descKey: 'event.ch1.planar-wafer-contamination.desc',
    eraRange: { from: 'ch1-g1', to: 'ch1-g1' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'tag:logic', stat: 'reliability', mul: 0.78, durationSec: 70 }],
  },
  {
    id: 'ch1-core-weaving-backlog',
    nameKey: 'event.ch1.core-weaving-backlog.name',
    descKey: 'event.ch1.core-weaving-backlog.desc',
    eraRange: { from: 'ch1-g1', to: 'ch1-g1' },
    weight: 2,
    effects: [
      { type: 'cash', amount: -500 },
      { type: 'researchData', amount: 8 },
    ],
  },
  {
    id: 'ch1-space-race-grant',
    nameKey: 'event.ch1.space-race-grant.name',
    descKey: 'event.ch1.space-race-grant.desc',
    eraRange: { from: 'ch1-g1', to: 'ch1-g2' },
    weight: 1,
    effects: [
      { type: 'cash', amount: 1_500 },
      { type: 'researchData', amount: 8 },
    ],
  },
  {
    id: 'ch1-tape-tension-drift',
    nameKey: 'event.ch1.tape-tension-drift.name',
    descKey: 'event.ch1.tape-tension-drift.desc',
    eraRange: { from: 'ch1-g2', to: 'ch1-g2' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch1-magnetic-tape-drive', stat: 'bandwidth', mul: 0.7, durationSec: 60 }],
  },
  {
    id: 'ch1-disk-pack-dust',
    nameKey: 'event.ch1.disk-pack-dust.name',
    descKey: 'event.ch1.disk-pack-dust.desc',
    eraRange: { from: 'ch1-g2', to: 'ch1-g3' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch1-disk-pack-drive', stat: 'reliability', mul: 0.75, durationSec: 75 }],
  },
  {
    id: 'ch1-operating-system-backlog',
    nameKey: 'event.ch1.operating-system-backlog.name',
    descKey: 'event.ch1.operating-system-backlog.desc',
    eraRange: { from: 'ch1-g3', to: 'ch1-g3' },
    weight: 2,
    effects: [
      { type: 'cash', amount: -650 },
      { type: 'researchData', amount: 12 },
    ],
  },
  {
    id: 'ch1-reservations-demand-spike',
    nameKey: 'event.ch1.reservations-demand-spike.name',
    descKey: 'event.ch1.reservations-demand-spike.desc',
    eraRange: { from: 'ch1-g3', to: 'ch1-g4' },
    weight: 1,
    effects: [
      { type: 'reputation', amount: 1 },
      { type: 'researchData', amount: 16 },
    ],
  },
  {
    id: 'ch1-mos-yield-variation',
    nameKey: 'event.ch1.mos-yield-variation.name',
    descKey: 'event.ch1.mos-yield-variation.desc',
    eraRange: { from: 'ch1-g4', to: 'ch1-g4' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'tag:logic', stat: 'reliability', mul: 0.72, durationSec: 90 }],
  },
] as const satisfies readonly EventDef[];
