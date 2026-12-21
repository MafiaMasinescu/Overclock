# Prolog + Cap. 0 — Foundations (1946–1957)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch0-g1` (1946–1948), `ch0-g2` (1949–1951), `ch0-g3` (1952–1954), `ch0-g4` (1955–1957). Toate modulele au `chapter: 0`; prologul este în afara calendarului. Taskurile folosesc `eraRange` cu `from` și `to` egale cu generația din tabel. |
| Unități | Costuri, plăți și costuri de cercetare în USD din 1946; valorile sunt scară de gameplay, nu prețuri istorice de catalog. `compute` în FLOP/s, `work` în operații, `memory` în cuvinte; putere, consum, căldură și răcire în W. `upkeepPerMin` este per minut de joc. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; laturile sunt cele ale modulului nerotit. `—` înseamnă listă goală. |
| Colecții și valori opționale | Tagurile și prerequisites separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`; la `stages`, `exclusiveGroup` sau evidence înseamnă omiterea câmpului ori array gol, după tip. |
| Chei text | Numele și descrierile din tabele devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. |
| Simplificare de simulare | FLOP/s și cuvintele normalizează familii de mașini cu lățimi, circuite și formate diferite; nu pretind că un modul reprezintă un calculator istoric complet. |
| Evenimente și tranziții | `EventDef` nu are câmp pentru alegere, deci evenimentele de mai jos sunt automate. Tranzițiile sunt cerințe de campanie, deoarece schema curentă nu definește `GenerationTransition`. |

## Prolog — Sala de calcul, 1946

Țintă: 8–10 minute; un scenariu independent, săribil. Tema: o echipă pregătește tabele balistice, compară calculul manual cu tabularea mecanică, detectează o eroare care s-ar propaga și încheie prin cablarea primei mașini.

| Pas | Durată țintă | Situație și acțiune | Lecție / rezultat |
|---|---:|---|---|
| `prolog-columns` | 0–2 min | Împarte coloanele tabelului între operatori; alege viteză sau reverificare. | Coada de lucru, progresul și deadline-ul. O verificare reduce riscul, dar consumă timp. |
| `prolog-calculators` | 2–4 min | Atribuie calcule repetitive calculatoarelor mecanice; confruntă rezultatul cu o coloană manuală. | Unelte diferite au randament și rată de eroare diferite. |
| `prolog-tabulator` | 4–6 min | Perforează un lot de rezultate și îl trece prin tabulator; o valoare introdusă greșit colorează etapele dependente în roșu. | Erorile se propagă prin flux; verificarea la intrare poate costa mai puțin decât refacerea lotului. |
| `prolog-verifier` | 6–7 min | Alocă un verificator pentru două coloane cu risc; alege să refacă ori să accepte abaterea. | Precizie contra timpului și deadline-ului. |
| `prolog-plugboard` | 7–10 min | Trasează cablurile de putere și date între sursă, unitatea de calcul și memoria de bază; rulează un test scurt. | Tutorialul de rutare: rețele separate, porturi, conexiuni și prima configurație transferată în `ch0-g1`. |

## Module — 14

`cooling` este putere termică eliminată în raza Manhattan indicată. Descrierea fiecărui modul precizează rolul și compromisul.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch0-relay-bank` | Banc de relee | Logică lentă și voluminoasă, dar rece și stabilă pentru fluxuri de control. | `ch0-g1` | 2×1 | da | 420 | 2.5 | `{n,s}` / `{e,w}` | compute 240; powerDraw 350; heat 140; reliability 0.995 | `relay,logic,compute` | `null` |
| `ch0-tube-bank` | Banc de tuburi | Aritmetică rapidă pentru epocă, cu consum mare și defectări frecvente. | `ch0-g1` | 2×1 | da | 700 | 6 | `{n,s}` / `{e,w}` | compute 1,200; powerDraw 2,400; heat 2,100; reliability 0.92 | `tube,logic,compute` | `null` |
| `ch0-delay-line` | Linie de întârziere cu mercur | 512 cuvinte compacte și ieftine, dar accesate serial și dependente de sincronizare. | `ch0-g2` | 1×2 | da | 350 | 2 | `{n,s}` / `{e,w}` | memory 512; bandwidth 80; powerDraw 180; heat 100; reliability 0.95 | `memory,serial` | `null` |
| `ch0-drum` | Tambur magnetic | Stocare de 4.096 cuvinte la cost mic, cu latență de rotație și acces lent. | `ch0-g2` | 1×2 | da | 450 | 3 | `{w}` / `{n,s}` | memory 4,096; bandwidth 90; powerDraw 320; heat 180; reliability 0.97 | `memory,secondary-storage,rotating` | `null` |
| `ch0-generator` | Generator de sală | Oferă multă putere de bază, dar ocupă spațiu și adaugă căldură constantă. | `ch0-g1` | 1×1 | nu | 900 | 4 | `{n,e,s,w}` / `—` | powerSupply 4,800; heat 150; reliability 0.96 | `power` | `null` |
| `ch0-card-reader` | Cititor de cartele | Introduce loturi de date ieftin, dar debitul mecanic plafonează intrarea. | `ch0-g1` | 1×2 | da | 260 | 1 | `{s}` / `{e,w}` | bandwidth 35; powerDraw 140; heat 90; reliability 0.98 | `io,reader` | `null` |
| `ch0-card-punch` | Perforator de cartele | Produce rezultate portabile, dar scrie mai încet și consumă mecanismul. | `ch0-g1` | 1×2 | da | 320 | 1.5 | `{s}` / `{e,w}` | bandwidth 20; powerDraw 220; heat 140; reliability 0.97 | `io,punch` | `null` |
| `ch0-fan` | Ventilator axial | Răcește local cu putere puțină, dar acoperă numai o zonă mică. | `ch0-g1` | 1×1 | nu | 300 | 1 | `{n,e,s,w}` / `—` | cooling 650; coolingRadius 1; powerDraw 130; heat 60 | `cooling` | `null` |
| `ch0-williams-tube` | Tub Williams–Kilburn | Memorie electronică cu acces direct și rapid, dar capacitate mică și nevoie de refresh. | `ch0-g1` | 1×1 | nu | 600 | 4 | `{n,s}` / `{e,w}` | memory 1,024; bandwidth 400; powerDraw 300; heat 220; reliability 0.86 | `memory,random-access,refresh` | `null` |
| `ch0-control-unit` | Unitate de control cu program memorat | Citește instrucțiuni din memorie și simplifică reprogramarea, dar adaugă debit și cost de control. | `ch0-g2` | 2×1 | da | 1,200 | 8 | `{n,s}` / `{e,w}` | bandwidth 300; powerDraw 650; heat 450; reliability 0.94 | `control,stored-program,io` | `ch0-stored-program-architecture` |
| `ch0-air-chiller` | Răcire centrală cu aer | Elimină căldură pe o zonă largă, dar consumă aproape jumătate din generatorul de start. | `ch0-g2` | 2×1 | da | 1,400 | 8 | `{n,s}` / `—` | cooling 2,000; coolingRadius 3; powerDraw 2,300; heat 0 | `cooling` | `ch0-air-conditioning` |
| `ch0-core-memory` | Memorie cu miez magnetic | Acces rapid și stabil la 8.192 cuvinte, dar necesită o investiție mare în module și alimentare. | `ch0-g3` | 2×1 | da | 2,200 | 5 | `{n,s}` / `{e,w}` | memory 8,192; bandwidth 800; powerDraw 220; heat 120; reliability 0.995 | `memory,random-access,core` | `ch0-core-memory-study` |
| `ch0-regulated-supply` | Sursă de alimentare reglată | Oferă rezervă și tensiune stabilă, cu preț și căldură mai mari decât generatorul simplu. | `ch0-g3` | 2×1 | da | 2,400 | 7 | `{n,e,s,w}` / `—` | powerSupply 10,000; heat 220; reliability 0.985 | `power,regulated` | `ch0-regulated-power-research` |
| `ch0-transistor-prototype` | Banc experimental de tranzistoare | Dublează aproximativ compute-ul tuburilor la consum mic, dar prototipul are fiabilitate slabă. | `ch0-g4` | 1×1 | nu | 1,800 | 4.5 | `{n,s}` / `{e,w}` | compute 2,600; powerDraw 380; heat 220; reliability 0.72 | `compute,transistor,prototype` | `ch0-discrete-transistor-prototype` |

