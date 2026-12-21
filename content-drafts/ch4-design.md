# Cap. 4 — Multi-core, Mobile & Cloud (2005–2019)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch4-g1` (2005–2008), `ch4-g2` (2009–2011), `ch4-g3` (2012–2015), `ch4-g4` (2016–2019). Toate modulele au `chapter: 4`; taskurile folosesc `eraRange` cu `from` și `to` egale cu generația din tabel. |
| Unități | Costuri, plăți și costuri de cercetare în USD de gameplay; valorile sunt scară de joc, nu prețuri istorice de catalog. `compute` în FLOP/s, `work` în operații, `memory` în cuvinte; putere, consum, căldură și răcire în W. `upkeepPerMin` este per minut de joc. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; laturile sunt ale modulului nerotit. `—` înseamnă listă goală. |
| Colecții și valori opționale | Tagurile și prerequisites separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`; la stages, `exclusiveGroup` sau evidence înseamnă omiterea câmpului ori array gol, după tip. |
| Chei text | Numele și descrierile din tabele devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. |
| Simplificare de simulare | FLOP/s și cuvintele normalizează familii de mașini diferite; modulele reprezintă roluri inginerești, nu sisteme istorice complete. `compute` pentru CPU, GPU și acceleratoare este o scară comună de gameplay, iar taskul trebuie să declare dacă paralelismul poate folosi acceleratorul. |
| Evenimente și tranziții | `EventDef` nu are câmp pentru alegere, deci evenimentele sunt automate. Tranzițiile sunt cerințe de campanie, deoarece schema curentă nu definește `GenerationTransition`. |

## Module — 18

Descrierea fiecărui modul precizează rolul și compromisul. `cooling` este putere termică eliminată în raza Manhattan indicată. G1 introduce nuclee multiple și pragul frecvenței; G2 adaugă GPU general și flash; G3 mută accentul pe SoC-uri eficiente și campusuri cloud; G4 specializează acceleratorul și optimizarea energetică.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch4-multicore-cpu` | Server CPU multi-core | Rol: rulează fire independente pe mai multe nuclee; compromisul este că software-ul serial nu folosește nucleele suplimentare. | `ch4-g1` | 2×2 | da | 48,000 | 34 | `{s}` / `{n,e,w}` | compute 48,000,000; memory 33,554,432; bandwidth 110,000; powerDraw 18,000; heat 13,500; reliability 0.96 | `cpu,multicore,server` | `ch4-multicore-scheduling` |
| `ch4-thread-scheduler` | Planificator multi-core | Rol: distribuie firele pe nuclee ocupate mai uniform; compromisul este sincronizarea și overhead-ul. | `ch4-g1` | 1×1 | nu | 12,000 | 8 | `{n,s}` / `{e,w}` | bandwidth 42,000; powerDraw 900; heat 650; reliability 0.98 | `software,scheduler,parallel` | `ch4-thread-scheduling` |
| `ch4-memory-controller` | Controler de memorie multi-canal | Rol: alimentează nuclee concurente cu debit RAM; compromisul este consumul și costul memoriei dimensionate. | `ch4-g1` | 2×1 | da | 18,000 | 12 | `{n,s}` / `{e,w}` | memory 67,108,864; bandwidth 145,000; powerDraw 2,100; heat 1,500; reliability 0.97 | `memory,bandwidth,server` | `ch4-memory-parallelism` |
| `ch4-gpu-compute` | Accelerator GPGPU | Rol: procesează mii de operații similare în paralel; compromisul este transferul datelor și codul specializat. | `ch4-g2` | 2×2 | da | 42,000 | 30 | `{s}` / `{n,e,w}` | compute 95,000,000; memory 8,388,608; bandwidth 180,000; powerDraw 22,000; heat 17,000; reliability 0.94 | `gpu,gpgpu,accelerator` | `ch4-gpu-compute` |
| `ch4-ssd-array` | Ansamblu SSD | Rol: livrează I/O cu latență mică fără piese mobile; compromisul este prețul pe capacitate și uzura scrierilor. | `ch4-g2` | 2×1 | da | 27,000 | 18 | `{s}` / `{n,e,w}` | memory 67,108,864; bandwidth 160,000; powerDraw 1,800; heat 1,200; reliability 0.97 | `storage,flash,ssd` | `ch4-solid-state-storage` |
| `ch4-flash-cache` | Cache flash distribuit | Rol: absoarbe cereri de citire ale serviciilor; compromisul este coerența copiilor și capacitatea limitată. | `ch4-g2` | 1×2 | da | 16,000 | 11 | `{n,s}` / `{e,w}` | memory 33,554,432; bandwidth 92,000; powerDraw 1,000; heat 700; reliability 0.96 | `storage,flash,cache` | `ch4-solid-state-storage` |
| `ch4-arm-soc` | Nod mobil ARM-like | Rol: servește clienți și sarcini ușoare cu performanță per watt ridicată; compromisul este plafonul de compute per nod față de serverul x86-like. | `ch4-g2` | 1×1 | nu | 9,000 | 5 | `{n,s}` / `{e,w}` | compute 8,500,000; memory 4,194,304; bandwidth 22,000; powerDraw 1,100; heat 650; reliability 0.97 | `mobile,arm,soc,low-power` | `ch4-mobile-soc` |
| `ch4-mobile-gateway` | Gateway de aplicații mobile | Rol: termină conexiuni mobile și adaptează cereri; compromisul este un hop de rețea și stare de sesiune. | `ch4-g2` | 1×2 | da | 14,000 | 9 | `{s}` / `{n,e,w}` | compute 7,000,000; bandwidth 76,000; powerDraw 1,500; heat 1,000; reliability 0.97 | `mobile,client,network` | `ch4-mobile-services` |
| `ch4-cloud-host` | Gazdă cloud virtualizată | Rol: împarte CPU și RAM între mașini virtuale; compromisul este overhead-ul și zgomotul vecinilor. | `ch4-g3` | 2×2 | da | 55,000 | 39 | `{s}` / `{n,e,w}` | compute 54,000,000; memory 50,331,648; bandwidth 125,000; powerDraw 20,000; heat 15,000; reliability 0.96 | `cloud,virtualization,server` | `ch4-cloud-virtualization` |
| `ch4-container-host` | Gazdă de containere | Rol: rulează servicii izolate cu overhead mic pe același sistem; compromisul este nucleul OS comun. | `ch4-g3` | 2×2 | da | 49,000 | 34 | `{s}` / `{n,e,w}` | compute 52,000,000; memory 41,943,040; bandwidth 118,000; powerDraw 17,000; heat 12,800; reliability 0.96 | `cloud,container,server` | `ch4-containers` |
| `ch4-mapreduce-pool` | Pool MapReduce | Rol: împarte volume mari în map și reduce pe noduri; compromisul este mutarea datelor și latența batch. | `ch4-g3` | 3×2 | da | 68,000 | 48 | `{s}` / `{n,e,w}` | compute 62,000,000; memory 67,108,864; bandwidth 150,000; powerDraw 23,000; heat 17,500; reliability 0.94 | `cloud,big-data,cluster` | `ch4-mapreduce` |
| `ch4-social-frontends` | Noduri sociale și video | Rol: servește feed-uri și segmente video concurente; compromisul este traficul de ieșire și cache-ul fierbinte. | `ch4-g3` | 2×2 | da | 45,000 | 32 | `{s}` / `{n,e,w}` | compute 38,000,000; memory 33,554,432; bandwidth 220,000; powerDraw 16,000; heat 12,000; reliability 0.95 | `cloud,web,video,social` | `ch4-social-video` |
| `ch4-campus-pdu` | PDU de hală cloud | Rol: distribuie și măsoară puterea unei hale; compromisul este infrastructura fixă și pierderile electrice. | `ch4-g3` | 2×1 | da | 30,000 | 21 | `{n,e,s,w}` / `{e,w}` | powerSupply 160,000; bandwidth 24,000; powerDraw 900; heat 650; reliability 0.99 | `facility,power,cloud` | `ch4-campus-grid` |
| `ch4-hot-cold-aisle` | Coridor cald/rece | Rol: separă admisia rece de evacuarea caldă între rack-uri; compromisul este sensibilitatea la goluri și bypass de aer. | `ch4-g3` | 2×2 | da | 34,000 | 24 | `{n,s}` / `—` | cooling 42,000; coolingRadius 4; powerDraw 4,800; heat 700; reliability 0.98 | `facility,cooling,airflow` | `ch4-aisle-containment` |
| `ch4-free-cooling` | Răcire cu aer exterior | Rol: reduce sarcina compresoarelor când clima permite; compromisul este dependența de vreme și filtrare. | `ch4-g3` | 2×2 | da | 39,000 | 27 | `{n,e,s,w}` / `—` | cooling 55,000; coolingRadius 5; powerDraw 3,600; heat 400; reliability 0.95 | `facility,cooling,free-cooling` | `ch4-free-cooling` |
| `ch4-deep-learning-accelerator` | Accelerator de învățare profundă | Rol: antrenează rețele neurale dense cu throughput mare; compromisul este memoria acceleratorului și eficiența slabă la cod serial. | `ch4-g4` | 2×2 | da | 82,000 | 58 | `{s}` / `{n,e,w}` | compute 210,000,000; memory 16,777,216; bandwidth 310,000; powerDraw 38,000; heat 29,000; reliability 0.92 | `accelerator,gpu,deep-learning` | `ch4-deep-learning` |
| `ch4-fpga-service` | Accelerator reconfigurabil FPGA | Rol: accelerează pipeline-uri stabile cu latență previzibilă; compromisul este programarea dificilă și flexibilitatea mai mică decât CPU. | `ch4-g4` | 2×1 | da | 58,000 | 40 | `{n,s}` / `{e,w}` | compute 72,000,000; bandwidth 115,000; powerDraw 12,000; heat 8,800; reliability 0.96 | `accelerator,fpga,low-latency` | `ch4-fpga-acceleration` |
| `ch4-campus-grid` | Grid multi-hală | Rol: extinde campusul prin hale și legături redundante; compromisul este cablarea, pierderile și costul operațional al campusului. | `ch4-g4` | 3×2 | da | 96,000 | 68 | `{n,e,s,w}` / `{n,e,s,w}` | powerSupply 420,000; bandwidth 420,000; powerDraw 4,500; heat 3,200; reliability 0.985 | `facility,cloud,campus,grid` | `ch4-campus-grid` |

