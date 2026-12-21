# Cap. 7 + Epilog — Quantum și limitele fizice (2048–2099)

## Convenții de date

| Câmp | Convenție pentru conversia în `src/content` |
|---|---|
| Generație | `ch7-g1` (2048–2051), `ch7-g2` (2052–2055), `ch7-g3` (2056–2059), `ch7-g4` (2060–2064); Epilog `ch8-g1` (2065–2099), conform `campaign.ts`. Ch7 are 4×26/27 min; Epilog 20 min. |
| Unități | Costuri și plăți USD de gameplay; compute FLOP/s echivalent, work operații, memory cuvinte; putere/căldură/răcire W. Temperaturile criogenice sunt K/mK, temperaturile facilității în °C. Valorile sunt tuning, nu predicții. |
| Porturi | `P` = `ports.power`, `D` = `ports.data`; `Q` = port cuantic de control; `—` listă goală. Laturile sunt ale modulului nerotit. |
| Colecții și valori opționale | Tagurile, prerequisites și evidence separate prin virgule devin array-uri; `—` devine null/listă goală conform tipului. Efectele separate prin `;` devin `effects`. |
| Chei text | Numele și descrierile devin valori RO pentru cheile `module.*`, `task.*`, `research.*`, `event.*`, `era.*`. |
| Simplificare și speculație | Toate arhitecturile și progresele 2048–2099 sunt speculative. Valorile compară profile de joc. QPU e accelerator pe canvas separat, iar calculul clasic, controlul, alimentarea și răcirea rămân necesare. |
| Perechi | Fiecare proiect militar este refuzabil și are pereche civilă cu același workload, praguri și evidence. |

## Module — 18

Fiecare modul declară rolul și compromisul. `cooling` este putere termică eliminată în raza Manhattan; intervalele K/mK descriu temperatura de operare, nu temperatura camerei.

