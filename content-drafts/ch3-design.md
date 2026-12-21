# Cap. 3 — Internet & the Multi-core Turn (1990–2004)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch3-g1` (1990–1994), `ch3-g2` (1995–1998), `ch3-g3` (1999–2001), `ch3-g4` (2002–2004). Toate modulele au `chapter: 3`; taskurile folosesc `eraRange` din tabel. | 
| Unități | Costuri și plăți în USD din 1990; scară de gameplay, nu prețuri istorice. `compute` în FLOP/s, `work` în operații, `memory` în cuvinte; putere, căldură și răcire în W. | 
| Porturi | `P` = `ports.power`, `D` = `ports.data`; `—` înseamnă listă goală. | 
| Colecții și valori opționale | Tagurile și prerequisites separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`. | 
| Chei text | Numele și descrierile devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. | 
| Simplificare de simulare | Valorile normalizează clase de sisteme. Debitului de rețea, memoriei și răcirii li se aplică penalizări când sunt partajate; benchmark-urile nu pretind reproducerea unui model istoric. | 
| Mecanică de capitol | De la grilă la rack: blueprint-ul de server se multiplică în rafturi și apoi în datacenter. Clusterul Beowulf-like scalează prin noduri ieftine și rețea; SMP oferă memorie partajată și administrare simplă, dar costă mult și se extinde mai greu. Sunt alternative reale, nu upgrade-uri succesive. GPU-urile accelerează grafica 3D, fără compute general în acest capitol. | 
| Calendar | `src/content/campaign.ts` are prioritate: 1990–2004, patru generații, 85 de minute la 1×. `ch3-g4` se încheie în 2004; oprirea câștigurilor ușoare de frecvență pregătește Power Wall din Ch4. | 
| Evenimente și tranziții | Evenimente automate, fără alegere în schema actuală. Tranzițiile de mai jos sunt cerințe de campanie, nu tipuri din schema runtime. | 

## Module — 18

Fiecare descriere precizează rolul și compromisul. `cooling` este putere termică eliminată în raza Manhattan.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch3-superscalar-cpu` | CPU superscalar | Rol: emite mai multe instrucțiuni pe ciclu; compromisul este că dependențele codului reduc debitul real. | `ch3-g1` | 1×1 | da | 18,000 | 13 | `{n,s}` / `{e,w}` | compute 5,800,000; powerDraw 3,200; heat 2,350; reliability 0.96 | `compute,cpu,superscalar` | `ch3-superscalar` |
| `ch3-out-of-order-cpu` | CPU cu execuție OoO | Rol: ascunde latențele reordonând operațiile independente; compromisul este complexitatea și consumul crescut. | `ch3-g1` | 1×1 | da | 22,000 | 15 | `{n,s}` / `{e,w}` | compute 7,200,000; powerDraw 4,100; heat 3,100; reliability 0.95 | `compute,cpu,ooo` | `ch3-out-of-order` |
| `ch3-l1-cache` | Cache L1 | Rol: servește rapid datele fierbinți; compromisul este capacitatea foarte mică. | `ch3-g1` | 1×1 | da | 7,500 | 5 | `{n,s}` / `{e,w}` | memory 131,072; bandwidth 75,000; powerDraw 600; heat 420; reliability 0.98 | `memory,cache,l1` | `ch3-cache-hierarchy` |
| `ch3-sdram-bank` | Banc SDRAM | Rol: adaugă RAM sincronă cu debit bun; compromisul este latența mai mare decât cache-ul. | `ch3-g1` | 2×1 | da | 8,000 | 6 | `{n,s}` / `{e,w}` | memory 8,388,608; bandwidth 42,000; powerDraw 900; heat 650; reliability 0.96 | `memory,sdram` | `ch3-sdram` |
| `ch3-ethernet-switch` | Switch Ethernet | Rol: conectează noduri fără coliziuni globale; compromisul este uplink-ul comun. | `ch3-g1` | 2×1 | da | 6,500 | 5 | `{s}` / `{n,e,w}` | bandwidth 60,000; powerDraw 500; heat 350; reliability 0.97 | `network,ethernet` | `ch3-switched-ethernet` |
| `ch3-web-server` | Server web | Rol: servește pagini și CGI clienților online; compromisul este concurența pentru CPU, RAM și rețea. | `ch3-g2` | 2×2 | da | 24,000 | 17 | `{s}` / `{n,e,w}` | compute 8,000,000; memory 4,194,304; bandwidth 55,000; powerDraw 4,500; heat 3,300; reliability 0.96 | `server,web,network` | `ch3-web-hosting` |
| `ch3-raid-array` | Matrice RAID | Rol: îmbină discuri pentru debit și toleranță la defect; compromisul este costul și spațiul pentru redundanță. | `ch3-g2` | 2×2 | da | 19,000 | 14 | `{s}` / `{n,e,w}` | memory 67,108,864; bandwidth 48,000; powerDraw 3,000; heat 2,200; reliability 0.97 | `storage,raid` | `ch3-raid` |
| `ch3-ddr-bank` | Banc DDR | Rol: dublează transferurile pe magistrala RAM; compromisul este presiunea pe controler și putere. | `ch3-g2` | 2×1 | da | 12,000 | 8 | `{n,s}` / `{e,w}` | memory 16,777,216; bandwidth 75,000; powerDraw 1,200; heat 850; reliability 0.96 | `memory,ddr` | `ch3-ddr` |
| `ch3-rack-server` | Server 1U | Rol: împachetează compute dens într-un rack; compromisul este căldura și service-ul dificil. | `ch3-g2` | 2×2 | da | 32,000 | 23 | `{s}` / `{n,e,w}` | compute 12,000,000; memory 8,388,608; powerDraw 6,500; heat 4,900; reliability 0.94 | `server,rack` | `ch3-rack-engineering` |
| `ch3-3d-gpu` | Accelerator grafic 3D | Rol: randare poligoane și texturi pentru CAD/jocuri; compromisul este specializarea, fără taskuri generale GPU. | `ch3-g3` | 2×1 | da | 21,000 | 14 | `{n,s}` / `{e,w}` | compute 9,000,000; memory 2,097,152; powerDraw 4,800; heat 3,600; reliability 0.95 | `graphics,gpu,3d` | `ch3-3d-graphics` |
| `ch3-san-switch` | Switch SAN | Rol: leagă stocarea partajată de servere; compromisul este costul fabricii dedicate. | `ch3-g3` | 2×1 | da | 17,000 | 12 | `{s}` / `{n,e,w}` | bandwidth 95,000; powerDraw 1,700; heat 1,200; reliability 0.98 | `storage,san,network` | `ch3-san` |
| `ch3-search-node` | Nod de indexare | Rol: construiește indexuri pentru motorul de căutare; compromisul este I/O intens și date duplicate. | `ch3-g3` | 2×2 | da | 28,000 | 19 | `{s}` / `{n,e,w}` | compute 14,000,000; memory 12,582,912; bandwidth 65,000; powerDraw 5,800; heat 4,200; reliability 0.95 | `server,search,index` | `ch3-search-index` |
| `ch3-beowulf-node` | Nod de cluster | Rol: adaugă compute ieftin unui cluster; compromisul este comunicarea și administrarea distribuită. | `ch3-g3` | 2×2 | da | 16,000 | 12 | `{s}` / `{n,e,w}` | compute 10,000,000; memory 4,194,304; powerDraw 4,200; heat 3,100; reliability 0.94 | `cluster,compute` | `ch3-beowulf-cluster` |
| `ch3-smp-server` | Server SMP mare | Rol: oferă procesoare cu memorie comună pentru baze tranzacționale; compromisul este prețul și scalarea limitată. | `ch3-g3` | 3×2 | da | 72,000 | 48 | `{s}` / `{n,e,w}` | compute 30,000,000; memory 25,165,824; bandwidth 90,000; powerDraw 15,000; heat 11,500; reliability 0.97 | `server,smp,shared-memory` | `ch3-smp` |
| `ch3-raised-floor-cooling` | Climatizare sub pardoseală | Rol: distribuie aer rece sub rack-uri; compromisul este consumul instalației și spațiul pierdut. | `ch3-g2` | 2×2 | da | 26,000 | 18 | `{n,s}` / `—` | cooling 14,000; powerDraw 5,200; heat 900; reliability 0.97 | `facility,cooling` | `ch3-raised-floor` |
| `ch3-san-array` | Bibliotecă SAN | Rol: partajează volume între servere; compromisul este un domeniu comun de defect și latența rețelei. | `ch3-g4` | 3×2 | da | 54,000 | 38 | `{s}` / `{n,e,w}` | memory 268,435,456; bandwidth 120,000; powerDraw 8,500; heat 6,200; reliability 0.97 | `storage,san,shared` | `ch3-san` |
| `ch3-virtualization-host` | Gazdă de virtualizare | Rol: consolidează mașini virtuale pe același server; compromisul este overhead-ul și competiția pentru resurse. | `ch3-g4` | 2×2 | da | 38,000 | 27 | `{s}` / `{n,e,w}` | compute 18,000,000; memory 16,777,216; powerDraw 8,000; heat 5,900; reliability 0.95 | `server,virtualization` | `ch3-virtualization` |
| `ch3-datacenter-pdu` | PDU de rack | Rol: distribuie energie și telemetrie pe raft; compromisul este că protecția și redundanța consumă buget. | `ch3-g4` | 2×1 | da | 19,000 | 13 | `{n,s}` / `{e,w}` | powerSupply 42,000; bandwidth 8,000; powerDraw 350; heat 250; reliability 0.99 | `facility,rack,power` | `ch3-datacenter-grid` |

