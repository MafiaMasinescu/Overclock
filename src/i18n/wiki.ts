import { BALANCE, eraById, MODULE_MAP } from "../sim/content";
import { INCIDENTS } from "../sim/incidents";
import { CHIPS_PER_CRYOSTAT, RACKS_PER_SWITCH, READERS_PER_CHANNEL, SHAKE_REACH } from "../sim/layout";
import type { EraDef } from "../sim/era";
import type { Lang } from "./index";
import { CACHE } from "../sim/cache";
import { QUANTUM } from "../sim/quantum";
import { SYNC } from "../sim/sync";
import { TRAFFIC } from "../sim/traffic";
import { WIKI_DATACENTRE } from "./wiki-datacentre";
import { WIKI_LATER } from "./wiki-later";
import { WIKI_MAINFRAME } from "./wiki-mainframe";
import { WIKI_PERSONAL } from "./wiki-personal";
import { WIKI_QUANTUM } from "./wiki-quantum";
import { WIKI_TRAINING } from "./wiki-training";

// Wiki pages. [[page]] links to another page; {name} is filled from the balance tables, so the text cannot drift
// from the simulation. `ro` is typed against `en`, so a missing page fails the typecheck.

const O = BALANCE.oc, pct = (v: number) => String(Math.round(v * 100));
const power = (p: { freq: number; volt: number }) => p.freq * p.volt * p.volt;
const TUBE = MODULE_MAP["tube-accumulator"].thermal, GERMANIUM = MODULE_MAP["discrete-processor"].thermal, SILICON = MODULE_MAP["integrated-processor"].thermal;
const PLASTIC = MODULE_MAP["cisc-board"].thermal, SERVER = MODULE_MAP["web-rack"].thermal, CRAC = MODULE_MAP["floor-cooler"], CHIP = MODULE_MAP["gpu-rack"].thermal, HX = MODULE_MAP["heat-exchanger"], LAB = MODULE_MAP["error-decoder"].thermal;
const TAPE = MODULE_MAP["tape-drive"].reader!, DISK = MODULE_MAP["disk-file"].reader!;
/** Numbers are written the way the language writes them; strings stay as they are. */
export const WIKI_NUMBERS: Record<string, string | number> = {
  feed: String(MODULE_MAP["mains-feed"].supplyW / 1000), room: String(eraById("tube").airW / 1000), air: String(MODULE_MAP["air-handler"].extractionW / 1000),
  labor: String(BALANCE.laborPerModule), cable: String(BALANCE.laborPerRoute), sell: pct(BALANCE.salvageRatio), credit: String(-BALANCE.creditLimit),
  ambient: String(BALANCE.ambientC), normal: String(TUBE.normal), warning: String(TUBE.warning), critical: String(TUBE.critical), shutdown: String(TUBE.shutdown), fee: String(BALANCE.shutdownFee),
  ecoClock: pct(1 - O.eco.freq), ecoPower: pct(1 - power(O.eco)), boostClock: pct(O.boost.freq - 1), boostPower: pct(power(O.boost) - 1), trip: String(INCIDENTS.strain.tripFee),
  step: String(BALANCE.latencyPerStepUs), slots: String(BALANCE.taskSlots), ttl: String(INCIDENTS.telegram.ttlSec), moth: String(INCIDENTS.moth.ttlSec),
  fanRange: String(MODULE_MAP["ventilation-fan"].fanRange), relay: String(MODULE_MAP["relay-calculator"].precisionDigits), tube: String(MODULE_MAP["tube-accumulator"].precisionDigits),
  perChannel: READERS_PER_CHANNEL, supply2: MODULE_MAP["regulated-supply"].supplyW / 1000, air2: MODULE_MAP["chilled-air"].extractionW / 1000, airRange: MODULE_MAP["chilled-air"].fanRange,
  g1: GERMANIUM.normal, g2: GERMANIUM.warning, g3: GERMANIUM.critical, g4: GERMANIUM.shutdown, s1: SILICON.normal, s4: SILICON.shutdown, core: MODULE_MAP["core-memory"].memoryBytes, drum: MODULE_MAP["magnetic-drum"].bufferChars,
  supply4: MODULE_MAP["ups"].supplyW / 1000, room4: eraById("datacentre").airW / 1000, air4: CRAC.extractionW / 1000, air4Range: CRAC.fanRange, aisle: MODULE_MAP["containment"].fanRange, d1: SERVER.normal, d2: SERVER.warning, d3: SERVER.critical, d4: SERVER.shutdown,
  good: TRAFFIC.good * 100, poor: TRAFFIC.poor * 100, outage: TRAFFIC.outage.sec, warn: TRAFFIC.outage.warn,
  supply6: MODULE_MAP["filtered-supply"].supplyW / 1000, room6: eraById("quantum").airW / 1000, q1: LAB.normal, q2: LAB.warning, q3: LAB.critical, q4: LAB.shutdown, us1: MODULE_MAP["superconducting-qpu"].coherence, us2: MODULE_MAP["modular-qpu"].coherence,
  correct: QUANTUM.correct, spareCost: pct(1 - QUANTUM.spare), unread: pct(1 - QUANTUM.unread), shakeLeft: pct(QUANTUM.shake), shakeReach: SHAKE_REACH, perCryostat: CHIPS_PER_CRYOSTAT, perCompressor: MODULE_MAP["compressor"].helium, perGenerator: MODULE_MAP["pulse-generator"].drives,
  supply5: MODULE_MAP["substation"].supplyW / 1e6, room5: eraById("training").airW / 1000, air5: MODULE_MAP["liquid-distributor"].extractionW / 1000, hx5: HX.extractionW / 1000, hxRange: HX.fanRange, c1: CHIP.normal, c2: CHIP.warning, c3: CHIP.critical, c4: CHIP.shutdown,
  perSwitch: RACKS_PER_SWITCH, photonic: pct(SYNC.photonic), gpuDigits: MODULE_MAP["gpu-rack"].precisionDigits, matrixDigits: MODULE_MAP["matrix-rack"].precisionDigits,
  supply3: MODULE_MAP["switching-supply"].supplyW, room3: eraById("personal").airW, fan3: MODULE_MAP["case-fan"].fanRange, p1: PLASTIC.normal, p2: PLASTIC.warning, p3: PLASTIC.critical, p4: PLASTIC.shutdown,
  cache: MODULE_MAP["sram-cache"].cacheBytes / 1024, dram: MODULE_MAP["dram-board"].memoryBytes / 1024, ciscWait: MODULE_MAP["cisc-board"].wait, riscWait: MODULE_MAP["risc-board"].wait, soft: CACHE.soft, bus: CACHE.bus * 100,
  tapeRate: TAPE.seq, tapeRun: TAPE.runSec, tapeRewind: TAPE.rewindSec, diskRate: DISK.seq, diskRandom: DISK.rnd,
};

