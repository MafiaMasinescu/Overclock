# Cap. 2 — Microprocessors & Personal Computing (1971–1989)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch2-g1` (1971–1975), `ch2-g2` (1976–1980), `ch2-g3` (1981–1984), `ch2-g4` (1985–1987), `ch2-g5` (1988–1989). Toate modulele au `chapter: 2`; taskurile folosesc `eraRange` cu `from` și `to` egale cu generația din tabel. |
| Unități | Costuri și plăți în USD din 1971; scară de gameplay, nu prețuri istorice. `compute` în FLOP/s, `work` în operații, `memory` în cuvinte; putere, căldură și răcire în W. `upkeepPerMin` este per minut de joc. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; laturile sunt ale modulului nerotit. `—` înseamnă listă goală. |
| Colecții și valori opționale | Tagurile și prerequisites separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`; la stages, exclusiveGroup sau evidence înseamnă câmp omis ori array gol, după tip. |
| Chei text | Numele și descrierile devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. |
| Simplificare de simulare | Capacitățile normalizate compară clase de sisteme, nu reproduc performanța unui model istoric. Viteza efectivă depinde de compute, memorie, I/O și compatibilitate. |
| Mecanica capitolului | Alege între două specializări exclusive: RISC (debit/eficiență pe cod optimizat) și CISC (compatibilitate și densitate software). Înaintea alegerii, cache-ul concurează cu extinderea RAM, iar clientul poate rula cod nativ sau emulat. Nu există arhitectură universal superioară. |
| Economie | Firmă privată și granturi continuă din Ch1; în acest capitol apar investiția externă și IPO, cu reputație și obligații de creștere. Dolarii sunt normalizați la 1971. |
| Calendar | Urmează `src/content/campaign.ts`: 1971–1989, cinci generații și 75 minute la 1×. GDD-ul vechi indică 1971–1990, dar calendarul curent are prioritate. |
| Evenimente și tranziții | Evenimentele sunt automate, fără câmp de alegere în schema actuală. Tranzițiile de mai jos sunt cerințe de campanie; schema nu definește `GenerationTransition`. |

## Module — 18

`cooling` este putere termică eliminată în raza Manhattan indicată. Fiecare descriere precizează rolul și compromisul.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch2-four-bit-cpu` | CPU de 4 biți | Rol: control ieftin pentru calcule zecimale și aparate; compromisul este debitul mic și adresarea îngustă. | `ch2-g1` | 1×1 | da | 1,200 | 2 | `{n,s}` / `{e,w}` | compute 18,000; powerDraw 180; heat 130; reliability 0.96 | `compute,cpu,4bit` | `null` |
| `ch2-eight-bit-cpu` | CPU de 8 biți | Rol: rulează controlere și sisteme mici cu software mai flexibil; compromisul este lățimea redusă pentru date și adresare. | `ch2-g1` | 1×1 | da | 2,400 | 3 | `{n,s}` / `{e,w}` | compute 42,000; powerDraw 320; heat 230; reliability 0.95 | `compute,cpu,8bit` | `ch2-eight-bit-integration` |
| `ch2-dram-1k` | Banc DRAM 1K | Rol: oferă RAM ieftină și densă pentru primul microcomputer; compromisul este refresh-ul și latența. | `ch2-g1` | 1×1 | da | 1,600 | 2 | `{n,s}` / `{e,w}` | memory 16,384; bandwidth 1,800; powerDraw 220; heat 150; reliability 0.94 | `memory,dram` | `ch2-dram-refresh` |
| `ch2-floppy-drive` | Unitate de dischetă | Rol: distribuie programe și date între sisteme personale; compromisul este accesul lent și mediul fragil. | `ch2-g1` | 2×1 | da | 1,900 | 3 | `{s}` / `{e,w}` | memory 131,072; bandwidth 900; powerDraw 250; heat 170; reliability 0.94 | `storage,floppy,removable` | `ch2-floppy-controller` |
| `ch2-home-computer` | Calculator de acasă | Rol: deservește jocuri și programe personale într-un sistem compact; compromisul este RAM-ul și extinderea limitate. | `ch2-g2` | 2×1 | da | 3,600 | 4 | `{s}` / `{n,e,w}` | compute 95,000; memory 32,768; powerDraw 420; heat 300; reliability 0.93 | `client,home,8bit` | `ch2-home-computer-design` |
| `ch2-sixteen-bit-cpu` | CPU de 16 biți | Rol: ridică adresa și precizia pentru PC-uri și aplicații de birou; compromisul este prețul și software-ul ce cere migrare. | `ch2-g2` | 1×1 | da | 4,800 | 4 | `{n,s}` / `{e,w}` | compute 180,000; powerDraw 620; heat 440; reliability 0.95 | `compute,cpu,16bit` | `ch2-sixteen-bit-integration` |
| `ch2-dram-64k` | Banc DRAM 64K | Rol: mărește capacitatea accesibilă pentru aplicații; compromisul este puterea de refresh și latența față de cache. | `ch2-g2` | 2×1 | da | 5,200 | 5 | `{n,s}` / `{e,w}` | memory 1,048,576; bandwidth 8,000; powerDraw 680; heat 470; reliability 0.93 | `memory,dram,64k` | `ch2-dram-density` |
| `ch2-personal-computer` | PC de birou | Rol: găzduiește software comercial, periferice și sarcini mixte; compromisul este compatibilitatea costisitoare între modele. | `ch2-g2` | 2×2 | da | 7,500 | 7 | `{n,s}` / `{e,w}` | compute 260,000; memory 262,144; powerDraw 900; heat 650; reliability 0.94 | `client,personal,16bit` | `ch2-open-bus` |
| `ch2-spreadsheet-terminal` | Stație de calcul tabelar | Rol: rulează foi de calcul și procesare de text pentru birou; compromisul este traficul de I/O și memoria ocupată de documente. | `ch2-g2` | 2×1 | da | 3,200 | 3 | `{s}` / `{n,e,w}` | bandwidth 3,500; powerDraw 360; heat 250; reliability 0.97 | `client,office,software` | `ch2-office-software` |
| `ch2-ethernet-adapter` | Interfață Ethernet | Rol: leagă PC-uri și stații într-o rețea locală; compromisul este congestia comună și costul cablării. | `ch2-g2` | 1×1 | da | 2,100 | 2 | `{s}` / `{n,e,w}` | bandwidth 12,000; powerDraw 180; heat 120; reliability 0.96 | `network,ethernet,io` | `ch2-ethernet-csma` |
| `ch2-hard-disk` | Unitate de disc rigid | Rol: păstrează sisteme și baze de date cu acces direct; compromisul este mecanica, căldura și latența de căutare. | `ch2-g3` | 2×2 | da | 8,400 | 9 | `{s}` / `{e,w}` | memory 8,388,608; bandwidth 18,000; powerDraw 1,100; heat 800; reliability 0.91 | `storage,hdd,random-access` | `ch2-hard-disk-servo` |
| `ch2-arcade-console` | Client de consolă | Rol: procesează jocuri cu cerere grafică regulată; compromisul este specializarea și incompatibilitatea cu aplicațiile PC. | `ch2-g3` | 2×1 | da | 3,900 | 4 | `{s}` / `{n,e,w}` | compute 310,000; memory 131,072; powerDraw 650; heat 470; reliability 0.94 | `client,console,graphics` | `ch2-console-client` |
| `ch2-atm-controller` | Controler de bancomat | Rol: validează tranzacții și conectează bancomate la bancă; compromisul este debitul modest și cerința de integritate. | `ch2-g3` | 2×1 | da | 4,200 | 4 | `{s}` / `{n,e,w}` | compute 280,000; memory 262,144; bandwidth 7,000; powerDraw 500; heat 360; reliability 0.99 | `client,banking,transaction` | `ch2-atm-protocol` |
| `ch2-cache-board` | Placă de cache SRAM | Rol: scade latența pentru seturi de lucru active; compromisul este capacitatea mică și costul ridicat per cuvânt. | `ch2-g3` | 1×1 | da | 6,800 | 5 | `{n,s}` / `{e,w}` | memory 65,536; bandwidth 28,000; powerDraw 460; heat 340; reliability 0.97 | `memory,cache,sram` | `ch2-cache-hierarchy` |
| `ch2-vector-coprocessor` | Coprocesor vectorial | Rol: accelerează simulări numerice cu operații regulate; compromisul este eficiența slabă pe cod serial și consumul ridicat. | `ch2-g3` | 2×1 | da | 9,200 | 8 | `{n,s}` / `{e,w}` | compute 1,200,000; powerDraw 2,400; heat 1,850; reliability 0.94 | `compute,vector,supercomputer` | `ch2-vector-pipeline` |
| `ch2-workstation` | Stație de lucru CMOS | Rol: oferă grafică și calcul local pentru CAD; compromisul este costul și necesitatea software-ului specializat. | `ch2-g4` | 2×2 | da | 13,500 | 11 | `{n,s}` / `{e,w}` | compute 1,650,000; memory 2,097,152; bandwidth 35,000; powerDraw 2,100; heat 1,500; reliability 0.97 | `client,workstation,cad,cmos` | `ch2-cmos-workstation` |
| `ch2-thirty-two-bit-cpu` | CPU de 32 biți | Rol: deschide spațiu de adresare și sisteme de operare mai capabile; compromisul este software vechi ce cere emulare sau portare. | `ch2-g4` | 1×1 | da | 12,000 | 9 | `{n,s}` / `{e,w}` | compute 2,200,000; powerDraw 1,800; heat 1,280; reliability 0.96 | `compute,cpu,32bit` | `ch2-thirty-two-bit-integration` |
| `ch2-risc-processor` | Procesor RISC Aurora | Rol: maximizează debitul per watt pe cod compilat pentru setul redus; compromisul este portarea aplicațiilor și dependența de compilator. | `ch2-g5` | 1×1 | da | 17,000 | 12 | `{n,s}` / `{e,w}` | compute 4,200,000; powerDraw 2,300; heat 1,650; reliability 0.97 | `compute,cpu,risc,exclusive-isa` | `ch2-risc-specialization` |
| `ch2-cisc-processor` | Procesor CISC Aurora | Rol: rulează direct o bază mai largă de software compatibil; compromisul este complexitatea decodării și consumul per operație. | `ch2-g5` | 1×1 | da | 17,000 | 12 | `{n,s}` / `{e,w}` | compute 3,600,000; powerDraw 2,900; heat 2,100; reliability 0.97 | `compute,cpu,cisc,exclusive-isa` | `ch2-cisc-specialization` |

