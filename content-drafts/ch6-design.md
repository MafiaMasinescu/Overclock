# Cap. 6 — Arhitecturi post-siliciu (2032–2047)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch6-g1` (2032–2035), `ch6-g2` (2036–2038), `ch6-g3` (2039–2041), `ch6-g4` (2042–2044), `ch6-g5` (2045–2047). Modulele au `chapter: 6`; taskurile folosesc `eraRange` al generației. |
| Unități | Costuri și plăți în USD de gameplay; compute în FLOP/s echivalent, work în operații, memory în cuvinte; putere, căldură și răcire în W. `upkeepPerMin` este per minut de joc. Scara continuă ordinul de mărime Ch5. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; laturile sunt ale modulului nerotit. `—` înseamnă listă goală. |
| Colecții și valori opționale | Tagurile, prerequisites și evidence separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`; la opționale înseamnă câmp omis sau listă goală conform tipului. |
| Chei text | Numele și descrierile devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. |
| Simplificare de simulare | Valorile normalizează familii de sisteme, nu specificații de produs. Fotonică, logică 3D, compute-in-memory, neuromorfice, superconducting logic și wafer-scale sunt extrapolări speculative; enciclopedia le marchează explicit astfel. |
| Evenimente și tranziții | Evenimentele sunt automate, fără câmp de alegere în `EventDef`. Tranzițiile sunt cerințe de campanie. Arhitectura principală este alegere de progresie: o singură ramură primește modulele și bonusurile sale complete; maximum două ramuri suport pot fi dezvoltate. |

## Module — 18

`cooling` este putere termică eliminată în raza Manhattan indicată. Fiecare modul declară rolul și compromisul.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch6-foton-gpu` | Accelerator fotonic | Rol: matrici și transport optic cu debit mare; conversia optică adaugă latență și pierderi. | `ch6-g1` | 2×2 | da | 1,850,000 | 92 | `{n,s}` / `{e,w}` | compute 8.0e9; powerDraw 2.8e6; heat 2.1e6; reliability 0.96 | `compute,photonics,matrix` | `null` |
| `ch6-optical-switch` | Comutator optic | Rol: leagă noduri la distanță cu trafic dens; necesită control electro-optic și rutare atentă. | `ch6-g1` | 2×1 | da | 1,100,000 | 48 | `{n,s}` / `{e,w}` | bandwidth 7.0e9; powerDraw 850000; heat 420000; reliability 0.97 | `network,optical` | `ch6-photonic-interconnect` |
| `ch6-eo-converter` | Conversor electro-optic | Rol: conectează porturi electrice și fotonice; conversia consumă energie și buget de latență. | `ch6-g1` | 1×1 | nu | 420,000 | 20 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 1.8e9; powerDraw 320000; heat 210000; reliability 0.97 | `network,conversion` | `ch6-photonic-interconnect` |
| `ch6-3d-stack` | Stivă logică-memorie 3D | Rol: reduce distanța logică-memorie; hotspot-urile verticale complică yield-ul și răcirea. | `ch6-g1` | 2×2 | da | 2,200,000 | 110 | `{n,s}` / `{e,w}` | compute 6.2e9; memory 1,073,741,824; bandwidth 3.2e9; powerDraw 3.0e6; heat 2.5e6; reliability 0.94 | `compute,memory,3d` | `null` |
| `ch6-cim-tile` | Placă compute-in-memory | Rol: execută operații matriceale lângă greutăți; precizia și actualizarea datelor sunt limitate. | `ch6-g1` | 2×1 | da | 1,450,000 | 68 | `{n,s}` / `{e,w}` | compute 5.4e9; memory 536,870,912; bandwidth 2.4e9; powerDraw 1.5e6; heat 1.1e6; reliability 0.93 | `compute,memory,cim` | `ch6-cim-calibration` |
| `ch6-optical-fabric` | Fabric optic de rack | Rol: transportă colective între acceleratoare; lățimea de bandă mare cere conversie și control sincronizat. | `ch6-g2` | 2×2 | da | 2,600,000 | 125 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 1.6e10; powerDraw 1.8e6; heat 850000; reliability 0.96 | `network,optical,fabric` | `ch6-photonic-interconnect` |
| `ch6-neuro-array` | Matrice neuromorfică | Rol: inferență pe evenimente rarită; programarea și precizia numerică sunt înguste. | `ch6-g2` | 2×1 | da | 1,050,000 | 52 | `{n,s}` / `{e,w}` | compute 2.8e9; memory 268,435,456; powerDraw 510000; heat 290000; reliability 0.95 | `compute,neuromorphic,inference` | `ch6-neuromorphic-circuits` |
| `ch6-event-router` | Router de spike-uri | Rol: distribuie evenimente către matrice; congestia crește latența în trafic dens. | `ch6-g2` | 1×1 | nu | 380,000 | 16 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 1.1e9; powerDraw 180000; heat 90000; reliability 0.97 | `network,neuromorphic` | `ch6-neuromorphic-circuits` |
| `ch6-wafer-engine` | Motor wafer-scale | Rol: păstrează un workload mare pe un singur substrat; yield-ul, puterea și repararea defectelor costă. | `ch6-g2` | 3×3 | nu | 7,800,000 | 410 | `{n,e,s,w}` / `{n,e,s,w}` | compute 2.2e10; memory 2,147,483,648; bandwidth 8.0e9; powerDraw 1.2e7; heat 9.0e6; reliability 0.90 | `compute,wafer-scale` | `ch6-wafer-redundancy` |
| `ch6-wafer-router` | Router redundant pe wafer | Rol: ocolește zone defecte; redundant routing folosește suprafață și energie. | `ch6-g3` | 2×1 | da | 1,250,000 | 60 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 4.0e9; powerDraw 720000; heat 390000; reliability 0.98 | `network,wafer-scale` | `ch6-wafer-redundancy` |
| `ch6-memory-cube` | Cub de memorie stivuită | Rol: oferă capacitate și debit lângă logică; răcirea și randamentul stivei rămân constrângeri. | `ch6-g3` | 2×1 | da | 1,900,000 | 85 | `{n,s}` / `{e,w}` | memory 2,147,483,648; bandwidth 4.8e9; powerDraw 1.2e6; heat 880000; reliability 0.95 | `memory,3d` | `ch6-vertical-thermal-path` |
| `ch6-cryogenic-stage` | Etaj criogenic | Rol: menține o zonă rece pentru teste superconductoare; puterea frigiderului și izolarea domină costul. | `ch6-g3` | 2×2 | nu | 3,200,000 | 190 | `{n,e,s,w}` / `—` | cooling 5.0e6; coolingRadius 2; powerDraw 4.5e6; heat 0; reliability 0.92 | `cooling,cryogenic` | `ch6-cryogenic-logic-study` |
| `ch6-superconducting-test` | Banc logic superconductoare | Rol: cercetează comutare cu pierderi mici la rece; este lent de pornit și dependent de frig. | `ch6-g3` | 2×1 | da | 2,400,000 | 130 | `{n,s}` / `{e,w}` | compute 4.5e9; powerDraw 420000; heat 160000; reliability 0.88 | `compute,superconducting,research` | `ch6-cryogenic-logic-study` |
| `ch6-3d-cim-stack` | Stivă 3D compute-in-memory | Rol: combină SRAM densă și operații locale; erorile analogice cer calibrare și verificare. | `ch6-g4` | 2×2 | da | 3,600,000 | 170 | `{n,s}` / `{e,w}` | compute 1.1e10; memory 2,147,483,648; bandwidth 7.5e9; powerDraw 4.0e6; heat 3.2e6; reliability 0.92 | `compute,memory,cim,3d` | `ch6-vertical-thermal-path` |
| `ch6-immersion-cryo` | Baie dielectrică cu treaptă rece | Rol: preia sarcina termică densă; service-ul, pompele și răcirea profundă cer multă energie. | `ch6-g4` | 3×2 | nu | 4,800,000 | 240 | `{n,e,s,w}` / `—` | cooling 1.2e7; coolingRadius 3; powerDraw 6.0e6; heat 0 | `cooling,liquid,cryogenic` | `ch6-extreme-cooling` |
| `ch6-global-orchestrator` | Dispecerat planetar | Rol: mută taskuri între amplasamente după energie și latență; deciziile depind de date incomplete. | `ch6-g4` | 2×1 | da | 2,100,000 | 95 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 8.0e9; powerDraw 900000; heat 480000; reliability 0.97 | `control,network,planetary` | `ch6-site-energy-routing` |
| `ch6-cryogenic-control` | Control criogenic redundant | Rol: reglează răcirea fără să întrerupă workload-ul; redundanța adaugă cost și latență de control. | `ch6-g5` | 2×1 | da | 2,700,000 | 125 | `{n,s}` / `{e,w}` | bandwidth 1.2e9; powerDraw 1.0e6; heat 510000; reliability 0.99 | `control,cooling,reliability` | `ch6-extreme-cooling` |
| `ch6-hybrid-node` | Nod hibrid post-siliciu | Rol: combină o arhitectură principală cu cel mult două suport; integrarea reduce flexibilitatea și crește costul. | `ch6-g5` | 2×2 | da | 5,600,000 | 275 | `{n,e,s,w}` / `{n,e,s,w}` | compute 1.5e10; memory 1,073,741,824; bandwidth 5.0e9; powerDraw 6.0e6; heat 4.2e6; reliability 0.95 | `compute,hybrid,post-silicon` | `ch6-architecture-integration` |