const en = {
  "guide:loop": ["You run a computing company in 1946. Clients pay for calculations, and your machines do the calculating.",
    "Accept a contract in Operations. Its [[guide:tags|tags]], memory needs and deadline tell you what kind of machine it wants. Build or adjust that machine in Design Mode, deliver the result, and you earn cash, Research Data and reputation.",
    "Cash buys hardware. Research Data unlocks better hardware. Reputation opens bigger contracts. The goal of this era is the transistor.",
    "New here? Read [[guide:cluster]] next, then [[guide:output]]."],
  "guide:cluster": ["A cluster is a group of modules that can exchange data, because they touch or because a data cable joins them. It works as one computer. Your whole hall is a small data centre.",
    "Every cluster needs three things: control ([[module:master-programmer]]), memory (such as a [[module:function-table]]) and compute (such as an [[module:tube-accumulator]]). It also needs [[guide:power|power]].",
    "Where does a new part belong? If it touches a cluster, or a data cable leads to one, it joins that cluster. If it links two, they become one. Otherwise it stays on its own, and becomes a working cluster once it has control, memory and compute of its own. Transformers, panels, fans and air handlers never belong to a cluster.",
    "Design Mode outlines every cluster in its colour, and the tag says what is still missing. While you hold a part over the grid, it tells you what it would join. Auto-route ties incomplete groups to the nearest cluster with a Master Programmer.",
    "A contract runs on one cluster at a time, and you choose which one when you accept it. Two separate clusters can work on two contracts without sharing."],
  "guide:output": ["Theoretical compute is what the tubes could do if nothing got in their way. Useful compute is what reaches your contracts, and it is the only number that earns money.",
    "The difference is lost in steps, and each step takes its share of what is left: [[loss:power]], [[loss:thermal]], [[loss:memory]], [[loss:interconnect]], [[loss:stability]], [[loss:precision]] and [[loss:research]]. A good match with the contract's tags can add output back: see [[loss:suitability]].",
    "Open Telemetry to see the losses as one bar. Always fix the largest one first. A machine that is short of memory gains far more from a memory module than from another tube bank."],
  "guide:tags": ["Tags describe the kind of work inside a contract. Click any tag to see exactly what it does.",
    "Five of them change speed when your cluster has the right part: [[tag:serial]], [[tag:parallel]], [[tag:memory-heavy]], [[tag:bandwidth]] and [[tag:latency]]. [[tag:vector]] counts as parallel.",
    "Two are strict: [[tag:io]] needs a card reader, and [[tag:high-precision]] needs {tube}-digit hardware. The rest tell you what to expect."],
  "guide:power": ["Each [[module:mains-feed]] adds {feed} kW to one supply that the whole hall shares. A module can use it if it touches a powered module or is joined to one by a power cable.",
    "When demand is higher than supply, cooling is served first, then control, memory and card readers, and compute last. A shortage therefore shows up as lost compute. Add a transformer or switch a cluster to Eco."],
  "guide:heat": ["Nearly every watt a module uses turns into heat on its own tiles and spreads slowly to the tiles around it. Hot tubes lose output, make errors, and finally switch off.",
    "For tubes: up to {normal}°C is safe. From {normal} to {warning}°C they lose a few percent. From {warning} to {critical}°C they slow down clearly. Above {critical}°C they also make errors. At {shutdown}°C the module trips and costs you ${fee}. Relays and mercury reach their limits a little earlier.",
    "There are two separate heat problems. The first is a hot spot: a few tiles get more heat than they can pass on. Point a [[module:ventilation-fan]] at it, leave gaps between tube banks, or use Eco.",
    "The second is a warm room. By itself the room can remove {room} kW, no matter where the machines stand. When all of them together make more, the whole room heats up and every tile with it. An [[module:air-handler]] adds {air} kW. Telemetry shows both numbers under Heat extraction.",
    "Fans on the same tile add up, from one side or from every side. They never work against each other, and machines do not block the air. No tile gets cooler than the room, so each extra fan helps a little less.",
    "The heatmap (H) shows all of this on the grid. White lines mark {normal}, {warning}, {critical} and {shutdown}°C."],
  "guide:overclock": ["The telegraph in Controls sets how fast a cluster's tubes are clocked, exactly like overclocking a CPU today.",
    "Eco: {ecoClock}% slower, {ecoPower}% less power and heat. Balanced: the rated speed. Boost: {boostClock}% faster for {boostPower}% more power and heat. Manual lets you set clock and voltage yourself. More voltage keeps a high clock stable but costs heat.",
    "Boost also builds up strain, faster when the tubes are hot. At 100% the breaker trips: one tube bank goes dark for a moment, you pay ${trip}, and the cluster falls back to Balanced. Use Boost for a sprint, then let the tubes rest. The Governor from Tube Burn-in research does this for you."],
  "guide:memory": ["Memory has two separate limits. Capacity is how much fits, like the size of a desk. Bandwidth is how fast numbers move in and out, like how quickly you can pick papers up from it.",
    "Below a contract's minimum capacity it cannot run at all. Between the minimum and the recommended capacity it runs proportionally slower. Too little bandwidth slows it the same way. The worse of the two counts.",
    "Need capacity? [[module:mercury-delay-line]]. Need bandwidth? [[module:williams-tube]]. Starting out? [[module:function-table]]."],
  "guide:cables": ["Signals need time to travel. The path from each compute module to its nearest memory is counted in steps: touching modules are one step, a cable is one step per tile. The longest of these paths counts.",
    "The first step is free. Every further step adds {step} µs. Each contract tolerates a certain delay, and you lose output in proportion to it, up to 35%. Contracts tagged [[tag:latency]] tolerate much less.",
    "Put memory right next to compute and you can forget about this. Today's chips do the same: cache sits next to the core."],
  "guide:contracts": ["Projects and experiments are finished once: deliver all the work before the deadline, if there is one, and get paid. Services run without end and pay every minute that you hold the promised speed.",
    "You can run {slots} contracts at once. On the same cluster, a service takes the share it needs and projects split the rest by priority.",
    "Missing a deadline pays nothing and costs one point of reputation. Abandoning costs the penalty on the card. Delivering the same contract again pays less each time."],
  "guide:research": ["Research is paid for with cash and Research Data, and then your machines have to compute it. While it runs, it reserves a share of every cluster, so contracts get slower.",
    "Some projects also need evidence, which comes from contracts tagged [[tag:research-unlock]] and a few larger projects, or a benchmark certificate. A benchmark takes over one cluster for a short test: Peak for speed, Sustained for staying cool and stable.",
    "The era ends with Solid-State Amplification: the transistor."],
  "guide:incidents": ["After your first delivery, telegrams start to arrive. You have {ttl} seconds to accept or ignore one. Accepting adds a small extra goal, such as reaching an output or staying below a temperature. Ignoring is free.",
    "Sometimes a moth circles a warm tube bank. Click it within {moth} seconds for a little Research Data, or it lands and the bank has to warm up again. It is a nod to 1947, when engineers of the Harvard Mark II taped a real moth into their logbook as the “first actual case of bug being found”."],
  "guide:today": ["The machines look strange, but the jobs inside a computer have hardly changed. This is roughly what each part would be today. The comparison is about the job a part does, not how it is built."],

  "module:mains-feed": ["The start of every design. Capacity is shared by the whole hall, so it does not matter which cluster the second transformer stands next to, as long as it is connected to something."],
  "module:distribution-panel": ["It adds no power of its own. Use it as a cheap stepping stone between groups of modules when you do not want a long cable. Any module that touches a powered one is powered too, so you rarely need many."],
  "module:relay-calculator": ["Electric switches that physically click open and shut. Slow, but cheap and cool.", "Careful: it only calculates with {relay} digits, and a cluster is only as precise as its least precise compute module. One relay calculator next to tube banks ruins [[tag:high-precision]] work."],
  "module:tube-accumulator": ["It holds a ten-digit number and adds to it, thousands of times per second. ENIAC had twenty of them. This is your general-purpose compute.", "It runs hot. Two banks side by side heat each other, so plan a fan lane from the start: see [[guide:heat]]."],
  "module:tube-multiplier": ["Built to do one thing extremely fast: multiply. The most compute per tile in this era, best on [[tag:parallel]] and [[tag:vector]] work, and the hottest part you can buy.", "It becomes unstable sooner than an accumulator when boosted, and it needs memory to match, or most of its speed is wasted."],
  "module:master-programmer": ["It decides which step comes next and starts loops over. No cluster runs without one, and one per cluster is enough. It also helps with [[tag:serial]] and [[tag:latency]] work."],
  "module:function-table": ["Hundreds of hand-set switches holding constants. Little capacity, but cheap and quick to reach, which helps with [[tag:latency]]. Enough for your first contract, too small for the bigger ones."],
  "module:mercury-delay-line": ["Bits travel as sound through a tube of mercury and are fed back in at the end, again and again. The largest memory of the era.", "You wait for your bits to come around, so bandwidth is only moderate. Best for [[tag:memory-heavy]] work."],
  "module:williams-tube": ["Bits are stored as charged dots on a cathode-ray screen, and any dot can be read directly. That gives it by far the highest bandwidth: ideal for [[tag:bandwidth]] work and for feeding a [[module:tube-multiplier]].", "The dots fade and must be rewritten all the time. Modern memory chips do the same."],
  "module:card-reader": ["Work tagged [[tag:io]] arrives on punched cards and cannot start without one in the cluster. One is enough. It adds no speed."],
  "module:ventilation-fan": ["Cools a lane three tiles wide and {fanRange} tiles long in front of it, strongest close to the fan and in the middle. Turn it with Q and E. Arrows on the heatmap show the direction.", "Several fans on one spot add up, whichever way they blow. More in [[guide:heat]]."],
  "module:air-handler": ["It does two things. Wherever it stands, it adds {air} kW to the heat the whole room can remove, so every machine in the hall gains from it. It also cools the ring of tiles right around it, about as well as a fan does at close range.",
    "It does not replace fans. Heat has to get off the tubes first, and beyond its ring the handler does not reach them. Five handlers in a corner keep the room cool, but the tubes stay as hot as with one.",
    "How many? Enough to cover the heat your machines make. While the room stays at {ambient}°C, another one changes nothing."],

  "tag:serial": ["Each step needs the result of the step before, so extra hands do not help. A good conductor does."],
  "tag:parallel": ["Many independent calculations that can run side by side. This is the work graphics cards are made for today."],
  "tag:vector": ["The same operation repeated over a long list of numbers. It counts as parallel work and uses the same hardware bonus. Today CPUs have special instructions for it, and GPUs live on it."],
  "tag:memory-heavy": ["A large amount of data has to be kept at hand. Look at the minimum and recommended memory on the contract first."],
  "tag:bandwidth": ["Huge amounts of data stream through the machine. How fast memory delivers matters more than how much it holds. Today's AI accelerators have the same problem."],
  "tag:latency": ["The work keeps waiting for single answers from memory, so distance hurts. Put memory right against compute. This contract tolerates far less cable delay than others: see [[guide:cables]]."],
  "tag:sustained": ["Runs without end. It changes no speed, but heat and running costs add up over time. Eco is often the better choice."],
  "tag:time-sensitive": ["The deadline is tight. It changes no speed. Compare the ETA on the task card with the deadline, and use Boost if it turns red."],
  "tag:multi-phase": ["The contract has several parts with different tags and memory needs. The tags on the task card are those of the current part. Build for the hardest one."],
  "tag:thermal": ["A long stretch at full load. It adds no extra heat by itself, but the tubes never get a break, so temperatures climb to their highest. Check your cooling before you start."],
  "tag:high-precision": ["Needs {tube}-digit hardware. With less, the machine imitates it in slow extra steps and keeps only 35% of its speed. A single [[module:relay-calculator]] in the cluster is enough to cause that."],
  "tag:secret": ["The client stays anonymous. It changes no speed. Such contracts pay very well but cost you reputation."],
  "tag:io": ["The data comes on punched cards. Without a [[module:card-reader]] in the cluster the contract does not start."],
  "tag:research-unlock": ["Delivering it gives you evidence that a research project needs. It changes no speed."],

  "loss:power": ["The cluster gets less electricity than it asks for.", "Add a [[module:mains-feed]], or switch clusters to Eco. More: [[guide:power]]."],
  "loss:thermal": ["The tubes are too hot to run at full speed.", "Aim a [[module:ventilation-fan]] at them, move modules apart, or leave Boost. More: [[guide:heat]]."],
  "loss:memory": ["The contract wants more capacity or more bandwidth than the cluster has.", "Compare both numbers on the contract with the cluster's in the Inspector. More: [[guide:memory]]."],
  "loss:interconnect": ["Compute is too far from memory.", "Move them together, or research Cable Discipline to cut the delay by 40%. More: [[guide:cables]]."],
  "loss:suitability": ["This one only ever helps you. For the tags serial, parallel, vector, memory-heavy, bandwidth and latency, the best matching part in the cluster gives a bonus of up to 25%. With several such tags the bonus is the average.", "You only need one good part of each kind. A second one adds nothing here. More: [[guide:tags]]."],
  "loss:stability": ["Some results are wrong and have to be computed again, because the clock is too high for the voltage or the tubes are too hot.", "Lower the clock, add a little voltage in Manual, or cool down. Error Detection Circuits help too. More: [[guide:overclock]]."],
  "loss:precision": ["The contract wants more digits than the cluster's least precise compute module has, so only 35% of the speed is left.", "Remove every [[module:relay-calculator]] from this cluster. More: [[tag:high-precision]]."],
  "loss:research": ["The part of your compute that is reserved for the running research project.", "This is not a fault. Lower the share in Research if a deadline is close. More: [[guide:research]]."],
};
export type WikiPage = keyof typeof en;

