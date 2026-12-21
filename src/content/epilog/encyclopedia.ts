import type { EncyclopediaEntry } from '../ch0/encyclopedia';

export const EPILOG_ENCYCLOPEDIA = [
  {
    id: 'ch8-landauer-limit',
    titleKey: 'encyclopedia.ch8-landauer-limit.title',
    tooltipKey: 'encyclopedia.ch8-landauer-limit.tooltip',
    bodyKey: 'encyclopedia.ch8-landauer-limit.body',
  },
  {
    id: 'ch8-reversible-computing',
    titleKey: 'encyclopedia.ch8-reversible-computing.title',
    tooltipKey: 'encyclopedia.ch8-reversible-computing.tooltip',
    bodyKey: 'encyclopedia.ch8-reversible-computing.body',
  },
  {
    id: 'ch8-heat-wall',
    titleKey: 'encyclopedia.ch8-heat-wall.title',
    tooltipKey: 'encyclopedia.ch8-heat-wall.tooltip',
    bodyKey: 'encyclopedia.ch8-heat-wall.body',
  },
] as const satisfies readonly EncyclopediaEntry[];