## Task-uri — 20

`work` este totalul operațiilor. Proiectele militare sunt refuzabile; perechea civilă acordă exact aceeași dovadă.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages (`id[nume]:work/minCompute/memory`) | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch3-radar-sort` | project | Sortare radar — Apărarea Aeriană | `ch3-g1` | `SERIAL,NETWORK,PRECISION` | 120,000,000 | 5,000,000 | 2,097,152 | 360 | 22,000 | 65 | 5 | da | aceleași etape ca perechea civilă | `evidence-out-of-order` |
| `ch3-traffic-control` | project | Control trafic aerian — Meridian | `ch3-g1` | `SERIAL,NETWORK,PRECISION` | 120,000,000 | 5,000,000 | 2,097,152 | 420 | 21,500 | 65 | 5 | nu | `ingest[Preia]:20000000/4000000/1048576; sort[Ordonează]:80000000/5000000/2097152; audit[Verifică]:20000000/4000000/1048576` | `evidence-out-of-order` |
| `ch3-cache-benchmark` | experiment | Benchmark L1/L2 — Laborator Meridian | `ch3-g1` | `EXPERIMENTAL,CACHE,MEMORY` | 80,000,000 | 5,500,000 | 4,194,304 | 360 | 0 | 70 | 0 | nu | — | `evidence-cache-latency` |
| `ch3-sdram-controller` | project | Controler SDRAM — Institutul Meridian | `ch3-g1` | `MEMORY,BANDWIDTH` | 100,000,000 | 5,000,000 | 8,388,608 | 420 | 19,000 | 60 | 4 | nu | — | `evidence-sdram-bandwidth` |
| `ch3-web-defense` | project | Portal de alertă — Apărarea Civilă | `ch3-g2` | `WEB,NETWORK,UPTIME` | 220,000,000 | 7,000,000 | 8,388,608 | 420 | 31,000 | 110 | 6 | da | aceleași etape ca perechea civilă | `evidence-web-uptime` |
| `ch3-web-hosting` | project | Găzduire web — Meridian Online | `ch3-g2` | `WEB,NETWORK,UPTIME` | 220,000,000 | 7,000,000 | 8,388,608 | 480 | 30,500 | 110 | 6 | nu | `pages[Servește]:50000000/6000000/4194304; cgi[Procesează]:140000000/7000000/8388608; report[Măsoară]:30000000/5000000/4194304` | `evidence-web-uptime` |
| `ch3-raid-integrity` | project | Integritate depozit — Apărarea Logistică | `ch3-g2` | `STORAGE,RAID,INTEGRITY` | 260,000,000 | 7,500,000 | 16,777,216 | 480 | 36,000 | 125 | 6 | da | aceleași etape ca perechea civilă | `evidence-raid-recovery` |
| `ch3-archive-migration` | project | Migrare arhivă — Biblioteca Meridian | `ch3-g2` | `STORAGE,RAID,INTEGRITY` | 260,000,000 | 7,500,000 | 16,777,216 | 540 | 35,000 | 125 | nu | aceleași etape | `evidence-raid-recovery` |
| `ch3-ecommerce-ledger` | project | Registru e-commerce — Meridian Shop | `ch3-g2` | `WEB,TRANSACTION,IO` | 240,000,000 | 7,000,000 | 8,388,608 | 480 | 33,000 | 120 | 6 | nu | — | `evidence-online-transactions` |
| `ch3-dotcom-pilot` | service | Pilot portal — Nova Commerce | `ch3-g2` | `WEB,CLIENT,DEADLINE` | 180,000,000 | 6,500,000 | 4,194,304 | `null` | 27,000 | 95 | 5 | nu | — | `evidence-web-uptime` |
| `ch3-y2k-audit` | project | Audit Y2K — Agenția de Apărare | `ch3-g2` | `LEGACY,TEST,PRECISION` | 200,000,000 | 6,000,000 | 4,194,304 | 420 | 32,000 | 115 | 6 | da | aceleași etape ca perechea civilă | `evidence-y2k-remediation` |
| `ch3-y2k-payroll` | project | Verificare salarizare — Meridian | `ch3-g2` | `LEGACY,TEST,PRECISION` | 200,000,000 | 6,000,000 | 4,194,304 | 480 | 31,500 | 115 | 6 | nu | `scan[Scanează]:40000000/5000000/2097152; fix[Corectează]:120000000/6000000/4194304; verify[Validează]:40000000/5000000/2097152` | `evidence-y2k-remediation` |
| `ch3-search-index` | project | Index de căutare — Meridian Web | `ch3-g3` | `SEARCH,INDEX,STORAGE` | 420,000,000 | 10,000,000 | 16,777,216 | 480 | 48,000 | 170 | 7 | nu | — | `evidence-search-recall` |
| `ch3-3d-terrain` | project | Randare relief — Apărarea Terestră | `ch3-g3` | `GRAPHICS,3D,PARALLEL` | 380,000,000 | 9,000,000 | 8,388,608 | 480 | 45,000 | 160 | 7 | da | aceleași etape ca perechea civilă | `evidence-3d-render` |
| `ch3-cad-render` | project | Randare CAD — Meridian Design | `ch3-g3` | `GRAPHICS,3D,PARALLEL` | 380,000,000 | 9,000,000 | 8,388,608 | 540 | 44,000 | 160 | 7 | nu | `geometry[Geometrie]:80000000/7000000/4194304; render[Randează]:240000000/9000000/8388608; inspect[Verifică]:60000000/7000000/4194304` | `evidence-3d-render` |
| `ch3-cluster-weather` | project | Model meteo distribuit — Institutul Meridian | `ch3-g3` | `CLUSTER,PARALLEL,NETWORK` | 500,000,000 | 10,000,000 | 16,777,216 | 540 | 52,000 | 185 | 8 | nu | — | `evidence-cluster-scale` |
| `ch3-smp-defense` | project | Audit logistic SMP — Apărarea Logistică | `ch3-g3` | `SMP,TRANSACTION,MEMORY` | 520,000,000 | 11,000,000 | 25,165,824 | 480 | 58,000 | 195 | 8 | da | aceleași etape ca perechea civilă | `evidence-smp-consistency` |
| `ch3-bank-smp` | project | Registru bancar SMP — Banca Continentală | `ch3-g3` | `SMP,TRANSACTION,MEMORY` | 520,000,000 | 11,000,000 | 25,165,824 | 540 | 57,000 | 195 | 8 | nu | `read[Preia]:80000000/9000000/8388608; reconcile[Conciliază]:360000000/11000000/25165824; certify[Certifică]:80000000/9000000/8388608` | `evidence-smp-consistency` |
| `ch3-dotcom-crash-recovery` | project | Refacere servicii — Agenția de Apărare | `ch3-g4` | `UPTIME,NETWORK,RECOVERY` | 600,000,000 | 13,000,000 | 16,777,216 | 480 | 62,000 | 220 | 8 | da | aceleași etape ca perechea civilă | `evidence-service-recovery` |
| `ch3-dotcom-service-recovery` | project | Refacere hosting — Meridian Online | `ch3-g4` | `UPTIME,NETWORK,RECOVERY` | 600,000,000 | 13,000,000 | 16,777,216 | 540 | 61,000 | 220 | 8 | nu | `stabilize[Stabilizează]:100000000/11000000/8388608; restore[Restabilește]:400000000/13000000/16777216; verify[Verifică]:100000000/11000000/8388608` | `evidence-service-recovery` |
| `ch3-grid-genomics` | project | Genom distribuit — Consorțiul Meridian | `ch3-g4` | `GRID,CLUSTER,DATA` | 650,000,000 | 14,000,000 | 25,165,824 | 540 | 68,000 | 240 | 9 | nu | `split[Împarte]:100000000/10000000/8388608; compute[Analizează]:450000000/14000000/25165824; merge[Agregă]:100000000/11000000/8388608` | `evidence-grid-throughput` |

Perechi militare/civile: `radar-sort` ↔ `traffic-control`; `web-defense` ↔ `web-hosting`; `raid-integrity` ↔ `archive-migration`; `y2k-audit` ↔ `y2k-payroll`; `3d-terrain` ↔ `cad-render`; `smp-defense` ↔ `bank-smp`; `dotcom-crash-recovery` ↔ `dotcom-service-recovery`. Aceeași dovadă și aceleași praguri în fiecare pereche.

## Research — 26 de noduri, doi arbori

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch3-superscalar` | hardware | Execuție superscalar | Emite instrucțiuni independente în paralel. | `ch3-g1` | `unlockModule:ch3-superscalar-cpu` | 75 | 3,000 | 65 | — | 1.00 | — | `evidence-out-of-order` |
| `ch3-out-of-order` | hardware | Execuție out-of-order | Reordonează instrucțiunile pentru a ascunde latența. | `ch3-g1` | `unlockModule:ch3-out-of-order-cpu` | 85 | 3,500 | 70 | `ch3-superscalar` | 0.90 | — | `evidence-out-of-order` |
| `ch3-cache-hierarchy` | hardware | Ierarhie L1/L2 | Reduce accesul la memoria principală. | `ch3-g1` | `unlockModule:ch3-l1-cache` | 70 | 2,800 | 62 | — | 0.95 | — | `evidence-cache-latency` |
| `ch3-sdram` | hardware | Controler SDRAM | Sincronizează transferul RAM cu magistrala. | `ch3-g1` | `unlockModule:ch3-sdram-bank` | 65 | 2,600 | 60 | `ch3-cache-hierarchy` | 0.90 | — | `evidence-sdram-bandwidth` |
| `ch3-clock-race` | hardware | Cursa frecvenței | Ridică frecvența cu tensiune și căldură suplimentare. | `ch3-g1` | `modStat:tag:cpu/compute/×1.15` | 68 | 2,900 | 64 | `ch3-superscalar` | 0.85 | — | `evidence-clock-sustained` |
| `ch3-switched-ethernet` | hardware | Ethernet comutat | Elimină coliziunile dintre perechi de noduri. | `ch3-g1` | `unlockModule:ch3-ethernet-switch` | 62 | 2,400 | 58 | — | 1.00 | — | `evidence-network-reliability` |
| `ch3-web-hosting` | software | Găzduire web | Deschide servicii web comerciale și CGI. | `ch3-g2` | `unlockModule:ch3-web-server` | 90 | 3,500 | 72 | `ch3-switched-ethernet` | 1.00 | — | `evidence-web-uptime` |
| `ch3-raid` | hardware | RAID | Adaugă redundanță și paralelism discurilor. | `ch3-g2` | `unlockModule:ch3-raid-array` | 82 | 3,200 | 68 | `ch3-sdram` | 0.90 | — | `evidence-raid-recovery` |
| `ch3-ddr` | hardware | Memorie DDR | Transferă date pe ambele fronturi ale ceasului. | `ch3-g2` | `unlockModule:ch3-ddr-bank` | 88 | 3,400 | 70 | `ch3-sdram` | 0.90 | — | `evidence-sdram-bandwidth` |
| `ch3-rack-engineering` | hardware | Servere dense în rack | Crește densitatea, încărcând instalația termică. | `ch3-g2` | `unlockModule:ch3-rack-server` | 100 | 4,000 | 76 | `ch3-web-hosting` | 1.00 | — | `evidence-rack-density` |
| `ch3-raised-floor` | hardware | Podea tehnică | Separă fluxul de cabluri și aer rece de zona de lucru. | `ch3-g2` | `unlockModule:ch3-raised-floor-cooling` | 85 | 3,300 | 70 | `ch3-rack-engineering` | 1.00 | — | `evidence-rack-density` |
| `ch3-dotcom-economy` | software | Servicii dot-com | Convertește trafic și reputație în finanțare, cu risc de piață. | `ch3-g2` | `modStat:tag:web/bandwidth/×1.10` | 92 | 3,600 | 72 | `ch3-web-hosting` | 1.00 | — | `evidence-web-uptime` |
| `ch3-y2k-remediation` | software | Remediere Y2K | Detectează și repară reprezentări de an cu două cifre. | `ch3-g2` | `modStat:tag:legacy/reliability/×1.12` | 88 | 3,400 | 70 | — | 1.00 | — | `evidence-y2k-remediation` |
| `ch3-3d-graphics` | hardware | Grafică 3D | Accelerează rasterizarea, texturile și geometria. | `ch3-g3` | `unlockModule:ch3-3d-gpu` | 110 | 4,300 | 78 | `ch3-rack-engineering` | 0.90 | — | `evidence-3d-render` |
| `ch3-san` | hardware | Storage Area Network | Separă traficul de stocare de rețeaua utilizatorilor. | `ch3-g3` | `unlockModule:ch3-san-switch` | 115 | 4,500 | 80 | `ch3-raid` | 0.90 | — | `evidence-san-throughput` |
| `ch3-search-index` | software | Indexare web | Împarte crawling-ul, indexarea și interogarea. | `ch3-g3` | `unlockModule:ch3-search-node` | 112 | 4,400 | 78 | `ch3-web-hosting` | 1.00 | — | `evidence-search-recall` |
| `ch3-beowulf-cluster` | hardware | Cluster Beowulf-like | Leagă noduri ieftine prin software distribuit. | `ch3-g3` | `unlockModule:ch3-beowulf-node` | 120 | 4,800 | 82 | `ch3-switched-ethernet` | 0.90 | `ch3-architecture` | `evidence-cluster-scale` |
| `ch3-smp` | hardware | Server SMP | Scalează procesoare peste memorie partajată, cu preț mare. | `ch3-g3` | `unlockModule:ch3-smp-server` | 120 | 4,800 | 82 | `ch3-sdram` | 1.00 | `ch3-architecture` | `evidence-smp-consistency` |
| `ch3-cluster-scheduler` | software | Planificator de cluster | Distribuie joburile și gestionează nodurile lente sau căzute. | `ch3-g3` | `modStat:tag:cluster/compute/×1.18` | 115 | 4,500 | 80 | `ch3-beowulf-cluster` | 1.00 | — | `evidence-cluster-scale` |
| `ch3-internet-commerce` | software | Tranzacții online | Adaugă coș, plată și jurnalizare tranzacțională. | `ch3-g3` | `modStat:tag:transaction/reliability/×1.10` | 105 | 4,100 | 76 | `ch3-dotcom-economy` | 1.00 | — | `evidence-online-transactions` |
| `ch3-dotcom-crash` | software | Corecția dot-com | Eveniment de piață: cererea și finanțarea se contractă. | `ch3-g3` | `cash +0; modStat:tag:web/reputation/×0.90` | 120 | 4,700 | 82 | `ch3-dotcom-economy` | 1.00 | — | `evidence-service-recovery` |
| `ch3-rack-replication` | hardware | Multiplicare de rack | Copiază blueprint-uri în rafturi cu putere și rețea dimensionate. | `ch3-g4` | `unlockFeature:rack-layout` | 130 | 5,200 | 86 | `ch3-rack-engineering` | 1.00 | — | `evidence-rack-density` |
| `ch3-virtualization` | software | Virtualizare timpurie | Consolidează servere și izolează sisteme de operare. | `ch3-g4` | `unlockModule:ch3-virtualization-host` | 135 | 5,400 | 88 | `ch3-rack-replication` | 0.90 | — | `evidence-virtual-isolation` |
| `ch3-datacenter-grid` | hardware | Grid de datacenter | Scalează din grilă în rack-uri și clădire; compromisul este infrastructura fixă. | `ch3-g4` | `unlockModule:ch3-datacenter-pdu; unlockModule:ch3-san-array` | 145 | 5,800 | 92 | `ch3-san` | 1.00 | — | `evidence-grid-throughput` |
| `ch3-power-wall` | hardware | Plafonul frecvenței | După ~2004, frecvența nu mai oferă câștig ieftin fără putere și căldură disproporționate. | `ch3-g4` | `modStat:tag:cpu/heat/×1.18` | 140 | 5,600 | 90 | `ch3-clock-race` | 1.00 | — | `evidence-clock-sustained` |
| `ch3-grid-scheduler` | software | Planificator de grid | Rulează batch-uri între sisteme și locații diferite. | `ch3-g4` | `modStat:tag:grid/bandwidth/×1.18` | 138 | 5,500 | 90 | `ch3-cluster-scheduler` | 1.00 | — | `evidence-grid-throughput` |

