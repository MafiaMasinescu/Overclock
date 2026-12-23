// General wording for every era after the first, under key@later. An era's own key@era still comes first.

export const later_en = {
  "issue.unpowered@later": "A cluster has no power. Touch a powered part or lay a power cable.",
  "issue.over-capacity@later": "The machines ask for more power than there is. Add a supply.",
  "tagd.memory-heavy@later": "Large working set. Check minimum and recommended memory first.",
  "tagd.bandwidth@later": "Moves lots of data per second. Fast memory helps most.",
  "tagd.thermal@later": "A long phase at full load. Nothing gets a rest, so check your cooling.",
  "insp.air_hint@later": "Removes heat from the whole hall, wherever it stands. It also cools the tiles it reaches.",
  "insp.fan_hint@later": "Cools the blue tiles it reaches. Several on the same spot add up. Each extra one helps a little less.",
  "wire.press.hint@later": "The hottest part counts. Eco, or more cooling.",
  "reason.expired@later": "The offer has expired", "ev.DIRECTIVE_ACCEPTED@later": "Accepted: {directive}", "ev.TELEGRAM_ARRIVED@later": "New offer: {directive}",
};

export const later_ro: Record<keyof typeof later_en, string> = {
  "issue.unpowered@later": "Un cluster nu are curent. Atinge o piesă alimentată sau trage un cablu de putere.",
  "issue.over-capacity@later": "Mașinile cer mai mult curent decât există. Adaugă o alimentare.",
  "tagd.memory-heavy@later": "Set de lucru mare. Uită-te întâi la memoria minimă și recomandată.",
  "tagd.bandwidth@later": "Mută multe date pe secundă. Ajută cel mai mult memoria rapidă.",
  "tagd.thermal@later": "O fază lungă la sarcină maximă. Nimic nu are pauză, deci verifică răcirea.",
  "insp.air_hint@later": "Scoate căldura din toată hala, oriunde ar sta. Răcește și tile-urile la care ajunge.",
  "insp.fan_hint@later": "Răcește tile-urile albastre la care ajunge. Mai multe spre același loc se adună. Fiecare în plus ajută puțin mai puțin.",
  "wire.press.hint@later": "Contează cea mai fierbinte piesă. Eco sau mai multă răcire.",
  "reason.expired@later": "Oferta a expirat", "ev.DIRECTIVE_ACCEPTED@later": "Acceptat: {directive}", "ev.TELEGRAM_ARRIVED@later": "Ofertă nouă: {directive}",
};