## Task-uri — 20

`work` este totalul operațiilor. Proiectele militare sunt refuzabile; perechea civilă acordă exact aceeași dovadă.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages (`id[nume]:work/minCompute/memory`) | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch2-guidance-microcode` | project | Microcod de ghidaj — Agenția de Apărare | `ch2-g1` | `SERIAL,PRECISION,EMBEDDED` | 1,200,000 | 18,000 | 16,384 | 300 | 2,800 | 20 | 3 | da | `decode[Decodifică]:200000/16000/8192; solve[Calculează]:800000/18000/16384; verify[Validează]:200000/15000/8192` | `evidence-microcode-stability` |
| `ch2-industrial-controller` | project | Controler de proces — Fabrica Meridian | `ch2-g1` | `SERIAL,PRECISION,EMBEDDED` | 1,200,000 | 18,000 | 16,384 | 360 | 2,700 | 20 | 3 | nu | aceleași etape | `evidence-microcode-stability` |
| `ch2-dram-refresh-test` | experiment | Test de retenție DRAM — Laborator Meridian | `ch2-g1` | `EXPERIMENTAL,MEMORY,SUSTAINED` | 900,000 | 16,000 | 32,768 | 360 | 0 | 24 | 0 | nu | — | `evidence-dram-retention` |
| `ch2-floppy-software-load` | project | Încărcare de programe — Biblioteca de Microcalculatoare | `ch2-g1` | `IO,SOFTWARE,BATCH` | 1,600,000 | 28,000 | 360 | 3,200 | 22 | 3 | nu | — | `evidence-floppy-interchange` |
| `ch2-chip-guidance-table` | project | Tabel de traiectorie — Comandamentul Aerospațial | `ch2-g2` | `PARALLEL,PRECISION,TIME-SENSITIVE` | 4,800,000 | 90,000 | 131,072 | 360 | 7,400 | 44 | 4 | da | `ingest[Încarcă]:500000/70000/65536; solve[Integrează]:3800000/90000/131072; review[Verifică]:500000/70000/65536` | `evidence-sixteen-bit-port` |
| `ch2-weather-grid-model` | project | Model de rețea meteo — Institutul Meridian | `ch2-g2` | `PARALLEL,PRECISION,TIME-SENSITIVE` | 4,800,000 | 90,000 | 131,072 | 420 | 7,200 | 44 | 4 | nu | aceleași etape | `evidence-sixteen-bit-port` |
| `ch2-spreadsheet-recalc` | project | Recalcul tabelar — Meridian Contabilitate | `ch2-g2` | `OFFICE,MEMORY,INTERACTIVE` | 3,600,000 | 75,000 | 262,144 | 420 | 5,600 | 36 | 4 | nu | — | `evidence-office-compatibility` |
| `ch2-word-processing-pilot` | service | Redactare și tipărire documente — Editura Meridian | `ch2-g2` | `OFFICE,IO,INTERACTIVE` | 1,200,000 | 60,000 | 131,072 | `null` | 1,700 | 12 | 2 | nu | — | `evidence-office-compatibility` |
| `ch2-network-routing` | project | Rutare de comunicații — Apărarea Civilă | `ch2-g2` | `NETWORK,TRANSACTION,TIME-SENSITIVE` | 5,000,000 | 100,000 | 262,144 | 360 | 8,100 | 48 | 4 | da | `route[Dirijează]:3500000/100000/262144; audit[Verifică]:1500000/80000/131072` | `evidence-network-reliability` |
| `ch2-campus-network` | project | Rețea universitară — Universitatea Meridian | `ch2-g2` | `NETWORK,TRANSACTION,TIME-SENSITIVE` | 5,000,000 | 100,000 | 262,144 | 420 | 8,000 | 48 | 4 | nu | aceleași etape | `evidence-network-reliability` |
| `ch2-disk-database-migration` | project | Migrare bază de date — Banca Continentală | `ch2-g3` | `DISK,MEMORY,TRANSACTION` | 12,000,000 | 220,000 | 2,097,152 | 480 | 12,000 | 62 | 5 | nu | — | `evidence-disk-integrity` |
| `ch2-console-render-bench` | experiment | Test de randare pentru consolă — Laborator Meridian | `ch2-g3` | `EXPERIMENTAL,GRAPHICS,PARALLEL` | 8,000,000 | 260,000 | 131,072 | 360 | 0 | 58 | 0 | nu | — | `evidence-console-frame-rate` |
| `ch2-bank-transaction-audit` | project | Audit tranzacții ATM — Banca Continentală | `ch2-g3` | `TRANSACTION,INTEGRITY,NETWORK` | 15,000,000 | 250,000 | 262,144 | 420 | 16,000 | 72 | 5 | da | `read[Preia]:2000000/180000/131072; reconcile[Conciliază]:11000000/250000/262144; certify[Certifică]:2000000/200000/131072` | `evidence-transaction-integrity` |
| `ch2-retail-ledger-audit` | project | Audit registru retail — Cooperativa Meridian | `ch2-g3` | `TRANSACTION,INTEGRITY,NETWORK` | 15,000,000 | 250,000 | 262,144 | 480 | 15,800 | 72 | 5 | nu | aceleași etape | `evidence-transaction-integrity` |
| `ch2-vector-weather-forecast` | project | Prognoză vectorială — Serviciul Meteorologic | `ch2-g3` | `VECTOR,PARALLEL,MEMORY` | 24,000,000 | 1,000,000 | 1,048,576 | 480 | 22,000 | 92 | 6 | nu | — | `evidence-vector-throughput` |
| `ch2-cad-airframe-design` | project | Proiect CAD de structură — Comandamentul Aerospațial | `ch2-g4` | `CAD,GRAPHICS,MEMORY` | 48,000,000 | 1,500,000 | 2,097,152 | 480 | 34,000 | 120 | 6 | da | `mesh[Construiește geometria]:8000000/900000/1048576; solve[Analizează]:32000000/1500000/2097152; inspect[Verifică]:8000000/1100000/1048576` | `evidence-cad-precision` |
| `ch2-cad-factory-layout` | project | Plan CAD de fabrică — Meridian Industrial | `ch2-g4` | `CAD,GRAPHICS,MEMORY` | 48,000,000 | 1,500,000 | 2,097,152 | 540 | 33,000 | 120 | 6 | nu | aceleași etape | `evidence-cad-precision` |
| `ch2-risc-cisc-portability` | experiment | Suită de portabilitate ISA — Universitatea Meridian | `ch2-g5` | `EXPERIMENTAL,COMPILER,ISA` | 60,000,000 | 2,000,000 | 2,097,152 | 480 | 0 | 145 | 0 | nu | — | `evidence-isa-portability` |
| `ch2-vector-defense-simulation` | project | Simulare de apărare vectorială — Agenția de Apărare | `ch2-g5` | `VECTOR,PARALLEL,PRECISION` | 90,000,000 | 3,800,000 | 4,194,304 | 480 | 48,000 | 160 | 7 | da | `grid[Construiește grila]:10000000/2500000/2097152; solve[Simulează]:70000000/3800000/4194304; validate[Validează]:10000000/3000000/2097152` | `evidence-vector-validation` |
| `ch2-vector-climate-simulation` | project | Simulare climatică vectorială — Institutul Meridian | `ch2-g5` | `VECTOR,PARALLEL,PRECISION` | 90,000,000 | 3,800,000 | 4,194,304 | 540 | 47,000 | 160 | 7 | nu | aceleași etape | `evidence-vector-validation` |

Perechi civile: `ch2-guidance-microcode` ↔ `ch2-industrial-controller`; `ch2-chip-guidance-table` ↔ `ch2-weather-grid-model`; `ch2-network-routing` ↔ `ch2-campus-network`; `ch2-bank-transaction-audit` ↔ `ch2-retail-ledger-audit`; `ch2-cad-airframe-design` ↔ `ch2-cad-factory-layout`; `ch2-vector-defense-simulation` ↔ `ch2-vector-climate-simulation`. Fiecare pereche acordă aceeași dovadă.

## Research — 26 de noduri, doi arbori

Efectele sunt scrise în forma `type:target/stat/value`; șansele experimentelor sunt afișate. Eșecul acordă Diagnostic Data conform sistemului curent.

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch2-four-bit-integration` | hardware | Integrarea CPU de 4 biți | Deschide procesorul compact și registrele integrate. | `ch2-g1` | `unlockModule:ch2-four-bit-cpu` | 18 | 500 | 28 | — | 1.00 | — | — |
| `ch2-eight-bit-integration` | hardware | Integrarea CPU de 8 biți | Mărește lățimea utilă pentru controlere și calculatoare mici. | `ch2-g1` | `unlockModule:ch2-eight-bit-cpu` | 24 | 700 | 34 | `ch2-four-bit-integration` | 1.00 | — | `evidence-microcode-stability` |
| `ch2-dram-refresh` | hardware | Refresh DRAM | Păstrează biții dinamici prin reîmprospătare periodică. | `ch2-g1` | `unlockModule:ch2-dram-1k` | 20 | 600 | 30 | — | 0.90 | — | `evidence-dram-retention` |
| `ch2-floppy-controller` | hardware | Controler de dischetă | Deblochează schimbul ieftin de software și fișiere. | `ch2-g1` | `unlockModule:ch2-floppy-drive` | 22 | 650 | 32 | — | 1.00 | — | — |
| `ch2-home-computer-design` | hardware | Proiectare de calculator casnic | Combină procesorul cu periferice accesibile utilizatorului. | `ch2-g2` | `unlockModule:ch2-home-computer` | 30 | 900 | 40 | `ch2-eight-bit-integration` | 1.00 | — | `evidence-floppy-interchange` |
| `ch2-sixteen-bit-integration` | hardware | Magistrală de 16 biți | Deschide CPU-ul și transferuri mai largi. | `ch2-g2` | `unlockModule:ch2-sixteen-bit-cpu` | 34 | 1,100 | 42 | `ch2-eight-bit-integration` | 1.00 | — | `evidence-sixteen-bit-port` |
| `ch2-dram-density` | hardware | DRAM de densitate ridicată | Crește RAM-ul cu prețul refresh-ului și latenței. | `ch2-g2` | `unlockModule:ch2-dram-64k` | 32 | 1,000 | 40 | `ch2-dram-refresh` | 0.88 | — | `evidence-dram-retention` |
| `ch2-open-bus` | hardware | Magistrală deschisă pentru PC | Standardizează extinderea perifericelor; lățimea comună plafonează transferul. | `ch2-g2` | `unlockModule:ch2-personal-computer` | 38 | 1,300 | 44 | `ch2-sixteen-bit-integration` | 1.00 | — | `evidence-office-compatibility` |
| `ch2-office-software` | software | Foi de calcul și procesare de text | Deblochează sarcinile de birou interactive. | `ch2-g2` | `unlockModule:ch2-spreadsheet-terminal` | 28 | 800 | 36 | — | 1.00 | — | `evidence-office-compatibility` |
| `ch2-ethernet-csma` | hardware | Ethernet cu acces partajat | Deschide rețeaua locală și administrarea coliziunilor. | `ch2-g2` | `unlockModule:ch2-ethernet-adapter` | 35 | 1,200 | 42 | — | 0.90 | — | `evidence-network-reliability` |
| `ch2-arpanet-protocol` | software | Comutare de pachete între noduri | Introduce rutarea tolerantă la întreruperi pentru rețele extinse. | `ch2-g2` | `modStat:tag:network/bandwidth/×1.15` | 30 | 900 | 38 | `ch2-ethernet-csma` | 1.00 | — | `evidence-network-reliability` |
| `ch2-hard-disk-servo` | hardware | Servo pentru disc rigid | Deblochează stocare rapidă, cu risc mecanic mai mare. | `ch2-g3` | `unlockModule:ch2-hard-disk` | 42 | 1,500 | 48 | `ch2-dram-density` | 0.88 | — | `evidence-disk-integrity` |
| `ch2-console-client` | hardware | Client de consolă | Adaptează compute-ul la randare și jocuri cu ritm fix. | `ch2-g3` | `unlockModule:ch2-arcade-console` | 36 | 1,200 | 42 | `ch2-eight-bit-integration` | 1.00 | — | `evidence-console-frame-rate` |
| `ch2-atm-protocol` | software | Protocol de tranzacții ATM | Adaugă verificări și jurnalizare pentru bancomate. | `ch2-g3` | `unlockModule:ch2-atm-controller` | 40 | 1,400 | 46 | `ch2-arpanet-protocol` | 1.00 | — | `evidence-transaction-integrity` |
| `ch2-cache-hierarchy` | hardware | Cache SRAM | Deblochează calea rapidă pentru seturile de lucru fierbinți. | `ch2-g3` | `unlockModule:ch2-cache-board` | 46 | 1,700 | 50 | `ch2-dram-density` | 1.00 | — | `evidence-disk-integrity` |
| `ch2-vector-pipeline` | hardware | Conductă vectorială | Accelerează operațiile omogene, cu eficiență slabă pe ramuri neregulate. | `ch2-g3` | `unlockModule:ch2-vector-coprocessor` | 50 | 1,900 | 54 | `ch2-sixteen-bit-integration` | 0.85 | — | `evidence-vector-throughput` |
| `ch2-cmos-workstation` | hardware | Stație CMOS | Deblochează un client puternic pentru grafică și proiectare. | `ch2-g4` | `unlockModule:ch2-workstation` | 58 | 2,200 | 58 | `ch2-cache-hierarchy` | 1.00 | — | `evidence-cad-precision` |
| `ch2-thirty-two-bit-integration` | hardware | Procesare pe 32 de biți | Lărgește spațiul adresabil și deschide OS-uri mai capabile. | `ch2-g4` | `unlockModule:ch2-thirty-two-bit-cpu` | 55 | 2,000 | 56 | `ch2-sixteen-bit-integration` | 1.00 | — | `evidence-cad-precision` |
| `ch2-virtual-memory` | software | Memorie virtuală | Permite programe mai mari, cu penalizare la acces pe disc. | `ch2-g4` | `modStat:tag:compute/bandwidth/×1.08` | 48 | 1,700 | 52 | `ch2-hard-disk-servo` | 1.00 | — | `evidence-disk-integrity` |
| `ch2-risc-specialization` | hardware | Specializare RISC | Alege ISA redusă pentru debit eficient pe cod portat. | `ch2-g5` | `unlockModule:ch2-risc-processor` | 70 | 2,800 | 64 | `ch2-thirty-two-bit-integration` | 1.00 | `ch2-isa` | `evidence-isa-portability` |
| `ch2-cisc-specialization` | hardware | Specializare CISC | Alege ISA complexă pentru compatibilitate software extinsă. | `ch2-g5` | `unlockModule:ch2-cisc-processor` | 70 | 2,800 | 64 | `ch2-thirty-two-bit-integration` | 1.00 | `ch2-isa` | `evidence-office-compatibility` |
| `ch2-instruction-pipeline` | hardware | Pipeline de instrucțiuni | Crește debitul susținut, dar penalizează ramificațiile greșite. | `ch2-g5` | `modStat:tag:cpu/compute/×1.18` | 62 | 2,400 | 60 | `ch2-thirty-two-bit-integration` | 0.85 | — | `evidence-vector-validation` |
| `ch2-on-chip-cache` | hardware | Cache pe cip | Reduce latența fără placă SRAM separată; capacitatea rămâne mică. | `ch2-g5` | `modStat:tag:cache/bandwidth/×1.25` | 60 | 2,300 | 58 | `ch2-cache-hierarchy` | 0.90 | — | `evidence-vector-throughput` |
| `ch2-compiler-optimization` | software | Optimizare de compilator | Îmbunătățește codul nativ și favorizează ramura RISC. | `ch2-g5` | `modStat:tag:risc/compute/×1.12` | 54 | 2,000 | 55 | `ch2-risc-specialization` | 1.00 | — | `evidence-isa-portability` |
| `ch2-vector-supercomputer` | hardware | Sistem vectorial multiplu | Scalează simulările regulate, cu cerere mare de răcire. | `ch2-g5` | `modStat:tag:vector/compute/×1.2` | 68 | 2,600 | 62 | `ch2-vector-pipeline` | 0.85 | — | `evidence-vector-validation` |
| `ch2-blueprint-library` | software | Bibliotecă de blueprint-uri | Deschide salvarea configurațiilor de PC și workstation, pregătind Ch3. | `ch2-g5` | `modStat:tag:workstation/reliability/×1.05` | 45 | 1,800 | 50 | `ch2-cmos-workstation` | 1.00 | — | `evidence-cad-precision` |