| id | Nume | Descriere de o linie | Generație | mărime | rotibil | cost USD | întreținere/min | porturi P / D / Q | statistici | tags | `unlockedBy` |
|---|---|---|---:|---:|:---:|---:|---:|---|---|---|---|
| `ch7-cryostat-dilution` | Criostat cu diluție | Rol: aduce cipul superconductiv la 15 mK; oferă rece extrem, dar consumă mult la priză. | `ch7-g1` | 2×2 | nu | 8,200,000 | 380 | `{n,e,s,w}` / `{e,w}` / `{n,s}` | cooling 2.2e6; coolingRadius 1; powerDraw 5.5e6; heat 0; reliability 0.94; temp 0.015 K | `cooling,cryogenic,superconducting` | `null` |
| `ch7-superconducting-qpu` | QPU superconductiv | Rol: porți rapide pentru circuite scurte; cere 15 mK și are conectivitate limitată. | `ch7-g1` | 2×2 | nu | 7,600,000 | 330 | `{n,s}` / `{e,w}` / `{n,e,s,w}` | compute 2.0e9; powerDraw 1.1e6; heat 420000; reliability 0.72; temp 0.015 K | `quantum,superconducting,fast-gates` | `ch7-superconducting-circuits` |
| `ch7-ion-vacuum-trap` | Capcană de ioni | Rol: oferă conectivitate bogată și coerență bună; operațiile sunt lente, iar vidul cere service. | `ch7-g1` | 2×2 | nu | 9,100,000 | 410 | `{n,e,s,w}` / `{e,w}` / `{n,e,s,w}` | compute 7.0e8; powerDraw 1.3e6; heat 510000; reliability 0.82; temp 0.004 K | `quantum,trapped-ion,connectivity` | `ch7-ion-trapping` |
| `ch7-photonic-qpu` | QPU fotonic | Rol: trimite qubiți fotonici la temperaturi mai blânde; pierderile și detecția reduc fidelitatea. | `ch7-g1` | 2×2 | da | 8,700,000 | 390 | `{n,e,s,w}` / `{n,e,s,w}` / `{n,s}` | compute 9.0e8; powerDraw 1.6e6; heat 690000; reliability 0.76; temp 4 K | `quantum,photonic,network` | `ch7-photonic-circuits` |
| `ch7-neutral-atom-array` | Rețea de atomi neutri | Rol: scalează numărul de qubiți rearanjați cu lasere; controlul optic și fidelitatea sunt variabile. | `ch7-g1` | 2×2 | nu | 8,400,000 | 370 | `{n,e,s,w}` / `{e,w}` / `{n,e,s,w}` | compute 8.0e8; powerDraw 1.4e6; heat 620000; reliability 0.74; temp 0.010 K | `quantum,neutral-atom,reconfigurable` | `ch7-neutral-atom-control` |
| `ch7-classical-control-rack` | Rack de control clasic | Rol: generează impulsuri și citește QPU; latența și cablarea devin blocaj. | `ch7-g1` | 2×1 | da | 3,200,000 | 150 | `{n,s}` / `{e,w}` / `{e,w}` | compute 1.4e10; bandwidth 3.0e9; powerDraw 2.1e6; heat 1.7e6; reliability 0.98 | `classical,control,quantum` | `null` |
| `ch7-coherence-monitor` | Monitor de coerență | Rol: arată coerența pe al doilea canvas; senzorii și verificarea consumă throughput clasic. | `ch7-g1` | 1×1 | nu | 1,650,000 | 72 | `{n,e,s,w}` / `{n,e,s,w}` / `{s}` | bandwidth 8.0e8; powerDraw 360000; heat 210000; reliability 0.98 | `quantum,telemetry,control` | `ch7-coherence-mapping` |
| `ch7-error-decoder` | Decodor de erori | Rol: interpretează syndrome-uri; corecția întârzie rezultatul și cere compute clasic. | `ch7-g2` | 2×1 | da | 4,800,000 | 220 | `{n,s}` / `{e,w}` / `{w}` | compute 2.0e10; memory 536870912; bandwidth 4.0e9; powerDraw 2.8e6; heat 2.3e6; reliability 0.98 | `classical,error-correction` | `ch7-syndrome-decoding` |
| `ch7-logical-qpu` | Banc de qubiți logici | Rol: rulează circuite corectate; un qubit logic cere mulți qubiți fizici și hardware suplimentar. | `ch7-g2` | 2×2 | nu | 12,500,000 | 570 | `{n,s}` / `{e,w}` / `{n,e,s,w}` | compute 3.5e9; powerDraw 1.8e6; heat 760000; reliability 0.94 | `quantum,logical-qubit,error-correction` | `ch7-logical-qubits` |
| `ch7-cryo-amplifier` | Amplificator criogenic | Rol: citește semnale slabe la 4 K; reduce zgomotul, dar cere trepte reci și calibrare. | `ch7-g2` | 1×1 | nu | 2,100,000 | 96 | `{n,s}` / `{e,w}` / `{w}` | powerDraw 720000; heat 180000; reliability 0.95; temp 4 K | `cryogenic,readout` | `ch7-low-noise-readout` |
| `ch7-qubit-router` | Router de qubiți | Rol: leagă zone de calcul; topologia flexibilă adaugă porți SWAP și erori. | `ch7-g2` | 2×1 | da | 3,900,000 | 175 | `{n,e,s,w}` / `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 2.4e9; powerDraw 1.2e6; heat 640000; reliability 0.95 | `quantum,network,connectivity` | `ch7-connectivity-mapping` |
| `ch7-syndrome-buffer` | Memorie de syndrome | Rol: păstrează măsurători până la decodare; reduce pierderile, ocupând memorie și lățime de bandă. | `ch7-g2` | 1×1 | nu | 1,950,000 | 84 | `{n,s}` / `{e,w}` / `{w}` | memory 1073741824; bandwidth 1.8e9; powerDraw 620000; heat 410000; reliability 0.98 | `memory,error-correction` | `ch7-syndrome-decoding` |
| `ch7-hybrid-scheduler` | Planificator hibrid | Rol: împarte etapele între CPU/GPU și QPU; dispatch-ul și transferul pot șterge avantajul cuantic. | `ch7-g3` | 2×1 | da | 4,600,000 | 205 | `{n,e,s,w}` / `{n,e,s,w}` / `{e,w}` | compute 2.4e10; bandwidth 5.0e9; powerDraw 2.6e6; heat 2.0e6; reliability 0.99 | `hybrid,scheduler,classical` | `ch7-hybrid-workflows` |
| `ch7-quantum-rack` | Rack accelerator cuantic | Rol: găzduiește QPU și citire redundantă; densitatea crește sarcina de răcire și service. | `ch7-g3` | 3×2 | nu | 18,000,000 | 820 | `{n,e,s,w}` / `{n,e,s,w}` / `{n,e,s,w}` | bandwidth 6.0e9; powerDraw 8.0e6; heat 4.6e6; reliability 0.96 | `quantum,rack,hybrid` | `ch7-rack-integration` |
| `ch7-quantum-network-gateway` | Gateway de rețea cuantică | Rol: coordonează noduri distante; sincronizarea și pierderea de fotoni limitează distanța utilă. | `ch7-g3` | 2×1 | da | 5,200,000 | 235 | `{n,e,s,w}` / `{n,e,s,w}` / `{e,w}` | bandwidth 3.2e9; powerDraw 2.2e6; heat 1.5e6; reliability 0.94 | `quantum,network,photonic` | `ch7-distributed-entanglement` |
| `ch7-reversible-logic` | Banc de logică reversibilă | Rol: reduce energia disipată logic în principiu; ancilla și pașii suplimentari încetinesc calculul. | `ch7-g4` | 2×1 | da | 6,800,000 | 310 | `{n,s}` / `{e,w}` / `—` | compute 1.8e10; powerDraw 1.1e6; heat 620000; reliability 0.97 | `classical,reversible,low-power` | `ch7-reversible-circuits` |
| `ch7-fault-tolerant-qpu` | QPU tolerant la erori | Rol: execută circuite lungi cu qubiți logici; overhead-ul fizic și energia de control rămân mari. | `ch7-g4` | 3×2 | nu | 24,000,000 | 1,080 | `{n,e,s,w}` / `{n,e,s,w}` / `{n,e,s,w}` | compute 8.0e9; powerDraw 1.2e7; heat 6.5e6; reliability 0.98 | `quantum,fault-tolerant,logical-qubit` | `ch7-fault-tolerant-fabric` |
| `ch7-thermal-recovery-plant` | Centrală de evacuare termică | Rol: mută căldura din clustere dense; pompe și compresoare consumă energie și nu elimină căldura. | `ch7-g4` | 3×2 | nu | 15,000,000 | 690 | `{n,e,s,w}` / `—` / `—` | cooling 1.8e7; coolingRadius 4; powerDraw 9.0e6; heat 0; reliability 0.97 | `cooling,thermal,facility` | `ch7-heat-rejection` |

## Task-uri — 20

Workload-urile quantum sunt subtaskuri specializate; taskul include pregătire/verificare clasică. Perechile MIL/CIV repetă exact evidence-ul.

| id | kind | nume/client | generație | tags | work ops | minCompute FLOP/s | memory words | deadline s | pay USD | RD | rep | militar | stages | evidence |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|---|---|
| `ch7-civ-molecule` | project | Energie moleculară — Institutul de Chimie | `ch7-g1` | `QUANTUM,CHEMISTRY,HYBRID` | 1.8e13 | 1.6e10 | 1073741824 | 660 | 5,200,000 | 160 | 10 | nu | `prepare[Pregătește Hamiltonianul]:2e12/8e9/536870912; solve[Estimează starea]:1.3e13/1.6e10/1073741824; validate[Verifică energia]:3e12/1e10/536870912` | `evidence-coherence` |
| `ch7-mil-materials` | project | Materiale pentru senzori — Laborator strategic | `ch7-g1` | `QUANTUM,CHEMISTRY,HYBRID` | 1.8e13 | 1.6e10 | 1073741824 | 660 | 5,500,000 | 160 | 10 | da | ca `ch7-civ-molecule` | `evidence-coherence` |
| `ch7-ion-calibration` | experiment | Calibrare de ioni — Laboratorul de capcane | `ch7-g1` | `EXPERIMENTAL,QUANTUM,ION` | 8e12 | 1.2e10 | 600 | 0 | 115 | 0 | nu | — | `evidence-ion-fidelity` |
| `ch7-civ-grid-opt` | project | Optimizarea rețelei — Operatorul Energetic | `ch7-g1` | `QUANTUM,OPTIMIZATION,HYBRID` | 2.2e13 | 1.8e10 | 1073741824 | 720 | 6,200,000 | 175 | 11 | nu | `model[Codifică constrângeri]:3e12/1e10/536870912; search[Caută soluții]:1.6e13/1.8e10/1073741824; certify[Validează soluția]:3e12/1.1e10/536870912` | `evidence-coherence` |
| `ch7-mil-logistics` | project | Rutare logistică — Comandamentul de Apărare | `ch7-g1` | `QUANTUM,OPTIMIZATION,HYBRID` | 2.2e13 | 1.8e10 | 1073741824 | 720 | 6,500,000 | 175 | 11 | da | ca `ch7-civ-grid-opt` | `evidence-coherence` |
| `ch7-anneal-benchmark` | experiment | Benchmark de optimizare mixtă | `ch7-g1` | `EXPERIMENTAL,QUANTUM,OPTIMIZATION` | 1.1e13 | 1.2e10 | 536870912 | 570 | 0 | 126 | 0 | nu | — | `evidence-classical-control` |
| `ch7-civ-protein` | project | Configurații proteice — Consorțiul BioCompute | `ch7-g2` | `QUANTUM,CHEMISTRY,ERROR-CORRECTION` | 3.5e13 | 2.4e10 | 2147483648 | 780 | 8,400,000 | 210 | 13 | nu | `encode[Construiește modelul]:4e12/1.4e10/1073741824; sample[Explorează stări]:2.5e13/2.4e10/2147483648; audit[Compară probe]:6e12/1.5e10/1073741824` | `evidence-logical-qubit` |
| `ch7-mil-sensor` | project | Materiale de detecție — Program strategic | `ch7-g2` | `QUANTUM,CHEMISTRY,ERROR-CORRECTION` | 3.5e13 | 2.4e10 | 2147483648 | 780 | 8,700,000 | 210 | 13 | da | ca `ch7-civ-protein` | `evidence-logical-qubit` |
| `ch7-syndrome-stress` | experiment | Test de decodare syndrome | `ch7-g2` | `EXPERIMENTAL,ERROR-CORRECTION,CONTROL` | 1.8e13 | 2.0e10 | 1073741824 | 660 | 0 | 180 | 0 | nu | — | `evidence-logical-qubit` |
| `ch7-civ-portfolio` | project | Portofoliu financiar — Bursa Cooperativă | `ch7-g2` | `QUANTUM,OPTIMIZATION,CLASSICAL-VERIFY` | 4.2e13 | 2.8e10 | 2147483648 | 840 | 9,100,000 | 230 | 14 | nu | `ingest[Încarcă scenarii]:5e12/1.5e10/1073741824; optimize[Explorează combinații]:3.1e13/2.8e10/2147483648; verify[Verifică riscul]:6e12/1.6e10/1073741824` | `evidence-classical-control` |
| `ch7-mil-portfolio` | project | Planificare de resurse — Comandamentul de Apărare | `ch7-g2` | `QUANTUM,OPTIMIZATION,CLASSICAL-VERIFY` | 4.2e13 | 2.8e10 | 2147483648 | 840 | 9,400,000 | 230 | 14 | da | ca `ch7-civ-portfolio` | `evidence-classical-control` |
| `ch7-crypto-transition` | project | Migrare criptografică — Autoritatea de Infrastructură | `ch7-g2` | `CRYPTOGRAPHY,POST-QUANTUM,CLASSICAL` | 2.8e13 | 2.2e10 | 2147483648 | 720 | 7,300,000 | 195 | 12 | nu | `inventory[Inventariază chei]:5e12/1.4e10/1073741824; migrate[Rulează tranziția]:1.8e13/2.2e10/2147483648; audit[Verifică semnături]:5e12/1.6e10/1073741824` | `evidence-classical-control` |
| `ch7-civ-fusion` | project | Model de plasmă — Consorțiul de Fuziune | `ch7-g3` | `QUANTUM,CHEMISTRY,HYBRID` | 5.2e13 | 3.2e10 | 2147483648 | 900 | 11,500,000 | 270 | 16 | nu | — | `evidence-hybrid-schedule` |
| `ch7-mil-fusion` | project | Modelare de plasmă — Program strategic | `ch7-g3` | `QUANTUM,CHEMISTRY,HYBRID` | 5.2e13 | 3.2e10 | 2147483648 | 900 | 11,800,000 | 270 | 16 | da | ca `ch7-civ-fusion` | `evidence-hybrid-schedule` |
| `ch7-civ-weather` | project | Ansamblu climatic — Rețeaua Climatică Civilă | `ch7-g3` | `QUANTUM,OPTIMIZATION,HYBRID` | 6e13 | 3.5e10 | 3221225472 | 960 | 12,800,000 | 295 | 17 | nu | — | `evidence-hybrid-schedule` |
| `ch7-mil-weather` | project | Analiză de mediu operațional — Apărare | `ch7-g3` | `QUANTUM,OPTIMIZATION,HYBRID` | 6e13 | 3.5e10 | 3221225472 | 960 | 13,100,000 | 295 | 17 | da | ca `ch7-civ-weather` | `evidence-hybrid-schedule` |
| `ch7-distributed-test` | experiment | Test de entanglement distribuit | `ch7-g3` | `EXPERIMENTAL,NETWORK,QUANTUM` | 3.2e13 | 2.8e10 | 1073741824 | 720 | 0 | 255 | 0 | nu | — | `evidence-distributed-entanglement` |
| `ch7-fault-suite` | project | Suita tolerantă la erori — Consiliul de Arhitectură | `ch7-g4` | `BENCHMARK,FAULT-TOLERANT,HYBRID` | 8.5e13 | 4.2e10 | 4294967296 | 1080 | 17,000,000 | 380 | 20 | nu | `stress[Încarcă circuitul]:8e12/2e10/2147483648; run[Execută logic]:6.5e13/4.2e10/4294967296; certify[Certifică rezultatul]:1.2e13/2.2e10/2147483648` | `evidence-fault-tolerance` |
| `ch7-singularity-prep` | project | Pregătirea arhivei de date — CommonMind | `ch7-g4` | `HYBRID,DATA,RELIABILITY` | 7.2e13 | 4.0e10 | 4294967296 | 1020 | 15,500,000 | 350 | 19 | nu | — | `evidence-fault-tolerance` |
| `ch8-landauer-suite` | project | Suita limitei termice — Consiliul Fizicii | `ch8-g1` | `LANDauer,REVERSIBLE,THERMAL` | 1.2e14 | 5.0e10 | 1200 | 20,000,000 | 420 | 22 | nu | `measure[Măsoară jouli/bit]:1e13/2e10/2147483648; reverse[Testează logică reversibilă]:9e13/5e10/4294967296; balance[Închide bugetul termic]:2e13/2.5e10/2147483648` | `evidence-heat-wall` |

Perechi militare/civile: `ch7-mil-materials` ↔ `ch7-civ-molecule`; `ch7-mil-logistics` ↔ `ch7-civ-grid-opt`; `ch7-mil-sensor` ↔ `ch7-civ-protein`; `ch7-mil-portfolio` ↔ `ch7-civ-portfolio`; `ch7-mil-fusion` ↔ `ch7-civ-fusion`; `ch7-mil-weather` ↔ `ch7-civ-weather`. Fiecare pereche are evidence identic.

## Research — 26 de noduri, patru trasee tehnologice

La începutul G1, jucătorul alege familia QPU: superconducting (porți rapide, 15 mK, conectivitate locală și erori), trapped ion (coerență/conectivitate bune, porți lente), photonic (interconectare și temperatură moderată, pierderi/detecție), neutral atom (scalare/reconfigurare, fidelitate și control laser). Alegerea poate fi schimbată doar prin cost de tranziție; controlul clasic este necesar tuturor.

| id | tree | nume | descriere RO | era | efect | RD | cash USD | timp s | prerequisites | successChance | exclusiveGroup | requiresEvidence |
|---|---|---|---|---|---|---:|---:|---:|---|---:|---|---|
| `ch7-qubit-charter` | hardware | Carta tehnologiei de qubit | Deblochează alegerea uneia dintre patru tehnologii; fiecare are limită termică și de eroare proprie. | `ch7-g1` | `unlockFeature:qubit-technology-choice` | 150 | 2,400,000 | 120 | — | 1.00 | — | — |
| `ch7-superconducting-circuits` | hardware | Circuite superconductoare | Deblochează QPU rapid și criostat de diluție; 15 mK cere putere mare la priză. | `ch7-g1` | `unlockModule:ch7-superconducting-qpu` | 135 | 2,800,000 | 135 | `ch7-qubit-charter` | 1.00 | `qubit-technology` | `evidence-coherence` |
| `ch7-ion-trapping` | hardware | Capcană de ioni | Deblochează ioni cu conectivitate largă; operațiile lente reduc debitul. | `ch7-g1` | `unlockModule:ch7-ion-vacuum-trap` | 135 | 2,900,000 | 135 | `ch7-qubit-charter` | 1.00 | `qubit-technology` | `evidence-ion-fidelity` |
| `ch7-photonic-circuits` | hardware | Circuite fotonice cuantice | Deblochează procesare fotonică; pierderea fotonilor limitează fidelitatea. | `ch7-g1` | `unlockModule:ch7-photonic-qpu` | 135 | 2,900,000 | 135 | `ch7-qubit-charter` | 1.00 | `qubit-technology` | `evidence-coherence` |
| `ch7-neutral-atom-control` | hardware | Control pentru atomi neutri | Deblochează matrice reconfigurabilă; calibrarea laserelor cere timp. | `ch7-g1` | `unlockModule:ch7-neutral-atom-array` | 135 | 2,900,000 | 135 | `ch7-qubit-charter` | 1.00 | `qubit-technology` | `evidence-ion-fidelity` |
| `ch7-classical-control` | hardware | Electronică de control clasică | Deblochează rack-ul de impulsuri; transferul host-QPU poate fi blocajul real. | `ch7-g1` | `unlockModule:ch7-classical-control-rack` | 125 | 2,300,000 | 120 | `ch7-qubit-charter` | 1.00 | — | `evidence-classical-control` |
| `ch7-coherence-mapping` | hardware | Hartă de coerență | Deblochează graficul; roșul semnalează pierderea coerenței, nu eroare de rutare clasică. | `ch7-g1` | `unlockModule:ch7-coherence-monitor` | 110 | 1,900,000 | 105 | `ch7-classical-control` | 1.00 | — | `evidence-coherence` |
| `ch7-gate-calibration` | hardware | Calibrarea porților | Crește fidelitatea porților, cu timp de calibrare și throughput redus. | `ch7-g1` | `modStat:tag:quantum/reliability/×1.08` | 105 | 1,700,000 | 100 | `ch7-coherence-mapping` | 0.82 | — | `evidence-coherence` |
| `ch7-low-noise-readout` | hardware | Citire cu zgomot redus | Deblochează amplificator la 4 K; izolarea termică cere putere. | `ch7-g2` | `unlockModule:ch7-cryo-amplifier` | 145 | 2,600,000 | 140 | `ch7-gate-calibration` | 1.00 | — | `evidence-ion-fidelity` |
| `ch7-physical-qubit-array` | hardware | Scalarea qubiților fizici | Mărește capacitatea brută; mai mulți qubiți fizici înseamnă cablare și căldură. | `ch7-g2` | `modStat:tag:quantum/compute/×1.18` | 150 | 3,100,000 | 150 | `ch7-low-noise-readout` | 0.78 | — | `evidence-logical-qubit` |
| `ch7-syndrome-decoding` | software | Decodare de syndrome | Deblochează corectorul și bufferul; decoding-ul consumă compute clasic. | `ch7-g2` | `unlockModule:ch7-error-decoder; unlockModule:ch7-syndrome-buffer` | 165 | 3,500,000 | 165 | `ch7-classical-control` | 1.00 | — | `evidence-logical-qubit` |
| `ch7-logical-qubits` | hardware | Qubiți logici | Deblochează QPU logic; un logic qubit este codificat în mulți qubiți fizici. | `ch7-g2` | `unlockModule:ch7-logical-qpu` | 180 | 4,100,000 | 180 | `ch7-syndrome-decoding,ch7-physical-qubit-array` | 0.72 | — | `evidence-logical-qubit` |
| `ch7-surface-code` | hardware | Cod de suprafață | Scade rata logică de eroare peste prag; overhead-ul fizic și măsurarea cresc. | `ch7-g2` | `modStat:tag:logical-qubit/reliability/×1.12` | 155 | 3,400,000 | 150 | `ch7-logical-qubits` | 0.70 | — | `evidence-logical-qubit` |
| `ch7-connectivity-mapping` | software | Mapare de conectivitate | Reduce porțile SWAP; unele topologii cer trasee mai lungi. | `ch7-g2` | `modStat:tag:quantum/bandwidth/×1.16` | 125 | 2,500,000 | 120 | `ch7-surface-code` | 0.86 | — | `evidence-classical-control` |
| `ch7-quantum-chemistry` | software | Chimie cuantică hibridă | Deblochează workflow molecular cu verificare clasică; utilitatea depinde de precizie. | `ch7-g2` | `unlockFeature:quantum-chemistry-workload` | 130 | 2,700,000 | 125 | `ch7-logical-qubits` | 1.00 | — | `evidence-logical-qubit` |
| `ch7-optimization-workflows` | software | Optimizare hibridă | Deblochează căutări combinatorii; rezultatul cuantic cere comparație clasică. | `ch7-g2` | `unlockFeature:quantum-optimization-workload` | 130 | 2,700,000 | 125 | `ch7-connectivity-mapping` | 1.00 | — | `evidence-classical-control` |
| `ch7-cryptography-transition` | software | Tranziție criptografică | Deblochează audit și migrare post-cuantică; QPU nu sparge instant criptografia. | `ch7-g2` | `unlockFeature:post-quantum-migration` | 120 | 2,400,000 | 115 | `ch7-classical-control` | 1.00 | — | `evidence-classical-control` |
| `ch7-hybrid-workflows` | software | Planificare host-QPU | Deblochează scheduler; batch-ul și transferul determină dacă acceleratorul ajută. | `ch7-g3` | `unlockModule:ch7-hybrid-scheduler` | 190 | 4,500,000 | 190 | `ch7-quantum-chemistry,ch7-optimization-workflows` | 1.00 | — | `evidence-hybrid-schedule` |
| `ch7-rack-integration` | hardware | Integrarea rack-ului cuantic | Deblochează rack dens; răcirea și service-ul scad utilizarea disponibilă. | `ch7-g3` | `unlockModule:ch7-quantum-rack` | 220 | 5,800,000 | 220 | `ch7-hybrid-workflows` | 1.00 | — | `evidence-hybrid-schedule` |
| `ch7-distributed-entanglement` | hardware | Entanglement distribuit | Deblochează gateway; sincronizarea între noduri reduce fidelitatea. | `ch7-g3` | `unlockModule:ch7-quantum-network-gateway` | 205 | 5,100,000 | 200 | `ch7-rack-integration` | 0.68 | — | `evidence-distributed-entanglement` |
| `ch7-classical-bottleneck` | software | Eliminarea cozilor de control | Crește debitul host-QPU; rack-ul de control adaugă putere și căldură. | `ch7-g3` | `modStat:tag:control/bandwidth/×1.22` | 160 | 3,500,000 | 160 | `ch7-hybrid-workflows` | 0.85 | — | `evidence-classical-control` |
| `ch7-reversible-circuits` | hardware | Circuite reversibile | Deblochează logică cu disipare teoretic redusă; păstrarea informației cere pași suplimentari. | `ch7-g4` | `unlockModule:ch7-reversible-logic` | 230 | 5,900,000 | 230 | `ch7-rack-integration` | 0.78 | — | `evidence-heat-wall` |
| `ch7-fault-tolerant-fabric` | hardware | Fabric cuantic tolerant la erori | Deblochează QPU final; fiabilitatea logică cere control și mulți qubiți fizici. | `ch7-g4` | `unlockModule:ch7-fault-tolerant-qpu` | 260 | 7,500,000 | 260 | `ch7-surface-code,ch7-classical-bottleneck` | 0.70 | — | `evidence-fault-tolerance` |
| `ch7-heat-rejection` | hardware | Evacuarea căldurii | Deblochează centrala termică; scoate căldura din rack, dar consumă energie suplimentară. | `ch7-g4` | `unlockModule:ch7-thermal-recovery-plant` | 240 | 6,800,000 | 240 | `ch7-fault-tolerant-fabric` | 1.00 | — | `evidence-heat-wall` |
| `ch7-singularity-archive` | software | Arhiva Singularity | Deschide capstone final și înscrie proveniența rezultatelor validate. | `ch7-g4` | `unlockFeature:singularity-data-project` | 250 | 7,200,000 | 250 | `ch7-fault-tolerant-fabric,ch7-cryptography-transition` | 1.00 | — | `evidence-fault-tolerance` |
| `ch7-unified-hybrid-scheduler` | software | Dispecerat hibrid unificat | Automatizează distribuirea taskurilor; nu înlocuiește nici hostul, nici QPU. | `ch7-g4` | `unlockFeature:unified-hybrid-scheduler` | 220 | 6,100,000 | 220 | `ch7-hybrid-workflows,ch7-rack-integration` | 1.00 | — | `evidence-hybrid-schedule` |

## Evenimente — 9

| id | nume | descriere RO | fereastră / `eraRange` | weight | efecte | alegere |
|---|---|---|---|---:|---|---|
| `ch7-cryo-cycle-drift` | Derivă de temperatură la rece | Stabilizarea criostatului alunecă temporar de la 15 mK. | 2048–2051 / `{from: ch7-g1, to: ch7-g1}` | 3 | `reliability:tag:superconducting ×0.82, 90s` | — |
| `ch7-laser-calibration` | Calibrare laser întârziată | Calibrarea atomilor neutri reduce temporar numărul de circuite valide. | 2048–2055 / `{from: ch7-g1, to: ch7-g2}` | 2 | `compute:tag:neutral-atom ×0.84, 100s` | — |
| `ch7-control-queue` | Coada electronicii de control | Impulsurile QPU așteaptă procesare host-side. | 2049–2055 / `{from: ch7-g1, to: ch7-g2}` | 3 | `bandwidth:tag:control ×0.78, 90s` | — |
| `ch7-chemistry-grant` | Grant pentru simulare moleculară | Institutul finanțează un benchmark chimic reproductibil. | 2050–2053 / `{from: ch7-g1, to: ch7-g2}` | 2 | `cash +2,000,000; researchData +34; reputation +1` | — |
| `ch7-syndrome-spike` | Vârf de syndrome-uri | Zgomotul produce mai multe măsurători de decodat decât prevede planul. | 2052–2057 / `{from: ch7-g2, to: ch7-g3}` | 3 | `powerDraw:tag:error-correction ×1.20, 100s` | — |
| `ch7-crypto-audit` | Audit al tranziției criptografice | Clienții cer inventarierea cheilor vechi și verificarea migrației. | 2053–2058 / `{from: ch7-g2, to: ch7-g3}` | 2 | `researchData +30; reputation +1` | — |
| `ch7-photon-loss` | Pierderi pe legătura fotonică | Legătura distribuită pierde pachete de entanglement. | 2056–2060 / `{from: ch7-g3, to: ch7-g4}` | 2 | `reliability:tag:photonic ×0.80, 110s` | — |
| `ch7-grid-heat-limit` | Plafon de putere la rețea | Contractul energetic plafonează temporar consumul facilității. | 2059–2064 / `{from: ch7-g3, to: ch7-g4}` | 3 | `powerSupply:facility ×0.82, 120s` | — |
| `ch7-fault-review` | Audit de toleranță la erori | Consiliul cere benchmark repetat și raport de qubiți fizici per logic. | 2061–2064 / `{from: ch7-g4, to: ch7-g4}` | 2 | `researchData +38; reliability:tag:quantum ×0.90, 90s` | — |

## Tranziții de generație

Pragurile sunt tuning. Quantum se evaluează ca accelerator: benchmark-ul include pregătire și verificare clasică; accesul la canvas-ul QPU nu elimină campusul clasic.

| tranziție | research necesar | benchmark | cash minim USD | reputație minimă | Compatible | Retrofit-able | Obsolete |
|---|---|---|---:|---:|---|---|---|
| `ch7-g1 → ch7-g2` | `ch7-qubit-charter`, `ch7-classical-control`, calibrarea tehnologiei alese | Task chimic/optimizare validat; coerență stabilă 180 s; coadă host sub prag | 7,000,000 | 78 | QPU ales, rack control, monitor coerență, alimentare și răcire Ch6 | `ch6-cryogenic-stage` (adapter criostat); `ch6-optical-fabric` (gateway de date) | `ch6-superconducting-test` |
| `ch7-g2 → ch7-g3` | `ch7-logical-qubits`, `ch7-syndrome-decoding`, un workload hibrid | Cel puțin 1 qubit logic demonstrat; rată de eroare sub prag; chemistry și optimization trecute | 12,000,000 | 86 | QPU ales, decoder, buffer, amplificator și control | `ch7-classical-control-rack` (backplane nou); `ch6-global-orchestrator` (dispatcher host) | `ch6-cryogenic-stage` |
| `ch7-g3 → ch7-g4` | `ch7-rack-integration`, `ch7-hybrid-workflows`, un test distribuit sau echivalent local | Două taskuri hibrid trecute; rezervă electrică ≥15%; readout stabil 240 s | 20,000,000 | 96 | rack QPU, scheduler, module de corecție și facilități Ch6 | `ch7-quantum-network-gateway` (uplink); `ch6-immersion-cryo` (circuit de evacuare compatibil) | `ch7-coherence-monitor` |
| `ch7-g4 → ch8-g1` | `ch7-fault-tolerant-fabric`, `ch7-heat-rejection`, `ch7-singularity-archive` | Fault suite trecută; raport physical/logical qubits; heat budget și arhivă reproductibilă certificate | 32,000,000 | 110 | QPU tolerant, control, răcire, scheduler, logică reversibilă | `ch7-thermal-recovery-plant` (buclă de căldură); `ch7-reversible-logic` (instrumentare Landauer) | — |

## Epilog — Limitele fizice, Singularity Data și Boundary Reset

Epilogul rulează în `ch8-g1` (2065–2099), 20 min. Taskul Landauer verifică energia per bit, calculul reversibil și evacuarea căldurii. După validația finală, compania produce **Singularity Data**: dataset-ul de rezultate, proveniență și telemetrie, nu o resursă de construcție. Cantitatea și calitatea validată determină Fundamental Insights acordate la Boundary Reset. Ecranul final separă rezultate obținute de ipotezele speculative. Jucătorul poate continua lumea curentă sau confirma resetul.

Limita Landauer este pragul minim ideal de energie disipată la ștergerea ireversibilă a unui bit: `E ≥ k_B T ln 2`. Calculul reversibil poate evita ștergerea informației în anumite operații, însă ancilla, erori, viteza, controlul și răcirea cer energie. În joc, bilanțul clasic și criogenic ajunge la un zid: căldura trebuie evacuată, iar frigiderul consumă și el putere.

| meta-upgrade | funcție după reset | cost Fundamental Insights | compromis / limită |
|---|---|---:|---|
| Arhivă persistentă | Păstrează blueprint-urile și cartea de benchmark la reset. | 1 | Niciun modul fizic nu se păstrează. |
| Grant de pornire | Acordă cash suplimentar la începutul noii cronologii. | 2 | Nu finanțează automat mentenanța pe termen lung. |
| Laborator metodologic | Începe cu Research Data și diagnostic data. | 2 | Research trebuie totuși executat și plătit. |
| Contracte paralele | Deblochează un slot suplimentar de task activ. | 3 | Taskurile tot concurează pentru compute, energie și deadline. |
| Salvage îmbunătățit | Crește salvage-ul la tranzițiile de generație. | 3 | Nu salvează module obsolete incompatibile. |
| Retrofit standardizat | Reduce costul și downtime-ul pentru module adaptabile. | 4 | Necesită plan și resurse de tranziție. |
| Automatizare timpurie | Deschide reguli IF/THEN cu o generație mai devreme. | 4 | Regulile nu produc energie și nu elimină blocaje. |
| Atelier de blueprint | Deblochează Test Bench și sloturi de blueprint mai devreme. | 5 | Rezultatul benchmarkului rămâne dependent de profil. |
| Telemetrie predictivă | Avertizează mai devreme despre heat, cozi și fiabilitate. | 5 | Avertizarea nu previne automat incidentul. |
| Granturi de recuperare | Deschide devreme un proiect de recuperare când apare Competitor Gap. | 6 | Mai scump și cu deadline strâns. |
| Calibrare reproductibilă | Crește șansa experimentelor după un eșec documentat. | 6 | Succesul nu este garantat. |
| Dispecerat hibrid | Păstrează feature-ul de scheduler între reseturi. | 7 | QPU rămâne accelerator specializat, nu compute universal. |
| Boundary Notebook | Păstrează intrări Encyclopedia și metadatele Singularity Data. | 8 | Nu păstrează task progress sau cash. |
| Endless Insight | Nod repetabil după upgrade-urile funcționale; bonus plat mic la compute susținut. | 10+, repetabil | Fără multiplicatori mari; creștere marginală fixă. |

| challenge | reguli | rezultat urmărit |
|---|---|---|
| Compute Cup | Începe save nou cu configurație standard; treci workload suite-ul campaniei și certifică vârful de compute. Fără dev mode. | Cel mai mare scor benchmark certificat. |
| Fixed Budget | Bugetul inițial este fix; fără împrumut și fără granturi care depășesc plafonul cumulat. Termină campania și epilogul. | Singularity Data obținut sub plafonul de cheltuieli. |
| Low Power | Plafon de putere al facilității activ pe toată cronologia; upgrade-urile și contractele trebuie să respecte limita. | Workload-uri și capstone validate fără depășire. |
| No Overclock | Overclock dezactivat pentru toate modulele; restul mecanicilor sunt normale. | Finalizare cu stabilitate și workload suite certificate. |
| Speedrun Generation | Timpul real se numără de la start până la fiecare tranziție de generație; pauza oprește cronometrul, dev mode invalidează run-ul. | Timp total minim cu toate benchmark-urile de tranziție trecute. |

## Enciclopedie — 25 intrări speculative

Toate scenariile tehnologice de după prezentul campaniei sunt speculative; principiile fizice stabilite sunt explicate separat de scalarea ipotetică.

| termen | tooltip (1 linie) | detaliu inginereasc (2 propoziții) | formulă / notă |
|---|---|---|---|
| Qubit | Unitate cuantică de informație, folosită de un accelerator specializat. | Starea poate combina amplitudini până la măsurare. Qubitul nu este un bit clasic mai rapid pentru orice program. | superpoziție; notă simplificată |
| QPU | Procesor care execută circuite cuantice. | Are nevoie de control, citire și infrastructură clasică. Sarcinile utile sunt clase specifice și depind de erori. | accelerator hibrid |
| Canvas cuantic | A doua suprafață de proiectare pentru QPU și cryostat. | Conectează porturile QPU la host și răcire. Canvasul clasic rămâne activ pentru orchestration și verificare. | două canvas-uri conectate |
| Coerență | Persistența relațiilor de fază necesare calculului cuantic. | Zgomotul și cuplarea cu mediul degradează starea. Graficul jocului se înroșește pe măsură ce circuitul pierde fidelitate. | indicator vizual abstract |
| Qubit fizic | Elementul hardware care realizează o stare cuantică imperfectă. | Erorile sale sunt măsurate și corectate prin coduri. Mai mulți qubiți nu garantează automat un calcul mai bun. | rată fizică de eroare |
| Qubit logic | Informație cuantică protejată de un cod de corecție. | Este reprezentată de un grup de qubiți fizici și operații de syndrome. Overhead-ul poate fi mare și tehnologia depinde de arhitectură. | logical ≠ physical |
| Syndrome | Rezultat de măsurare care indică tiparul probabil de eroare. | Decodorul estimează corecția fără a citi direct starea logică. Măsurătorile și latența decoderului consumă resurse clasice. | intrare decoder |
| Corecția erorilor cuantice | Metodă de detectare și corectare fără copierea stării arbitrare. | Codurile distribuie informația peste qubiți fizici. Pragul, conectivitatea și calitatea operațiilor determină dacă protecția ajută. | overhead fizic/logical |
| Cod de suprafață | Cod cuantic local, candidat important pentru unele arhitecturi. | Măsoară operatori locali repetat pentru a identifica erori. Necesită rețele mari de qubiți și decodare continuă. | scenariu de joc |
| Qubit superconductiv | Circuit superconductiv operat criogenic. | Poate avea porți rapide, dar cere temperaturi foarte joase și cablare de control. Coerența, fidelitatea și conectivitatea sunt compromisuri de proiect. | 15 mK în model |
| Capcană de ioni | Ioni individuali ținuți electromagnetic și controlați optic. | Conectivitatea poate fi bogată și timpii de coerență favorabili. Porțile sunt relativ lente, iar controlul optic complex. | 4 mK modelizat |
| Qubit fotonic | Codifică informație în grade de libertate ale fotonilor. | Poate opera fără frigider de diluție pentru întregul procesor. Sursele, detectorii și pierderile de fotoni rămân provocări. | 4 K pentru detector în model |
| Atom neutru | Atom capturat și manipulat cu lasere, adesea în rețele. | Array-ul poate fi reconfigurat și extins în scenariul jocului. Fidelitatea porților, citirea și stabilitatea laserelor sunt constrângeri. | 10 mK simplificat |
| Kelvin și millikelvin | Unități absolute pentru temperaturile criogenice. | `1 mK = 0.001 K`; ele nu sunt temperaturi ambientale și nu descriu puterea frigiderului. Menținerea temperaturii cere evacuarea căldurii cu eficiență limitată. | K / mK |
| Criostat cu diluție | Frigider care folosește amestec de izotopi pentru temperaturi de ordinul mK. | Etajul rece oferă spațiu limitat și flux termic redus. Compresoarele și etajele superioare pot consuma multă energie electrică. | temperatură ≠ consum |
| Qubit conectat | Relație hardware care permite o operație între qubiți. | Conectivitatea nativă scade necesitatea operațiilor SWAP. O topologie mai bogată poate crește complexitatea controlului. | graph degree |
| Gate speed | Timpul necesar unei porți cuantice. | Porțile rapide pot ajuta înainte ca decoerența să crească. Fidelitatea și timpul de citire pot conta mai mult decât viteza singulară. | gate/s |
| Fidelitate | Proporția cu care o operație sau citire se apropie de rezultatul intenționat. | Erorile se acumulează într-un circuit lung. Corecția ajută numai când rata și costul decoderului sunt favorabile. | simplificare, nu specificație |
| Control clasic | Electronică ce creează impulsuri și procesează citiri QPU. | Conversia și dispatch-ul pot alimenta insuficient acceleratorul. Pentru joburi scurte, hostul poate fi mai lent decât calculul cuantic. | coadă host-QPU |
| Calcul hibrid | Împarte workload-ul între procesor clasic și QPU. | Hostul pregătește datele, QPU rulează subproblema, iar hostul verifică rezultatul. Costul transferului poate anula avantajul acceleratorului. | prepare + solve + verify |
| Chimie cuantică | Folosește stări cuantice pentru a estima proprietăți moleculare. | Un QPU poate fi potrivit unor simulări de structură electronică. Validarea experimentală și metodele clasice rămân importante. | utilitate specifică |
| Optimizare combinatorie | Caută soluții într-un spațiu discret cu multe combinații. | Formularea problemei și comparația cu baseline-ul clasic sunt esențiale. Nu există garanția că QPU oferă avantaj pentru orice instanță. | fără speedup universal |
| Tranziție post-cuantică | Migrarea criptografiei către algoritmi rezistenți la atacuri cuantice cunoscute. | Riscul principal este planificarea tranziției și inventarierea cheilor, nu o spargere instantanee. Algoritmii, implementările și protocoalele trebuie actualizate și auditate. | migrare graduală |
| Limita Landauer | Limită ideală de energie pentru ștergerea ireversibilă a unui bit. | Valoarea depinde de temperatură și de constanta Boltzmann. Circuitele reale disipă de regulă mult peste prag. | `k_B T ln 2` J/bit |
| Calcul reversibil | Calcul care păstrează informația în operațiile logice reversibile. | Poate evita disiparea minimă asociată ștergerii, dar ancilla trebuie gestionate și operațiile pot fi mai lente. Controlul, erorile și disiparea componentelor rămân. | limită teoretică, nu zero heat |
| Căldura ca zid final | Energia disipată trebuie transportată și evacuată din sistem. | Cooling-ul mută căldura și consumă putere; criogenia adaugă sarcină de frigider. La scară mare, disponibilitatea energiei și evacuarea termică limitează compute-ul util. | `P_in = P_compute + P_cooling + losses` |

## Pacing check — primele 30 de minute ale capitolului la 1×

Intrare orientativă după Ch6: campus hibrid cu `$22,000,000`, reputație 74, compute clasic susținut 1.5e10 FLOP/s, memorie 2,147,483,648 cuvinte, răcire industrială. Primul task chimic se termină în aproximativ 45–60 s. Primul blocaj la ~2 min este coada de control clasic și alegerea de tehnologie; quantum nu rezolvă un workload fără măsurare și verificare host-side.

| timp real | generație / unlock | decizia utilă care ține ritmul |
|---:|---|---|
| 0:00–0:45 | G1; task chimic civil sau pereche militară opțională | Pornește proiectul, urmărește pregătirea clasică și verifică dovada comună. |
| 0:45–2:00 | Se deschid `ch7-qubit-charter` și probele de control | Compară superconducting, ion, fotonic și atomi neutri: temperatură, gate speed, conectivitate, erori și factură de putere. |
| ~2:00 | Primul blocaj: control host-QPU și coerență | Investește în rack de control ori în tehnologia QPU; compute clasic suplimentar singur nu accelerează circuitul. |
| 2:00–5:00 | G1: alegere QPU și primul experiment | Rulează calibrarea; graficul se colorează roșu dacă durata circuitului depășește fereastra coerentă. |
| 5:00–8:00 | G1: chimie și optimizare | Compară accelerarea unei etape cu timpul de pregătire/verificare; acceptă/refuză perechea militară fără penalizare tehnică. |
| 8:00–11:00 | G1: cozi, cryostat și grant | Alege între capacitate de qubiți și electronică host; incidentul criogenic poate scădea fiabilitatea temporar. |
| 11:00–13:00 | Tranziție `g1→g2` | Certifică workload-ul hibrid și rezerva de putere; păstrează QPU ales sau adaptează gateway-ul. |
| 13:00–16:00 | G2: qubiți fizici și syndrome | Decide între mai mulți qubiți fizici și decoder clasic; observă costul real al unui logical qubit. |
| 16:00–19:00 | G2: chemistry și optimization cu verificare | Testează dacă rezultatul trece baseline-ul clasic; pentru cryptography migrează cheile, nu încerca „spargere” instantă. |
| 19:00–22:00 | G2: service financiar și stress decoder | Alocă buffer/memorie versus compute de decodare; workload-ul militar pereche are aceleași praguri și evidence. |
| 22:00–25:00 | G2: eveniment de audit crypto / putere | Pregătește buget și inventar de chei; o limită energetică cere oprirea jobului cu cel mai slab avantaj hibrid. |
| 25:00–28:00 | Pregătire G3: rack și scheduler | Testează dispatch-ul, latența și transferul; nu instala rack dens fără rezervă de cooling. |
| 28:00–30:00 | Tranziție `g2→g3` | Treci pragul logical-qubit și benchmark-ul hibrid; se deschid rackurile QPU și simulările distribuite. |

Ritmul transversal: cel mult 60–75 s între rezultat, ofertă, event sau decizie cu efect; niciun interval peste 90 s fără diagnostic sau alegere. Capitolul complet ocupă 105 min (4 generații), iar Epilogul 20 min conform `campaign.ts`.