## Task-uri — 20

`work` este totalul operațiilor. Proiectele militare sunt refuzabile; perechea civilă are aceleași etape, praguri și dovadă.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages (`id[nume]:work/minCompute/memory`) | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch4-guidance-parallel` | project | Simulare de ghidaj — Apărarea Aeriană | `ch4-g1` | `PARALLEL,CPU,PRECISION` | 1,100,000,000 | 30,000,000 | 16,777,216 | 480 | 78,000 | 280 | 9 | da | aceleași etape ca perechea civilă | `evidence-multicore-scaling` |
| `ch4-climate-parallel` | project | Model climatic — Institutul Meridian | `ch4-g1` | `PARALLEL,CPU,PRECISION` | 1,100,000,000 | 30,000,000 | 16,777,216 | 540 | 77,000 | 280 | 9 | nu | `partition[Împarte domeniul]:150000000/18000000/8388608; solve[Calculează celulele]:800000000/30000000/16777216; validate[Validează]:150000000/22000000/8388608` | `evidence-multicore-scaling` |
| `ch4-thread-benchmark` | experiment | Scalare pe nuclee — Laborator Meridian | `ch4-g1` | `EXPERIMENTAL,PARALLEL,CPU` | 720,000,000 | 28,000,000 | 8,388,608 | 420 | 0 | 300 | 0 | nu | — | `evidence-thread-scaling` |
| `ch4-memory-contention` | experiment | Contenție RAM multi-core — Laborator Meridian | `ch4-g1` | `EXPERIMENTAL,MEMORY,BANDWIDTH` | 650,000,000 | 25,000,000 | 16,777,216 | 420 | 0 | 290 | 0 | nu | — | `evidence-memory-contention` |
| `ch4-gpu-imaging-defense` | project | Reconstrucție imagini — Apărarea Civilă | `ch4-g2` | `GPGPU,PARALLEL,IMAGE` | 1,600,000,000 | 38,000,000 | 16,777,216 | 480 | 92,000 | 340 | 10 | da | aceleași etape ca perechea civilă | `evidence-gpu-throughput` |
| `ch4-gpu-medical-imaging` | project | Imagini medicale — Spitalul Meridian | `ch4-g2` | `GPGPU,PARALLEL,IMAGE` | 1,600,000,000 | 38,000,000 | 16,777,216 | 540 | 91,000 | 340 | 10 | nu | `stage[Încarcă loturi]:200000000/24000000/8388608; kernels[Reconstituie]:1200000000/38000000/16777216; review[Verifică]:200000000/28000000/8388608` | `evidence-gpu-throughput` |
| `ch4-ssd-recovery` | project | Recuperare telemetrie — Apărarea Logistică | `ch4-g2` | `STORAGE,SSD,RECOVERY` | 1,300,000,000 | 32,000,000 | 33,554,432 | 480 | 88,000 | 330 | 10 | da | aceleași etape ca perechea civilă | `evidence-flash-latency` |
| `ch4-hospital-archive` | project | Arhivă clinică — Rețeaua Meridian | `ch4-g2` | `STORAGE,SSD,RECOVERY` | 1,300,000,000 | 32,000,000 | 33,554,432 | 540 | 87,000 | 330 | 10 | nu | `ingest[Preia lotul]:200000000/24000000/16777216; index[Construiește indexul]:900000000/32000000/33554432; verify[Verifică integritatea]:200000000/26000000/16777216` | `evidence-flash-latency` |
| `ch4-mobile-network` | project | Rețea de senzori mobili — Apărarea Civilă | `ch4-g2` | `MOBILE,LOW-POWER,NETWORK` | 900,000,000 | 18,000,000 | 8,388,608 | 480 | 75,000 | 280 | 9 | da | aceleași etape ca perechea civilă | `evidence-mobile-efficiency` |
| `ch4-mobile-health` | project | Telemetrie clinică mobilă — Meridian Care | `ch4-g2` | `MOBILE,LOW-POWER,NETWORK` | 900,000,000 | 18,000,000 | 8,388,608 | 540 | 74,000 | 280 | 9 | nu | `collect[Colectează]:150000000/12000000/4194304; relay[Sincronizează]:600000000/18000000/8388608; audit[Auditează]:150000000/14000000/4194304` | `evidence-mobile-efficiency` |
| `ch4-cloud-migration` | project | Migrare servicii — Agenția de Apărare | `ch4-g3` | `CLOUD,VIRTUALIZATION,UPTIME` | 1,800,000,000 | 42,000,000 | 33,554,432 | 540 | 112,000 | 410 | 11 | da | aceleași etape ca perechea civilă | `evidence-cloud-isolation` |
| `ch4-cloud-billing` | project | Consolidare SaaS — Meridian Online | `ch4-g3` | `CLOUD,VIRTUALIZATION,UPTIME` | 1,800,000,000 | 42,000,000 | 33,554,432 | 600 | 111,000 | 410 | 11 | nu | `inventory[Inventariază]:300000000/32000000/16777216; migrate[Migrează]:1200000000/42000000/33554432; certify[Certifică]:300000000/34000000/16777216` | `evidence-cloud-isolation` |
| `ch4-mapreduce-intel` | project | Agregare imagini satelitare — Apărarea Aeriană | `ch4-g3` | `BIG-DATA,MAPREDUCE,PARALLEL` | 2,100,000,000 | 48,000,000 | 67,108,864 | 600 | 125,000 | 450 | 12 | da | aceleași etape ca perechea civilă | `evidence-mapreduce-scale` |
| `ch4-social-analytics` | project | Analiză socială — Meridian Media | `ch4-g3` | `BIG-DATA,MAPREDUCE,PARALLEL` | 2,100,000,000 | 48,000,000 | 67,108,864 | 660 | 124,000 | 450 | 12 | nu | `map[Împarte și transformă]:350000000/36000000/33554432; shuffle[Mută datele]:1400000000/48000000/67108864; reduce[Agregă]:350000000/38000000/33554432` | `evidence-mapreduce-scale` |
| `ch4-video-edge-service` | service | Livrare video — Meridian Stream | `ch4-g3` | `VIDEO,CLIENT,NETWORK,UPTIME` | 1,500,000,000 | 36,000,000 | 33,554,432 | `null` | 105,000 | 390 | 10 | nu | — | `evidence-video-delivery` |
| `ch4-energy-audit` | project | Audit energetic de campus — Meridian Utilities | `ch4-g3` | `FACILITY,PUE,ENERGY` | 980,000,000 | 25,000,000 | 8,388,608 | 540 | 95,000 | 350 | 10 | nu | `meter[Măsoară IT și instalații]:180000000/16000000/4194304; tune[Reglează aerul]:620000000/25000000/8388608; report[Calculează PUE]:180000000/18000000/4194304` | `evidence-pue-efficiency` |
| `ch4-deep-learning-defense` | project | Recunoaștere imagini — Apărarea Aeriană | `ch4-g4` | `DEEP-LEARNING,GPU,TRAINING` | 2,800,000,000 | 75,000,000 | 67,108,864 | 600 | 165,000 | 590 | 13 | da | aceleași etape ca perechea civilă | `evidence-deep-learning-win` |
| `ch4-deep-learning-research` | project | Clasificare imagini — Universitatea Meridian | `ch4-g4` | `DEEP-LEARNING,GPU,TRAINING` | 2,800,000,000 | 75,000,000 | 67,108,864 | 660 | 164,000 | 590 | 13 | nu | `prepare[Pregătește setul]:400000000/52000000/33554432; train[Antrenează rețeaua]:2000000000/75000000/67108864; validate[Validează modelul]:400000000/56000000/33554432` | `evidence-deep-learning-win` |
| `ch4-mining-volatility` | service | Pool de calcul cripto — Meridian Exchange | `ch4-g4` | `CRYPTO,EVENT-DRIVEN,GPU,RISK` | 2,200,000,000 | 68,000,000 | 33,554,432 | `null` | 155,000 | 550 | 0 | nu | — | `evidence-mining-stability` |
| `ch4-carbon-response` | project | Răspuns la tarif energetic și carbon — Meridian Utilities | `ch4-g4` | `ENERGY,CARBON,CLOUD` | 1,700,000,000 | 44,000,000 | 33,554,432 | 600 | 132,000 | 480 | 12 | nu | `forecast[Estimează sarcina]:300000000/34000000/16777216; shift[Mută batch-urile]:1100000000/44000000/33554432; verify[Verifică SLA]:300000000/36000000/16777216` | `evidence-carbon-response` |

Perechi militare/civile: `ch4-guidance-parallel` ↔ `ch4-climate-parallel`; `ch4-gpu-imaging-defense` ↔ `ch4-gpu-medical-imaging`; `ch4-ssd-recovery` ↔ `ch4-hospital-archive`; `ch4-mobile-network` ↔ `ch4-mobile-health`; `ch4-cloud-migration` ↔ `ch4-cloud-billing`; `ch4-mapreduce-intel` ↔ `ch4-social-analytics`; `ch4-deep-learning-defense` ↔ `ch4-deep-learning-research`. Fiecare pereche acordă exact aceeași dovadă și folosește aceleași etape și praguri.

## Research — 26 de noduri, doi arbori

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch4-multicore-scheduling` | hardware | Planificare multi-core | Deblochează CPU multi-core pentru fire paralele. | `ch4-g1` | `unlockModule:ch4-multicore-cpu` | 175 | 7,000 | 96 | — | 1.00 | — | `evidence-multicore-scaling` |
| `ch4-thread-scheduling` | software | Fire concurente | Distribuie taskuri independente pe nuclee. | `ch4-g1` | `unlockModule:ch4-thread-scheduler` | 160 | 6,500 | 92 | `ch4-multicore-scheduling` | 0.95 | — | `evidence-thread-scaling` |
| `ch4-memory-parallelism` | hardware | Memorie multi-canal | Deblochează controlerul cu debit susținut mai mare. | `ch4-g1` | `unlockModule:ch4-memory-controller` | 170 | 6,800 | 94 | `ch4-multicore-scheduling` | 0.95 | — | `evidence-memory-contention` |
| `ch4-serial-fraction` | software | Profilarea porțiunii seriale | Identifică partea care limitează accelerarea prin nuclee. | `ch4-g1` | `modStat:tag:parallel/compute/×1.10` | 155 | 6,200 | 90 | `ch4-thread-scheduling` | 1.00 | — | `evidence-thread-scaling` |
| `ch4-power-wall-governor` | hardware | Guvernator termic de frecvență | Reduce throttling-ul prin limite de putere măsurate. | `ch4-g1` | `modStat:tag:cpu/reliability/×1.08` | 165 | 6,600 | 92 | `ch4-memory-parallelism` | 0.90 | — | `evidence-multicore-scaling` |
| `ch4-vectorization` | software | Vectorizare SIMD | Aplică aceeași instrucțiune mai multor valori. | `ch4-g1` | `modStat:tag:cpu/compute/×1.12` | 180 | 7,200 | 98 | `ch4-serial-fraction` | 0.90 | — | `evidence-thread-scaling` |
| `ch4-gpu-compute` | hardware | Model de programare GPGPU | Deblochează acceleratorul general GPU. | `ch4-g2` | `unlockModule:ch4-gpu-compute` | 210 | 8,500 | 108 | `ch4-vectorization` | 0.90 | — | `evidence-gpu-throughput` |
| `ch4-kernel-batching` | software | Gruparea kernelurilor | Amortizează transferul gazdă–GPU pentru loturi mari. | `ch4-g2` | `modStat:tag:gpu/bandwidth/×1.16` | 190 | 7,600 | 102 | `ch4-gpu-compute` | 1.00 | — | `evidence-gpu-throughput` |
| `ch4-solid-state-storage` | hardware | Stocare flash și SSD | Deblochează SSD cu latență mică. | `ch4-g2` | `unlockModule:ch4-ssd-array; unlockModule:ch4-flash-cache` | 185 | 7,400 | 100 | `ch4-memory-parallelism` | 0.95 | — | `evidence-flash-latency` |
| `ch4-mobile-soc` | hardware | SoC mobil eficient | Deblochează client ARM-like cu consum mic per nod. | `ch4-g2` | `unlockModule:ch4-arm-soc` | 180 | 7,200 | 98 | `ch4-power-wall-governor` | 1.00 | — | `evidence-mobile-efficiency` |
| `ch4-mobile-services` | software | Backend pentru clienți mobili | Deblochează gateway pentru sesiuni și cereri mobile. | `ch4-g2` | `unlockModule:ch4-mobile-gateway` | 195 | 7,800 | 104 | `ch4-mobile-soc` | 1.00 | — | `evidence-mobile-efficiency` |
| `ch4-cloud-virtualization` | software | Cloud și virtualizare elastică | Deblochează gazde multi-tenant consolidate. | `ch4-g3` | `unlockModule:ch4-cloud-host` | 230 | 9,200 | 116 | `ch4-solid-state-storage` | 0.95 | — | `evidence-cloud-isolation` |
| `ch4-containers` | software | Izolare prin containere | Împachetează servicii cu overhead redus și OS comun. | `ch4-g3` | `unlockModule:ch4-container-host` | 220 | 8,800 | 112 | `ch4-cloud-virtualization` | 1.00 | — | `evidence-cloud-isolation` |
| `ch4-mapreduce` | software | MapReduce la scară | Împarte procesarea batch și mută calculul lângă date. | `ch4-g3` | `unlockModule:ch4-mapreduce-pool` | 240 | 9,600 | 120 | `ch4-cloud-virtualization` | 0.95 | — | `evidence-mapreduce-scale` |
| `ch4-social-video` | software | Frontend social și streaming | Deblochează servere pentru feed și segmente video. | `ch4-g3` | `unlockModule:ch4-social-frontends` | 225 | 9,000 | 114 | `ch4-containers` | 1.00 | — | `evidence-video-delivery` |
| `ch4-campus-grid` | hardware | Distribuție de campus multi-hală | Deblochează PDU și grid de campus. | `ch4-g3` | `unlockModule:ch4-campus-pdu; unlockModule:ch4-campus-grid` | 250 | 10,000 | 124 | `ch4-cloud-virtualization` | 1.00 | — | `evidence-campus-throughput` |
| `ch4-aisle-containment` | hardware | Coridoare cald/rece | Deblochează separarea fluxurilor între rânduri. | `ch4-g3` | `unlockModule:ch4-hot-cold-aisle` | 215 | 8,600 | 110 | `ch4-campus-grid` | 1.00 | — | `evidence-pue-efficiency` |
| `ch4-free-cooling` | hardware | Free cooling | Deblochează răcirea cu aer exterior când condițiile o permit. | `ch4-g3` | `unlockModule:ch4-free-cooling` | 235 | 9,400 | 118 | `ch4-aisle-containment` | 0.95 | — | `evidence-pue-efficiency` |
| `ch4-pue-telemetry` | software | Telemetrie PUE | Compară energia totală a facilității cu energia IT. | `ch4-g3` | `modStat:tag:facility/cooling/×1.08` | 205 | 8,200 | 108 | `ch4-aisle-containment` | 1.00 | — | `evidence-pue-efficiency` |
| `ch4-dynamic-placement` | software | Plasare dinamică de sarcină | Mută joburi spre capacitate rece și disponibilă. | `ch4-g3` | `modStat:tag:cloud/reliability/×1.10` | 245 | 9,800 | 122 | `ch4-mapreduce` | 1.00 | — | `evidence-campus-throughput` |
| `ch4-dvfs` | hardware | Frecvență și tensiune dinamice | Economisește energie la sarcini scurte sau ușoare. | `ch4-g3` | `modStat:tag:cpu/powerDraw/×0.90` | 220 | 8,800 | 112 | `ch4-power-wall-governor` | 0.90 | — | `evidence-mobile-efficiency` |
| `ch4-deep-learning` | hardware | Prime accelerări deep learning | Deblochează acceleratorul pentru antrenare neurală densă. | `ch4-g4` | `unlockModule:ch4-deep-learning-accelerator` | 285 | 11,400 | 136 | `ch4-gpu-compute` | 0.85 | — | `evidence-deep-learning-win` |
| `ch4-fpga-acceleration` | hardware | Pipeline FPGA | Deblochează accelerator reconfigurabil pentru fluxuri stabile. | `ch4-g4` | `unlockModule:ch4-fpga-service` | 270 | 10,800 | 132 | `ch4-vectorization` | 0.90 | `ch4-specialist` | `evidence-fpga-latency` |
| `ch4-energy-aware-scheduler` | software | Planificare după energie și carbon | Amână batch-uri flexibile la preț sau intensitate carbon mare. | `ch4-g4` | `modStat:tag:cloud/powerDraw/×0.88` | 260 | 10,400 | 128 | `ch4-dynamic-placement` | 1.00 | — | `evidence-carbon-response` |
| `ch4-crypto-pool` | software | Pool de mining cripto | Deblochează serviciu de calcul cu venit dependent de piață și energie. | `ch4-g4` | `modStat:tag:gpu/compute/×1.08` | 255 | 10,200 | 126 | `ch4-gpu-compute` | 1.00 | `ch4-specialist` | `evidence-mining-stability` |
| `ch4-deep-learning-pipeline` | software | Pipeline de date pentru învățare | Pregătește seturi și mini-loturi pentru accelerator. | `ch4-g4` | `modStat:tag:accelerator/bandwidth/×1.14` | 280 | 11,200 | 134 | `ch4-deep-learning` | 0.95 | — | `evidence-deep-learning-win` |