## Evenimente — 9

| id | nume | descriere | ani / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch2-dram-yield-crisis` | Defecte în lotul DRAM | Un lot de memorie pierde retenție și încetinește temporar RAM-ul. | 1972–1975 / `{from: ch2-g1, to: ch2-g1}` | 2 | `tempModStat(tag:dram,reliability,×0.72,75s)` | — |
| `ch2-home-computer-demand` | Cerere de calculatoare casnice | Cererea de sisteme accesibile deschide o oportunitate comercială. | 1977–1980 / `{from: ch2-g2, to: ch2-g2}` | 2 | `cash +1,200; reputation +1` | — |
| `ch2-floppy-shortage` | Lipsă de dischete | Întârzierea suporturilor încetinește livrarea software-ului. | 1978–1982 / `{from: ch2-g2, to: ch2-g3}` | 2 | `tempModStat(ch2-floppy-drive,bandwidth,×0.65,60s)` | — |
| `ch2-network-collision-spike` | Coliziuni în rețeaua locală | Traficul simultan reduce temporar debitul comun. | 1980–1984 / `{from: ch2-g2, to: ch2-g3}` | 2 | `tempModStat(ch2-ethernet-adapter,bandwidth,×0.65,70s)` | — |
| `ch2-pc-software-boom` | Val de software PC | Aplicațiile noi cresc cererea de memorie și compatibilitate. | 1981–1984 / `{from: ch2-g3, to: ch2-g3}` | 2 | `researchData +14; reputation +1` | — |
| `ch2-hard-disk-head-crash` | Atingere a capului de disc | O unitate mecanică pierde temporar fiabilitate. | 1982–1987 / `{from: ch2-g3, to: ch2-g4}` | 2 | `tempModStat(ch2-hard-disk,reliability,×0.68,80s)` | — |
| `ch2-atm-network-expansion` | Extindere de bancomate | Banca oferă un proiect de extindere a serviciului conectat. | 1983–1986 / `{from: ch2-g3, to: ch2-g4}` | 1 | `cash +2,000; researchData +16` | — |
| `ch2-cad-workstation-grant` | Grant pentru CAD industrial | Un consorțiu cofinanțează proiectarea digitală de componente. | 1985–1988 / `{from: ch2-g4, to: ch2-g5}` | 1 | `cash +2,500; reputation +1` | — |
| `ch2-ipo-pressure` | Presiune după listarea publică | Investitorii cer creștere rapidă și penalizează întârzierile. | 1987–1989 / `{from: ch2-g4, to: ch2-g5}` | 1 | `cash +3,500; reputation -1` | — |

## Tranziții de generație

Benchmark-urile sunt certificate: `Peak Throughput`, `Sustained Stability` și la ieșirea din capitol `Workload Suite`. Pragurile sunt valori de tuning.

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch2-g1 → ch2-g2` | `ch2-eight-bit-integration`, `ch2-dram-refresh`, `ch2-floppy-controller` | Peak ≥45,000 FLOP/s; Sustained 120s; task pe dischetă | 6,000 | 5 | module Ch1, `ch2-four-bit-cpu`, `ch2-eight-bit-cpu`, `ch2-dram-1k`, `ch2-floppy-drive` | `ch1-mos-logic-array` (adaptor CPU), `ch1-core-expansion-frame` (controler RAM) | `ch1-discrete-transistor-bank`, `ch1-ssi-logic-card` |
| `ch2-g2 → ch2-g3` | `ch2-sixteen-bit-integration`, `ch2-open-bus`, `ch2-ethernet-csma` | Peak ≥200,000 FLOP/s; Sustained 150s; task office și task rețea | 10,000 | 7 | `ch2-sixteen-bit-cpu`, `ch2-dram-64k`, `ch2-personal-computer`, `ch2-spreadsheet-terminal`, `ch2-ethernet-adapter`, `ch2-floppy-drive` | `ch2-eight-bit-cpu` (emulator), `ch2-home-computer` (adaptor periferice) | `ch2-four-bit-cpu`, `ch1-mos-logic-array` |
| `ch2-g3 → ch2-g4` | `ch2-hard-disk-servo`, `ch2-cache-hierarchy`, `ch2-thirty-two-bit-integration` | Peak ≥1,250,000 FLOP/s; Sustained 180s; task bancar și vectorial | 18,000 | 9 | `ch2-sixteen-bit-cpu`, `ch2-dram-64k`, `ch2-hard-disk`, `ch2-cache-board`, `ch2-vector-coprocessor`, `ch2-atm-controller` | `ch2-personal-computer` (emulare), `ch2-ethernet-adapter` (bridge) | `ch2-eight-bit-cpu`, `ch2-home-computer`, `ch2-floppy-drive` |
| `ch2-g4 → ch2-g5` | `ch2-cmos-workstation`, `ch2-virtual-memory`, `ch2-instruction-pipeline` | Peak ≥2,500,000 FLOP/s; Sustained 180s; task CAD | 25,000 | 11 | `ch2-thirty-two-bit-cpu`, `ch2-workstation`, `ch2-hard-disk`, `ch2-cache-board`, `ch2-vector-coprocessor`, `ch2-arcade-console` | `ch2-sixteen-bit-cpu` (emulare), `ch2-personal-computer` (compatibilitate software) | `ch2-eight-bit-cpu`, `ch2-dram-1k`, `ch2-floppy-drive` |
| `ch2-g5 → ch3-g1` | `ch2-risc-specialization` sau `ch2-cisc-specialization`, `ch2-on-chip-cache`, `ch2-blueprint-library` | Peak ≥4,500,000 FLOP/s; Sustained 240s; Workload Suite compute + RAM + rețea + CAD | 34,000 | 13 | `ch2-thirty-two-bit-cpu`, procesorul ales, `ch2-workstation`, `ch2-hard-disk`, `ch2-cache-board`, `ch2-ethernet-adapter`, `ch2-vector-coprocessor` | ISA alternativă prin emulare; `ch2-personal-computer` ca client compatibil | CPU de 8/16 biți și module fără driver 32-bit |

