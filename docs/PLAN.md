# OVERCLOCK v2 — Plan de milestone-uri

Status: revizuit după council-ul cu Astra (21.12.2026, `C:\PC\miscelanous\Overclock\council\astra1.md`). Layout-ul și stilul așteaptă alegerea autorului din mockup-uri. Deciziile de bază: `docs/DECISIONS.md`.
Categorii: A = Haiku xhigh, B = Sonnet high, X-L/X-S/X-A = Codex Luna / Sol / Astra, O = orchestrator.

## Principii

- Fiecare milestone se termină jucabil cap-coadă și e jucat de autor.
- Întâi scheletul întregii campanii, apoi umplere.
- Simularea pură TS, separată de UI; conținutul în date (JSON/TS tipizat), cu validare.
- Ritm: primul proiect ~45 s, ≤60–90 s fără decizie utilă, viteze 1×/3×/10×.

## M0 — Fundația (fără gameplay nou vizibil, dar rulează)

| Task | Ce | Cat. | Depinde de |
|---|---|---|---|
| T0.1 | Scaffold: Vite + TS strict + React + PixiJS + Vitest + Playwright; scripturi `dev/build/test/typecheck/e2e` | A | — |
| T0.2 | Nucleul simulării: stare, tick fix 100 ms, comenzi, RNG cu seed, viteză/pauză, calendar cu scară de timp pe eră, log de evenimente | B | T0.1 |
| T0.3 | Schema de conținut + loader + validare (module, taskuri, research, ere, evenimente) | B | T0.1 |
| T0.4 | Save: autosave, 3 sloturi, export/import fișier, versiune + migrare simplă | A | T0.2 |
| T0.5 | i18n: chei RO/EN, hook React, fallback | A | T0.1 |
| T0.6 | 2 mockup-uri statice HTML (stil artifact vs evoluție pe ere) → autorul alege stilul și layout-ul (Q38) | O + B | — |
| T0.7 | Shell UI după mockup-ul ales + renderer Pixi al grilei (doar randare și cameră; plasarea validată, rotirea și heatmap-ul vin cu simularea în M1b) | B | T0.2, T0.6 |
| T0.8 | Developer mode, partea de bază: viteză liberă, resurse, marcaj „dev”, snapshot-uri. Comenzile specializate se adaugă odată cu fiecare sistem. | A | T0.2, T0.4, T0.7 |

## M1 — Scheletul campaniei + Prolog + Cap. 0 (Q39)

Împărțit în trei versiuni jucabile interne (council): **M1a** campania (T1.7 fără Competitor Gap: timeline, tranziții, muzeu gol care salvează configurația la fiecare tranziție, final accesibil din dev),
**M1b** primele 10 minute (T1.1, T1.2, T1.3 simplificat, T1.8, Boost, Diagnostic Pulse, 3 contracte, primul upgrade) → **primul playtest al autorului**,
**M1c** Foundations complet (restul). Ținta M1b: traseul minut-cu-minut din `council/astra1.md` §3; momentul cheie e când jucătorul descoperă singur că Boost nu ajută fiindcă memoria limitează.
Regulă de balansare: fiecare generație are minimum două profiluri de taskuri cu cerințe opuse, ca nicio investiție să nu fie bună pentru toate. Valorile vechi (operații, costuri, plăți) nu se copiază: se recalibrează la ritmul v2, testat întâi la 1×.