## Task-uri — 20

`work` este totalul operațiilor. Perechile cu prefix `CIV` și `MIL` folosesc aceleași praguri și exact aceeași dovadă; contractul militar poate fi refuzat.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages (`id[nume]:work/minCompute/memory`) | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch6-civ-climate-forecast` | project | Ansamblu climatic — Rețeaua Climatică Civilă | `ch6-g1` | `PARALLEL,MEMORY-HEAVY,PHOTONIC` | 2.4e12 | 7.0e9 | 536870912 | 540 | 1,650,000 | 68 | 5 | nu | `ingest[Asimilează observațiile]:2.0e11/2.0e9/268435456; solve[Rulează ansamblul]:1.8e12/7.0e9/536870912; validate[Validează prognoza]:4.0e11/3.0e9/268435456` | `evidence-optical-coherence` |
| `ch6-mil-weather-defense` | project | Predicție meteo operațională — Comandamentul de Apărare | `ch6-g1` | `PARALLEL,MEMORY-HEAVY,PHOTONIC` | 2.4e12 | 7.0e9 | 536870912 | 540 | 1,780,000 | 68 | 5 | da | ca `ch6-civ-climate-forecast` | `evidence-optical-coherence` |
| `ch6-drug-screen` | project | Screening molecular — Institutul de Descoperire Farmaceutică | `ch6-g1` | `MATRIX,CIM,HIGH-PRECISION` | 1.8e12 | 268435456 | 480 | 620 | 1,420,000 | 62 | 4 | nu | `encode[Pregătește moleculele]:2.0e11/2.0e9/134217728; screen[Scanează spațiul molecular]:1.3e12/5.4e9/268435456; confirm[Confirmă candidații]:3.0e11/2.5e9/134217728` | `evidence-cim-drift` |
| `ch6-fusion-calibration` | experiment | Calibrare de plasmă — Consorțiul de Fuziune | `ch6-g1` | `EXPERIMENTAL,CONTROL,LOW-LATENCY` | 9.0e11 | 3.0e9 | 134217728 | 480 | 0 | 55 | 0 | nu | — | `evidence-stack-hotspot` |
| `ch6-fusion-grid` | project | Control de fuziune — Consorțiul de Fuziune | `ch6-g2` | `CONTROL,LOW-LATENCY,NEUROMORPHIC` | 3.2e12 | 7.0e9 | 268435456 | 600 | 2,050,000 | 84 | 6 | nu | `sense[Interpretează senzorii]:3.0e11/2.0e9/134217728; control[Corectează plasma]:2.4e12/7.0e9/268435456; certify[Certifică stabilitatea]:5.0e11/3.0e9/134217728` | `evidence-neuro-precision` |
| `ch6-mil-reactor-control` | project | Control de reactor experimental — Programul Energetic Strategic | `ch6-g2` | `CONTROL,LOW-LATENCY,NEUROMORPHIC` | 3.2e12 | 7.0e9 | 268435456 | 600 | 2,200,000 | 84 | 6 | da | ca `ch6-fusion-grid` | `evidence-neuro-precision` |
| `ch6-neuro-triage` | project | Triere imagistică — Spitalul Universitar | `ch6-g2` | `EVENT,INFERENCE,NEUROMORPHIC` | 1.2e12 | 2.8e9 | 480 | 560 | 1,350,000 | 58 | 4 | nu | — | `evidence-neuro-precision` |
| `ch6-planetary-inference` | service | Servicii AI planetare — CommonMind | `ch6-g2` | `INFERENCE,NETWORK,SUSTAINED` | 2.8e12 | 6.0e9 | 536870912 | `null` | 920,000 | 34 | 3 | nu | — | `evidence-optical-coherence` |
| `ch6-wafer-yield` | experiment | Hartă de defecte wafer-scale — Laboratorul de Arhitecturi | `ch6-g3` | `EXPERIMENTAL,WAFER-SCALE,YIELD` | 2.0e12 | 8.0e9 | 1073741824 | 540 | 0 | 76 | 0 | nu | — | `evidence-wafer-redundancy` |
| `ch6-civ-orbit-sim` | project | Simulare de mediu orbital — Agenția Civilă Planetară | `ch6-g3` | `WAFER-SCALE,PARALLEL,THERMAL` | 5.0e12 | 1.4e10 | 1073741824 | 660 | 2,650,000 | 96 | 7 | nu | `mesh[Construiește domeniul]:5.0e11/4.0e9/536870912; simulate[Propagă starea]:3.8e12/1.4e10/1073741824; audit[Verifică traiectoriile]:7.0e11/5.0e9/536870912` | `evidence-wafer-redundancy` |
| `ch6-mil-orbit-sim` | project | Simulare de mediu orbital — Centrul de Misiuni Apărare | `ch6-g3` | `WAFER-SCALE,PARALLEL,THERMAL` | 5.0e12 | 1.4e10 | 1073741824 | 660 | 2,850,000 | 96 | 7 | da | ca `ch6-civ-orbit-sim` | `evidence-wafer-redundancy` |
| `ch6-cold-start-trial` | experiment | Pornire la rece — Laboratorul Superconductor | `ch6-g3` | `EXPERIMENTAL,CRYOGENIC,RELIABILITY` | 1.4e12 | 4.5e9 | 268435456 | 600 | 0 | 74 | 0 | nu | — | `evidence-cryo-cycle` |
| `ch6-drug-docking` | project | Dinamica de legare — Institutul de Descoperire Farmaceutică | `ch6-g3` | `MEMORY-HEAVY,3D-STACK,HIGH-PRECISION` | 4.4e12 | 1.2e10 | 2147483648 | 660 | 2,900,000 | 102 | 7 | nu | `prepare[Pregătește biblioteca]:4.0e11/4.0e9/1073741824; dock[Simulează interacțiunile]:3.3e12/1.2e10/2147483648; rank[Clasifică rezultatele]:7.0e11/5.0e9/1073741824` | `evidence-stack-hotspot` |
| `ch6-3d-thermal-map` | experiment | Hartă termică verticală — Fab-ul Meridian | `ch6-g4` | `EXPERIMENTAL,3D,THERMAL` | 3.0e12 | 8.0e9 | 1073741824 | 600 | 0 | 90 | 0 | nu | — | `evidence-stack-hotspot` |
| `ch6-civ-fusion-stability` | project | Stabilitate pentru fuziune — Consorțiul de Fuziune | `ch6-g4` | `CIM,CONTROL,THERMAL` | 6.0e12 | 1.1e10 | 2147483648 | 720 | 3,600,000 | 120 | 8 | nu | `observe[Colectează semnale]:6.0e11/4.0e9/1073741824; correct[Calculează corecția]:4.6e12/1.1e10/2147483648; verify[Validează impulsul]:8.0e11/5.0e9/1073741824` | `evidence-stack-hotspot` |
| `ch6-mil-fusion-stability` | project | Stabilitate pentru instalația strategică — Programul Energetic Strategic | `ch6-g4` | `CIM,CONTROL,THERMAL` | 6.0e12 | 1.1e10 | 2147483648 | 720 | 3,850,000 | 120 | 8 | da | ca `ch6-civ-fusion-stability` | `evidence-stack-hotspot` |
| `ch6-sovereign-audit` | project | Audit de suveranitate — Consorțiul European de Calcul | `ch6-g4` | `PLANETARY,NETWORK,ENERGY-AWARE` | 4.8e12 | 1.0e10 | 1073741824 | 720 | 3,150,000 | 110 | 8 | nu | — | `evidence-site-energy` |
| `ch6-climate-ensemble` | project | Ansamblu climatic planetar — Rețeaua Climatică Civilă | `ch6-g5` | `PLANETARY,PHOTONIC,MEMORY-HEAVY` | 8.0e12 | 1.5e10 | 2147483648 | 780 | 4,200,000 | 138 | 9 | nu | — | `evidence-site-energy` |
| `ch6-architecture-suite` | project | Suita de integrare — Consiliul de Arhitectură | `ch6-g5` | `BENCHMARK,HYBRID,SUSTAINED` | 1.0e13 | 1.5e10 | 2147483648 | 900 | 5,000,000 | 150 | 10 | nu | `stress[Încarcă arhitectura]:1.0e12/6.0e9/1073741824; sustained[Rulează suita]:7.5e12/1.5e10/2147483648; certify[Certifică consumul]:1.5e12/8.0e9/1073741824` | `evidence-architecture-suite` |
| `ch6-sovereign-service` | service | Capacitate suverană garantată — Rețeaua de Calcul Public | `ch6-g5` | `SUSTAINED,PLANETARY,ENERGY-AWARE` | 5.5e12 | 1.0e10 | 1073741824 | `null` | 1,650,000 | 52 | 5 | nu | — | `evidence-site-energy` |

Perechi militare/civile cu aceeași dovadă: `ch6-mil-weather-defense` ↔ `ch6-civ-climate-forecast`; `ch6-mil-reactor-control` ↔ `ch6-fusion-grid`; `ch6-mil-orbit-sim` ↔ `ch6-civ-orbit-sim`; `ch6-mil-fusion-stability` ↔ `ch6-civ-fusion-stability`.

## Research — 26 de noduri, trei trasee principale cu suport limitat

Efectele urmează forma `type:target/stat/value`. La începutul G1, jucătorul alege arhitectura principală: fotonică, 3D/CIM, neuromorfică, wafer-scale sau superconductoare. Se pot selecta cel mult două tehnologii de suport; ramurile nealese rămân cu nodurile introductive, fără modulele lor de vârf.

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch6-architecture-charter` | software | Carta arhitecturii | Deschide alegerea ireversibilă a unei arhitecturi principale. | `ch6-g1` | `unlockFeature:primary-architecture-choice` | 55 | 900000 | 55 | — | 1.00 | — | — |
| `ch6-photonic-interconnect` | hardware | Interconectare fotonică | Deblochează conversia și comutarea optică; tranzacționarea energiei mută blocajul în conversie. | `ch6-g1` | `unlockModule:ch6-optical-switch` | 65 | 1100000 | 70 | `ch6-architecture-charter` | 1.00 | `support-slot` | `evidence-optical-coherence` |
| `ch6-optical-coherence` | hardware | Coerență optică la scară | Crește bandwidth-ul optic, dar sporește puterea conversorului. | `ch6-g1` | `modStat:tag:optical/bandwidth/×1.22` | 52 | 850000 | 55 | `ch6-photonic-interconnect` | 0.85 | — | `evidence-optical-coherence` |
| `ch6-cim-calibration` | hardware | Calibrare compute-in-memory | Deblochează plăcile CIM; verificarea reduce deriva, dar consumă throughput. | `ch6-g1` | `unlockModule:ch6-cim-tile` | 60 | 1000000 | 65 | `ch6-architecture-charter` | 1.00 | `support-slot` | `evidence-cim-drift` |
| `ch6-cim-drift-correction` | software | Corecția derivei analogice | Reduce erorile CIM cu un cost de validare. | `ch6-g1` | `modStat:tag:cim/reliability/×1.08` | 48 | 700000 | 52 | `ch6-cim-calibration` | 0.80 | — | `evidence-cim-drift` |
| `ch6-neuromorphic-circuits` | hardware | Circuite neuromorfice | Deblochează inferența pe evenimente, eficientă doar pentru taskuri compatibile. | `ch6-g2` | `unlockModule:ch6-neuro-array` | 62 | 1050000 | 65 | `ch6-architecture-charter` | 1.00 | `support-slot` | `evidence-neuro-precision` |
| `ch6-neuro-compiler` | software | Compilator pentru spike-uri | Crește debitul de inferență pe evenimente, cu precizie redusă pe ieșiri rare. | `ch6-g2` | `modStat:tag:neuromorphic/compute/×1.18` | 50 | 720000 | 54 | `ch6-neuromorphic-circuits` | 0.85 | — | `evidence-neuro-precision` |
| `ch6-wafer-redundancy` | hardware | Redundanță wafer-scale | Deblochează rutarea care ocolește defecte; redundanța mărește consumul. | `ch6-g2` | `unlockModule:ch6-wafer-engine` | 80 | 1800000 | 85 | `ch6-architecture-charter` | 0.75 | `support-slot` | `evidence-wafer-redundancy` |
| `ch6-wafer-repair-map` | software | Hartă de reparare a wafer-ului | Reduce pierderea de yield, cu un pas suplimentar la pornire. | `ch6-g3` | `modStat:tag:wafer-scale/reliability/×1.10` | 58 | 950000 | 60 | `ch6-wafer-redundancy` | 0.80 | — | `evidence-wafer-redundancy` |
| `ch6-cryogenic-logic-study` | hardware | Logică superconductoare la rece | Deblochează bancul de cercetare; randamentul depinde de ciclul criogenic. | `ch6-g3` | `unlockModule:ch6-superconducting-test` | 82 | 2100000 | 90 | `ch6-architecture-charter` | 0.65 | `support-slot` | `evidence-cryo-cycle` |
| `ch6-cryo-cycle-control` | hardware | Controlul ciclului criogenic | Îmbunătățește fiabilitatea la rece, dar crește consumul instalației. | `ch6-g3` | `modStat:tag:superconducting/reliability/×1.12` | 64 | 1250000 | 68 | `ch6-cryogenic-logic-study` | 0.75 | — | `evidence-cryo-cycle` |
| `ch6-vertical-thermal-path` | hardware | Cale termică verticală | Deblochează cubul de memorie și stiva 3D; plăcile de răcire reduc densitatea utilă. | `ch6-g3` | `unlockModule:ch6-memory-cube` | 74 | 1550000 | 78 | `ch6-architecture-charter` | 1.00 | `support-slot` | `evidence-stack-hotspot` |
| `ch6-bonding-yield` | hardware | Randament de bonding hibrid | Scade costul 3D, cu testare suplimentară la fiecare pachet. | `ch6-g4` | `moduleCost:tag:3d/×0.92` | 62 | 1200000 | 64 | `ch6-vertical-thermal-path` | 0.85 | — | `evidence-stack-hotspot` |
| `ch6-extreme-cooling` | hardware | Răcire extremă în trepte | Deblochează baia dielectrică; reduce hotspot-urile și mărește sarcina electrică. | `ch6-g4` | `unlockModule:ch6-immersion-cryo` | 88 | 2400000 | 95 | `ch6-vertical-thermal-path` | 1.00 | — | `evidence-cryo-cycle` |
| `ch6-site-energy-routing` | software | Rutare după energia disponibilă | Mută workload-ul spre situri cu rezervă, cu latență inter-site. | `ch6-g4` | `unlockModule:ch6-global-orchestrator` | 70 | 1450000 | 72 | `ch6-extreme-cooling` | 1.00 | — | `evidence-site-energy` |
| `ch6-water-material-audit` | software | Audit de apă și materiale | Crește reputația după raportarea consumului și a materialelor critice. | `ch6-g4` | `unlockFeature:scarcity-audit` | 54 | 850000 | 55 | — | 1.00 | — | `evidence-site-energy` |
| `ch6-hybrid-scheduler` | software | Planificator de arhitecturi hibride | Crește utilizarea mixului ales; nu activează ramuri suplimentare. | `ch6-g4` | `unlockFeature:architecture-scheduler` | 76 | 1600000 | 78 | `ch6-site-energy-routing` | 1.00 | — | — |
| `ch6-memory-near-data` | software | Planificare lângă date | Reduce traficul între logică și memorie, cu eficiență mai mică la cod general. | `ch6-g1` | `modStat:tag:memory/bandwidth/×1.12` | 46 | 650000 | 48 | — | 1.00 | — | `evidence-cim-drift` |
| `ch6-optical-error-budget` | hardware | Buget de eroare optic | Crește fiabilitatea legăturilor optice prin redundanță energetică. | `ch6-g2` | `modStat:tag:optical/reliability/×1.06` | 52 | 850000 | 55 | `ch6-optical-coherence` | 0.90 | — | `evidence-optical-coherence` |
| `ch6-event-sparsity` | software | Sparsitate de evenimente | Reduce energia per cerere rară, cu overhead la trafic continuu. | `ch6-g2` | `modStat:tag:neuromorphic/powerDraw/×0.86` | 48 | 690000 | 50 | `ch6-neuro-compiler` | 0.85 | — | `evidence-neuro-precision` |
| `ch6-wafer-network-map` | hardware | Hartă de rețea pe wafer | Mărește bandwidth-ul local; routerele de rezervă consumă putere. | `ch6-g3` | `modStat:tag:wafer-scale/bandwidth/×1.16` | 60 | 1050000 | 62 | `ch6-wafer-repair-map` | 0.80 | — | `evidence-wafer-redundancy` |
| `ch6-cryogenic-insulation` | hardware | Izolație multistrat | Reduce sarcina frigiderului, dar prelungește intervențiile de service. | `ch6-g3` | `modStat:tag:cryogenic/powerDraw/×0.90` | 62 | 1150000 | 65 | `ch6-cryo-cycle-control` | 0.80 | — | `evidence-cryo-cycle` |
| `ch6-vertical-hotspot-model` | software | Model de hotspot vertical | Îmbunătățește stabilitatea stivelor prin throttling predictiv. | `ch6-g4` | `modStat:tag:3d/reliability/×1.07` | 58 | 950000 | 60 | `ch6-bonding-yield` | 0.90 | — | `evidence-stack-hotspot` |
| `ch6-grid-flex-contract` | software | Contract de flexibilitate la rețea | Crește venitul pentru joburi mutate în ferestre cu energie disponibilă. | `ch6-g4` | `unlockFeature:grid-flex-contracts` | 50 | 750000 | 52 | `ch6-site-energy-routing` | 1.00 | — | `evidence-site-energy` |
| `ch6-architecture-integration` | hardware | Integrarea arhitecturii alese | Deblochează nodul final; limitează integrarea la principală și două suport. | `ch6-g5` | `unlockModule:ch6-hybrid-node` | 105 | 3000000 | 110 | `ch6-hybrid-scheduler,ch6-water-material-audit` | 1.00 | — | `evidence-architecture-suite` |
| `ch6-architecture-certification` | software | Certificare de arhitectură | Deblochează benchmarkul final și certifică profilul energiei per job. | `ch6-g5` | `unlockFeature:post-silicon-certification` | 92 | 2200000 | 92 | `ch6-architecture-integration` | 1.00 | — | `evidence-architecture-suite` |