## Evenimente — 9

| id | nume | descriere | ani / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch4-multicore-adoption` | Nuclee în loc de megaherți | Frecvența stagnează, iar aplicațiile paralele primesc cerere. | 2005–2007 / `{from: ch4-g1, to: ch4-g1}` | 2 | `researchData +24; tempModStat(tag:cpu,compute,×1.10,80s)` | — |
| `ch4-data-center-expansion` | Extindere hyperscale | Traficul și serviciile online cer mai multă capacitate de campus. | 2007–2009 / `{from: ch4-g1, to: ch4-g2}` | 2 | `cash +8,000; researchData +18` | — |
| `ch4-financial-crisis` | Criză financiară globală | Creditul se scumpește și proiectele enterprise întârzie. | 2008–2009 / `{from: ch4-g1, to: ch4-g2}` | 1 | `cash -12,000; reputation -1` | — |
| `ch4-mobile-boom` | Valul smartphone | Clienții mobili cresc traficul și cer servicii eficiente energetic. | 2010–2012 / `{from: ch4-g2, to: ch4-g3}` | 2 | `cash +7,000; researchData +20` | — |
| `ch4-cloud-demand` | Cerere de cloud elastic | Clientul poate adăuga și retrage capacitate virtuală rapid. | 2011–2013 / `{from: ch4-g2, to: ch4-g3}` | 2 | `tempModStat(tag:cloud,bandwidth,×1.15,90s); researchData +18` | — |
| `ch4-energy-price-spike` | Salt al prețului energiei | Costul operării crește, iar sarcinile cu marjă mică devin riscante. | 2013–2015 / `{from: ch4-g3, to: ch4-g3}` | 2 | `cash -10,000; tempModStat(tag:facility,powerDraw,×1.18,100s)` | — |
| `ch4-deep-learning-breakthrough` | Rezultat deep learning | Un câștig vizibil de clasificare atrage seturi de date și granturi. | 2012–2015 / `{from: ch4-g3, to: ch4-g3}` | 2 | `researchData +35; reputation +2` | — |
| `ch4-crypto-volatility` | Volatilitatea miningului cripto | Venitul pool-urilor urcă sau coboară odată cu recompensa și prețul, în timp ce energia se plătește continuu. | 2016–2018 / `{from: ch4-g4, to: ch4-g4}` | 2 | `tempModStat(tag:gpu,compute,×1.12,75s); cash -6,000` | — |
| `ch4-carbon-policy` | Tarif de carbon și restricții energetice | Intensitatea carbonului și tarifele pun presiune pe campus; planificarea flexibilă ajută. | 2018–2019 / `{from: ch4-g4, to: ch4-g4}` | 1 | `cash -14,000; researchData +24` | — |

## Tranziții de generație

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch4-g1 → ch4-g2` | `ch4-thread-scheduling`, `ch4-memory-parallelism`, `ch4-vectorization` | Peak ≥85,000,000 FLOP/s; Sustained 300s; model paralel + test de contenție RAM | 170,000 | 25 | CPU multi-core, scheduler, RAM, rețea și rack Ch3 | `ch3-smp-server` ca host multi-core; `ch3-3d-gpu` pentru randare, fără compute general | servere single-core fără profil termic și RAM multi-canal |
| `ch4-g2 → ch4-g3` | `ch4-gpu-compute`, `ch4-solid-state-storage`, `ch4-mobile-services` | Peak ≥160,000,000 FLOP/s; Sustained 360s; kernel GPU + I/O SSD + client mobil | 245,000 | 28 | CPU multi-core, GPU, SSD, noduri mobile și gateway | `ch4-gpu-compute` ca accelerator de randare; `ch3-virtualization-host` ca host cloud inițial | diskuri rotative pentru cache fierbinte și noduri fără paralelism |
| `ch4-g3 → ch4-g4` | `ch4-cloud-virtualization`, `ch4-mapreduce`, `ch4-campus-grid`, `ch4-pue-telemetry` | Peak ≥260,000,000 FLOP/s; Sustained 420s; MapReduce + serviciu video + PUE în limite | 340,000 | 32 | campus, cloud host, containere, SSD, gateway mobil, coridoare și răcire | `ch4-mapreduce-pool` ca worker batch; GPU GPGPU la deep learning după retrofit software | rack-uri singulare fără redundanță de hală și servere cu PUE negestionat |
| `ch4-g4 → ch5-g1` | `ch4-deep-learning`, `ch4-fpga-acceleration`, `ch4-energy-aware-scheduler`, `ch4-deep-learning-pipeline` | Peak ≥520,000,000 FLOP/s; Sustained 480s; antrenare + inferență + task cloud sub plafon energetic | 520,000 | 38 | campus multi-hală, CPU multi-core, GPU, FPGA, SSD și hosturi cloud | `ch4-deep-learning-accelerator` ca worker pentru modele noi; `ch4-fpga-service` pentru pipeline stabil | acceleratoare fără memorie/debit suficient și pool-uri de mining fără eficiență energetică |