## Evenimente — 9

| id | nume | descriere | ani / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch3-clock-race-event` | Record de frecvență | Cursa de ceasuri ridică debitul și căldura procesoarelor. | 1992–1994 / `{from: ch3-g1, to: ch3-g1}` | 2 | `tempModStat(tag:cpu,compute,×1.12,75s); tempModStat(tag:cpu,heat,×1.18,75s)` | — |
| `ch3-sdram-yield` | Randament SDRAM instabil | Loturile noi încetinesc temporar RAM-ul. | 1994–1996 / `{from: ch3-g1, to: ch3-g2}` | 2 | `tempModStat(ch3-sdram-bank,bandwidth,×0.70,70s)` | — |
| `ch3-web-boom` | Explozia web comercială | Traficul și clienții de hosting aduc venit și reputație. | 1995–1998 / `{from: ch3-g2, to: ch3-g2}` | 2 | `cash +4,000; reputation +1` | — |
| `ch3-y2k-deadline` | Numărătoarea Y2K | Auditul aplicațiilor legacy devine contract urgent înainte de schimbarea datei. | 1998–1999 / `{from: ch3-g2, to: ch3-g3}` | 2 | `researchData +24; reputation +1` | — |
| `ch3-dotcom-crash-event` | Prăbușirea dot-com | În 2000, capitalul și comenzile portalurilor speculative se contractă. | 2000 / `{from: ch3-g3, to: ch3-g3}` | 1 | `cash -5,000; reputation -2` | — |
| `ch3-search-demand` | Căutare la scară web | Indexurile cresc mai repede decât serverele individuale. | 1999–2001 / `{from: ch3-g3, to: ch3-g3}` | 2 | `researchData +22; tempModStat(tag:storage,bandwidth,×0.82,80s)` | — |
| `ch3-3d-demand` | Val de grafică 3D | CAD și jocurile cer randare mai rapidă. | 1999–2001 / `{from: ch3-g3, to: ch3-g3}` | 2 | `cash +3,500; researchData +16` | — |
| `ch3-y2k-rollover` | Trecerea în anul 2000 | Sistemele testate corect trec fără incidente; sistemele legacy neauditate au penalizare. | 2000 / `{from: ch3-g3, to: ch3-g3}` | 1 | `reputation +2; cash +2,000` | — |
| `ch3-frequency-wall-event` | Plafonul frecvenței | Până în 2004, câștigul de ceas cere salturi de putere și răcire. | 2004 / `{from: ch3-g4, to: ch3-g4}` | 1 | `tempModStat(tag:cpu,heat,×1.25,90s); researchData +20` | — |

## Tranziții de generație

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch3-g1 → ch3-g2` | `ch3-out-of-order`, `ch3-sdram`, `ch3-switched-ethernet` | Peak ≥7,000,000 FLOP/s; Sustained 180s; task SDRAM și trafic concurent | 28,000 | 14 | CPU, cache, SDRAM, switch și module Ch2 cu driver 32-bit | `ch2-workstation` (server gateway), `ch2-hard-disk` (RAID bridge) | CPU 8/16-bit, periferice locale fără rețea |
| `ch3-g2 → ch3-g3` | `ch3-raid`, `ch3-rack-engineering`, `ch3-web-hosting` | Peak ≥12,000,000 FLOP/s; Sustained 210s; hosting + recuperare RAID | 55,000 | 17 | server web, DDR/SDRAM, RAID, switch, rack și cooling | `ch3-web-server` (gateway), `ch2-vector-coprocessor` (worker legacy) | module client fără rol în server/rack |
| `ch3-g3 → ch3-g4` | `ch3-beowulf-cluster` sau `ch3-smp`, `ch3-san`, `ch3-search-index` | Peak ≥28,000,000 FLOP/s; Sustained 240s; workload cluster/SMP + index web | 95,000 | 20 | alegerea de arhitectură, SAN, switch, rack, GPU 3D pentru randare | cluster↔SMP doar ca pool de servicii separate; nu se convertesc direct | interconectări locale vechi și servere cu RAM sub prag |
| `ch3-g4 → ch4-g1` | `ch3-virtualization`, `ch3-grid-scheduler`, `ch3-power-wall`, `ch3-rack-replication` | Peak ≥42,000,000 FLOP/s; Sustained 300s; Workload Suite: web + stocare + grid + stabilitate termică | 145,000 | 24 | SAN, rack, PDU, host virtual, serverul ales, clienți GPU | cluster legacy ca worker; SMP ca nod de bază | CPU single-core fără profil termic adecvat |

