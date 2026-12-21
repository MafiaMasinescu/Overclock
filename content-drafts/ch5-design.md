# Cap. 5 — The AI Compute Era (2020–2031)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | ID-urile campaniei: `ch5-g1` (2020–2023), `ch5-g2` (2024–2026), `ch5-g3` (2027–2029), `ch5-g4` (2030–2031). Toate modulele au `chapter: 5`; taskurile folosesc `eraRange` cu `from` și `to` egale cu generația din tabel. |
| Unități | Costuri și plăți în USD de gameplay; `compute` FLOP/s, `work` operații, `memory` cuvinte; putere, consum, căldură și răcire în W. `upkeepPerMin` este per minut de joc. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; laturile sunt ale modulului nerotit. `—` înseamnă listă goală. |
| Colecții și valori opționale | Tagurile și prerequisites separate prin virgule devin array-uri; efectele separate prin `;` devin `effects`. `—` la `unlockedBy` înseamnă `null`; câmpurile de evidence sunt omitibile unde nu se aplică. |
| Chei text | Numele și descrierile din tabele devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*` și `era.*`. |
| Simplificare de simulare | Compute și memoria sunt unități normalizate de gameplay, nu specificații de produs. Training-ul valorifică throughput susținut, memorie și fabric; inferența valorifică latența și multe joburi mici. Taskurile declară workload-ul compatibil. |
| Evenimente și tranziții | Evenimentele sunt automate, conform `EventDef`; tranzițiile sunt cerințe de campanie. Clienții sunt laboratoare fictive, iar controalele de export sunt evenimente inspirate de restricții istorice, fără a modela jurisdicții reale. |

## Module — 18

Fiecare modul declară rolul și compromisul. G1 construiește noduri AI; G2 mută accentul pe memoria HBM și țesătura de cluster; G3 introduce infrastructură pentru putere și răcire densă; G4 integrează chipleturi și fabric multi-cluster.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch5-ai-gpu-node` | Nod GPU pentru AI | Rol: rulează matrici dense de training; compromisul este cererea mare de putere și eficiența slabă la cod serial. | `ch5-g1` | 2×2 | da | 118,000 | 82 | `{s}` / `{n,e,w}` | compute 310,000,000; memory 16,777,216; bandwidth 420,000; powerDraw 52,000; heat 40,000; reliability 0.92 | `gpu,ai,training,accelerator` | `ch5-gpu-training` |
| `ch5-hbm-stack` | Stivă de memorie HBM | Rol: hrănește acceleratorul cu debit local ridicat; compromisul este capacitatea redusă și aprovizionarea scumpă. | `ch5-g1` | 1×2 | da | 72,000 | 51 | `{s}` / `{n,e,w}` | memory 33,554,432; bandwidth 560,000; powerDraw 8,000; heat 5,800; reliability 0.94 | `memory,hbm,bandwidth` | `ch5-hbm-basics` |
| `ch5-host-cpu` | Gazdă CPU pentru cluster | Rol: pregătește datele și coordonează joburi; compromisul este că nu egalează throughput-ul acceleratorului. | `ch5-g1` | 2×2 | da | 54,000 | 38 | `{s}` / `{n,e,w}` | compute 68,000,000; memory 67,108,864; bandwidth 190,000; powerDraw 24,000; heat 18,000; reliability 0.96 | `cpu,host,cluster` | `ch5-data-pipeline` |
| `ch5-inference-edge` | Nod de inferență eficient | Rol: servește multe cereri mici cu latență controlată; compromisul este debitul de training redus. | `ch5-g1` | 1×2 | da | 38,000 | 25 | `{s}` / `{n,e,w}` | compute 82,000,000; memory 8,388,608; bandwidth 125,000; powerDraw 13,000; heat 9,500; reliability 0.97 | `inference,low-latency,accelerator` | `ch5-inference-serving` |
| `ch5-systolic-array` | Accelerator cu matrice sistolică | Rol: mută date regulat prin unități matriceale; compromisul este flexibilitatea redusă la workload-uri neregulate. | `ch5-g2` | 2×2 | da | 126,000 | 88 | `{s}` / `{n,e,w}` | compute 360,000,000; memory 16,777,216; bandwidth 390,000; powerDraw 47,000; heat 36,000; reliability 0.94 | `accelerator,systolic,training` | `ch5-systolic-design` |
| `ch5-hbm3-stack` | Stivă HBM de generație nouă | Rol: crește debitul lângă GPU; compromisul este constrângerea de capacitate și dependența de ambalare avansată. | `ch5-g2` | 1×2 | da | 88,000 | 62 | `{s}` / `{n,e,w}` | memory 50,331,648; bandwidth 760,000; powerDraw 10,000; heat 7,200; reliability 0.93 | `memory,hbm,advanced-package` | `ch5-hbm-supply` |
| `ch5-fabric-switch` | Comutator fabric de cluster | Rol: leagă acceleratoarele cu debit mare; compromisul este costul, energia și congestia la oversubscription. | `ch5-g2` | 2×2 | da | 94,000 | 66 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 620,000; powerDraw 12,000; heat 8,500; reliability 0.96 | `network,fabric,cluster` | `ch5-fabric-topology` |
| `ch5-dpu` | DPU pentru trafic AI | Rol: descarcă rețeaua și mutarea datelor de pe CPU; compromisul este complexitatea software și costul pe nod. | `ch5-g2` | 1×2 | da | 42,000 | 29 | `{s}` / `{n,e,w}` | compute 25,000,000; bandwidth 260,000; powerDraw 9,000; heat 6,500; reliability 0.96 | `network,dpu,offload` | `ch5-network-offload` |
| `ch5-direct-liquid-cooling` | Răcire directă la cip | Rol: extrage căldura din plăci dense prin lichid; compromisul este instalația hidraulică și riscul de scurgere. | `ch5-g2` | 2×2 | da | 78,000 | 55 | `{n,e,s,w}` / `—` | cooling 125,000; coolingRadius 3; powerDraw 7,500; heat 900; reliability 0.97 | `cooling,liquid,direct-to-chip` | `ch5-direct-liquid` |
| `ch5-inference-cache` | Cache de prompt și stare | Rol: evită recalcularea contextelor repetate; compromisul este memoria ocupată și invalidarea intrărilor. | `ch5-g2` | 2×1 | da | 45,000 | 31 | `{s}` / `{n,e,w}` | memory 67,108,864; bandwidth 210,000; powerDraw 4,800; heat 3,500; reliability 0.96 | `inference,cache,memory` | `ch5-kv-cache` |
| `ch5-immersion-tank` | Baie de răcire prin imersie | Rol: răcește direct echipamente compatibile în lichid dielectric; compromisul este service-ul mai lent și schimbarea completă a fluxului operațional. | `ch5-g3` | 3×2 | da | 112,000 | 79 | `{n,e,s,w}` / `—` | cooling 210,000; coolingRadius 4; powerDraw 10,000; heat 1,200; reliability 0.96 | `cooling,liquid,immersion` | `ch5-immersion-cooling` |
| `ch5-campus-substation` | Substație de campus | Rol: distribuie alimentarea unei hale AI; compromisul este investiția fixă și dependența de racordul la rețea. | `ch5-g3` | 3×2 | da | 155,000 | 110 | `{n,e,s,w}` / `{e,w}` | powerSupply 680,000; bandwidth 95,000; powerDraw 5,500; heat 4,000; reliability 0.985 | `facility,power,grid` | `ch5-grid-capacity` |
| `ch5-onsite-generation` | Generator local cu stocare | Rol: acoperă vârfuri și întârzieri ale racordului; compromisul este costul, emisiile și combustibilul/stocarea. | `ch5-g3` | 2×2 | da | 132,000 | 96 | `{n,e,s,w}` / `{e,w}` | powerSupply 260,000; powerDraw 4,000; heat 3,000; reliability 0.94 | `facility,power,generation` | `ch5-onsite-power` |
| `ch5-water-reclaim` | Tratare și recirculare apă | Rol: reduce consumul net al campusului; compromisul este pomparea, tratarea și costul capital. | `ch5-g3` | 2×2 | da | 83,000 | 59 | `{n,e,s,w}` / `—` | cooling 75,000; coolingRadius 5; powerDraw 5,200; heat 700; reliability 0.97 | `facility,water,cooling` | `ch5-water-reuse` |
| `ch5-chiplet-accelerator` | Accelerator modular pe chipleturi | Rol: combină compute și I/O în chipleturi; compromisul este latența legăturilor package și randamentul asamblării. | `ch5-g3` | 2×2 | da | 148,000 | 104 | `{s}` / `{n,e,w}` | compute 430,000,000; memory 25,165,824; bandwidth 540,000; powerDraw 58,000; heat 44,000; reliability 0.93 | `chiplet,accelerator,packaging` | `ch5-chiplet-package` |
| `ch5-advanced-package` | Interposer și ambalare avansată | Rol: leagă logică și HBM cu conexiuni dense; compromisul este capacitatea limitată a liniilor de packaging. | `ch5-g3` | 2×2 | da | 102,000 | 73 | `{s}` / `{n,e,w}` | bandwidth 480,000; powerDraw 6,500; heat 4,600; reliability 0.94 | `packaging,interposer,hbm` | `ch5-advanced-packaging` |
| `ch5-cluster-fabric` | Fabric multi-cluster | Rol: unește clustere în domenii de calcul coordonate; compromisul este traficul colectiv, latența și suprafața de defect. | `ch5-g4` | 3×2 | da | 188,000 | 132 | `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 1,100,000; powerDraw 21,000; heat 15,000; reliability 0.95 | `network,fabric,multicluster` | `ch5-multicluster-fabric` |
| `ch5-grid-dispatch` | Dispecerat energetic AI | Rol: echilibrează alimentarea între clustere și surse locale; compromisul este compute-ul pierdut prin headroom de rezervă. | `ch5-g4` | 2×2 | da | 116,000 | 82 | `{n,e,s,w}` / `{n,e,s,w}` | powerSupply 920,000; bandwidth 180,000; powerDraw 7,000; heat 5,000; reliability 0.98 | `facility,power,orchestration` | `ch5-grid-orchestration` |

## Task-uri — 20

Proiectele militare sunt refuzabile; fiecare are pereche civilă cu aceleași etape, praguri și dovezi. Training-ul testează durată, memorie și fabric; inferența testează latență și concurență.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | stages / evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `ch5-gpu-training-mil` | military | Antrenare de clasificator — Closed AI | `ch5-g1` | `training,gpu,military` | 18,000,000,000 | 220,000,000 | 16,777,216 | 150 | 145,000 | 34 | 2 | sustained 90s; `evidence:training-stability` |
| `ch5-gpu-training-civ` | civil | Model climatic regional — Institutul Meridian | `ch5-g1` | `training,gpu,climate` | 18,000,000,000 | 220,000,000 | 16,777,216 | 150 | 145,000 | 34 | 2 | sustained 90s; `evidence:training-stability` |
| `ch5-data-pipeline-mil` | military | Fuziune de senzori — Closed AI | `ch5-g1` | `training,data,military` | 14,000,000,000 | 33,554,432 | 12,000,000 | 145 | 128,000 | 30 | memory throughput; `evidence:data-pipeline` |
| `ch5-data-pipeline-civ` | civil | Reconstrucție seismică — Institutul Meridian | `ch5-g1` | `training,data,science` | 14,000,000,000 | 33,554,432 | 12,000,000 | 145 | 128,000 | 30 | memory throughput; `evidence:data-pipeline` |
| `ch5-inference-serving-mil` | military | Servire clasificare tactică — Closed AI | `ch5-g1` | `inference,latency,military` | 5,000,000,000 | 8,388,608 | 5,000,000 | 90 | 92,000 | 24 | p95 latency; `evidence:inference-latency` |
| `ch5-inference-serving-civ` | civil | Asistent clinic — Rețeaua Armonia | `ch5-g1` | `inference,latency,health` | 5,000,000,000 | 8,388,608 | 5,000,000 | 90 | 92,000 | 24 | p95 latency; `evidence:inference-latency` |
| `ch5-hbm-supply-mil` | military | Comandă prioritară HBM — Closed AI | `ch5-g2` | `memory,supply,military` | 21,000,000,000 | 50,331,648 | 18,000,000 | 160 | 168,000 | 38 | sustained bandwidth; `evidence:hbm-bandwidth` |
| `ch5-hbm-supply-civ` | civil | Simulare genomică — Universitatea Nord | `ch5-g2` | `memory,supply,science` | 21,000,000,000 | 50,331,648 | 18,000,000 | 160 | 168,000 | 38 | sustained bandwidth; `evidence:hbm-bandwidth` |
| `ch5-fabric-topology-mil` | military | Antrenare distribuită — Closed AI | `ch5-g2` | `training,network,military` | 28,000,000,000 | 250,000,000 | 25,165,824 | 190 | 190,000 | 42 | all-reduce fabric; `evidence:fabric-throughput` |
| `ch5-fabric-topology-civ` | civil | Predicție meteo globală — Institutul Meridian | `ch5-g2` | `training,network,climate` | 28,000,000,000 | 250,000,000 | 25,165,824 | 190 | 190,000 | 42 | all-reduce fabric; `evidence:fabric-throughput` |
| `ch5-network-offload-mil` | military | Gateway de telemetrie — Closed AI | `ch5-g2` | `inference,network,military` | 8,000,000,000 | 16,777,216 | 8,000,000 | 110 | 112,000 | 28 | p95 latency under load; `evidence:network-latency` |
| `ch5-network-offload-civ` | civil | Triere de urgență — Rețeaua Armonia | `ch5-g2` | `inference,network,health` | 8,000,000,000 | 16,777,216 | 8,000,000 | 110 | 112,000 | 28 | p95 latency under load; `evidence:network-latency` |
| `ch5-kv-cache-mil` | military | Servire conversațională — Closed AI | `ch5-g2` | `inference,cache,military` | 9,000,000,000 | 67,108,864 | 12,000,000 | 120 | 119,000 | 30 | concurrent small jobs; `evidence:inference-concurrency` |
| `ch5-kv-cache-civ` | civil | Serviciu de traducere — Biblioteca Deschisă | `ch5-g2` | `inference,cache,public` | 9,000,000,000 | 67,108,864 | 12,000,000 | 120 | 119,000 | 30 | concurrent small jobs; `evidence:inference-concurrency` |
| `ch5-immersion-mil` | military | Calificare termică de rack — Closed AI | `ch5-g3` | `cooling,training,military` | 24,000,000,000 | 25,165,824 | 20,000,000 | 180 | 176,000 | 40 | stable 120s; `evidence:thermal-stability` |
| `ch5-immersion-civ` | civil | Laborator de simulare fluidă — Universitatea Nord | `ch5-g3` | `cooling,training,science` | 24,000,000,000 | 25,165,824 | 20,000,000 | 180 | 176,000 | 40 | stable 120s; `evidence:thermal-stability` |
| `ch5-grid-capacity-mil` | military | Cerere de putere prioritară — Closed AI | `ch5-g3` | `power,facility,military` | 16,000,000,000 | 16,777,216 | 16,000,000 | 155 | 162,000 | 36 | peak draw and reserve; `evidence:grid-resilience` |
| `ch5-grid-capacity-civ` | civil | Planificare de rețea regională — Operatorul Dunărea | `ch5-g3` | `power,facility,civil` | 16,000,000,000 | 16,777,216 | 16,000,000 | 155 | 162,000 | 36 | peak draw and reserve; `evidence:grid-resilience` |
| `ch5-chiplet-package-mil` | military | Validare accelerator modular — Closed AI | `ch5-g3` | `chiplet,training,military` | 32,000,000,000 | 25,165,824 | 24,000,000 | 200 | 205,000 | 45 | package bandwidth; `evidence:chiplet-bandwidth` |
| `ch5-chiplet-package-civ` | civil | Model de materiale — Universitatea Nord | `ch5-g3` | `chiplet,training,science` | 32,000,000,000 | 25,165,824 | 24,000,000 | 200 | 205,000 | 45 | package bandwidth; `evidence:chiplet-bandwidth` |

## Research — 26 de noduri, doi arbori

Costurile sunt Research Data (RD). Ramurile de răcire directă și imersie sunt alternative operaționale reale; fiecare are dovezi și clienți compatibili.

| id | arbore | nume | efect / deblocare | generație | cost RD | prerequisite | exclusiveGroup | evidence |
|---|---|---|---|---|---:|---|---|---|
| `ch5-gpu-training` | hardware | Matrici GPU pentru training | Deblochează nodul GPU AI | `ch5-g1` | 32 | — | — | — |
| `ch5-hbm-basics` | hardware | Stivuire HBM | Deblochează HBM și `hbm` bandwidth | `ch5-g1` | 30 | — | — | — |
| `ch5-data-pipeline` | software | Pipeline de date pentru accelerator | Deblochează gazda CPU și reduce overhead-ul de alimentare | `ch5-g1` | 24 | — | — | — |
| `ch5-inference-serving` | software | Servire cu loturi mici | Deblochează nod de inferență; îmbunătățește p95 | `ch5-g1` | 28 | — | — | — |
| `ch5-training-profiling` | software | Profilare sustained | `modStat:tag:training/compute/×1.08` | `ch5-g1` | 22 | `ch5-gpu-training` | — | `training-stability` |
| `ch5-precision-mix` | hardware | Precizie mixtă | Crește compute training, cu penalizare la workload numeric strict | `ch5-g1` | 26 | `ch5-training-profiling` | — | `training-stability` |
| `ch5-systolic-design` | hardware | Matrice sistolică | Deblochează acceleratorul sistolic | `ch5-g2` | 34 | `ch5-gpu-training` | — | — |
| `ch5-hbm-supply` | hardware | Aprovizionare HBM și randament | Deblochează HBM nou; cost module −8% | `ch5-g2` | 36 | `ch5-hbm-basics` | — | `hbm-bandwidth` |
| `ch5-fabric-topology` | hardware | Topologii de fabric | Deblochează comutator fabric | `ch5-g2` | 32 | `ch5-data-pipeline` | — | — |
| `ch5-network-offload` | hardware | Offload de rețea | Deblochează DPU | `ch5-g2` | 25 | `ch5-fabric-topology` | — | `network-latency` |
| `ch5-direct-liquid` | hardware | Plăci cu răcire directă | Deblochează direct-to-chip | `ch5-g2` | 30 | — | `ch5-cooling-choice` | `thermal-stability` |
| `ch5-air-optimization` | hardware | Coridoare și aer optimizat | Bonus cooling pentru infrastructura cu aer | `ch5-g2` | 27 | — | `ch5-cooling-choice` | `thermal-stability` |
| `ch5-kv-cache` | software | Cache KV și prefixe | Deblochează cache de inferență | `ch5-g2` | 29 | `ch5-inference-serving` | — | `inference-concurrency` |
| `ch5-batch-scheduling` | software | Planificarea joburilor mici | Crește throughput-ul de inferență concurentă | `ch5-g2` | 24 | `ch5-kv-cache` | — | `inference-concurrency` |
| `ch5-immersion-cooling` | hardware | Imersie dielectrică | Deblochează baie de imersie | `ch5-g3` | 38 | — | `ch5-cooling-choice` | `thermal-stability` |
| `ch5-grid-capacity` | hardware | Studiu de capacitate a rețelei | Deblochează substația de campus | `ch5-g3` | 34 | — | — | `grid-resilience` |
| `ch5-onsite-power` | hardware | Generare și stocare locală | Deblochează sursa locală | `ch5-g3` | 30 | `ch5-grid-capacity` | — | `grid-resilience` |
| `ch5-water-reuse` | hardware | Recirculare și bilanț de apă | Deblochează tratarea apei; scade consumul net | `ch5-g3` | 28 | — | — | `water-budget` |
| `ch5-chiplet-package` | hardware | Legături die-to-die | Deblochează accelerator chiplet | `ch5-g3` | 37 | `ch5-advanced-packaging` | — | `chiplet-bandwidth` |
| `ch5-advanced-packaging` | hardware | Interposer și package co-design | Deblochează interposer | `ch5-g3` | 35 | `ch5-hbm-supply` | — | `chiplet-bandwidth` |
| `ch5-fabric-collectives` | software | Colective distribuite | Reduce congestia all-reduce | `ch5-g3` | 30 | `ch5-fabric-topology` | — | `fabric-throughput` |
| `ch5-export-compliance` | software | Conformitate și proveniență | Reduce pierderea de contract la restricții de export | `ch5-g3` | 24 | — | — | — |
| `ch5-grid-orchestration` | hardware | Dispecerat între clustere | Deblochează dispeceratul energetic | `ch5-g4` | 42 | `ch5-onsite-power` | — | `grid-resilience` |
| `ch5-multicluster-fabric` | hardware | Fabric multi-cluster | Deblochează legătura între clustere | `ch5-g4` | 44 | `ch5-fabric-collectives` | — | `fabric-throughput` |
| `ch5-water-reporting` | software | Măsurarea consumului de apă | Deblochează audit de consum și bonus reputație | `ch5-g4` | 26 | `ch5-water-reuse` | — | `water-budget` |
| `ch5-model-ops` | software | Operarea ciclului modelului | Reduce downtime la schimb training/inference | `ch5-g4` | 32 | `ch5-batch-scheduling` | — | `inference-concurrency` |

## Evenimente — 9

| id | nume | descriere RO | fereastră / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch5-hbm-shortage` | Coada pentru HBM | Livrările întârziate cresc temporar costul modulelor HBM. | 2021–2024 / `{from: ch5-g1, to: ch5-g2}` | 3 | `moduleCost:tag:hbm ×1.25, 120s` | — |
| `ch5-model-lab-contract` | Laboratorul cere capacitate | Un laborator de modele oferă un contract mare, cu profil training susținut. | 2022–2025 / `{from: ch5-g1, to: ch5-g2}` | 2 | `researchData +18; reputation +1` | — |
| `ch5-export-controls` | Control la exportul acceleratoarelor | O schimbare de control limitează temporar aprovizionarea unor acceleratoare. | 2022–2028 / `{from: ch5-g1, to: ch5-g3}` | 2 | `moduleCost:tag:gpu ×1.30, 150s` | — |
| `ch5-interconnect-congestion` | Congestie în fabric | Schimbul sincronizat de gradient depășește capacitatea rețelei. | 2024–2027 / `{from: ch5-g2, to: ch5-g2}` | 3 | `tempModStat:tag:network/bandwidth ×0.75, 90s` | — |
| `ch5-liquid-leak-review` | Audit al instalației lichide | Verificarea instalației cere service, cu downtime redus dacă telemetria e bună. | 2025–2028 / `{from: ch5-g2, to: ch5-g3}` | 1 | `cooling:tag:liquid ×0.80, 60s` | — |
| `ch5-grid-queue` | Racordul la rețea întârzie | Cererea de putere depășește capacitatea locală disponibilă. | 2027–2030 / `{from: ch5-g3, to: ch5-g4}` | 3 | `powerSupply:facility ×0.82, 120s` | — |
| `ch5-water-scrutiny` | Presiune publică asupra apei | Comunitatea cere raportarea consumului și a sursei apei. | 2027–2031 / `{from: ch5-g3, to: ch5-g4}` | 2 | `reputation −2; researchData +12` | — |
| `ch5-energy-review` | Revizuirea impactului energetic | Clientul cere cost și emisii per job; eficiența îmbunătățește reputația. | 2028–2031 / `{from: ch5-g3, to: ch5-g4}` | 2 | `reputation +1; upkeep +8%, 90s` | — |
| `ch5-lab-capacity-renewal` | Reînnoirea contractului de laborator | Un client de modele oferă contractul următor dacă fabric-ul a fost stabil. | 2030–2031 / `{from: ch5-g4, to: ch5-g4}` | 1 | `cash +185,000; reputation +2` | — |