## Enciclopedie — 25 intrări

| termen | tooltip (1 linie) | detaliu ingineresc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Power wall | Plafonul la care frecvența suplimentară cere prea multă putere. | Tensiunea și densitatea termică fac scumpă creșterea continuă a ceasului. Industria mută câștigul spre paralelism și eficiență. | putere dinamică ≈ C·V²·f |
| Multi-core | CPU cu mai multe nuclee de execuție. | Nucleele pot rula fire independente simultan. Firele seriale și sincronizarea limitează accelerarea. | accelerare ≤ nuclee utilizabile |
| Paralelism | Împărțirea unei lucrări în părți executabile simultan. | Partițiile trebuie să aibă suficientă muncă independentă. Comunicarea și secțiunile seriale reduc câștigul. | Legea lui Amdahl |
| Fire de execuție | Fluxuri de instrucțiuni planificate de sistem. | Firele pot partaja procesul și datele. Accesul concurent cere sincronizare pentru rezultate corecte. | — |
| SIMD / vectorizare | O instrucțiune operează simultan asupra mai multor valori. | Vectorizarea accelerează bucle regulate cu date aliniate. Ramificațiile și datele neregulate pot lăsa lane-uri inactive. | debit ≈ lane-uri × ceas |
| GPGPU | Folosirea GPU-ului pentru calcule generale. | Multe nuclee mici execută același kernel pe seturi ample de date. Transferurile și ramificațiile divergente pot anula câștigul. | throughput, nu latență minimă |
| CUDA-like | Model de programare pentru lansarea kernelurilor GPU. | Codul definește blocuri și fire care rulează pe accelerator. Modelul și toolchain-ul pot lega software-ul de o platformă. | — |
| Transfer gazdă–GPU | Copierea datelor între RAM și memoria acceleratorului. | Un accelerator rapid poate sta inactiv dacă loturile sunt mici. Batch-urile mari amortizează latența copierii. | — |
| SSD | Stocare flash cu acces fără rotație mecanică. | Latența aleatorie scade față de discurile rotative. Scrierile repetate consumă celule, iar capacitatea rămâne costisitoare. | latență ≪ HDD, în general |
| NAND flash | Memorie nevolatilă folosită de SSD și telefoane. | Datele persistă fără alimentare, dar blocurile sunt șterse înainte de rescriere. Controlerul redistribuie scrierile și corectează erorile. | — |
| SoC mobil | Sistem integrat pe un singur cip pentru dispozitive compacte. | CPU, GPU, controlere și radio împart bugetul termic. Designul optimizează energia per sarcină și autonomia. | performanță / watt |
| ARM-like | Familie de procesoare folosită frecvent în dispozitive cu consum redus. | Setul de instrucțiuni și implementările diferă de serverele x86-like. În joc, SoC-ul mobil e eficient per watt, dar oferă mai puțin compute per nod. | comparație de profil, nu echivalență ISA |
| Performanță per watt | Munca efectuată pentru fiecare unitate de putere. | Măsurarea ajută la compararea nodurilor și a costului operațional. Un nod eficient poate avea totuși throughput absolut mai mic. | work / W |
| Hyperscale | Operare de centre de date foarte mari, repetabile. | Designul folosește șabloane, automatizare și flote de servere. Întreținerea și alimentarea devin probleme de campus. | — |
| PUE | Raport între energia totală a facilității și energia echipamentului IT. | Valoarea mai mică indică mai puțin overhead al instalației pentru același IT. PUE nu măsoară utilitatea muncii și nu arată singur sursa energiei. | PUE = energie totală / energie IT |
| Free cooling | Răcire care folosește aer exterior sau condiții ambientale favorabile. | În perioade potrivite scade energia compresoarelor. Umiditatea, praful și temperatura limitează utilizarea. | — |
| Coridor cald/rece | Aranjare care separă admisia rece de evacuarea serverelor. | Conținerea previne amestecarea aerului și bypass-ul. Ușile lipsă sau golurile dintre rack-uri reduc eficiența reală. | — |
| Virtualizare | Rulare de mașini virtuale izolate pe aceeași gazdă. | Hypervisorul alocă CPU, RAM și I/O mai multor sisteme. Consolidarea crește utilizarea, cu overhead și domeniu comun de defect. | — |
| Container | Ambalaj de aplicație izolat prin mecanismele aceluiași OS. | Containerele pornesc și se mută ușor, cu overhead mic. Kernelul comun oferă o limită de izolare diferită de cea a unei VM. | — |
| Cloud elastic | Capacitate de calcul alocată la cerere prin servicii. | Clienții pot scala fără să cumpere fiecare server. Utilizarea variabilă, rețeaua și costurile recurente trebuie urmărite. | — |
| MapReduce | Model batch cu etape map și reduce distribuite. | Map transformă partiții de intrare, iar reduce combină rezultatele. Mutarea datelor și shuffle-ul pot domina calculul. | map → shuffle → reduce |
| Big data | Seturi de date prea mari sau variate pentru o singură mașină convenabilă. | Partiționarea permite procesarea în cluster și tolerarea unor defecte. Datele duplicate și I/O-ul cresc costul. | — |
| Client mobil | Aplicație pe telefon care cere date de la servicii la distanță. | Clientul are radio intermitent, baterie și latență variabilă. Gateway-ul și cache-ul reduc round-trip-urile, dar cer consistență. | — |
| Streaming video | Livrare de segmente media către mulți clienți concurenți. | Cache-urile apropie segmentele de spectatori și reduc traficul originului. Vârfurile cer bandwidth și capacitate de ieșire. | — |
| Deep learning | Antrenarea rețelelor neurale cu multe straturi și date. | Acceleratoarele permit loturi dense și calcule matriciale ample. În capitol, câștigurile devin vizibile în jurul rezultatelor de clasificare din 2012, fără a elimina costul datelor și energiei. | — |