## Enciclopedie — 25 intrări

| termen | tooltip (1 linie) | detaliu ingineresc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Superscalar | CPU care emite mai multe instrucțiuni pe ciclu. | Unitățile multiple pot lucra simultan dacă instrucțiunile sunt independente. Dependențele seriale reduc câștigul. | debit ≤ lățime emisie × ceas |
| Out-of-order | Execuție în altă ordine decât ordinea programului. | CPU-ul caută operații gata de lucru în timp ce altele așteaptă date. Rezultatele sunt retrase în ordine pentru comportament corect. | — |
| Predicția ramificațiilor | Estimare a direcției următoarei ramificații. | Predicția bună ține conducta ocupată. O predicție greșită aruncă munca speculativă. | — |
| Ceas CPU | Ritmul de bază al ciclurilor procesorului. | Creșterea frecvenței poate crește performanța, tensiunea și căldura. Până în jurul lui 2004, simpla creștere a frecvenței întâlnește plafonul de putere. | putere dinamică ≈ C·V²·f |
| Power wall | Limită în care frecvența suplimentară devine prea costisitoare energetic. | Tensiunea și densitatea termică împiedică scalarea liniară a ceasului. Industria mută accentul spre mai multe nuclee în generația următoare. | — |
| Cache L1 | Cache mic, aproape de nucleul CPU. | L1 are latență scăzută și capacitate limitată. Instrucțiunile și datele pot avea căi separate. | — |
| Cache L2 | Cache mai mare, dar mai lent decât L1. | L2 reduce accesul la DRAM când setul de lucru depășește L1. Cache miss-ul continuă către nivelul următor. | — |
| SDRAM | DRAM sincronizată cu ceasul magistralei. | Transferul sincron simplifică coordonarea cu CPU-ul. Densitatea și capacitatea depășesc cache-ul, cu latență mai mare. | — |
| DDR | Memorie care transferă date pe ambele fronturi ale ceasului. | DDR crește transferurile fără a dubla frecvența magistralei. Controlerul și latențele rămân relevante. | transferuri ≈ 2 × ceas |
| RAID | Grupare de discuri cu distribuire sau redundanță. | RAID poate crește debitul și supraviețuirea la defect. Nu înlocuiește copiile de siguranță și unele niveluri reduc capacitatea utilă. | — |
| SAN | Rețea dedicată pentru acces la stocare. | Serverele văd volume partajate printr-o fabrică separată. Congestia și defectul fabricii pot afecta mai multe sisteme. | — |
| Internet comercial | Rețea globală deschisă serviciilor și clienților comerciali. | Web-ul a făcut conținutul accesibil prin browsere și protocoale comune. Hostingul a transformat conectivitatea în serviciu plătit. | — |
| Găzduire web | Operarea serverelor care servesc site-uri. | Furnizorul împarte CPU, memorie și lățime de bandă între clienți. Un vârf de trafic poate încălca disponibilitatea promisă. | — |
| CGI | Interfață care rulează programe pentru cereri web. | CGI permite pagini dinamice și formulare conectate la baze de date. Procesele create des pot consuma rapid resurse. | — |
| Data center | Clădire proiectată pentru servere și rețele. | Puterea, răcirea, securitatea și conectivitatea devin infrastructură centrală. Echipamentele cresc de la un cabinet la rânduri de rack-uri. | — |
| Rack | Cadru standardizat pentru montarea serverelor. | Serverele dense simplifică extinderea și cablarea. Densitatea concentrează căldura și cere distribuție controlată a energiei. | — |
| Pardoseală tehnică | Spațiu sub podea pentru cabluri și aer rece. | Podeaua ridicată organizează instalațiile și poate direcționa aerul. Fluxul greșit creează zone fierbinți chiar dacă răcirea totală pare suficientă. | — |
| Cluster Beowulf-like | Grup de PC-uri ieftine conectate pentru calcul. | Software-ul împarte problema și combină rezultatele prin rețea. Latența și defectele nodurilor complică scalarea. | — |
| SMP | Server multiprocesor cu memorie partajată. | Firele văd un spațiu comun de memorie și programarea e mai directă. Costul și competiția pentru memorie limitează extinderea. | alternativă la cluster |
| GPU 3D | Procesor specializat pentru randarea graficii tridimensionale. | Pipeline-ul grafic procesează vârfuri, texturi și pixeli. În acest capitol nu este accelerator general pentru orice cod. | — |
| Motor de căutare | Serviciu care indexează și găsește pagini web. | Crawlerele adună pagini, indexul le organizează, iar interogările caută potriviri. Indexarea cere multă stocare și procesare distribuită. | — |
| E-commerce | Cumpărare și plată prin servicii web. | Sistemul gestionează catalog, coș, tranzacții și confirmări. Integritatea tranzacției este la fel de importantă ca debitul paginii. | — |
| Dot-com | Firmă construită în jurul unui serviciu online comercial. | Investițiile au accelerat hostingul și traficul la sfârșitul anilor 1990. Prăbușirea din 2000 a tăiat finanțarea și a devenit eveniment de campanie. | — |
| Y2K | Risc de date incorecte la trecerea anului 2000. | Programele cu an pe două cifre puteau interpreta `00` ambiguu. Auditul și remedierea au fost proiecte reale înainte de schimbarea calendarului. | eveniment de campanie |
| Virtualizare | Rulare de sisteme izolate pe aceeași gazdă. | Un hypervisor împarte resurse între mașini virtuale. Consolidarea crește utilizarea, dar adaugă overhead și un domeniu comun de defect. | — |