## Evenimente — 9

| id | nume | descriere RO | fereastră / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch6-optical-supply` | Lipsesc laserele de precizie | Subansamblele optice întârzie, crescând temporar costul conversiei. | 2032–2035 / `{from: ch6-g1, to: ch6-g2}` | 3 | `moduleCost:tag:optical ×1.22, 120s` | — |
| `ch6-critical-materials` | Materiale critice sub presiune | Cererea de substraturi și materiale de contact depășește alocările. | 2033–2038 / `{from: ch6-g1, to: ch6-g2}` | 3 | `moduleCost:tag:3d ×1.18, 150s` | — |
| `ch6-grid-rationing` | Limită temporară de putere | Operatorul rețelei reduce puterea disponibilă în orele de vârf. | 2034–2040 / `{from: ch6-g1, to: ch6-g3}` | 3 | `powerSupply:facility ×0.78, 120s` | — |
| `ch6-climate-renewal` | Contract climatic extins | Rețeaua climatică finanțează un ansamblu mai mare dacă trece validarea. | 2035–2038 / `{from: ch6-g1, to: ch6-g2}` | 2 | `cash +1,250,000; researchData +24; reputation +1` | — |
| `ch6-cold-cycle-fault` | Derivă la ciclul rece | Un ciclu criogenic instabil reduce temporar fiabilitatea hardware-ului rece. | 2039–2042 / `{from: ch6-g3, to: ch6-g4}` | 2 | `modStat:tag:cryogenic/reliability ×0.82, 90s` | — |
| `ch6-water-allocation` | Alocare de apă revizuită | Seceta locală limitează răcirea evaporativă și cere recirculare mai strictă. | 2040–2044 / `{from: ch6-g3, to: ch6-g4}` | 2 | `cooling:tag:water-dependent ×0.80, 120s; researchData +14` | — |
| `ch6-wafer-yield-review` | Audit de randament wafer | Defectele latente cer o rundă de testare înaintea contractului mare. | 2041–2044 / `{from: ch6-g3, to: ch6-g4}` | 2 | `compute:tag:wafer-scale ×0.86, 100s` | — |
| `ch6-sovereign-compute` | Program suveran de calcul | Un consorțiu public oferă capacitate garantată pentru servicii suverane. | 2043–2047 / `{from: ch6-g4, to: ch6-g5}` | 2 | `cash +2,400,000; reputation +2; researchData +20` | — |
| `ch6-energy-audit` | Audit de energie per job | Clienții cer măsurarea energiei și materialelor fiecărui workload. | 2045–2047 / `{from: ch6-g5, to: ch6-g5}` | 2 | `upkeep +10%, 120s; researchData +22; reputation +1` | — |

## Tranziții de generație

Pragurile sunt valori de tuning. De la G1 înainte, fiecare traseu benchmarkează aceeași bază; bonusurile și modulele specifice urmează arhitectura principală aleasă și maximum două suporturi.

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch6-g1 → ch6-g2` | `ch6-architecture-charter`, `ch6-photonic-interconnect` sau nodul introductiv echivalent al arhitecturii alese | Un task 120 s stabil; dovadă de precizie și trafic validată | 1,800,000 | 56 | `ch6-foton-gpu`, `ch6-3d-stack`, modulele principalei alese | `ch5-cluster-fabric` (gateway optic); `ch5-immersion-tank` (buclă de răcire adaptată) | `ch5-ai-gpu-node` |
| `ch6-g2 → ch6-g3` | două noduri ale arhitecturii principale; unul din `ch6-wafer-redundancy`, `ch6-neuromorphic-circuits`, `ch6-vertical-thermal-path` | Throughput ≥1.2e10; randament/yield raportat; stabilitate termică 150 s | 2,700,000 | 62 | `ch6-optical-fabric`, `ch6-neuro-array`, `ch6-3d-stack`, modulele traseului ales | `ch5-chiplet-accelerator` (host de service); `ch6-optical-switch` (uplink de fabric) | `ch5-hbm-stack` |
| `ch6-g3 → ch6-g4` | `ch6-extreme-cooling`, `ch6-site-energy-routing`, un nod de calibrare al arhitecturii | Suita climate/drug/fusion: două taskuri trecute; rezervă energetică ≥12%; hotspot stabil 180 s | 3,800,000 | 68 | `ch6-memory-cube`, `ch6-wafer-router`, `ch6-superconducting-test` dacă suport ales | `ch5-campus-substation` (dispecer energetic); `ch5-water-reclaim` (monitorizare buclă) | `ch5-ai-gpu-node`, `ch5-hbm-stack` |
| `ch6-g4 → ch6-g5` | `ch6-hybrid-scheduler`, `ch6-water-material-audit`, `ch6-architecture-integration` | Benchmark planetar susținut; audit energie/apă/materiale trecut; maximum 3 arhitecturi active | 5,200,000 | 74 | `ch6-global-orchestrator`, `ch6-immersion-cryo`, modulele principală + două suport | `ch6-optical-fabric` (uplink inter-site); `ch5-campus-substation` (interfață de rețea) | `ch5-chiplet-accelerator`, `ch6-foton-gpu` dacă fotonica nu a fost aleasă |