## Task-uri — 16

`work` este totalul operațiilor. Pentru service, `work` este o unitate de facturare repetată. Etapele enumerate însumează `work`; câmpul `military` determină dacă oferta poate fi refuzată.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages (`id[nume]:work/minCompute/memory`) | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch0-ballistic-tables` | project | Tabele balistice — Laboratorul Balistic al Armatei | `ch0-g1` | `SERIAL,BURST,HISTORICAL` | 54,000 | 900 | 512 | 240 | 1,800 | 14 | 2 | da | `load[Încarcă datele]:6000/400/256; integrate[Integrează traiectoriile]:36000/900/512; verify[Verifică tabelele]:12000/600/512` | `evidence-tube-failure-log` |
| `ch0-insurance-actuarial-tables` | project | Tabele actuariale — Mutualitatea Asigurătorilor | `ch0-g1` | `SERIAL,MEMORY-HEAVY` | 54,000 | 700 | 512 | 300 | 1,800 | 14 | 2 | nu | — | `evidence-tube-failure-log` |
| `ch0-census-sort` | project | Sortare de cartele — Biroul Recensământului | `ch0-g1` | `MEMORY-HEAVY,BATCH,IO` | 72,000 | 600 | 2,048 | 360 | 2,200 | 18 | 2 | nu | — | `evidence-card-feed-reliability` |
| `ch0-mercury-drift-test` | experiment | Deriva liniei de mercur — Laboratorul Universitar | `ch0-g1` | `EXPERIMENTAL,LATENCY` | 30,000 | 500 | 256 | 240 | 0 | 18 | 0 | nu | — | `evidence-tube-failure-log` |
| `ch0-army-trajectory` | project | Traiectorii de test — Laboratorul Balistic al Armatei | `ch0-g2` | `PARALLEL,BURST,TIME-SENSITIVE` | 360,000 | 2,000 | 1,024 | 300 | 7,000 | 30 | 3 | da | `decode[Decodifică datele]:40000/1000/512; integrate[Integrează traiectoriile]:260000/2000/1024; review[Verifică rezultatele]:60000/1200/512` | `evidence-stored-program-validation` |
| `ch0-weather-bureau-trajectory` | project | Traiectorii meteo — Biroul Meteorologic Federal | `ch0-g2` | `PARALLEL,THERMAL,TIME-SENSITIVE` | 360,000 | 1,800 | 1,024 | 360 | 6,800 | 30 | 3 | nu | — | `evidence-stored-program-validation` |
| `ch0-census-backfile` | project | Indexarea arhivei — Biroul Recensământului | `ch0-g2` | `MEMORY-HEAVY,BATCH,IO` | 260,000 | 900 | 8,192 | 420 | 4,200 | 22 | 3 | nu | — | `evidence-card-feed-reliability` |
| `ch0-stored-program-recovery-test` | experiment | Test de reluare a programului — Meridian-Rand Computing | `ch0-g2` | `EXPERIMENTAL,SERIAL,HISTORICAL` | 180,000 | 800 | 1,024 | 300 | 0 | 20 | 1 | nu | — | `evidence-stored-program-validation` |
| `ch0-atomic-orbit-integral` | project | Integrale de orbită — Laboratorul Atomic Federal | `ch0-g3` | `PARALLEL,THERMAL,HIGH-PRECISION` | 600,000 | 4,000 | 2,048 | 360 | 9,500 | 35 | 4 | nu | `prepare[Pregătește datele]:100000/1500/1024; solve[Calculează orbitele]:360000/4000/2048; verify[Verifică precizia]:140000/2000/1024` | `evidence-core-stability` |
| `ch0-insurance-archive-join` | project | Corelarea dosarelor — Mutualitatea Asigurătorilor | `ch0-g3` | `MEMORY-HEAVY,BATCH,SUSTAINED` | 330,000 | 1,200 | 16,384 | 420 | 7,200 | 30 | 3 | nu | — | `evidence-core-stability` |
| `ch0-payroll-service` | service | Serviciu de state de plată — Meridian-Rand Computing | `ch0-g3` | `SERIAL,SUSTAINED` | 120,000 | 500 | 1,024 | `null` | 500 | 2 | 1 | nu | — | — |
| `ch0-core-plane-validation` | experiment | Stabilitatea planului de miez — Laboratorul Atomic Federal | `ch0-g3` | `EXPERIMENTAL,MEMORY-HEAVY,HIGH-PRECISION` | 420,000 | 1,800 | 4,096 | 360 | 0 | 32 | 0 | nu | — | `evidence-core-stability` |
| `ch0-army-guidance-calibration` | project | Calibrare de ghidaj — Arsenalul Aeronautic Federal | `ch0-g4` | `PARALLEL,THERMAL,TIME-SENSITIVE` | 1,200,000 | 6,500 | 2,048 | 420 | 16,000 | 55 | 5 | da | `fit[Potrivește senzorii]:100000/2500/1024; solve[Calculează corecția]:800000/6500/2048; certify[Certifică traseul]:300000/4000/1024` | `evidence-transistor-switching` |
| `ch0-meridian-rand-control-study` | project | Control de proces — Meridian-Rand Computing | `ch0-g4` | `PARALLEL,THERMAL,HIGH-PRECISION` | 1,200,000 | 6,000 | 2,048 | 480 | 15,500 | 52 | 5 | nu | `fit[Potrivește senzorii]:100000/2500/1024; solve[Calculează corecția]:800000/6000/2048; certify[Certifică procesul]:300000/4000/1024` | `evidence-transistor-switching` |
| `ch0-insurance-portfolio-ledger` | project | Registrul portofoliului — Mutualitatea Asigurătorilor | `ch0-g4` | `MEMORY-HEAVY,BATCH,SUSTAINED` | 600,000 | 2,000 | 32,768 | 480 | 12,000 | 42 | 5 | nu | — | `evidence-transistor-switching` |
| `ch0-point-contact-life-test` | experiment | Durata de viață a tranzistorului punctual — Laboratorul Universitar | `ch0-g4` | `EXPERIMENTAL,THERMAL,HISTORICAL` | 450,000 | 2,500 | 1,024 | 360 | 0 | 40 | 0 | nu | — | `evidence-transistor-switching` |

Perechi civile pentru fiecare proiect militar: `ch0-ballistic-tables` ↔ `ch0-insurance-actuarial-tables`; `ch0-army-trajectory` ↔ `ch0-weather-bureau-trajectory`; `ch0-army-guidance-calibration` ↔ `ch0-meridian-rand-control-study`. Fiecare pereche acordă exact aceeași dovadă, astfel încât refuzul contractului militar nu blochează cercetarea.

## Research — 20 de noduri, două arbori

Efectele sunt scrise în forma `type:target/stat/value` și se convertesc direct în `effects`. Toate șansele sunt 1.00, în afară de cele patru experimente marcate. La eșec, sistemul curent păstrează investiția ca Diagnostic Data.

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch0-relay-contact-tune` | hardware | Contacte din aliaj stabil | Reduce consumul releelor prin contacte cu pierderi mai mici. | `ch0-g1` | `modStat:ch0-relay-bank/powerDraw/×0.95` | 8 | 100 | 12 | — | 1.00 | — | — |
| `ch0-improved-vacuum` | hardware | Vid îmbunătățit | Scade căldura produsă de bancul de tuburi. | `ch0-g1` | `modStat:ch0-tube-bank/heat/×0.88` | 15 | 0 | 20 | — | 1.00 | — | — |
| `ch0-mercury-temp-calibration` | hardware | Calibrarea temperaturii mercurului | Îmbunătățește stabilitatea liniei la variații de temperatură. | `ch0-g2` | `modStat:ch0-delay-line/reliability/×1.04` | 18 | 150 | 25 | — | 0.80 | — | `evidence-tube-failure-log` |
| `ch0-oxide-cathodes` | hardware | Catozi cu strat oxidic | Crește performanța tuburilor dacă experimentul reușește. | `ch0-g1` | `modStat:ch0-tube-bank/compute/×1.15` | 25 | 0 | 30 | `ch0-improved-vacuum` | 0.70 | — | `evidence-tube-failure-log` |
| `ch0-air-conditioning` | hardware | Aer condiționat de sală | Deblochează climatizarea centrală a sălii. | `ch0-g1` | `unlockModule:ch0-air-chiller` | 35 | 500 | 40 | `ch0-improved-vacuum` | 1.00 | — | — |
| `ch0-williams-refresh-control` | hardware | Refresh pentru tubul Williams | Reduce pierderile și erorile de refresh la memoria Williams. | `ch0-g1` | `modStat:ch0-williams-tube/reliability/×1.10` | 20 | 250 | 28 | — | 0.75 | — | `evidence-tube-failure-log` |
| `ch0-drum-sector-map` | hardware | Indexare pe sectoare de tambur | Crește debitul citind sectoarele într-o ordine planificată. | `ch0-g2` | `modStat:ch0-drum/bandwidth/×1.25` | 16 | 200 | 24 | `ch0-stored-program-architecture` | 1.00 | — | — |
| `ch0-regulated-power-research` | hardware | Alimentare reglată | Deblochează sursa reglată de 10 kW. | `ch0-g2` | `unlockModule:ch0-regulated-supply` | 28 | 700 | 35 | `ch0-air-conditioning` | 1.00 | — | — |
| `ch0-core-memory-study` | hardware | Plan de miez magnetic | Deblochează memoria cu miez și acces direct. | `ch0-g3` | `unlockModule:ch0-core-memory` | 30 | 800 | 45 | `ch0-regulated-power-research` | 1.00 | — | `evidence-core-stability` |
| `ch0-core-interleave` | hardware | Acces intercalat la miez | Crește debitul memoriei core. | `ch0-g3` | `modStat:ch0-core-memory/bandwidth/×1.25` | 24 | 400 | 30 | `ch0-core-memory-study` | 1.00 | — | — |
| `ch0-discrete-transistor-prototype` | hardware | Joncțiune discretă experimentală | Deblochează bancul experimental de tranzistoare. | `ch0-g4` | `unlockModule:ch0-transistor-prototype` | 40 | 1,500 | 60 | `ch0-core-interleave` | 0.60 | — | `evidence-transistor-switching` |
| `ch0-card-batch-scheduling` | software | Planificare pe loturi de cartele | Automatizează loturile secvențiale de cartele. | `ch0-g1` | `unlockFeature:batch-scheduling` | 10 | 0 | 15 | — | 1.00 | — | — |
| `ch0-stored-program-architecture` | software | Arhitectură cu program memorat | Instrucțiunile și datele pot fi păstrate în memoria principală. | `ch0-g1` | `unlockModule:ch0-control-unit` | 22 | 300 | 30 | `ch0-card-batch-scheduling` | 1.00 | — | — |
| `ch0-subroutine-library` | software | Bibliotecă de subrutine | Permite reutilizarea rutinelor de calcul comune. | `ch0-g2` | `unlockFeature:subroutine-library` | 18 | 200 | 24 | `ch0-stored-program-architecture` | 1.00 | — | — |
| `ch0-symbolic-assembler` | software | Asamblor simbolic | Traduce mnemonicele și simbolurile în instrucțiuni. | `ch0-g2` | `unlockFeature:symbolic-assembler` | 24 | 350 | 32 | `ch0-subroutine-library` | 1.00 | — | — |
| `ch0-checkpoint-restart` | software | Reluare după întrerupere | Permite reluarea taskurilor după o cădere sau oprire. | `ch0-g2` | `unlockFeature:checkpoint-restart` | 20 | 250 | 28 | `ch0-stored-program-architecture` | 1.00 | — | `evidence-stored-program-validation` |
| `ch0-fixed-point-library` | software | Bibliotecă aritmetică în virgulă fixă | Oferă throughput mai bun, cu interval numeric restrâns. | `ch0-g3` | `modStat:tag:compute/compute/×1.08; unlockFeature:fixed-point-precision` | 20 | 250 | 28 | `ch0-symbolic-assembler` | 1.00 | `ch0-numeric-method` | — |
| `ch0-floating-point-library` | software | Bibliotecă în virgulă mobilă | Oferă interval numeric mai larg, cu throughput ceva mai mic. | `ch0-g3` | `modStat:tag:compute/compute/×0.96; unlockFeature:floating-point-range` | 28 | 450 | 36 | `ch0-symbolic-assembler` | 1.00 | `ch0-numeric-method` | `evidence-core-stability` |
| `ch0-scientific-io-routines` | software | Rutine pentru I/O științific | Crește debitul pentru cititorul și perforatorul de cartele. | `ch0-g3` | `modStat:tag:io/bandwidth/×1.20` | 22 | 300 | 30 | `ch0-symbolic-assembler` | 1.00 | — | — |
| `ch0-blueprint-cell-a` | software | Blueprint CELL-A și Test Bench | Salvează subansambluri și deschide Test Bench-ul. | `ch0-g4` | `unlockFeature:blueprints; unlockFeature:test-bench` | 25 | 500 | 35 | `ch0-symbolic-assembler` | 1.00 | — | — |

