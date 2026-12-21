/**
 * Every i18n key the prologue logic and its tuning refer to, with the Romanian default text.
 * The orchestrator copies this object into the dictionary (`src/i18n/ro.ts`). `{name}` marks a parameter.
 */
export const PROLOGUE_KEYS_RO = {
  // Screen
  'prologue.title': 'Sala de calcul',
  'prologue.subtitle': 'Moore School, Philadelphia, 1946',
  'prologue.intro':
    'Armata are nevoie de tabele de tragere. Fiecare rând se calculează de mână, în etape. Un rând greșit strică toate rândurile care vin după el.',
  'prologue.action.assign': 'Pune la lucru',
  'prologue.action.unassign': 'Fără post',
  'prologue.action.hire': 'Angajează',
  'prologue.action.fire': 'Concediază',
  'prologue.action.buy': 'Cumpără',
  'prologue.action.equip': 'Dă calculatorul acestui om',
  'prologue.action.unequip': 'Ia calculatorul',
  'prologue.action.accept': 'Acceptă contractul',
  'prologue.action.pause': 'Pauză în sală',
  'prologue.action.resume': 'Reia lucrul',
  'prologue.action.skip': 'Sari peste prolog',
  'prologue.action.skipConfirm': 'Sari peste sala de calcul? Primești echipa, tabulatorul și o sumă de start.',

  // Posts
  'prologue.post.idle': 'Fără post',
  'prologue.post.floater': 'Mobil (se duce unde e nevoie, mai lent și mai greșit)',
  'prologue.post.work': 'Calcul: {stage}',
  'prologue.post.check': 'Verificare: {stage}',

  // Stages
  'prologue.stage.lookup.name': 'Căutare în tabele',
  'prologue.stage.lookup.desc': 'Citește coeficienții și condițiile inițiale din registre.',
  'prologue.stage.multiply.name': 'Înmulțire',
  'prologue.stage.multiply.desc': 'Etapa grea: înmulțiri lungi la calculatorul de birou.',
  'prologue.stage.punch.name': 'Perforare cartele',
  'prologue.stage.punch.desc': 'Rezultatul înmulțirii se perforează pe cartele pentru tabulator.',
  'prologue.stage.accumulate.name': 'Acumulare (metoda diferențelor)',
  'prologue.stage.accumulate.desc': 'Fiecare rând pornește de la rândul de dinainte: o greșeală trece mai departe.',
  'prologue.stage.transcribe.name': 'Rotunjire și copiere',
  'prologue.stage.transcribe.desc': 'Valoarea finală se rotunjește și se trece în tabelul de tragere.',
  'prologue.stage.verify.name': 'Verificare',
  'prologue.stage.verify.desc': 'Un verificator reface rândul terminat și prinde o greșeală cu o anumită șansă.',

  // Operators
  'prologue.operator.ruth.name': 'Ruth Kessler',
  'prologue.operator.ruth.bio': 'Echilibrată: nici cea mai rapidă, nici cea mai grijulie.',
  'prologue.operator.edna.name': 'Edna Pruitt',
  'prologue.operator.edna.bio': 'Înceată și foarte precisă; un verificator bun.',
  'prologue.operator.walt.name': 'Walt Dunmore',
  'prologue.operator.walt.bio': 'Foarte rapid, dar greșește des.',
  'prologue.operator.frances.name': 'Frances Dillard',
  'prologue.operator.frances.bio': 'Specialistă în înmulțiri lungi.',
  'prologue.operator.harold.name': 'Harold Voss',
  'prologue.operator.harold.bio': 'Veteran: calculează încet, dar nu-i scapă aproape nimic la verificare.',
  'prologue.operator.june.name': 'June Alder',
  'prologue.operator.june.bio': 'Iute la căutări în tabele și la copiat.',
  'prologue.operator.otis.name': 'Otis Brandt',
  'prologue.operator.otis.bio': 'Cel mai rapid din sală și cel mai neglijent.',
  'prologue.operator.lena.name': 'Lena Marek',
  'prologue.operator.lena.bio': 'Foarte exactă, bună la acumulări.',
  'prologue.operator.speed': 'Viteză (celule/min)',
  'prologue.operator.errorRate': 'Rată de erori',
  'prologue.operator.wage': 'Salariu ($/min)',
  'prologue.operator.catchChance': 'Șansa de a prinde o greșeală',
  'prologue.operator.checkSpeed': 'Rânduri verificate/min',

  // Contracts
  'prologue.contract.ballistic-1.name': 'Tabel de tragere, serie scurtă',
  'prologue.contract.ballistic-1.brief': 'Aberdeen: un tabel mic pentru un obuzier. Bun de învățat pe el.',
  'prologue.contract.ballistic-2.name': 'Tabel de tragere, obuzier 155 mm',
  'prologue.contract.ballistic-2.brief': 'Aberdeen: mai multe rânduri, multe înmulțiri lungi.',
  'prologue.contract.weather-2.name': 'Tabele meteorologice',
  'prologue.contract.weather-2.brief': 'Birou civil de prognoză: multe căutări, mai puține înmulțiri. Plătește ceva mai puțin.',
  'prologue.contract.ballistic-3.name': 'Tabel de tragere, serie mare',
  'prologue.contract.ballistic-3.brief': 'Aberdeen: un tabel lung. Verificarea va fi pusă la încercare.',
  'prologue.contract.actuarial-3.name': 'Tabele actuariale',
  'prologue.contract.actuarial-3.brief': 'Companie de asigurări: tabel lung, cu multe acumulări.',
  'prologue.contract.ballistic-final.name': 'Tabele pentru rachetă și proiectil nou',
  'prologue.contract.ballistic-final.brief': 'Prea mare pentru oameni. Se spune că o mașină nouă e pe drum.',
  'prologue.contract.census-final.name': 'Prelucrare de recensământ',
  'prologue.contract.census-final.brief': 'Prea mare pentru oameni. Se spune că o mașină nouă e pe drum.',
  'prologue.contract.category.military': 'Militar',
  'prologue.contract.category.civilian': 'Civil',

  // Items
  'prologue.item.calculator.name': 'Calculator mecanic de birou',
  'prologue.item.calculator.desc': 'Un om care înmulțește cu el lucrează mult mai repede și greșește mai rar.',
  'prologue.item.tabulator.name': 'Tabulator cu cartele',
  'prologue.item.tabulator.desc':
    'Face acumularea singur, aproape fără greșeli. În schimb, cartelele trebuie perforate: apare o etapă nouă.',

  // Metrics
  'prologue.metric.validRowsPerMinute': 'Rânduri validate pe minut',
  'prologue.metric.errorRate': 'Rata de erori',
  'prologue.metric.queue': 'Coadă',
  'prologue.metric.capacity': 'Debit (celule/min)',
  'prologue.metric.bottleneck': 'Blocaj',
  'prologue.metric.bottleneck.none': 'Niciunul',
  'prologue.metric.projectedFinish': 'Terminare estimată',
  'prologue.metric.deadline': 'Termen',
  'prologue.metric.slack': 'Marjă',
  'prologue.metric.unpaid': 'Salariile nu se mai pot plăti: toată lumea lucrează încet.',

  // Events (log lines)
  'prologue.event.started': 'Ai primit primul tabel și trei calculatoare umane.',
  'prologue.event.contractAccepted': 'Contract acceptat: {name}.',
  'prologue.event.delivered': 'Tabel livrat: {name}. Ai primit {payout}.',
  'prologue.event.deliveredBad': 'Au rămas {badRows} rânduri greșite în tabel; plata a fost redusă.',
  'prologue.event.deliveredLate': 'Livrat cu întârziere; plata a fost redusă.',
  'prologue.event.errorCaught': 'Un verificator a găsit o greșeală în rândul {row}. Rândurile care depind de ea se refac.',
  'prologue.event.bottleneck': 'Blocaj la etapa „{stage}”: coada crește mai repede decât se golește.',
  'prologue.event.hired': '{name} a început lucrul.',
  'prologue.event.fired': '{name} a fost concediat.',
  'prologue.event.bought': '{item} a ajuns în sală.',
  'prologue.event.machineAnnounced': 'Se anunță o mașină electronică: va sosi în curând.',
  'prologue.event.machineArrived': 'Mașina a sosit. Sala de calcul nu mai are ce face singură.',
  'prologue.event.skipped': 'Ai sărit peste sala de calcul. Echipa, tabulatorul și o sumă de start te așteaptă.',

  // Errors (returned by commands)
  'prologue.error.notActive': 'Sala de calcul nu mai este activă.',
  'prologue.error.unknownOperator': 'Nu există acest om în sală.',
  'prologue.error.badPost': 'Post invalid.',
  'prologue.error.badStage': 'Etapă invalidă.',
  'prologue.error.stageAutomated': 'Această etapă o face tabulatorul.',
  'prologue.error.alreadyHired': 'E deja angajat.',
  'prologue.error.roomFull': 'Nu mai încape nimeni în sală.',
  'prologue.error.notEnoughCash': 'Nu ai destui bani.',
  'prologue.error.noFreeCalculator': 'Nu ai niciun calculator liber.',
  'prologue.error.badArgument': 'Argument invalid.',
  'prologue.error.locked': 'Încă nu este disponibil.',
  'prologue.error.soldOut': 'Nu mai sunt unități de cumpărat.',
  'prologue.error.contractActive': 'Ai deja un contract în lucru.',
  'prologue.error.notOffered': 'Contractul nu este oferit acum.',
} as const;

export type PrologueKey = keyof typeof PROLOGUE_KEYS_RO;

export const stageKey = (stage: string, part: 'name' | 'desc'): string => `prologue.stage.${stage}.${part}`;
export const operatorKey = (id: string, part: 'name' | 'bio'): string => `prologue.operator.${id}.${part}`;
export const contractKey = (id: string, part: 'name' | 'brief'): string => `prologue.contract.${id}.${part}`;
export const itemKey = (item: string, part: 'name' | 'desc'): string => `prologue.item.${item}.${part}`;
