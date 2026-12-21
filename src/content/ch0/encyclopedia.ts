import type { TranslationKey } from '../../i18n/ro';

export interface EncyclopediaEntry {
  readonly id: string;
  readonly titleKey: Extract<TranslationKey, `encyclopedia.${string}.title`>;
  readonly tooltipKey: Extract<TranslationKey, `encyclopedia.${string}.tooltip`>;
  readonly bodyKey: Extract<TranslationKey, `encyclopedia.${string}.body`>;
}

export const CH0_ENCYCLOPEDIA = [
  {
    id: 'calculator-uman',
    titleKey: 'encyclopedia.calculator-uman.title',
    tooltipKey: 'encyclopedia.calculator-uman.tooltip',
    bodyKey: 'encyclopedia.calculator-uman.body',
  },
  {
    id: 'plugboard',
    titleKey: 'encyclopedia.plugboard.title',
    tooltipKey: 'encyclopedia.plugboard.tooltip',
    bodyKey: 'encyclopedia.plugboard.body',
  },
  {
    id: 'tabulator',
    titleKey: 'encyclopedia.tabulator.title',
    tooltipKey: 'encyclopedia.tabulator.tooltip',
    bodyKey: 'encyclopedia.tabulator.body',
  },
  {
    id: 'eniac',
    titleKey: 'encyclopedia.eniac.title',
    tooltipKey: 'encyclopedia.eniac.tooltip',
    bodyKey: 'encyclopedia.eniac.body',
  },
  {
    id: 'tub-electronic',
    titleKey: 'encyclopedia.tub-electronic.title',
    tooltipKey: 'encyclopedia.tub-electronic.tooltip',
    bodyKey: 'encyclopedia.tub-electronic.body',
  },
  {
    id: 'releu',
    titleKey: 'encyclopedia.releu.title',
    tooltipKey: 'encyclopedia.releu.tooltip',
    bodyKey: 'encyclopedia.releu.body',
  },
  {
    id: 'bit-si-cuvant',
    titleKey: 'encyclopedia.bit-si-cuvant.title',
    tooltipKey: 'encyclopedia.bit-si-cuvant.tooltip',
    bodyKey: 'encyclopedia.bit-si-cuvant.body',
  },
  {
    id: 'program-memorat',
    titleKey: 'encyclopedia.program-memorat.title',
    tooltipKey: 'encyclopedia.program-memorat.tooltip',
    bodyKey: 'encyclopedia.program-memorat.body',
  },
  {
    id: 'arhitectura-von-neumann',
    titleKey: 'encyclopedia.arhitectura-von-neumann.title',
    tooltipKey: 'encyclopedia.arhitectura-von-neumann.tooltip',
    bodyKey: 'encyclopedia.arhitectura-von-neumann.body',
  },
  {
    id: 'linie-de-intarziere-cu-mercur',
    titleKey: 'encyclopedia.linie-de-intarziere-cu-mercur.title',
    tooltipKey: 'encyclopedia.linie-de-intarziere-cu-mercur.tooltip',
    bodyKey: 'encyclopedia.linie-de-intarziere-cu-mercur.body',
  },
  {
    id: 'tub-williams-kilburn',
    titleKey: 'encyclopedia.tub-williams-kilburn.title',
    tooltipKey: 'encyclopedia.tub-williams-kilburn.tooltip',
    bodyKey: 'encyclopedia.tub-williams-kilburn.body',
  },
  {
    id: 'tambur-magnetic',
    titleKey: 'encyclopedia.tambur-magnetic.title',
    tooltipKey: 'encyclopedia.tambur-magnetic.tooltip',
    bodyKey: 'encyclopedia.tambur-magnetic.body',
  },
  {
    id: 'cartela-perforata',
    titleKey: 'encyclopedia.cartela-perforata.title',
    tooltipKey: 'encyclopedia.cartela-perforata.tooltip',
    bodyKey: 'encyclopedia.cartela-perforata.body',
  },
  {
    id: 'procesare-pe-loturi',
    titleKey: 'encyclopedia.procesare-pe-loturi.title',
    tooltipKey: 'encyclopedia.procesare-pe-loturi.tooltip',
    bodyKey: 'encyclopedia.procesare-pe-loturi.body',
  },
  {
    id: 'subrutina',
    titleKey: 'encyclopedia.subrutina.title',
    tooltipKey: 'encyclopedia.subrutina.tooltip',
    bodyKey: 'encyclopedia.subrutina.body',
  },
  {
    id: 'asamblor',
    titleKey: 'encyclopedia.asamblor.title',
    tooltipKey: 'encyclopedia.asamblor.tooltip',
    bodyKey: 'encyclopedia.asamblor.body',
  },
  {
    id: 'virgula-fixa',
    titleKey: 'encyclopedia.virgula-fixa.title',
    tooltipKey: 'encyclopedia.virgula-fixa.tooltip',
    bodyKey: 'encyclopedia.virgula-fixa.body',
  },
  {
    id: 'virgula-mobila',
    titleKey: 'encyclopedia.virgula-mobila.title',
    tooltipKey: 'encyclopedia.virgula-mobila.tooltip',
    bodyKey: 'encyclopedia.virgula-mobila.body',
  },
  {
    id: 'miez-magnetic',
    titleKey: 'encyclopedia.miez-magnetic.title',
    tooltipKey: 'encyclopedia.miez-magnetic.tooltip',
    bodyKey: 'encyclopedia.miez-magnetic.body',
  },
  {
    id: 'ferita',
    titleKey: 'encyclopedia.ferita.title',
    tooltipKey: 'encyclopedia.ferita.tooltip',
    bodyKey: 'encyclopedia.ferita.body',
  },
  {
    id: 'flop-s',
    titleKey: 'encyclopedia.flop-s.title',
    tooltipKey: 'encyclopedia.flop-s.tooltip',
    bodyKey: 'encyclopedia.flop-s.body',
  },
  {
    id: 'putere-absorbita',
    titleKey: 'encyclopedia.putere-absorbita.title',
    tooltipKey: 'encyclopedia.putere-absorbita.tooltip',
    bodyKey: 'encyclopedia.putere-absorbita.body',
  },
  {
    id: 'sarcina-termica',
    titleKey: 'encyclopedia.sarcina-termica.title',
    tooltipKey: 'encyclopedia.sarcina-termica.tooltip',
    bodyKey: 'encyclopedia.sarcina-termica.body',
  },
  {
    id: 'racire-cu-aer',
    titleKey: 'encyclopedia.racire-cu-aer.title',
    tooltipKey: 'encyclopedia.racire-cu-aer.tooltip',
    bodyKey: 'encyclopedia.racire-cu-aer.body',
  },
  {
    id: 'tranzistor-cu-contact-punctual',
    titleKey: 'encyclopedia.tranzistor-cu-contact-punctual.title',
    tooltipKey: 'encyclopedia.tranzistor-cu-contact-punctual.tooltip',
    bodyKey: 'encyclopedia.tranzistor-cu-contact-punctual.body',
  },
  {
    id: 'fiabilitate',
    titleKey: 'encyclopedia.fiabilitate.title',
    tooltipKey: 'encyclopedia.fiabilitate.tooltip',
    bodyKey: 'encyclopedia.fiabilitate.body',
  },
  {
    id: 'peak-vs-sustained',
    titleKey: 'encyclopedia.peak-vs-sustained.title',
    tooltipKey: 'encyclopedia.peak-vs-sustained.tooltip',
    bodyKey: 'encyclopedia.peak-vs-sustained.body',
  },
] as const satisfies readonly EncyclopediaEntry[];