`ch0-numeric-method` este alegerea de specializare: virgulă fixă oferă throughput mai bun și interval numeric restrâns; virgulă mobilă oferă interval mai larg, cu penalizare de throughput. La finalul capitolului, BLUEPRINT CELL-A deblochează salvarea subansamblurilor și Test Bench-ul.

## Evenimente — 8

Ferestrele sunt ani de prezentare în interiorul `eraRange`; `eraRange` rămâne câmpul stocat în schema de evenimente.

| id | nume | descriere RO | fereastră / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch0-tube-batch-shortage` | Lotul de tuburi întârzie | Un lot defect crește temporar riscul de întrerupere al tuburilor. | 1946–1948 / `{from: ch0-g1, to: ch0-g1}` | 3 | `tempModStat(tag:tube, reliability, ×0.80, 90s)` | — |
| `ch0-utility-brownout` | Cădere scurtă de tensiune | Rețeaua locală instabilă reduce temporar puterea furnizată. | 1946–1951 / `{from: ch0-g1, to: ch0-g2}` | 2 | `tempModStat(ch0-generator, powerSupply, ×0.70, 35s)` | — |
| `ch0-census-advance` | Avans pentru recensământ | Biroul finanțează în avans o parte din sortarea lotului. | 1946–1948 / `{from: ch0-g1, to: ch0-g1}` | 1 | `cash +700` | — |
| `ch0-meridian-rand-demo` | Demonstrație Meridian-Rand | O demonstrație rivală mută atenția presei și oferă date de comparație. | 1949–1951 / `{from: ch0-g2, to: ch0-g2}` | 2 | `reputation −1; researchData +8` | — |
| `ch0-univac-census-installation` | UNIVAC ajunge la Biroul Recensământului | Un calculator comercial nou face publică valoarea automatizării. | 1951 / `{from: ch0-g2, to: ch0-g2}` | 1 | `researchData +10` | — |
| `ch0-summer-heat-wave` | Val de căldură în sala mașinilor | Temperatura camerei ridică riscul termic pentru scurt timp. | 1952–1954 / `{from: ch0-g3, to: ch0-g3}` | 2 | `ambientHeat +6°C, 60s` | — |
| `ch0-core-supply-contract` | Contract de aprovizionare cu ferită | O comandă de material costă cash, dar aduce date despre miezuri. | 1952–1954 / `{from: ch0-g3, to: ch0-g3}` | 2 | `cash −350; researchData +12` | — |
| `ch0-transistor-pilot-order` | Comandă pilot de circuite cu tranzistoare | Un client finanțează o evaluare timpurie a logicii discrete. | 1955–1957 / `{from: ch0-g4, to: ch0-g4}` | 1 | `researchData +16` | — |

## Tranziții de generație

Benchmark-urile sunt certificate: `Peak Throughput`, `Sustained Stability` și, la ieșirea din capitol, `Workload Suite`. Pragurile sunt valori de proiect pentru tuning, nu statistici de istorie.

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch0-g1 → ch0-g2` | `ch0-stored-program-architecture` | Peak ≥1,000 FLOP/s; Sustained 90s fără shutdown termic | 1,500 | 2 | `ch0-relay-bank`, `ch0-tube-bank`, `ch0-williams-tube`, `ch0-generator`, `ch0-card-reader`, `ch0-card-punch`, `ch0-fan`, `ch0-delay-line` (nou), `ch0-drum` (nou), `ch0-control-unit` (nou, research), `ch0-air-chiller` (nou, research) | — | — |
| `ch0-g2 → ch0-g3` | `ch0-regulated-power-research`, `ch0-checkpoint-restart` | Peak ≥2,400 FLOP/s; Sustained 120s; task memory-heavy finalizat | 3,000 | 4 | `ch0-tube-bank`, `ch0-drum`, `ch0-card-reader`, `ch0-card-punch`, `ch0-fan`, `ch0-air-chiller`, `ch0-control-unit` | `ch0-relay-bank` (adaptor de sincronizare), `ch0-delay-line` (recalibrare), `ch0-williams-tube` (refresh), `ch0-generator` (regulator extern) | — |
| `ch0-g3 → ch0-g4` | `ch0-core-memory-study` și una dintre bibliotecile numerice | Peak ≥3,000 FLOP/s; Sustained 120s; `Peak Throughput` certificat | 5,000 | 6 | `ch0-drum`, `ch0-core-memory`, `ch0-regulated-supply`, `ch0-card-reader`, `ch0-card-punch`, `ch0-fan`, `ch0-air-chiller`, `ch0-transistor-prototype` (nou, research) | `ch0-tube-bank` (driver nou), `ch0-control-unit` (translator de nivel), `ch0-generator` (regulator) | `ch0-relay-bank`, `ch0-delay-line`, `ch0-williams-tube` |
| `ch0-g4 → ch1-g1` | `ch0-discrete-transistor-prototype`, `ch0-blueprint-cell-a` | Peak ≥5,500 FLOP/s; Sustained 180s; Workload Suite: compute + memory | 8,000 | 8 | `ch0-transistor-prototype`, `ch0-core-memory`, `ch0-regulated-supply`, `ch0-card-reader`, `ch0-card-punch`, `ch0-fan`, `ch0-air-chiller` | `ch0-tube-bank` (driver nou), `ch0-control-unit` (translator), `ch0-drum` (adaptor periferic), `ch0-generator` (regulator) | `ch0-relay-bank`, `ch0-delay-line`, `ch0-williams-tube` |