## Enciclopedie — 25 intrări speculative

Toate intrările despre tehnologii după 2031 sunt ipoteze de gameplay, nu predicții certe. Fiecare detaliu distinge demonstrație inginerească de scară comercială viitoare.

| termen | tooltip (1 linie) | detaliu inginereasc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Arhitectură post-siliciu | Familie de sisteme care mută limitele dincolo de un cip logic convențional. | „Post-siliciu” descrie aici integrarea și materialele, nu dispariția siliciului. Ramurile sunt scenarii speculative ale campaniei. | scenariu de joc |
| Fotonică pe siliciu | Folosește lumină pentru a transporta semnale între blocuri. | Ghidurile optice pot crește debitul pe distanțe scurte sau lungi. Conversia dintre semnal electric și optic consumă energie și adaugă latență. | bit/s, pJ/bit |
| Interconectare optică | Legătură de date care transportă fotoni prin ghiduri. | O legătură rapidă nu accelerează automat calculul din nod. Sursa laserului, detectorul și comutarea sunt părți ale bugetului. | bandwidth ≠ compute |
| Conversie electro-optică | Transformă semnalul electric în lumină și invers. | Conversia permite legarea logicii electronice la fabric optic. Eficiența, densitatea și căldura ei pot deveni blocaj. | energie per bit |
| Memorie stivuită 3D | Straturi de logică și memorie conectate vertical. | Traseele scurte reduc distanța datelor. Randamentul bonding-ului și îndepărtarea căldurii devin mai dificile. | lățime verticală |
| Compute-in-memory | Execută calcule aproape de celulele care păstrează datele. | Mutarea mai rară a datelor poate reduce energia anumitor operații. Precizia, scrierea și calibrarea limitează utilizările posibile. | trafic redus, nu universal |
| Calcul analogic în memorie | Reprezintă unele operații prin valori fizice aproximative. | Poate accelera matrici de inferență în ipoteza jocului. Deriva și variația cer verificare digitală ori recalibrare. | eroare de cuantizare |
| Neuromorfic | Circuit inspirat de neuroni și evenimente rare. | Hardware-ul poate evita activitatea când intrarea este liniștită. Rețelele dense și codul convențional nu se potrivesc automat. | energie/event |
| Spike | Impuls discret transmis într-o rețea neuromorfică. | Momentul și frecvența impulsurilor codifică informație. Traficul dens poate anula economiile de energie și crește cozile. | evenimente/s |
| Wafer-scale engine | Sistem care păstrează multe blocuri de calcul pe un wafer. | Îmbinarea reduce unele transferuri între pachete. Defectele, yield-ul, puterea și repararea la scară sunt costuri centrale. | suprafață utilă |
| Redundanță pe wafer | Blocuri și rute suplimentare pentru ocolirea zonelor defecte. | Redundanța poate recupera capacitate funcțională. Folosește siliciu și energie suplimentare și complică planificarea. | yield funcțional |
| Logică superconductoare | Cercetare a comutării electrice cu rezistență foarte mică la temperaturi joase. | Reducerea pierderilor locale nu elimină energia criostatului. Integrarea, interfața și controlul rămân probleme deschise. | ipoteză tehnologică |
| Răcire criogenică | Extrage căldură pentru dispozitive operate la temperaturi foarte joase. | Frigiderul transferă căldura către mediul exterior și consumă putere. Izolația, vibrația și service-ul contează la fel ca temperatura țintă. | COP frigider |
| Imersie dielectrică | Răcește echipamentul într-un fluid izolator. | Fluidul poate prelua căldura uniform din componente compatibile. Pompele, materialele și intervențiile de service cer proiectare dedicată. | W termici eliminați |
| Hotspot vertical | Zonă fierbinte într-o stivă de cipuri. | Straturile superioare pot bloca traseele termice ale celor inferioare. Telemetria și throttling-ul pot salva stabilitatea, cu preț de throughput. | densitate W/mm² |
| Randament de bonding | Proporția pachetelor 3D care funcționează după îmbinare. | Defectele de aliniere sau interconectare pot pierde un pachet scump. Testarea intermediară reduce surprizele, dar adaugă timp și cost. | pachete bune / total |
| Bandwidth | Cantitatea de date mutată într-o unitate de timp. | Bandwidth mare ajută doar dacă sursa și destinația țin pasul. Latența și concurența trebuie măsurate împreună. | bytes/s |
| Compute susținut | Rata de calcul menținută în timp sub sarcină. | Vârful teoretic poate depăși mult rezultatul real. Energia, temperatura și traficul de date stabilesc plafonul susținut. | FLOP/s mediu |
| Latență p95 | Timpul sub care se încadrează 95% dintre răspunsuri. | Media ascunde cozile lungi ale cererilor. Batch-ul mai mare poate crește debitul și înrăutăți p95. | percentila 95 |
| Model climatic ensemble | Mai multe simulări care estimează intervale de evoluție climatică. | Ansamblurile compară condiții și incertitudini, nu prezic un singur rezultat sigur. Memoria și transferul datelor cresc odată cu rezoluția. | membri × celule |
| Descoperire de medicamente | Caută candidați moleculari pentru testare ulterioară. | Simularea și screeningul reduc spațiul de căutare, dar nu înlocuiesc experimentele biologice. Scorurile computaționale sunt estimări. | screening ≠ validare clinică |
| Control de fuziune | Calculează ajustări pentru stabilizarea plasmei. | Senzorii și actuatoarele impun deadline-uri stricte. Predicția de control trebuie validată împotriva sistemului fizic. | latență buclă închisă |
| Serviciu AI planetar | Infrastructură distribuită care servește modele la scară globală. | Amplasarea cererilor depinde de latență, energie și reguli locale. Rețeaua nu poate elimina costul fizic al datelor și răcirii. | energie/job |
| Program suveran de calcul | Capacitate de calcul controlată și auditată de o jurisdicție. | Programele pot finanța infrastructură și cer proveniență și raportare. În joc este o categorie de client fictivă, nu o regulă legală. | audit + disponibilitate |
| Materiale critice | Materiale cu ofertă dificil de extins pentru componente avansate. | Cererea pentru substraturi, lasere și aliaje poate depăși capacitatea de producție. Reciclarea și substituția reduc riscul, nu îl elimină. | eveniment de raritate |

