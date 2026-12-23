import type { Lang } from "./index";

// General pages for every era after the first: the same rules, without the tubes and card readers of 1946.

const en = {
  "guide:output": ["Theoretical compute is what your machines could do if nothing got in their way. Useful compute is what reaches your contracts, and it is the only number that earns money.",
    "The difference is lost in steps, and each step takes its share of what is left. Click a loss in Telemetry or in the Inspector to read what causes it. A good match with the contract's tags can add output back: see [[loss:suitability]].",
    "Always fix the largest loss first. A machine that is short of memory gains far more from more memory than from another processor."],
  "guide:tags": ["Tags describe the kind of work inside a contract. Click any tag to see exactly what it does.",
    "Five of them change speed when your cluster has the right part: [[tag:serial]], [[tag:parallel]], [[tag:memory-heavy]], [[tag:bandwidth]] and [[tag:latency]]. [[tag:vector]] counts as parallel.",
    "The rest change no speed and tell you what to expect. What a contract cannot do without is written on its offer."],
  "tag:thermal": ["A long stretch at full load. It adds no extra heat by itself, but nothing ever gets a break, so temperatures climb to their highest. Check your cooling before you start."],
  "loss:stability": ["Some results are wrong and have to be computed again, because the clock is too high for the voltage or the machine is too hot.", "Lower the clock, add a little voltage in Manual, or cool down. More: [[guide:overclock]]."],
  "loss:precision": ["The contract wants more digits than the cluster's least precise processor has, so only 35% of the speed is left.", "Give this contract a cluster in which every processor has enough digits. The offer says how many it needs, the catalogue how many each part has."],
};

const ro: Record<keyof typeof en, string[]> = {
  "guide:output": ["Compute-ul teoretic e ce ar putea face mașinile tale dacă nu le-ar încurca nimic. Compute-ul util e ce ajunge la contracte și e singurul număr care aduce bani.",
    "Diferența se pierde în trepte, iar fiecare treaptă ia partea ei din ce a rămas. Dă click pe o pierdere din Telemetrie sau din Inspector ca să citești de unde vine. O potrivire bună cu tag-urile contractului aduce ceva înapoi: vezi [[loss:suitability]].",
    "Repară mereu întâi cea mai mare pierdere. O mașină căreia îi lipsește memoria câștigă mult mai mult din memorie decât din încă un procesor."],
  "guide:tags": ["Tag-urile descriu ce fel de muncă e într-un contract. Dă click pe oricare ca să vezi exact ce face.",
    "Cinci dintre ele schimbă viteza când clusterul are piesa potrivită: [[tag:serial]], [[tag:parallel]], [[tag:memory-heavy]], [[tag:bandwidth]] și [[tag:latency]]. [[tag:vector]] contează ca paralel.",
    "Restul nu schimbă viteza și îți spun la ce să te aștepți. Lucrurile fără de care un contract nu merge sunt scrise pe ofertă."],
  "tag:thermal": ["O porțiune lungă la sarcină maximă. Nu adaugă căldură de la sine, dar nimic nu are pauză, deci temperaturile urcă la maxim. Verifică răcirea înainte să începi."],
  "loss:stability": ["Unele rezultate sunt greșite și trebuie recalculate, pentru că clock-ul e prea mare pentru tensiune sau mașina e prea fierbinte.", "Scade clock-ul, urcă puțin tensiunea pe Manual sau răcește. Mai mult: [[guide:overclock]]."],
  "loss:precision": ["Contractul vrea mai multe cifre decât are procesorul cel mai puțin precis din cluster, deci rămâne doar 35% din viteză.", "Dă-i contractului un cluster în care toate procesoarele au destule cifre. Oferta spune câte cere, catalogul câte are fiecare piesă."],
};

export const WIKI_LATER: Record<Lang, Record<string, string[]>> = { en, ro };