## Enciclopedie — 27 intrări

| termen | tooltip (1 linie) | detaliu inginereasc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Calculator uman | Persoană care execută și verifică pașii unui calcul. | Echipele de calcul au transformat metodele numerice în coloane de lucru, apoi au verificat rezultate independente. În Prolog, timpul și verificarea sunt resurse explicite. | — |
| Plugboard | Panou de cabluri care configurează fluxul mașinii. | La mașini ca ENIAC, programarea se făcea prin cabluri și comutatoare, nu prin instrucțiuni stocate în memoria principală. Tutorialul îl folosește ca prim exercițiu de rutare. | Simplificat: rețelele de putere și date din joc sunt separate. |
| Tabulator | Mașină care citește cartele și agregă coloane. | Tabulatoarele electromecanice au ajutat la prelucrarea volumelor mari de date înaintea calculatoarelor electronice generale. Un cititor rapid poate rămâne blocaj dacă unitatea de calcul termină mai repede decât sosesc datele. | — |
| ENIAC | Calculator electronic prezentat public în 1946. | ENIAC folosea tuburi electronice și era configurat prin panouri, cabluri și comutatoare; nu era o mașină cu programul obișnuit stocat în memorie. Este reperul vizual pentru prima generație, nu un modul unic. | — |
| Tub electronic | Comutator sau amplificator electronic cu vid. | Tuburile au permis viteze mult peste relee, dar au cerut alimentare și disipare termică și au putut ceda. În model, compute-ul și căldura cresc împreună pentru a face compromisul vizibil. | Simplificat la compute și heat per banc. |
| Releu | Întrerupător electromecanic acționat electric. | Releele sunt mai lente decât tuburile, dar se potrivesc pentru logică de control și pot tolera medii diferite. Contactele se uzează mecanic; modelul le dă fiabilitate mare și throughput mic. | — |
| Bit și cuvânt | Bitul este unitatea binară; cuvântul este grupul procesat de mașină. | Lățimea cuvântului diferă între arhitecturi și nu există o singură unitate universală pentru 1946–1957. Statistica `memory` folosește cuvinte abstracte pentru comparația de gameplay. | — |
| Program memorat | Instrucțiunile sunt păstrate în memoria mașinii. | Manchester Baby a rulat un program din memorie în 1948; EDSAC a început serviciul practic în 1949. Astfel, schimbarea unui program nu mai cere recablarea completă a logicii. | — |
| Arhitectura von Neumann | Datele și instrucțiunile folosesc o memorie comună. | Modelul separă blocurile de calcul, memorie și I/O, dar permite tuturor să concureze pentru acces. Termenul numește un model arhitectural, nu o invenție unică atribuită unei singure persoane. | — |
| Linie de întârziere cu mercur | Memoria circulă serial printr-un mediu fizic. | Impulsurile acustice sunt recirculate prin mercur și citite în ordinea în care ajung; capacitatea depinde de sincronizare și lungimea liniei. EDSAC folosea această tehnologie, cu 512 cuvinte în configurația timpurie. | — |
| Tub Williams–Kilburn | Tub catodic folosit ca memorie electronică cu acces direct. | Încărcătura de pe suprafața tubului reprezintă biți și este citită prin efectul secundar de emisie; refresh-ul este necesar deoarece semnalul se degradează. A oferit acces direct mai rapid decât o linie serială, cu capacitate și fiabilitate limitate. | — |
| Tambur magnetic | Cilindru rotativ care păstrează date pe o suprafață magnetică. | Capetele de citire/scriere sunt fixe, iar datele ajung la ele pe măsură ce tamburul se rotește. Oferă capacitate mare pentru costul său, însă poziția curentă introduce latență. | — |
| Cartelă perforată | Suport fizic pentru intrare, ieșire sau arhivare. | Cartela permite loturi reproductibile și poate fi mutată între birouri și mașini compatibile. Perforarea, citirea și sortarea au viteze mecanice distincte. | — |
| Procesare pe loturi | Mai multe înregistrări sunt procesate fără interacțiune continuă. | Loturile reduc munca manuală repetitivă, însă o eroare la început poate afecta multe înregistrări. De aceea taskurile `BATCH` pot cere mai multă memorie sau verificare. | — |
| Subrutină | Secvență reutilizabilă de instrucțiuni. | O rutină comună evită copierea pașilor de calcul în fiecare program. Bibliotecile de subrutine reduc efortul de programare, dar cer convenții clare pentru intrări și rezultate. | — |
| Asamblor | Traduce mnemonicele în instrucțiuni mașină. | Asamblorul înlocuiește adrese numerice greu de urmărit cu nume simbolice și calculează poziții în program. Este un pas către software mai ușor de întreținut, nu un limbaj de nivel înalt. | — |
| Virgulă fixă | Reprezintă numere cu punctul zecimal într-o poziție convenită. | Operațiile pot fi rapide și predictibile, dar scara și precizia trebuie stabilite dinainte. În joc, ramura favorizează throughput-ul și restrânge intervalul reprezentabil. | Simplificat: efect de compute ×1.08. |
| Virgulă mobilă | Reprezintă numere cu mantisă și exponent. | Exponentul oferă un interval dinamic mai larg decât o scală fixă de aceeași lățime, cu reguli de rotunjire și cost software. Ramura din joc reduce throughput-ul pentru a reprezenta această flexibilitate. | Simplificat: efect de compute ×0.96. |
| Miez magnetic | Memorie cu nuclee feromagnetice comutate prin conductoare. | Matricea de nuclee a oferit memorie cu acces direct, nevolatilă și fiabilă; Whirlwind a folosit-o în 1953. Asamblarea era migăloasă și costisitoare, dar tehnologia a devenit dominantă ulterior. | — |
| Ferită | Material feromagnetic folosit în miezuri de memorie. | Nucleele mici păstrează starea magnetică după oprirea curentului și pot fi selectate prin curenți coordonați. Capacitățile din joc sunt o normalizare, nu dimensiunea unui plan istoric singular. | — |
| FLOP/s | Numărul de operații în virgulă mobilă pe secundă. | Calculatoarele perioadei erau adesea măsurate în operații pe secundă, iar mixul de instrucțiuni conta mult. `compute` folosește FLOP/s ca unitate comună de gameplay, chiar și pentru circuite fără virgulă mobilă hardware. | `timp ≈ work / compute` înainte de penalizări. |
| Putere absorbită | Energia electrică trasă de un modul în funcționare. | Alimentarea trebuie să acopere suma sarcinilor simultane și vârfurile de pornire. Un modul poate fi rapid, dar imposibil de folosit dacă sistemul nu-i poate furniza puterea. | `P_total = Σ powerDraw`. |
| Sarcină termică | Puterea disipată sub formă de căldură. | Aproape toată puterea consumată de logica electronică devine căldură în încăpere. Pentru modelul capitolului, `heat` este exprimat în W și răcirea îl compensează local. | `heat net = Σ heat − cooling aplicat`. |
| Răcire cu aer | Ventilatoarele mută aerul pentru a transporta căldura. | Ventilația locală este ieftină, dar are rază mică și depinde de amplasarea modulelor. Climatizarea camerei poate acoperi o zonă mai largă, cu un cost electric ridicat. | Raza folosește distanța Manhattan. |
| Tranzistor cu contact punctual | Dispozitiv semiconductor demonstrat de Bardeen și Brattain în 1947. | Contacte metalice apropiate pe germaniu au produs amplificare; dispozitivul era fragil și greu de fabricat uniform. Prototipul din G4 reprezintă o cale de laborator, nu prima invenție a tranzistorului. | — |
| Fiabilitate | Șansa ca modulul să rămână funcțional într-un interval. | Tuburile, contactele și circuitele de laborator au profile diferite de defectare. În gameplay, factorul simplificat multiplică riscul de incident; nu este o rată MTBF măsurată. | `reliability ∈ [0,1]`. |
| Peak vs. Sustained | Vârful de viteză nu garantează funcționare stabilă. | `Peak Throughput` măsoară o perioadă scurtă; `Sustained Stability` verifică dacă alimentarea și răcirea țin pasul. La final, `Workload Suite` împiedică trecerea cu un sistem bun doar pe compute. | — |