## Pacing check — primele 30 de minute ale capitolului la 1×

Intrarea orientativă după `ch5-g4`: campus cu alimentare limitată, fabric multi-cluster și baie de imersie; `$6,800,000`, reputație 52, compute susținut 4.2e9 FLOP/s și 1,073,741,824 cuvinte utile. În primele 45 s se termină o etapă de contract; primul blocaj intenționat la ~2 min este alegerea de arhitectură și banda de interconectare, nu lipsa brută de compute. Scara de work și plată crește față de Ch5, iar tranzițiile păstrează presiunea de energie și materiale.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; simulare climatică civilă și pereche militară opțională | Pornește ansamblul climatic, verifică debitul și alege dacă accepți contractul militar; dovada este aceeași. |
| 0:45–2:00 | Se deschid `ch6-architecture-charter` și probele optice/CIM | Compară fotonica, 3D/CIM, neuromorfica, wafer-scale și superconductoarele după sarcina energetică și compatibilitatea taskurilor. |
| ~2:00 | Primul blocaj: decizia de arhitectură și conversia datelor | Alege o singură principală; nu poți cerceta toate modulele de vârf. Viteza interconectării nu repară conversia slabă. |
| 2:00–5:00 | G1: principală + primul slot de suport | Rulează drug screening pentru CIM/3D ori ansamblul climatic pentru fotonică; cheltuiește primul suport doar dacă benchmarkul îl cere. |
| 5:00–8:00 | G1: experiment de calibrare | Testează deriva și hotspot-ul; succesul deschide bonusuri, eșecul păstrează date de diagnostic. |
| 8:00–11:00 | G1: materiale și contract climatic | Evenimentul de ofertă poate crește costul; prioritizează randamentul sau o rezervă de numerar. |
| 11:00–13:00 | Tranziție `g1→g2` | Certifică workload-ul principal și traficul; fixează cel mult două suporturi înainte de extinderea clusterului. |
| 13:00–16:00 | G2: neuromorfic, optic sau module de rutare | Alege inferență pe evenimente, bandwidth optic ori matrice generală; fiecare câștig cere alt client potrivit. |
| 16:00–19:00 | G2: controlul fuziunii | Menține latența buclei și stabilitatea; workload-ul civil și cel militar împart dovada. |
| 19:00–22:00 | G2: serviciu planetar susținut | Compară joburi distribuite cu un motor local; traficul inter-site poate mânca beneficiul compute-ului. |
| 22:00–25:00 | G2: presiune de rețea și materiale | O limită temporară de putere te împinge spre eficiență sau amânarea unui upgrade mare. |
| 25:00–28:00 | Pregătire G3: wafer/redundanță ori memorie 3D | Testează yield-ul înaintea unui contract mare; păstrează cash pentru răcire și service. |
| 28:00–30:00 | Tranziție `g2→g3` | Trece pragul de throughput, audit termic și reputație; se deschid testele criogenice și simularea orbitală. |

Ritmul transversal: cel mult 60–75 s între rezultat, ofertă, eveniment sau alegere cu efect. Nu trece niciun interval de 90 s fără diagnostic sau decizie asupra arhitecturii, energiei ori finanțării. Capitolul complet țintește 3–4 ore conform GDD; acest tabel acoperă doar intrarea.