## Enciclopedie — 25 intrări

| termen | tooltip (1 linie) | detaliu ingineresc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Microprocesor | CPU ale cărui funcții principale sunt integrate pe un cip. | Integrarea reduce numărul de plăci și conexiuni externe. Memoria și perifericele rămân adesea circuite separate. | — |
| CPU de 4 biți | Procesor cu registre și cale de date de patru biți. | Potrivit pentru control și aritmetică zecimală simplă. Adresarea și volumul de date sunt limitate. | — |
| CPU de 8 biți | Procesor cu cale de date de opt biți. | A făcut fezabile sisteme personale și controlere accesibile. Extinderea la mai multă memorie cere magistrale și bancuri suplimentare. | — |
| CPU de 16 biți | Procesor cu registre și operații mai largi. | Poate adresa și prelucra date mai eficient decât generațiile mici. Codul vechi poate necesita mod de compatibilitate. | — |
| CPU de 32 biți | Procesor cu spațiu de adresare extins și registre largi. | Permite sisteme de operare și aplicații mai ample. Migrarea software-ului și costul memoriei rămân constrângeri. | — |
| DRAM | Memorie dinamică ce stochează biții în condensatoare. | Condensatoarele pierd sarcina și necesită refresh periodic. Densitatea mare vine cu latență și control suplimentar. | — |
| Refresh | Reîmprospătarea periodică a rândurilor DRAM. | Controlerul citește și rescrie celulele înainte ca starea să se piardă. Activitatea consumă timp și energie. | — |
| SRAM | Memorie statică rapidă, folosită frecvent pentru cache. | Celulele nu cer refresh cât timp sunt alimentate. Suprafața și costul per bit sunt mai mari decât la DRAM. | — |
| Cache | Memorie mică pentru date accesate recent. | Cache-ul poate evita accesul la RAM dacă programul reutilizează datele. Un set de lucru mare produce ratări și reveniri la memoria lentă. | — |
| Latență | Timpul până la primul răspuns al unei operații. | O memorie cu debit mare poate avea latență inițială ridicată. Cache-ul țintește latența; RAM-ul oferă capacitate. | `timp ≈ latență + transfer` |
| Dischetă | Mediu magnetic detașabil pentru distribuția datelor. | Este ieftină și ușor de transportat între calculatoare. Accesul mecanic este lent și mediul se poate deteriora. | — |
| Disc rigid | Stocare magnetică rotativă cu acces direct. | Capetele caută piste și sectoare fără a citi întregul mediu. Căutarea mecanică și șocurile afectează performanța și fiabilitatea. | — |
| Calculator personal | Sistem interactiv destinat unui singur utilizator. | Costul redus a mutat calculul din centre către case și birouri. Varietatea configurațiilor a complicat compatibilitatea software. | — |
| Calculator de acasă | PC accesibil pentru jocuri, educație și utilitare. | Resursele limitate au încurajat programe compacte și periferice ieftine. Platformele concurente nu erau automat compatibile. | — |
| Stație de lucru | Calculator puternic pentru grafică și proiectare. | Ecranul și instrumentele CAD cer memorie și compute susținute. Prețul ridicat se justifică prin productivitatea profesională. | — |
| Ethernet | Tehnologie de rețea locală cu mediu partajat în primele implementări. | Nodurile concurează pentru acces și pot detecta coliziuni. Mai mult trafic reduce debitul util comun. | — |
| ARPANET | Rețea timpurie cu comutare de pachete. | Datele sunt împărțite în pachete rutabile între noduri. Ideea de rețea distribuită inspiră modelul de comunicații, fără a reproduce protocolul istoric. | — |
| Pachet de rețea | Unitate de date transmisă printr-o rețea. | Rutarea permite refacerea traseului dacă o legătură cade. Antetele și confirmările consumă o parte din capacitate. | — |
| RISC | Arhitectură cu set de instrucțiuni redus și regulat. | Decodarea simplă poate susține debit bun și consum eficient. Software-ul trebuie compilat sau portat pentru ISA. | Ramură exclusivă de specializare. |
| CISC | Arhitectură cu instrucțiuni mai complexe. | Instrucțiunile bogate pot sprijini compatibilitatea și cod compact. Decodarea complexă poate crește costul și consumul. | Ramură exclusivă de specializare. |
| Emulare | Execuția instrucțiunilor unei platforme prin altă platformă. | Emularea păstrează accesul la software vechi. Traducerea introduce penalizare de compute. | — |
| CISC vs. RISC | Alegere între compatibilitate și eficiența codului optimizat. | RISC favorizează aplicații portate, iar CISC păstrează mai mult software existent. Sarcinile diferite susțin rezultate diferite; niciuna nu domină toate profilele. | — |
| Pipeline | Împărțirea execuției în etape suprapuse. | Instrucțiunile pot avansa simultan prin etape diferite. O ramificație greșit anticipată golește o parte din conductă. | — |
| Procesare vectorială | Aplicarea aceleiași operații asupra unui set de valori. | Simulările regulate obțin debit ridicat prin reutilizarea instrucțiunii. Codul cu ramificații și date neregulate folosește slab vectorul. | — |
| CAD | Proiectare asistată de calculator. | Modelele geometrice permit modificări și verificări repetabile. Stația trebuie să susțină afișarea, memoria și calculul analitic. | — |

