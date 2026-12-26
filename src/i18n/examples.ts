import type { ExampleId, VariantId } from "../app/examples";
import type { Lang } from "./index";

// Captions of the wiki's live examples: what to look at, and a name for every case. Both languages are typed
// against the examples themselves, so a missing caption fails the typecheck.

type Texts = { [K in ExampleId]: { text: string; cases: Record<VariantId<K>, string> } };

const en: Texts = {
  loop: { text: "A complete first computer: power, control, compute, memory and a card reader in one row, with two fans below the tubes.", cases: { whole: "Everything in place" } },
  feed: { text: "A machine runs once it touches a transformer or a power cable leads to it. Both work equally well.", cases: { apart: "Not connected", touching: "Touching", cable: "Power cable" } },
  power: { text: "Five tube banks want more than one transformer can give. Compute is served last, so it is what gets cut.", cases: { one: "One transformer", two: "A second one", eco: "Eco instead" } },
  panel: { text: "The panel closes a one-tile gap. Everything that touches it is powered too.", cases: { without: "Gap", with: "Panel in the gap" } },
  relay: { text: "The same machine on two contracts. Its relay calculator adds a little speed to simple work, but holds back work that needs ten digits.", cases: { simple: "Eight-digit work", precise: "Ten-digit work" } },
  precision: { text: "One relay calculator is enough to spoil ten-digit work for the whole cluster.", cases: { with: "Relay calculator in it", without: "Tubes only" } },
  bank: { text: "Two banks side by side give twice the output and heat each other. Four fans in the lane below take care of that.", cases: { one: "One bank", two: "Two banks", cooled: "Two banks and fans" } },
  multiplier: { text: "The same parallel contract on both. The multiplier is faster by itself and earns the larger tag bonus.", cases: { bank: "Accumulator Bank", multiplier: "Multiplier" } },
  control: { text: "Compute and memory alone do nothing. Something has to tell them what comes next.", cases: { without: "No Master Programmer", with: "With one" } },
  serial: { text: "The Master Programmer every cluster needs already gives the serial bonus. Stored-Program research raises it.", cases: { conductor: "Before the research", stored: "After it" } },
  table: { text: "One Function Table is plenty for a small contract. A large one wants four times as much memory and slows to a crawl.", cases: { small: "Small contract", large: "Large contract" } },
  distance: { text: "The same parts, once next to each other and once at the end of a cable. This contract is impatient, so the distance costs a third of the output.", cases: { near: "Touching", far: "Six tiles away" } },
  memory: { text: "This contract wants 4,000 bytes at hand. With less, it runs slower in proportion.", cases: { table: "Function Table", mercury: "Mercury Delay Line" } },
  bandwidth: { text: "Enough room in both, but this contract streams data. The faster memory more than doubles the output.", cases: { mercury: "Mercury Delay Line", williams: "Williams Tube" } },
  cards: { text: "The data arrives on punched cards. Put a reader anywhere in the cluster.", cases: { without: "No reader", with: "With a reader" } },
  fan: { text: "One bank on Boost. A fan only helps the lane it blows into. Fans from several sides never fight each other, they add up.", cases: { none: "No fan", away: "Facing away", toward: "Facing the tubes", four: "Four, two sides" } },
  air: { text: "Fans carry heat off the tubes and into the room. With four banks the room itself heats up, and then fans only blow hot air. The handler empties the room but does not reach the tubes. A large machine needs both.", cases: { fans: "Only fans", handler: "Only an air handler", both: "Both" } },
  cluster: { text: "Touching parts or a data cable make one cluster. With a gap, the second bank is not part of it and stands idle. A second control unit and memory make a cluster of its own.", cases: { touching: "Touching", gap: "Gap", cable: "Data cable", two: "Two clusters" } },
  overclock: { text: "The same cooled machine at three settings. More speed always costs more power and heat.", cases: { eco: "Eco", balanced: "Balanced", boost: "Boost" } },
  stability: { text: "Both run the clock at 1.35×. Without extra voltage, part of the work comes out wrong and has to be done again.", cases: { low: "Voltage 1.00×", high: "Voltage 1.20×" } },
  research: { text: "Research takes its share of the same machine. The contract gets the rest.", cases: { off: "No research", on: "Research at 35%" } },
  balance: { text: "This machine loses three quarters of its output to a lack of memory. A second bank doubles what is left. Memory for about the same price brings all of it back.", cases: { start: "At the start", bank: "One more bank", memory: "More memory" } },
  phases: { text: "One contract, one machine. The first part runs well, the second needs memory this machine does not have.", cases: { first: "Part one", second: "Part two" } },
  drum: { text: "The same transistors twice. With a Function Table there is nowhere to keep the program, so the contract cannot even start.", cases: { without: "No drum", with: "With a drum" } },
  program: { text: "One machine and one contract, only the cards of its program lie in different places. In the first case it spends three quarters of its time waiting.", cases: { loose: "As the cards came", good: "Well arranged", core: "In core memory" } },
  germanium: { text: "Two tube banks without fans, and one germanium board. Right beside them it gets too warm. A partition or a gap keeps it cool.", cases: { beside: "Beside the tubes", wall: "Behind a partition", apart: "Three tiles away" } },
  swap: { text: "Two tube banks with four fans, or two boards that fit on the area of one bank. Look at the power.", cases: { tubes: "Tubes", boards: "Transistors" } },
  sequencer: { text: "Without control, a cluster does not compute, no matter how modern the rest is.", cases: { without: "No sequencer", with: "With one" } },
  tape: { text: "The data comes on tape. A card reader cannot do anything with it.", cases: { without: "Card reader", with: "Tape unit" } },
  junction: { text: "A junction processor on Boost. Two fans make the difference between hot and comfortable.", cases: { none: "No fan", fans: "Two fans" } },
  silicon: { text: "No fan in sight, not even on Boost. Silicon stays well inside its limits.", cases: { calm: "Balanced", boost: "Boost" } },
};