## Repere istorice pentru verificare

| Reper | Sursă |
|---|---|
| ENIAC și Manchester Baby | [Computer History Museum — Timeline of Computer History](https://www.computerhistory.org/timeline/computers/) |
| EDSAC și memoria cu linie de întârziere, 1949 | [Computer History Museum — EDSAC computer employs delay-line storage](https://www.computerhistory.org/storageengine/edsac-computer-employs-delay-line-storage/) |
| Tambur magnetic și memorie core | [Computer History Museum — Memory & Storage timeline](https://www.computerhistory.org/timeline/memory-storage/) |
| Tranzistorul cu contact punctual, 1947 | [Computer History Museum — Invention of the Point-Contact Transistor](https://www.computerhistory.org/siliconengine/invention-of-the-point-contact-transistor/) |
| UNIVAC ajunge la Biroul Recensământului, 1951 | [Computer History Museum — Census Bureau receives UNIVAC I](https://www.computerhistory.org/tdih/march/30/) |

## Pacing check — primele 45 de minute la 1×

Ipoteză de start după plugboard: `$3,500`, 0 RD, un generator, un banc de tuburi și un tub Williams deja plătite și plasate (cost total `$2,200`). Taskul inițial are `54,000` operații; la `1,200 FLOP/s`, timpul ideal este 45 s. Primul blocaj intenționat este memoria la aproximativ minutul 2: recensământul cere 2.048 cuvinte, dar configurația de start are 1.024; Boost nu rezolvă deficitul.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; task balistic sau alternativa civilă disponibilă | Acceptă primul proiect și verifică traseul de date; plată țintă la ~0:45. |
| 0:45–2:00 | Se deschid `ch0-card-batch-scheduling` și experimentul de tuburi | Alege ventilator contra încă unui modul de calcul; investighează explicația pierderii de memorie înainte de următorul proiect. |
| ~2:00 | Primul blocaj de memorie | Cumpără încă un tub Williams (acces rapid, refresh și cost) sau amână taskul; alocarea de compute suplimentar nu ajută. |
| 2:00–5:00 | G1: memorie Williams și I/O pe cartele | Rulează recensământul; decide între al doilea modul Williams, cititor/perforator și rutare directă. Task sau raport de etapă la fiecare 60–75 s. |
| 5:00–8:00 | G1: dovadă de tub și nodul de vid | Alege îmbunătățirea tuburilor sau programarea loturilor; eventul de lipsă de tuburi poate cere mutarea sarcinii. |
| 8:00–11:30 | G1: Peak și Sustained | Investește în răcire ori în capacitate; încheie taskul civil sau militar pentru a strânge cash și reputație. |
| 11:30–12:00 | Tranziție G1→G2 | Certifică, apoi păstrează configurația sau plătește retrofit-ul propus. |
| 12:00–15:00 | G2: control cu program memorat, linie cu mercur și tambur | Compară accesul rapid Williams, capacitatea tamburului și memoria serială; acceptă proiectul militar sau perechea civilă. |
| 15:00–18:00 | G2: subrutine și asamblor | Împarte RD între software reutilizabil și refresh hardware; activitatea oferă o decizie nouă la 60–75 s. |
| 18:00–22:30 | G2: checkpoint, proiect meteo și event competitor | Alege reluarea sigură sau throughput; folosește avansul de recensământ / oferta civilă dacă reputația scade. |
| 22:30–23:00 | Tranziție G2→G3 | Pregătește sursa reglată; verifică task memory-heavy înainte de avans. |
| 23:00–26:00 | G3: memorie core și sursă reglată | Decide dacă păstrează tamburul pentru bulk sau cumpără core pentru latență mică; rulează validarea planului. |
| 26:00–29:00 | G3: ramura numerică | Alege virgulă fixă (viteză) sau mobilă (interval numeric); ambele susțin taskuri civile. |
| 29:00–33:30 | G3: laborator atomic, asigurări și payroll | Alege compute susținut contra memorie mare; service-ul oferă un ciclu de plată la ~60–90 s. |
| 33:30–34:00 | Tranziție G3→G4 | Certifică, apoi adaptează tuburi/control sau salvează investiția în core. |
| 34:00–37:00 | G4: prototip tranzistorizat și experiment de durată | Cercetarea cu șansă afișată poate eșua; decide dacă repeți testul sau rulezi proiectul civil pentru RD. |
| 37:00–41:00 | G4: ghidaj militar / control de fabrică civil | Alege contractul, optimizează răcirea și puterea; ambele perechi oferă aceeași dovadă de switching. |
| 41:00–44:30 | G4: registru memory-heavy și Test Bench | Compară blueprint-urile pe profilul compute sau memorie; salvează CELL-A dacă trece testul ales. |
| 44:30–45:00 | Tranziție G4→Ch1 | Rulează suite-ul final, verifică Retrofit/Obsolete și încheie Foundations în 1957. |

Ritm transversal: între milestone-urile din tabel, o completare de task, un rezultat de etapă, o ofertă, un eveniment sau o alegere de research apare la cel mult 60–75 s. Nu există interval de așteptare pasivă mai lung de 90 s fără un diagnostic sau o decizie cu efect asupra configurației.