## Repere istorice pentru verificare

| Reper | Sursă |
|---|---|
| Primul microprocesor comercial și cronologia calculatoarelor | [Computer History Museum — Timeline of Computer History](https://www.computerhistory.org/timeline/computers/) |
| DRAM și memoria semiconductor | [Computer History Museum — Memory & Storage Timeline](https://www.computerhistory.org/timeline/memory-storage/) |
| Ethernet și rețele locale | [Computer History Museum — Internet History](https://www.computerhistory.org/internethistory/) |
| Calculatoare personale și sisteme de acasă | [Computer History Museum — Revolution: The Computer](https://www.computerhistory.org/revolution/) |
| Arhitectură RISC și stații de lucru | [Computer History Museum — Timeline](https://www.computerhistory.org/timeline/computers/) |

## Pacing check — primele 30 de minute la 1×

Intrare după Ch1: `$20,000`, reputație 11, banc MOS și interfață Aurora-64; memorie disponibilă 131.072 cuvinte. Primul proiect militar de microcod are 1.200.000 operații și țintește aproximativ 45 s pe 18.000 FLOP/s. Primul blocaj intenționat apare în jurul minutului 2: încărcarea programului cere mai mult RAM și lățime de bandă decât sistemul de start, astfel încât compute suplimentar nu ajută.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; microcod de ghidaj sau controler industrial | Acceptă contractul și pornește primul test; ambele variante acordă aceeași dovadă. |
| 0:45–2:00 | Se deschid CPU de 4 biți și testul DRAM | Alege control compact sau investigația de retenție; investește RD înainte de următorul job. |
| ~2:00 | Primul blocaj RAM / I/O | Încearcă încărcarea de software pe dischetă; capacitatea moștenită nu ține programul și setul de lucru simultan. |
| 2:00–5:00 | G1: CPU 8-bit, DRAM și dischetă | Alege RAM densă ori controler de dischetă; validează programul cu un test scurt. |
| 5:00–8:00 | G1: client de control și proiect de lot | Rulează sarcina civilă dacă refuză contractul militar; ajustează frecvența sau răcirea pentru debit stabil. |
| 8:00–11:30 | G1: benchmark sustained și grant | Compară debitul cu retenția; grantul oferă cash pentru extinderea PC-ului. |
| 11:30–12:00 | Tranziție G1→G2 | Certifică Peak și Sustained; adaptează perifericele și pregătește magistrala de 16 biți. |
| 12:00–15:00 | G2: calculator casnic și CPU 16-bit | Alege între client ieftin compatibil și procesor nou cu software de portat. |
| 15:00–18:00 | G2: foi de calcul și procesare de text | Compară aplicația de calcul cu documentele; memoria și I/O contează diferit. |
| 18:00–21:00 | G2: Ethernet și pachete | Deschide proiectul rețelei; testează efectul traficului concurent asupra debitului. |
| 21:00–24:00 | G2: pachet de rutare și grant de rețea | Investește în noduri Ethernet ori software de pachete; oferta civilă păstrează aceeași dovadă. |
| 24:00–26:30 | G2: task de compatibilitate și benchmark | Rulează același program pe client casnic și PC; decide dacă plătește emularea. |
| 26:30–27:00 | Tranziție G2→G3 | Certifică profilurile interactive și de rețea; mută proiectele mari pe disc rigid. |
| 27:00–30:00 | G3: HDD, cache și bancomat | Alege cache pentru latență ori RAM pentru capacitate; pornește auditul ATM, cu pereche civilă disponibilă. |

Ritm transversal: între reperele din tabel apare un rezultat, o ofertă, un eveniment ori o alegere de cercetare la cel mult 60–75 s. Niciun segment nu lasă mai mult de 90 s fără diagnostic sau decizie cu efect asupra configurației, compatibilității ori finanțării.
