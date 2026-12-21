import type { EventDef } from '../schema';

export const CH2_EVENTS = [
  {
    id: 'ch2-dram-yield-crisis',
    nameKey: 'event.ch2.dram-yield-crisis.name',
    descKey: 'event.ch2.dram-yield-crisis.desc',
    eraRange: { from: 'ch2-g1', to: 'ch2-g1' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'tag:dram', stat: 'reliability', mul: 0.72, durationSec: 75 }],
  },
  {
    id: 'ch2-home-computer-demand',
    nameKey: 'event.ch2.home-computer-demand.name',
    descKey: 'event.ch2.home-computer-demand.desc',
    eraRange: { from: 'ch2-g2', to: 'ch2-g2' },
    weight: 2,
    effects: [
      { type: 'cash', amount: 1_200 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch2-floppy-shortage',
    nameKey: 'event.ch2.floppy-shortage.name',
    descKey: 'event.ch2.floppy-shortage.desc',
    eraRange: { from: 'ch2-g2', to: 'ch2-g3' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch2-floppy-drive', stat: 'bandwidth', mul: 0.65, durationSec: 60 }],
  },
  {
    id: 'ch2-network-collision-spike',
    nameKey: 'event.ch2.network-collision-spike.name',
    descKey: 'event.ch2.network-collision-spike.desc',
    eraRange: { from: 'ch2-g2', to: 'ch2-g3' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch2-ethernet-adapter', stat: 'bandwidth', mul: 0.65, durationSec: 70 }],
  },
  {
    id: 'ch2-pc-software-boom',
    nameKey: 'event.ch2.pc-software-boom.name',
    descKey: 'event.ch2.pc-software-boom.desc',
    eraRange: { from: 'ch2-g3', to: 'ch2-g3' },
    weight: 2,
    effects: [
      { type: 'researchData', amount: 14 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch2-hard-disk-head-crash',
    nameKey: 'event.ch2.hard-disk-head-crash.name',
    descKey: 'event.ch2.hard-disk-head-crash.desc',
    eraRange: { from: 'ch2-g3', to: 'ch2-g4' },
    weight: 2,
    effects: [{ type: 'tempModStat', target: 'ch2-hard-disk', stat: 'reliability', mul: 0.68, durationSec: 80 }],
  },
  {
    id: 'ch2-atm-network-expansion',
    nameKey: 'event.ch2.atm-network-expansion.name',
    descKey: 'event.ch2.atm-network-expansion.desc',
    eraRange: { from: 'ch2-g3', to: 'ch2-g4' },
    weight: 1,
    effects: [
      { type: 'cash', amount: 2_000 },
      { type: 'researchData', amount: 16 },
    ],
  },
  {
    id: 'ch2-cad-workstation-grant',
    nameKey: 'event.ch2.cad-workstation-grant.name',
    descKey: 'event.ch2.cad-workstation-grant.desc',
    eraRange: { from: 'ch2-g4', to: 'ch2-g5' },
    weight: 1,
    effects: [
      { type: 'cash', amount: 2_500 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch2-ipo-pressure',
    nameKey: 'event.ch2.ipo-pressure.name',
    descKey: 'event.ch2.ipo-pressure.desc',
    eraRange: { from: 'ch2-g4', to: 'ch2-g5' },
    weight: 1,
    effects: [
      { type: 'cash', amount: 3_500 },
      { type: 'reputation', amount: -1 },
    ],
  },
] as const satisfies readonly EventDef[];