## Tranziții de generație

Benchmark-urile certifică profiluri complementare: training sustained, inference latency, fabric throughput și site resilience. Pragurile sunt valori de proiect pentru tuning.

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch5-g1 → ch5-g2` | `ch5-training-profiling`, `ch5-inference-serving` | Training 90s stabil; inference p95 sub 5 s; `training-stability` certificat | 210,000 | 30 | `ch5-ai-gpu-node`, `ch5-hbm-stack`, `ch5-host-cpu`, `ch5-inference-edge` | `ch4-campus-grid` (adaptare PDU), `ch4-free-cooling` (upgrade airflow) | — |
| `ch5-g2 → ch5-g3` | `ch5-fabric-topology`, una dintre `ch5-direct-liquid` / `ch5-air-optimization`, `ch5-hbm-supply` | Fabric throughput ≥620,000; inference concurent; cooling stabil 120s | 330,000 | 38 | `ch5-ai-gpu-node`, `ch5-hbm3-stack`, `ch5-fabric-switch`, `ch5-dpu`, `ch5-inference-cache` | `ch5-direct-liquid-cooling` (service extins), `ch4-campus-grid` (substație retrofit) | `ch4-hot-cold-aisle` |
| `ch5-g3 → ch5-g4` | `ch5-chiplet-package`, `ch5-onsite-power`, `ch5-fabric-collectives` | Chiplet bandwidth; rezervă energetică ≥15%; thermal stability | 440,000 | 45 | `ch5-chiplet-accelerator`, `ch5-advanced-package`, `ch5-campus-substation`, `ch5-water-reclaim`, `ch5-immersion-tank` | `ch5-fabric-switch` (uplink fabric), `ch5-onsite-generation` (stocare extinsă) | `ch5-ai-gpu-node` (compute legacy acceptat doar pentru inference) |
| `ch5-g4 → ch6-g1` | `ch5-multicluster-fabric`, `ch5-grid-orchestration`, `ch5-water-reporting` | Workload Suite: training + inference; fabric multi-cluster; audit energy/water trecut | 560,000 | 52 | `ch5-cluster-fabric`, `ch5-grid-dispatch`, `ch5-chiplet-accelerator`, `ch5-immersion-tank`, `ch5-water-reclaim` | `ch5-fabric-switch` (edge gateway), `ch5-campus-substation` (grid interface) | `ch5-hbm-stack`, `ch5-ai-gpu-node` |

## Enciclopedie — 25 intrări

| termen | tooltip (1 linie) | detaliu inginereasc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Accelerator AI | Procesor specializat pentru calcule de model. | GPU-urile și acceleratoarele dedicate procesează multe operații similare simultan. Câștigul depinde de date, memorie și software. | — |
| GPU cluster | Grup de acceleratoare coordonate prin rețea. | Un cluster împarte un model sau un set de cereri între noduri. Sincronizarea și transferul pot limita scalarea. | — |
| Training | Calcul repetat pentru ajustarea parametrilor modelului. | Training-ul rulează mult timp cu loturi mari și schimburi frecvente de gradient. Este adesea limitat de memorie și interconectare, nu doar de compute. | throughput sustained |
| Inferență | Folosirea unui model deja antrenat pentru rezultate noi. | Cererile sunt adesea mici, numeroase și sensibile la timpul de răspuns. Batch mare crește debitul, dar poate crește latența. | p95 latency |
| TPU-like systolic array | Matrice de unități care trec date între vecini. | Datele circulă regulat prin elemente de calcul, reducând accesul repetat la memorie. Flexibilitatea scade la ramificații și forme neregulate. | — |
| HBM | Memorie cu lățime mare de bandă, stivuită lângă accelerator. | HBM alimentează unitățile matriceale rapid, dar pachetele au capacitate limitată și sunt complexe de fabricat. Oferta poate rămâne constrânsă când cererea de acceleratoare crește. | bytes/s ≠ capacitate |
| Lățime de bandă | Cantitatea de date transferată pe unitate de timp. | Training-ul poate aștepta date chiar dacă acceleratorul are compute disponibil. Măsurarea utilă este debitul susținut sub sarcină. | date / timp |
| Fabric | Rețea de mare viteză între acceleratoare și clustere. | Fabric-ul transportă gradient, activări și date colective. Oversubscription-ul sau hop-urile suplimentare pot deveni blocajul principal. | — |
| NVLink-like | Legătură cu debit ridicat între acceleratoare apropiate. | Legăturile scurte permit schimburi rapide într-un nod sau rack. Ele nu elimină congestia fabric-ului dintre grupuri. | — |
| InfiniBand-like | Rețea cluster cu latență și debit ridicat. | Transportul specializat și comunicațiile directe reduc overhead-ul gazdei. Topologia și numărul de fluxuri determină performanța efectivă. | — |
| All-reduce | Operație colectivă care combină valori din mai multe noduri. | Training-ul sincronizat folosește all-reduce pentru a combina gradientele. Timpul colectiv crește când legăturile sunt congestionate. | — |
| Latență p95 | Timp sub care se încadrează 95% dintre răspunsuri. | Media poate ascunde cereri lente care afectează utilizatorii. Coada și concurența sunt esențiale pentru inferență. | percentila 95 |
| Job mic | Cerere scurtă care folosește o fracțiune de accelerator. | Multe joburi mici pot lăsa resurse fragmentate sau pot aștepta în coadă. Planificarea și batch-ul controlează compromisul utilizare-latență. | — |
| Cache KV | Memorie pentru cheile și valorile contextului conversațional. | Cache-ul evită recalcularea tokenurilor precedente. Contextul lung consumă capacitate și poate reduce numărul sesiunilor concurente. | — |
| Răcire directă la cip | Lichidul preia căldura prin plăci montate pe cipuri. | Conductivitatea lichidului permite densitate mai mare decât aerul în multe configurații. Pompele, furtunurile și service-ul devin parte din instalație. | alegere de facility |
| Răcire prin imersie | Echipamentul compatibil este scufundat într-un lichid dielectric. | Baia poate extrage căldura uniform din componente. Service-ul și compatibilitatea materialelor diferă de răcirea cu plăci. | alegere de facility |
| Răcire cu aer | Ventilatoarele și HVAC-ul transportă căldura prin aer. | Aerul are infrastructură familiară și acces facil pentru service. La densitate ridicată crește energia ventilatoarelor și riscul hotspot-urilor. | comparație cu lichid, nu upgrade liniar |
| Chiplet | Bucată funcțională de siliciu integrată într-un pachet. | Mai multe dies pot combina procese și randamente diferite. Legăturile package și testarea adaugă cost și latență. | — |
| Interposer | Strat de conexiuni dense între dies într-un pachet. | Interposerul poate lega chipleturi și stive HBM cu trasee scurte. Capacitatea de packaging și randamentul limitează producția. | — |
| Ambalare avansată | Integrarea dies, interposerelor și memoriei într-un singur pachet. | Performanța sistemului depinde de ambalare la fel de mult ca de procesul logic. Capacitatea de producție poate fi o resursă rară separată. | — |
| Rețea electrică | Sistemul care livrează energie către campus. | Un campus AI cere racorduri, transformatoare și rezervă disponibile. Construirea clusterului poate avansa mai repede decât extinderea rețelei. | kW IT + overhead |
| Generare locală | Producție sau stocare de energie la amplasament. | Sursele locale pot acoperi vârfuri sau întârzieri de racord. Costul, combustibilul și impactul nu dispar prin mutarea sursei pe terenul campusului. | rezervă ≠ energie gratuită |
| Bilanț de apă | Măsurarea apei captate, recirculate și consumate. | Răcirea și producerea energiei pot avea efecte asupra apei diferite după regiune. Raportarea trebuie să distingă retragerea de consumul net. | — |
| Control la export | Restricție de comerț pentru anumite produse sau destinații. | Restricțiile pot schimba disponibilitatea și rutele de aprovizionare ale acceleratoarelor. În joc, evenimentul afectează oferta generică, fără a reprezenta o regulă juridică actuală. | eveniment de campanie |
| Laborator de modele | Client care antrenează și operează modele la scară mare. | Laboratoarele cer perioade de training dense și apoi infrastructură de inferență cu vârfuri variabile. Contractul poate pune presiune pe energie, răcire și fabric în același timp. | — |

## Repere istorice pentru verificare

| Reper | Sursă |
|---|---|
| Răcire lichidă directă în centre de date | [ASHRAE — Liquid Cooling Guidelines for Datacom Equipment Centers](https://www.ashrae.org/technical-resources/bookstore/datacom-series) |
| Arhitecturi de memorie HBM | [JEDEC — High Bandwidth Memory (HBM) DRAM](https://www.jedec.org/standards-documents/docs/jesd235c) |
| Tendințe de eficiență și consum în centre de date | [IEA — Energy and AI](https://www.iea.org/reports/energy-and-ai) |
| Controluri de export pentru computing avansat | [U.S. BIS — Advanced Computing and Semiconductor Manufacturing Items](https://www.bis.gov/press-release/commerce-strengthens-export-controls-restrict-chinas-capability-produce-advanced-semiconductors-military) |
| Integrare chiplet și ambalare | [IEEE — Heterogeneous Integration Roadmap](https://eps.ieee.org/technology/heterogeneous-integration-roadmap.html) |

## Pacing check — primele 30 de minute ale capitolului la 1×

Intrare orientativă după `ch4-g4`: portofoliu cu campus grid, accelerator deep-learning și blueprint de rack; `$420,000`, reputație 27, compute susținut 42,000,000 FLOP/s și 16,777,216 cuvinte disponibile. Primul contract de training cere 18 miliarde operații: compute-ul singur ar indica ~7 minute la pragul minim, însă primul rezultat de etapă apare în primele 45 s; primul blocaj intenționat la ~2 minute este HBM, nu compute. Inference oferă în paralel un job scurt cu profil de latență.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; proiect training de model sau perechea civilă climatică | Pornește jobul și inspectează profilul sustained; taskurile militare și civile au aceleași praguri și dovezi. |
| 0:45–2:00 | Se deschid profiling și inferența cu lot mic | Alege între capacitate HBM, accelerator suplimentar și nod de inferență; compară p95 cu throughput. |
| ~2:00 | Primul blocaj de memorie HBM | Mai mult compute nu hrănește matricile; extinde HBM ori optimizează pipeline-ul de date. |
| 2:00–5:00 | G1: pipeline și HBM | Cercetează HBM și gazda CPU; rulează perechea de date științifice/militare cu aceeași dovadă. |
| 5:00–8:00 | G1: profil training versus inference | Alege batch mare pentru throughput sau joburi mici pentru latență; folosește contractul de laborator pentru cash/RD. |
| 8:00–11:30 | G1: stabilitate sustained | Răcirea existentă și puterea sunt comparate cu încă un nod; trece benchmarkul de 90 s fără shutdown. |
| 11:30–12:30 | Tranziție G1→G2 | Certifică training și p95; pregătește upgrade-ul fabric înainte să mărești clusterul. |
| 12:30–15:30 | G2: systolic array și HBM nou | Decide dacă matricea dedicată justifică flexibilitatea redusă; evenimentul de ofertă HBM poate schimba costul. |
| 15:30–18:30 | G2: fabric și all-reduce | Compara debitul local cu debitul rețelei; congestionarea face nodurile rapide să aștepte. |
| 18:30–21:30 | G2: DPU și cache KV | Alege offload de trafic sau memorie de context; testul de inferență recompensează concurența, nu lotul maxim. |
| 21:30–24:30 | G2: răcire directă sau aer | Alege o cale de facility: plăci lichide cu densitate ridicată ori aer cu service simplu și headroom limitat. |
| 24:30–27:00 | G2: review de contracte și export | Verifică disponibilitatea generică a acceleratoarelor; conformitatea reduce riscul, nu anulează șocul de ofertă. |
| 27:00–29:00 | G2: pregătire campus | Planifică substația, recircularea apei și throughput-ul fabric; nu extinde compute fără capacitate de alimentare. |
| 29:00–30:00 | Tranziție G2→G3 | Certifică fabric, inferență concurentă și răcirea aleasă; deschide opțiunile de imersie, grid și chiplet. |

Ritm transversal: între repere apare un rezultat, o ofertă, un eveniment sau o alegere de research la cel mult 60–75 s. Niciun interval nu depășește 90 s fără diagnostic sau decizie cu efect asupra configurației, arhitecturii ori finanțării.