const ro: Record<WikiPage, string[]> = {
  "guide:loop": ["Conduci o companie de calcul în 1946. Clienții plătesc pentru calcule, iar mașinile tale le fac.",
    "Acceptă un contract în Operațiuni. [[guide:tags|Tag-urile]], memoria cerută și termenul îți spun ce fel de mașină îi trebuie. Construiește sau ajustează mașina în Design Mode, livrează rezultatul și primești bani, date de cercetare și reputație.",
    "Banii cumpără hardware. Datele de cercetare deblochează hardware mai bun. Reputația deschide contracte mai mari. Ținta acestei ere este tranzistorul.",
    "Ești la început? Citește [[guide:cluster]], apoi [[guide:output]]."],
  "guide:cluster": ["Un cluster e un grup de module care pot face schimb de date, pentru că se ating sau sunt legate cu un cablu de date. Lucrează ca un singur calculator. Toată hala ta e un mic centru de date.",
    "Orice cluster are nevoie de trei lucruri: control ([[module:master-programmer]]), memorie (de exemplu [[module:function-table]]) și calcul (de exemplu [[module:tube-accumulator]]). Are nevoie și de [[guide:power|curent]].",
    "De cine ține o piesă nouă? Dacă atinge un cluster sau ajunge la el un cablu de date, intră în acel cluster. Dacă leagă două, ele devin unul singur. Altfel rămâne separată și devine un cluster care poate lucra abia când are propriul control, propria memorie și propriul calcul. Transformatoarele, panourile, ventilatoarele și unitățile de aer nu aparțin niciunui cluster.",
    "Design Mode conturează fiecare cluster în culoarea lui, iar eticheta spune ce îi lipsește. Cât ții o piesă deasupra grilei, vezi și unde ar intra. Auto-route leagă grupurile incomplete de cel mai apropiat cluster cu Master Programmer.",
    "Un contract rulează pe un singur cluster, iar tu alegi pe care când îl accepți. Două clustere separate pot lucra la două contracte fără să împartă nimic."],
  "guide:output": ["Compute-ul teoretic e ce ar putea face tuburile dacă nu le-ar încurca nimic. Compute-ul util e ce ajunge la contracte și e singurul număr care aduce bani.",
    "Diferența se pierde în trepte, iar fiecare treaptă ia partea ei din ce a rămas: [[loss:power]], [[loss:thermal]], [[loss:memory]], [[loss:interconnect]], [[loss:stability]], [[loss:precision]] și [[loss:research]]. O potrivire bună cu tag-urile contractului aduce ceva înapoi: vezi [[loss:suitability]].",
    "Deschide Telemetria ca să vezi pierderile pe o singură bară. Repară mereu întâi cea mai mare pierdere. O mașină căreia îi lipsește memoria câștigă mult mai mult dintr-un modul de memorie decât din încă o bancă de tuburi."],
  "guide:tags": ["Tag-urile descriu ce fel de muncă e într-un contract. Dă click pe oricare ca să vezi exact ce face.",
    "Cinci dintre ele schimbă viteza când clusterul are piesa potrivită: [[tag:serial]], [[tag:parallel]], [[tag:memory-heavy]], [[tag:bandwidth]] și [[tag:latency]]. [[tag:vector]] contează ca paralel.",
    "Două sunt stricte: [[tag:io]] cere un cititor de cartele, iar [[tag:high-precision]] cere hardware de {tube} cifre. Restul îți spun la ce să te aștepți."],
  "guide:power": ["Fiecare [[module:mains-feed]] adaugă {feed} kW la o alimentare comună pentru toată hala. Un modul o poate folosi dacă atinge un modul alimentat sau e legat de unul cu un cablu de putere.",
    "Când cererea depășește alimentarea, întâi primește curent răcirea, apoi controlul, memoria și cititoarele, iar compute-ul ultimul. De aceea lipsa de curent se vede ca pierdere de compute. Adaugă un transformator sau pune un cluster pe Eco."],
  "guide:heat": ["Aproape fiecare watt consumat devine căldură pe tile-urile modulului și se împrăștie încet în jur. Tuburile fierbinți pierd din viteză, greșesc și la final se opresc.",
    "Pentru tuburi: până la {normal}°C e sigur. Între {normal} și {warning}°C pierd câteva procente. Între {warning} și {critical}°C încetinesc vizibil. Peste {critical}°C fac și erori. La {shutdown}°C modulul se decuplează și te costă {fee} $. Releele și mercurul ajung la limită puțin mai devreme.",
    "Sunt două probleme de căldură separate. Prima e zona fierbinte: câteva tile-uri primesc mai multă căldură decât pot da mai departe. Îndreaptă un [[module:ventilation-fan]] spre ele, lasă spațiu între băncile de tuburi sau folosește Eco.",
    "A doua e camera caldă. Camera poate elimina singură {room} kW, indiferent unde stau mașinile. Când toate la un loc fac mai mult, se încălzește toată camera și odată cu ea fiecare tile. O [[module:air-handler]] adaugă {air} kW. Telemetria arată ambele numere la Extracție căldură.",
    "Ventilatoarele îndreptate spre același tile se adună, dintr-o parte sau din toate. Nu se încurcă niciodată, iar mașinile nu blochează aerul. Niciun tile nu ajunge mai rece decât camera, deci fiecare ventilator în plus ajută puțin mai puțin.",
    "Heatmap-ul (H) arată totul pe grilă. Liniile albe marchează {normal}, {warning}, {critical} și {shutdown}°C."],
  "guide:overclock": ["Telegraful din Comenzi stabilește clock-ul tuburilor dintr-un cluster, exact ca overclockingul unui procesor de azi.",
    "Eco: cu {ecoClock}% mai lent, cu {ecoPower}% mai puțină putere și căldură. Echilibrat: viteza nominală. Boost: cu {boostClock}% mai rapid, cu {boostPower}% mai multă putere și căldură. Pe Manual alegi tu clock-ul și tensiunea. O tensiune mai mare ține stabil un clock mare, dar costă căldură.",
    "Boost adună și uzură, mai repede când tuburile sunt fierbinți. La 100% sare siguranța: o bancă de tuburi se stinge puțin, plătești {trip} $ și clusterul revine pe Echilibrat. Folosește Boost pentru un sprint, apoi lasă tuburile să se odihnească. Regulatorul din cercetarea de rodaj face asta singur."],
  "guide:memory": ["Memoria are două limite separate. Capacitatea e cât încape, ca mărimea unui birou. Bandwidth-ul e cât de repede intră și ies numerele, adică cât de repede ridici foile de pe birou.",
    "Sub capacitatea minimă, contractul nu rulează deloc. Între minim și recomandat rulează proporțional mai lent. Bandwidth-ul prea mic îl încetinește la fel. Contează cea mai proastă dintre cele două.",
    "Vrei capacitate? [[module:mercury-delay-line]]. Vrei bandwidth? [[module:williams-tube]]. Ești la început? [[module:function-table]]."],
  "guide:cables": ["Semnalele au nevoie de timp. Drumul de la fiecare modul de calcul la cea mai apropiată memorie se măsoară în pași: modulele care se ating sunt la un pas, iar un cablu are un pas pe tile. Contează cel mai lung dintre aceste drumuri.",
    "Primul pas e gratis. Fiecare pas în plus adaugă {step} µs. Fiecare contract tolerează o anumită întârziere, iar tu pierzi proporțional cu ea, cel mult 35%. Contractele cu tag-ul [[tag:latency]] tolerează mult mai puțin.",
    "Pune memoria lipită de compute și poți uita de asta. Cipurile de azi fac la fel: cache-ul stă lângă nucleu."],
  "guide:contracts": ["Proiectele și experimentele se termină o singură dată: livrezi toată munca înainte de termen, dacă există unul, și ești plătit. Serviciile merg la nesfârșit și plătesc pentru fiecare minut în care ții viteza promisă.",
    "Poți rula {slots} contracte simultan. Pe același cluster, un serviciu își ia partea necesară, iar proiectele împart restul după prioritate.",
    "Un termen ratat nu aduce bani și costă un punct de reputație. Abandonul costă penalizarea de pe card. Același contract livrat din nou plătește tot mai puțin."],
  "guide:research": ["Cercetarea se plătește cu bani și date de cercetare, apoi mașinile tale trebuie să o calculeze. Cât rulează, rezervă o parte din fiecare cluster, deci contractele merg mai încet.",
    "Unele proiecte cer și dovezi, care vin din contractele cu tag-ul [[tag:research-unlock]] și din câteva proiecte mai mari, sau un certificat de benchmark. Un benchmark ocupă un cluster pentru un test scurt: Peak pentru viteză, Sustained pentru stabilitate și temperatură.",
    "Era se încheie cu Amplificarea în stare solidă: tranzistorul."],
  "guide:incidents": ["După prima livrare încep să vină telegrame. Ai {ttl} de secunde să accepți sau să ignori una. Dacă o accepți, primești un mic obiectiv în plus, de exemplu o producție de atins sau o temperatură sub care să rămâi. Ignorarea e gratuită.",
    "Uneori o molie dă târcoale unei bănci de tuburi calde. Dă click pe ea în {moth} de secunde și primești câteva date de cercetare. Altfel aterizează, iar banca trebuie să se încălzească din nou. E o trimitere la 1947, când inginerii de la Harvard Mark II au lipit în jurnal o molie adevărată, drept „primul caz real de bug găsit”."],
  "guide:today": ["Mașinile arată ciudat, dar rolurile din interiorul unui calculator aproape nu s-au schimbat. Cam asta ar fi azi fiecare piesă. Comparația ține de rolul piesei, nu de cum e construită."],

  "module:mains-feed": ["Începutul oricărui design. Capacitatea e comună pentru toată hala, deci nu contează lângă ce cluster stă al doilea transformator, cât timp e conectat la ceva."],
  "module:distribution-panel": ["Nu adaugă putere. Folosește-l ca punte ieftină între grupuri de module când nu vrei un cablu lung. Orice modul care atinge unul alimentat primește și el curent, deci rar ai nevoie de multe."],
  "module:relay-calculator": ["Comutatoare electrice care se închid și se deschid cu un clic. Lent, dar ieftin și rece.", "Atenție: calculează doar cu {relay} cifre, iar un cluster e la fel de precis ca modulul lui de calcul cel mai puțin precis. Un singur calculator cu relee lângă băncile de tuburi strică munca de [[tag:high-precision]]."],
  "module:tube-accumulator": ["Ține un număr de zece cifre și adună la el, de mii de ori pe secundă. ENIAC avea douăzeci. E compute-ul tău pentru orice.", "Se încinge. Două bănci alăturate se încălzesc una pe alta, așa că prevede de la început un culoar pentru ventilator: vezi [[guide:heat]]."],
  "module:tube-multiplier": ["Construit să facă un singur lucru foarte repede: să înmulțească. Cel mai mult compute pe tile din această eră, cel mai bun la muncă [[tag:parallel]] și [[tag:vector]], și cea mai fierbinte piesă.", "Pe Boost devine instabil mai devreme decât un acumulator. Are nevoie de memorie pe măsură, altfel își irosește viteza."],
  "module:master-programmer": ["Hotărăște ce pas urmează și reia buclele. Niciun cluster nu merge fără el, iar unul pe cluster ajunge. Ajută și la muncă [[tag:serial]] și [[tag:latency]]."],
  "module:function-table": ["Sute de comutatoare setate manual, care țin constante. Capacitate mică, dar ieftin și rapid de accesat, ceea ce ajută la [[tag:latency]]. Ajunge pentru primul contract, dar e prea mic pentru cele mari."],
  "module:mercury-delay-line": ["Biții circulă ca sunet printr-un tub cu mercur și sunt reintroduși la capăt, iar și iar. Cea mai mare memorie a erei.", "Aștepți până când biții tăi trec din nou, deci bandwidth-ul e doar moderat. Cea mai bună la muncă [[tag:memory-heavy]]."],
  "module:williams-tube": ["Biții sunt puncte încărcate electric pe un ecran catodic, iar orice punct poate fi citit direct. De aici cel mai mare bandwidth: ideal pentru [[tag:bandwidth]] și pentru a alimenta un [[module:tube-multiplier]].", "Punctele se șterg și trebuie rescrise mereu. Memoriile moderne fac la fel."],
  "module:card-reader": ["Munca cu tag-ul [[tag:io]] vine pe cartele perforate și nu poate porni fără un cititor în cluster. Unul ajunge. Nu adaugă viteză."],
  "module:ventilation-fan": ["Răcește un culoar lat de trei tile-uri și lung de {fanRange} în fața lui, cel mai tare aproape de ventilator și pe mijloc. Rotește-l cu Q și E. Săgețile de pe heatmap arată direcția.", "Mai multe ventilatoare spre același loc se adună, din orice direcție. Mai mult în [[guide:heat]]."],
  "module:air-handler": ["Face două lucruri. Oriunde ar sta, adaugă {air} kW la căldura pe care o poate elimina toată camera, deci ajută fiecare mașină din hală. Răcește și inelul de tile-uri din jurul ei, cam cât un ventilator de aproape.",
    "Nu înlocuiește ventilatoarele. Căldura trebuie întâi luată de pe tuburi, iar dincolo de inelul ei unitatea nu ajunge la ele. Cinci unități într-un colț țin camera rece, dar tuburile rămân la fel de fierbinți ca și cu una singură.",
    "Câte îți trebuie? Atâtea cât să acopere căldura făcută de mașini. Cât timp camera stă la {ambient}°C, încă una nu schimbă nimic."],

  "tag:serial": ["Fiecare pas are nevoie de rezultatul pasului anterior, deci mai multe mâini nu ajută. Un dirijor bun, da."],
  "tag:parallel": ["Multe calcule independente care pot rula în același timp. Exact munca pentru care sunt făcute azi plăcile video."],
  "tag:vector": ["Aceeași operație repetată pe o listă lungă de numere. Contează ca muncă paralelă și primește același bonus de hardware. Azi procesoarele au instrucțiuni speciale pentru asta, iar GPU-urile trăiesc din ea."],
  "tag:memory-heavy": ["Trebuie ținute la îndemână multe date. Uită-te întâi la memoria minimă și recomandată de pe contract."],
  "tag:bandwidth": ["Prin mașină curg cantități uriașe de date. Contează mai mult cât de repede livrează memoria decât cât încape în ea. Acceleratoarele AI de azi au aceeași problemă."],
  "tag:latency": ["Munca așteaptă mereu câte un răspuns de la memorie, deci distanța doare. Lipește memoria de compute. Contractul tolerează mult mai puțină întârziere pe cablu decât altele: vezi [[guide:cables]]."],
  "tag:sustained": ["Rulează la nesfârșit. Nu schimbă viteza, dar căldura și costurile se adună în timp. Eco e adesea alegerea mai bună."],
  "tag:time-sensitive": ["Termenul e strâns. Nu schimbă viteza. Compară ETA-ul de pe card cu termenul și folosește Boost dacă devine roșu."],
  "tag:multi-phase": ["Contractul are mai multe părți, cu tag-uri și nevoi de memorie diferite. Pe card vezi tag-urile părții curente. Construiește pentru cea mai grea."],
  "tag:thermal": ["O porțiune lungă la sarcină maximă. Nu adaugă căldură de la sine, dar tuburile nu au pauză, deci temperaturile urcă la maxim. Verifică răcirea înainte să începi."],
  "tag:high-precision": ["Cere hardware de {tube} cifre. Cu mai puține, mașina le imită în pași suplimentari și păstrează doar 35% din viteză. Un singur [[module:relay-calculator]] în cluster e de ajuns pentru asta."],
  "tag:secret": ["Clientul rămâne anonim. Nu schimbă viteza. Astfel de contracte plătesc foarte bine, dar te costă reputație."],
  "tag:io": ["Datele vin pe cartele perforate. Fără un [[module:card-reader]] în cluster, contractul nu pornește."],
  "tag:research-unlock": ["La livrare primești dovezi de care are nevoie un proiect de cercetare. Nu schimbă viteza."],

  "loss:power": ["Clusterul primește mai puțin curent decât cere.", "Adaugă un [[module:mains-feed]] sau pune clustere pe Eco. Mai mult: [[guide:power]]."],
  "loss:thermal": ["Tuburile sunt prea fierbinți ca să meargă la viteză maximă.", "Îndreaptă un [[module:ventilation-fan]] spre ele, distanțează modulele sau ieși din Boost. Mai mult: [[guide:heat]]."],
  "loss:memory": ["Contractul vrea mai multă capacitate sau mai mult bandwidth decât are clusterul.", "Compară cele două numere de pe contract cu cele ale clusterului din Inspector. Mai mult: [[guide:memory]]."],
  "loss:interconnect": ["Compute-ul e prea departe de memorie.", "Apropie-le sau cercetează Disciplina cablurilor, care taie întârzierea cu 40%. Mai mult: [[guide:cables]]."],
  "loss:suitability": ["Acesta doar te ajută. Pentru tag-urile serial, paralel, vectorial, memorie, bandwidth și latență, piesa cea mai potrivită din cluster dă un bonus de până la 25%. Cu mai multe astfel de tag-uri, bonusul e media lor.", "Ai nevoie de o singură piesă bună de fiecare fel. A doua nu mai adaugă nimic aici. Mai mult: [[guide:tags]]."],
  "loss:stability": ["Unele rezultate sunt greșite și trebuie recalculate, pentru că clock-ul e prea mare pentru tensiune sau tuburile sunt prea fierbinți.", "Scade clock-ul, urcă puțin tensiunea pe Manual sau răcește. Ajută și Circuitele de detecție a erorilor. Mai mult: [[guide:overclock]]."],
  "loss:precision": ["Contractul vrea mai multe cifre decât are modulul de calcul cel mai puțin precis, deci rămâne doar 35% din viteză.", "Scoate orice [[module:relay-calculator]] din acest cluster. Mai mult: [[tag:high-precision]]."],
  "loss:research": ["Partea de compute rezervată pentru cercetarea în curs.", "Nu e o defecțiune. Scade cota din Cercetare dacă se apropie un termen. Mai mult: [[guide:research]]."],
};

