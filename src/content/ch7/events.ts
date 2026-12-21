import type { EventDef } from '../schema';

export const CH7_EVENTS = [
  {
    id: 'ch7-cryo-cycle-drift',
    nameKey: 'event.ch7.cryo-cycle-drift.name',
    descKey: 'event.ch7.cryo-cycle-drift.desc',
    // Draft window: 2048–2051. The event system uses whole eras.
    eraRange: { from: 'ch7-g1', to: 'ch7-g1' },
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:superconducting', stat: 'reliability', mul: 0.82, durationSec: 90 },
    ],
  },
  {
    id: 'ch7-laser-calibration',
    nameKey: 'event.ch7.laser-calibration.name',
    descKey: 'event.ch7.laser-calibration.desc',
    // Draft window: 2048–2055. The event system uses whole eras.
    eraRange: { from: 'ch7-g1', to: 'ch7-g2' },
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:neutral-atom', stat: 'compute', mul: 0.84, durationSec: 100 },
    ],
  },
  {
    id: 'ch7-control-queue',
    nameKey: 'event.ch7.control-queue.name',
    descKey: 'event.ch7.control-queue.desc',
    // Draft window: 2049–2055. The event system uses whole eras.
    eraRange: { from: 'ch7-g1', to: 'ch7-g2' },
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:control', stat: 'bandwidth', mul: 0.78, durationSec: 90 },
    ],
  },
  {
    id: 'ch7-chemistry-grant',
    nameKey: 'event.ch7.chemistry-grant.name',
    descKey: 'event.ch7.chemistry-grant.desc',
    // Draft window: 2050–2053. The event system uses whole eras.
    eraRange: { from: 'ch7-g1', to: 'ch7-g2' },
    weight: 2,
    effects: [
      { type: 'cash', amount: 2_000_000 },
      { type: 'researchData', amount: 34 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch7-syndrome-spike',
    nameKey: 'event.ch7.syndrome-spike.name',
    descKey: 'event.ch7.syndrome-spike.desc',
    // Draft window: 2052–2057. The event system uses whole eras.
    eraRange: { from: 'ch7-g2', to: 'ch7-g3' },
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:error-correction', stat: 'powerDraw', mul: 1.20, durationSec: 100 },
    ],
  },
  {
    id: 'ch7-crypto-audit',
    nameKey: 'event.ch7.crypto-audit.name',
    descKey: 'event.ch7.crypto-audit.desc',
    // Draft window: 2053–2058. The event system uses whole eras.
    eraRange: { from: 'ch7-g2', to: 'ch7-g3' },
    weight: 2,
    effects: [
      { type: 'researchData', amount: 30 },
      { type: 'reputation', amount: 1 },
    ],
  },
  {
    id: 'ch7-photon-loss',
    nameKey: 'event.ch7.photon-loss.name',
    descKey: 'event.ch7.photon-loss.desc',
    // Draft window: 2056–2060. The event system uses whole eras.
    eraRange: { from: 'ch7-g3', to: 'ch7-g4' },
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:photonic', stat: 'reliability', mul: 0.80, durationSec: 110 },
    ],
  },
  {
    id: 'ch7-grid-heat-limit',
    nameKey: 'event.ch7.grid-heat-limit.name',
    descKey: 'event.ch7.grid-heat-limit.desc',
    // Draft window: 2059–2064. The event system uses whole eras.
    eraRange: { from: 'ch7-g3', to: 'ch7-g4' },
    weight: 3,
    effects: [
      { type: 'tempModStat', target: 'tag:facility', stat: 'powerSupply', mul: 0.82, durationSec: 120 },
    ],
  },
  {
    id: 'ch7-fault-review',
    nameKey: 'event.ch7.fault-review.name',
    descKey: 'event.ch7.fault-review.desc',
    // Draft window: 2061–2064. The event system uses whole eras.
    eraRange: { from: 'ch7-g4', to: 'ch7-g4' },
    weight: 2,
    effects: [
      { type: 'researchData', amount: 38 },
      { type: 'tempModStat', target: 'tag:quantum', stat: 'reliability', mul: 0.90, durationSec: 90 },
    ],
  },
] as const satisfies readonly EventDef[];
