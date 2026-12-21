import type { EventDef } from '../schema';

export const CH4_EVENTS = [
  {
    id: 'ch4-multicore-adoption',
    nameKey: 'event.ch4.multicore-adoption.name',
    descKey: 'event.ch4.multicore-adoption.desc',
    eraRange: { from: 'ch4-g1', to: 'ch4-g1' }, // 2005–2007
    weight: 2,
    effects: [
      { type: 'researchData', amount: 24 },
      { type: 'tempModStat', target: 'tag:cpu', stat: 'compute', mul: 1.10, durationSec: 80 },
    ],
  },
  {
    id: 'ch4-data-center-expansion',
    nameKey: 'event.ch4.data-center-expansion.name',
    descKey: 'event.ch4.data-center-expansion.desc',
    eraRange: { from: 'ch4-g1', to: 'ch4-g2' }, // 2007–2009
    weight: 2,
    effects: [
      { type: 'cash', amount: 8_000 },
      { type: 'researchData', amount: 18 },
    ],
  },
  {
    id: 'ch4-financial-crisis',
    nameKey: 'event.ch4.financial-crisis.name',
    descKey: 'event.ch4.financial-crisis.desc',
    eraRange: { from: 'ch4-g1', to: 'ch4-g2' }, // 2008–2009
    weight: 1,
    effects: [
      { type: 'cash', amount: -12_000 },
      { type: 'reputation', amount: -1 },
    ],
  },
  {
    id: 'ch4-mobile-boom',
    nameKey: 'event.ch4.mobile-boom.name',
    descKey: 'event.ch4.mobile-boom.desc',
    eraRange: { from: 'ch4-g2', to: 'ch4-g3' }, // 2010–2012
    weight: 2,
    effects: [
      { type: 'cash', amount: 7_000 },
      { type: 'researchData', amount: 20 },
    ],
  },
  {
    id: 'ch4-cloud-demand',
    nameKey: 'event.ch4.cloud-demand.name',
    descKey: 'event.ch4.cloud-demand.desc',
    eraRange: { from: 'ch4-g2', to: 'ch4-g3' }, // 2011–2013
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:cloud', stat: 'bandwidth', mul: 1.15, durationSec: 90 },
      { type: 'researchData', amount: 18 },
    ],
  },
  {
    id: 'ch4-energy-price-spike',
    nameKey: 'event.ch4.energy-price-spike.name',
    descKey: 'event.ch4.energy-price-spike.desc',
    eraRange: { from: 'ch4-g3', to: 'ch4-g3' }, // 2013–2015
    weight: 2,
    effects: [
      { type: 'cash', amount: -10_000 },
      { type: 'tempModStat', target: 'tag:facility', stat: 'powerDraw', mul: 1.18, durationSec: 100 },
    ],
  },
  {
    id: 'ch4-deep-learning-breakthrough',
    nameKey: 'event.ch4.deep-learning-breakthrough.name',
    descKey: 'event.ch4.deep-learning-breakthrough.desc',
    eraRange: { from: 'ch4-g3', to: 'ch4-g3' }, // 2012–2015
    weight: 2,
    effects: [
      { type: 'researchData', amount: 35 },
      { type: 'reputation', amount: 2 },
    ],
  },
  {
    id: 'ch4-crypto-volatility',
    nameKey: 'event.ch4.crypto-volatility.name',
    descKey: 'event.ch4.crypto-volatility.desc',
    eraRange: { from: 'ch4-g4', to: 'ch4-g4' }, // 2016–2018
    weight: 2,
    effects: [
      { type: 'tempModStat', target: 'tag:gpu', stat: 'compute', mul: 1.12, durationSec: 75 },
      { type: 'cash', amount: -6_000 },
    ],
  },
  {
    id: 'ch4-carbon-policy',
    nameKey: 'event.ch4.carbon-policy.name',
    descKey: 'event.ch4.carbon-policy.desc',
    eraRange: { from: 'ch4-g4', to: 'ch4-g4' }, // 2018–2019
    weight: 1,
    effects: [
      { type: 'cash', amount: -14_000 },
      { type: 'researchData', amount: 24 },
    ],
  },
] as const satisfies readonly EventDef[];