## Repere istorice pentru verificare

| Reper | Sursă |
|---|---|
| CUDA și calcul general pe GPU | [NVIDIA — CUDA Programming Guide, Introduction](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/introduction.html) |
| Modelul MapReduce | [Google Research — MapReduce: Simplified Data Processing on Large Clusters](https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/) |
| Definiția și limitele metricii PUE | [Uptime Institute — Data Center PUEs Flat Since 2013](https://journal.uptimeinstitute.com/data-center-pues-flat-since-2013/) |
| Primul reper notabil deep learning/ImageNet | [NeurIPS — ImageNet Classification with Deep Convolutional Neural Networks](https://papers.nips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html) |

## Pacing check — primele 30 de minute ale capitolului la 1×

Intrare după `ch3-g4`: blueprint de rack, host virtual, SAN și PDU disponibile; profil orientativ `$145,000`, reputație 24, compute susținut 42,000,000 FLOP/s, 16,777,216 cuvinte. Primul proiect de 1,100,000,000 operații are circa 26 s compute ideal la pragul de 42 MFLOP/s; nu e rezolvat de frecvență singură dacă modelul rămâne serial. Primul blocaj intenționat apare în jurul minutului 2: un test cu fire puține arată plafonul serial, apoi benchmarkul paralel scoate la iveală debitul RAM și căldura multi-core.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; simulare ghidaj sau model climatic | Pornește proiectul ales; perechea militară/civilă dă aceeași dovadă de scalare multi-core. |
| 0:45–2:00 | Se deschid planificatorul de fire și profilarea serială | Alege nuclee, memorie sau profilare; verifică dacă workload-ul are paralelism real. |
| ~2:00 | Primul blocaj de porțiune serială | Fire suplimentare nu reduc etapa serială; vectorizează ori profilază înainte să cumperi compute. |
| 2:00–5:00 | G1: CPU multi-core și contenție RAM | Compară scalarea firelor cu debitul controlerului; finalizează benchmarkul de memorie. |
| 5:00–8:00 | G1: vectorizare și guvernator termic | Alege throughput sau eficiență susținută; frecvența mai mare adaugă putere și căldură. |
| 8:00–11:00 | G1: scalare și proiect paralel | Rulează a doua pereche de benchmark; investește în software când hardware-ul stă fără fire utile. |
| 11:00–12:00 | Tranziție G1→G2 | Certifică profilul CPU și pragul de debit; pregătește taskuri GPU și flash. |
| 12:00–15:00 | G2: accelerator GPGPU | Alege kernel GPU pentru lucru regulat sau CPU pentru cod serial; transferul datelor contează. |
| 15:00–18:00 | G2: SSD și cache flash | Mută I/O aleatoriu pe flash; acceptă cost mai mare și urmărește scrierile. |
| 18:00–21:00 | G2: SoC mobil și gateway | Compară noduri eficiente per watt cu servere x86-like cu throughput per nod mai mare. |
| 21:00–24:00 | G2: servicii mobile și cerere de cloud | Rulează taskul de telemetrie; păstrează compute local modest și dimensionează backend-ul pentru vârf. |
| 24:00–27:00 | G2: migrare și pregătire pentru cloud | Consolidează hostul de test; verifică izolare, memorie și risc de noisy neighbor. |
| 27:00–29:00 | G2: pregătire pentru G3, MapReduce și campus | Planifică datele aproape de compute și extinderea din rack spre hale. |
| 29:00–30:00 | Tranziție G2→G3 | Certifică workload GPU + SSD + client mobil; deschide cloudul elastic și infrastructura multi-hală. |

Ritm transversal: între repere apare un rezultat, o ofertă, un eveniment sau o decizie de research la cel mult 60–75 s. Niciun interval nu depășește 90 s fără diagnostic sau decizie cu efect asupra configurației, arhitecturii ori finanțării.