| Task | Ce | Cat. | Depinde de |
|---|---|---|---|
| T1.1 | Fizica sistemului: putere, căldură locală/globală (difuzie), memorie, interconectare, stabilitate, formula Useful Compute + Explain Loss (pornind de la artifact și GDD §9, §16–17) | B | T0.2 |
| T1.2 | Conexiuni: adiacență automată + cabluri pentru distanță, rețele putere/date separate, auto-routing (Q15) | B | T1.1, T0.7 |
| T1.3 | Taskuri: Services / Projects / Experiments, tag-uri, 2 sloturi, hold/abandon, plată redusă sub SLA | B | T1.1 |
| T1.4 | Research: arbori Hardware + Software, Research Data, experimente cu șansă + Diagnostic Data | B | T0.3 |
| T1.5 | Overclock: Eco/Balanced/Boost/Manual, shutdown termic, cooldown | A | T1.1 |
| T1.6 | Benchmark-uri Peak + Sustained, certificări | A | T1.1 |
| T1.7 | Scheletul campaniei: toate erele pe timeline, tranziții de generație și capitol (ecranul Compatibil/Adaptabil/Învechit), Competitor Gap + proiecte de recuperare, final, Boundary Reset stub, muzeu | B | T0.2, T0.3 |
| T1.8 | Prologul „Sala de calcul” + plugboard (tutorial de rutare) (Q33) | B | T0.7 |
| T1.9 | Conținut Cap. 0 (1946–1958): module, taskuri, research, evenimente, texte RO istorice | X-L, revizuit O | T0.3 |
| T1.10 | Economie Cap. 0: mentenanță, energie cu inflație, împrumut, faliment (Normal/Relaxat), Competitor Gap + proiecte de recuperare (cale de recuperare mereu accesibilă cu hardware-ul existent; test: două investiții greșite la rând) | B | T1.3 |
| T1.11 | Intervenții de operator + Diagnostic Pulse (Q34) | A | T1.1 |
| T1.12 | Blueprint-uri (finalul Cap. 0) + Test Bench (Q35). Blueprint-ul trebuie să poată fi evaluat izolat (pregătește instanțierea din M3). | B | T1.2 |
| T1.16 | Design Mode: draft, inventar, Apply cu manoperă și downtime, salvage 35%, rute pierdute semnalate | B | T1.2 |
| T1.13 | Tutorialul și Info Lens se adaugă progresiv odată cu fiecare sistem; T1.13 e verificarea experienței complete Ghidat/Inginer | A | T1.* |
| T1.14 | Bot de balansare, pornit încă din M1b: raportează prima recompensă, primul blocaj și cea mai lungă perioadă fără investiție sau realocare utilă | X-S | T1.1–T1.3 |
| T1.15 | Audit de milestone + playtest al autorului | X-A + autor | tot |

## M2 — Cap. 1–2 (1958–1990)

Integrated Circuits + Microprocessor: automatizare IF/THEN v1 (Scratch), granturi, spațiu închiriat/cumpărat, evenimente, IPO,
taskuri multi-etapă, enciclopedie, achievements (grila), muzică pe ere.

## M3 — Cap. 3–4 (1990–2020)

În două etape: M3a rack/facility, M3b portofoliu/acceleratoare. Instanțele identice cu aceeași încărcare împart calculul termic. Rack / facility / portofoliu, rețea, clustere, volunteer computing, GPU/accelerator, răcire cu lichid, automatizare extinsă.

## M4 — Cap. 5: Chiplets, AI, Angstrom + lanțul EUV cu panoul de calibrare

## M5 — Cap. 6–7 + Epilog + meta

În trei etape, fiecare cu playtest: **M5a** Beyond Silicon, **M5b** Quantum (°C pentru clasic, K/mK pentru criogenie), **M5c** Epilog și meta. Arhitecturi Beyond Silicon (principală + 2 suport), quantum ca accelerator pe al doilea canvas, epilog, Singularity Data,
Boundary Reset + Fundamental Insights, endless, 5 challenge-uri, leaderboard local, ~60 achievements.

## M6 — Release

Revizia finală a traducerilor EN (EN se generează deja la fiecare milestone), polish vizual și audio, performanță pe i7-2600 + GTX 1050, build itch.io, .exe Tauri.

## Paralelism

3–4 agenți Claude + 1–2 Codex deodată, pe fișiere separate (Q9). Exemplu M0: T0.1 singur; apoi T0.2 ‖ T0.3 ‖ T0.5 ‖ T0.6;
apoi T0.4 ‖ T0.7; apoi T0.8.

## Bugetul de timp al campaniei v1 (~12 h, la 1×)

Prolog + Epilog ~30 min. Capitolele 0–7, în minute: 45 / 60 / 75 / 85 / 90 / 100 / 130 / 105.

## Note de conținut din council

- Prologul balistic rămâne, dar fiecare dovadă cerută de research (ex. `evidence-tube-failure-log`) trebuie să poată fi obținută și dintr-un proiect civil, fiindcă proiectele militare sunt refuzabile (Q27).
- Workload Suite (certificare pe sarcini diverse) vine mai târziu, când există profiluri destul de diferite.