## Repere istorice pentru verificare

| Reper | Sursă |
|---|---|
| Internetul comercial și web-ul | [Computer History Museum — Internet History](https://www.computerhistory.org/internethistory/) |
| RAID și istoria stocării | [Computer History Museum — Memory & Storage](https://www.computerhistory.org/timeline/memory-storage/) |
| Y2K și trecerea în 2000 | [Computer History Museum — Timeline of Computer History](https://www.computerhistory.org/timeline/computers/) |
| Supercomputere și clustere | [TOP500 — History](https://www.top500.org/project/history/) |
| GPU și grafică 3D | [Computer History Museum — Timeline of Computer History](https://www.computerhistory.org/timeline/computers/) |

## Pacing check — primele 30 de minute la 1×

Intrare după Ch2: client 32-bit/workstation, rețea și blueprint-uri disponibile; presupunere de balans: `$40,000`, reputație 13, compute susținut 5,000,000 FLOP/s, 2.097.152 cuvinte. Primul task de 120.000.000 operații durează aproximativ 24 s ideal. Primul blocaj intenționat apare în jurul minutului 2: benchmarkul de cache/L2 depășește RAM-ul accesibil, deci compute suplimentar nu repară latența.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; radar-sort sau control trafic aerian | Pornește proiectul ales; perechea militară și civilă dă aceeași dovadă OoO. |
| 0:45–2:00 | Se deschid superscalar și testul cache | Alege debit CPU sau investigație de latență; alocă RD înainte de următorul test. |
| ~2:00 | Primul blocaj cache/RAM | Mărește cache-ul ori SDRAM; adăugarea CPU nu scade timpul de miss. |
| 2:00–5:00 | G1: L1/L2 și controler SDRAM | Compară capacitatea cu debitul; finalizează benchmarkul de memorie. |
| 5:00–8:00 | G1: OoO și cursa frecvenței | Alege compute susținut sau clock mai mare cu putere/căldură suplimentare. |
| 8:00–11:30 | G1: switch Ethernet și trafic | Rulează taskul de control; identifică uplink-ul comun ca blocaj separat de CPU. |
| 11:30–12:00 | Tranziție G1→G2 | Certifică Peak/Sustained și pregătește hostingul. |
| 12:00–15:00 | G2: server web și CGI | Alege un server general sau investiție în rețea; primul client web poate plăti la ~14:00. |
| 15:00–18:00 | G2: RAID și SDRAM | Decide redundanță/debit sau memorie; taskul de archive are aceeași dovadă cu perechea militară. |
| 18:00–21:00 | G2: DDR și e-commerce | Configurează transfer RAM ori jurnal tranzacțional; oferta comercială nu cere frecvență maximă. |
| 21:00–24:00 | G2: rack și pardoseală tehnică | Mută serverele dense sub răcire; observă că densitatea adaugă căldură locală. |
| 24:00–27:00 | G2: dot-com boom și Y2K audit | Acceptă extinderea web sau audit legacy; verifică deadline și reputație. |
| 27:00–29:30 | G2: pregătire 3D și cluster/SMP | Rulează probele de arhitectură și grafică; niciuna nu substituie cealaltă. |
| 29:30–30:00 | Tranziție G2→G3 | Alege Beowulf-like pentru scalare ieftină ori SMP pentru memorie comună; confirmă testul potrivit. |

Ritm transversal: între repere apare un rezultat, o ofertă, un eveniment sau o decizie de research la cel mult 60–75 s. Niciun interval nu depășește 90 s fără diagnostic sau decizie cu efect asupra configurației, arhitecturii ori finanțării.