const WIKI: Record<Lang, Record<string, string[]>> = { en, ro };
/** Pages an era adds, or tells in its own way. */
const BY_ERA: Record<string, Record<Lang, Record<string, string[]>>> = { mainframe: WIKI_MAINFRAME, personal: WIKI_PERSONAL, datacentre: WIKI_DATACENTRE, training: WIKI_TRAINING, quantum: WIKI_QUANTUM };

export const wikiText = (lang: Lang, page: string, era: string): string[] | undefined => BY_ERA[era]?.[lang][page] ?? (era === "tube" ? undefined : WIKI_LATER[lang][page]) ?? WIKI[lang][page];

const kind = (p: string) => p.slice(0, p.indexOf(":"));
/** Pages that make sense in this era: its own parts, and only the tags its clients use. */
export function wikiPages(era: EraDef): string[] {
  const own = Object.keys(BY_ERA[era.id]?.en ?? {}), all = Object.keys(en), extra = own.filter((p) => !(p in en) && kind(p) !== "module");
  const tags = new Set<string>(era.tasks.flatMap((k) => k.phases.flatMap((p) => p.tags)));
  const kept = all.filter((p) => kind(p) !== "module" && (kind(p) !== "tag" || tags.has(p.slice(4))));
  return [...kept.slice(0, 1), ...extra, ...kept.slice(1), ...era.modules.map((m) => "module:" + m.id)];
}