const ro: Texts = {
  loop: { text: "Un prim calculator complet: curent, control, calcul, memorie și cititor de cartele pe un rând, cu două ventilatoare sub tuburi.", cases: { whole: "Totul la locul lui" } },
  feed: { text: "O mașină merge dacă atinge un transformator sau dacă ajunge la ea un cablu de putere. Ambele sunt la fel de bune.", cases: { apart: "Neconectat", touching: "Lipit", cable: "Cablu de putere" } },
  power: { text: "Cinci bănci de tuburi cer mai mult decât dă un transformator. Compute-ul e servit ultimul, deci el pierde.", cases: { one: "Un transformator", two: "Încă unul", eco: "Mai bine Eco" } },
  panel: { text: "Panoul închide un gol de un tile. Tot ce îl atinge primește și el curent.", cases: { without: "Gol", with: "Panou în gol" } },
  relay: { text: "Aceeași mașină la două contracte. Calculatorul cu relee adaugă puțină viteză la munca simplă, dar frânează munca de zece cifre.", cases: { simple: "Muncă de opt cifre", precise: "Muncă de zece cifre" } },
  precision: { text: "Un singur calculator cu relee strică munca de zece cifre pentru tot clusterul.", cases: { with: "Cu relee", without: "Doar tuburi" } },
  bank: { text: "Două bănci alăturate produc dublu și se încălzesc una pe alta. Patru ventilatoare pe culoarul de dedesubt rezolvă problema.", cases: { one: "O bancă", two: "Două bănci", cooled: "Două și ventilatoare" } },
  multiplier: { text: "Același contract paralel pe amândouă. Multiplicatorul e mai rapid și primește și bonusul de tag mai mare.", cases: { bank: "Bancă de acumulatoare", multiplier: "Multiplicator" } },
  control: { text: "Calculul și memoria singure nu fac nimic. Cineva trebuie să le spună ce urmează.", cases: { without: "Fără Master Programmer", with: "Cu el" } },
  serial: { text: "Master Programmer-ul, obligatoriu în orice cluster, dă deja bonusul serial. Cercetarea Program stocat îl mărește.", cases: { conductor: "Înainte de cercetare", stored: "După" } },
  table: { text: "Un Tabel de funcții ajunge pentru un contract mic. Unul mare vrea de patru ori mai multă memorie și abia se târăște.", cases: { small: "Contract mic", large: "Contract mare" } },
  distance: { text: "Aceleași piese, o dată lipite și o dată la capătul unui cablu. Contractul e nerăbdător, deci distanța costă o treime din producție.", cases: { near: "Lipite", far: "La șase tile-uri" } },
  memory: { text: "Contractul vrea 4.000 de octeți la îndemână. Cu mai puțini, merge proporțional mai încet.", cases: { table: "Tabel de funcții", mercury: "Linie cu mercur" } },
  bandwidth: { text: "Încape în amândouă, dar contractul transferă mult. Memoria mai rapidă face producția de peste două ori mai mare.", cases: { mercury: "Linie cu mercur", williams: "Tub Williams" } },
  cards: { text: "Datele vin pe cartele perforate. Pune un cititor oriunde în cluster.", cases: { without: "Fără cititor", with: "Cu cititor" } },
  fan: { text: "O bancă pe Boost. Ventilatorul ajută doar culoarul în care suflă. Ventilatoarele din mai multe părți nu se încurcă, ci se adună.", cases: { none: "Fără ventilator", away: "Suflă invers", toward: "Spre tuburi", four: "Patru, din două părți" } },
  air: { text: "Ventilatoarele iau căldura de pe tuburi și o lasă în cameră. Cu patru bănci se încălzește camera însăși, iar ventilatoarele suflă aer cald. Unitatea de aer golește camera, dar nu ajunge la tuburi. O mașină mare are nevoie de ambele.", cases: { fans: "Doar ventilatoare", handler: "Doar unitatea de aer", both: "Ambele" } },
  cluster: { text: "Piesele care se ating sau un cablu de date fac un singur cluster. Cu un gol între ele, a doua bancă nu face parte din el și stă degeaba. Un al doilea control și memorie fac un cluster separat.", cases: { touching: "Lipite", gap: "Gol", cable: "Cablu de date", two: "Două clustere" } },
  overclock: { text: "Aceeași mașină răcită, la trei setări. Viteza în plus costă mereu putere și căldură.", cases: { eco: "Eco", balanced: "Echilibrat", boost: "Boost" } },
  stability: { text: "Ambele merg la clock 1,35×. Fără tensiune în plus, o parte din muncă iese greșit și se face din nou.", cases: { low: "Tensiune 1,00×", high: "Tensiune 1,20×" } },
  research: { text: "Cercetarea își ia partea din aceeași mașină. Contractul primește restul.", cases: { off: "Fără cercetare", on: "Cercetare la 35%" } },
  balance: { text: "Mașina pierde trei sferturi din producție din lipsă de memorie. O a doua bancă dublează ce a rămas. Memoria, la aproape același preț, aduce totul înapoi.", cases: { start: "La început", bank: "Încă o bancă", memory: "Mai multă memorie" } },
  phases: { text: "Un contract, o mașină. Prima parte merge bine, a doua cere memorie pe care mașina nu o are.", cases: { first: "Partea întâi", second: "Partea a doua" } },
  drum: { text: "Aceiași tranzistori de două ori. Cu un Tabel de funcții nu ai unde ține programul, deci contractul nici nu pornește.", cases: { without: "Fără tambur", with: "Cu tambur" } },
  program: { text: "O mașină și un contract, doar cartelele programului stau în alte locuri. În primul caz, trei sferturi din timp se duc pe așteptare.", cases: { loose: "Cum au venit cartelele", good: "Bine aranjate", core: "În memoria cu ferite" } },
  germanium: { text: "Două bănci de tuburi fără ventilatoare și o placă cu germaniu. Lipită de ele se încălzește prea tare. Un perete sau un spațiu o ține rece.", cases: { beside: "Lângă tuburi", wall: "După un perete", apart: "La trei tile-uri" } },
  swap: { text: "Două bănci de tuburi cu patru ventilatoare sau două plăci care încap pe suprafața unei bănci. Uită-te la consum.", cases: { tubes: "Tuburi", boards: "Tranzistori" } },
  sequencer: { text: "Fără control, un cluster nu calculează, oricât de modern ar fi restul.", cases: { without: "Fără secvențiator", with: "Cu unul" } },
  tape: { text: "Datele vin pe bandă. Un cititor de cartele nu are ce face cu ele.", cases: { without: "Cititor de cartele", with: "Unitate de bandă" } },
  junction: { text: "Un procesor cu joncțiuni pe Boost. Două ventilatoare fac diferența dintre fierbinte și confortabil.", cases: { none: "Fără ventilator", fans: "Două ventilatoare" } },
  silicon: { text: "Niciun ventilator, nici măcar pe Boost. Siliciul rămâne mult sub limitele lui.", cases: { calm: "Balanced", boost: "Boost" } },
};

export const EXAMPLE_TEXT: Record<Lang, Texts> = { en, ro };
