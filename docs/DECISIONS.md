# OVERCLOCK v2 — Decizii aprobate

Sursa de adevăr pentru ce a decis autorul (pinciu). Actualizat la fiecare decizie nouă.
Grill-ul: runda 1 și 2 pe 17.12.2026, runda 3 pe 21.12.2026. Numerele Qxx din grill sunt ale sesiunii v2;
cele scrise „chestionar Qxx” trimit la răspunsurile din 14.08.2026 (`legacy-docs/OVERCLOCK_Transfer_Claude.md`, Anexa B).
Când o decizie de aici contrazice GDD-ul vechi, câștigă documentul acesta.

## 1. Fundația tehnică

| # | Decizie |
|---|---|
| Q1 | Jocul se reface de la zero. Codul vechi GPT nu se continuă. Din el se refolosesc doar conținutul (module, taskuri, research din `legacy-docs/content`) și formulele/ideile din `legacy-docs/GDD.md`. Senzația de joc de pornire: artifactul Claude „OVERCLOCK — Vertical Slice 0.1”. |
| Q1b | Stack: **TypeScript + Vite + React (panouri) + PixiJS (grilă, WebGL)**. Simularea e un modul TS separat de UI, testat cu Vitest. Rust/Bevy respins (UI imatur, build web mare, API instabil pentru agenți). Godot a fost alternativa, nealeasă. |
| Q2 | Același repo `MafiaMasinescu/Overclock`. Codul vechi = tag `gpt-legacy` (65b8640). Lucrul nou pe branch `v2`; merge în `main` doar cu acordul autorului. |
| Q5 | Infrastructură ușoară: tick fix, RNG cu seed, autosave în browser, 3 sloturi, export/import în fișier. Fără replay/hash-uri/Web Locks. Fără gate-uri de performanță la fiecare commit; test de performanță doar la milestone, pe PC-ul autorului (i7-2600 + GTX 1050). |
| Q7 | i18n de la început. RO se scrie odată cu codul; EN se generează cu Codex Luna la fiecare milestone. |
| Q31 | Versiune desktop Windows prin Tauri, din același cod, la finalul primei versiuni complete. Publicare browser pe itch.io. |
| Q13 | Grafică procedurală (canvas/Pixi, ca în artifact). Ilustrațiile (ecrane de eră, muzeu, portrete) le generează autorul cu Google AI Pro din prompturile orchestratorului. |
| Q30 | Audio procedural (WebAudio, ca în artifact) + muzică ambientală gratuită CC0, câte o piesă pe eră. |

## 2. Scop și milestone-uri

| # | Decizie |
|---|---|
| Q3 | Întâi scheletul întregii campanii (toate erele, timeline, tranziții, muzeu, final), apoi umplut milestone cu milestone. Nu doar vertical slice: jocul întreg. |
| Q39 | **M1** = scheletul campaniei (toate erele pe timeline, tranziții, final, muzeu gol) + Prolog + Cap. 0 complete și finisate + developer mode + save/export + RO. Cele 2 mockup-uri vizuale se fac la începutul M1. |
| Q14 | Campania v1: **10–15 ore**, apoi crește din conținut. Ținta originală a autorului era 15–20 h. |

## 3. Developer mode (Q6)

Prezent și în build-ul publicat, ascuns: `Ctrl+Shift+D` sau `?dev=1`. Save-ul folosit cu dev mode e marcat „dev” (fără achievements/leaderboard).
Funcții: bani / Research Data / reputație la cerere; viteză liberă ×1–×1000 (input numeric); salt la orice an, capitol sau generație;
terminare research (selectiv sau tot); deblocare toate modulele; terminare taskuri active; acordare certificări benchmark;
declanșare evenimente (shutdown, faliment, criză, IPO); god mode fără căldură; inspectorul intern al formulelor; snapshot-uri de stare încărcate instant.

## 4. Ritm și timp

| # | Decizie |
|---|---|
| Q12/Q14 | Artifactul a fost perceput ca prea lent. Viteze normale **1× / 3× / 10×** + pauză. Primul proiect terminat în ~45 s, primul blocaj în ~2 min, niciodată mai mult de 60–90 s fără ceva util de făcut. |
| chestionar Q34 | Reperul actual e 60–90 s (Q14); cele 2–3 min din chestionar sunt toleranța veche. Q36: viteza arbitrară doar în dev mode. |
| chestionar Q23 | Anii avansează automat. |
| Q32 | **Competitor Gap**: dacă rămâi în urma calendarului istoric → avertisment, apoi penalizare treptată (oferte mai slabe, reputație). Plus **proiecte de recuperare** cât ești în urmă (programe guvernamentale de urgență, parteneriate, licențe de tehnologie de la competitori) — mai scumpe/riscante, dar te propulsează. |

## 5. Grila, scara și blueprint-urile

| # | Decizie |
|---|---|
| Q15 | Piesele lipite se conectează automat; pentru distanță se trag cabluri. Rețele separate putere/date. Auto-routing pornit dintr-un buton. Module multi-celulă și rotibile. |
| Q16 | O singură grilă până la Cap. 2; Blueprint-uri de la finalul Cap. 0; rack și facility din Cap. 3; portofoliu de locații din Cap. 4. |
| Q35 | **Test Bench** (simulator de blueprint): gratuit, rulează blueprint-ul izolat, accelerat (~5 s reale), pe profilul unui task ales; arată compute, temperatură, putere, limitări; comparație A/B. Același motor dă „ce-ar fi dacă” înainte de Apply în Design Mode. Se deblochează cu blueprint-urile. |
| Q34 | Fără clicker producător. **Intervenții de operator** (tub ars, releu blocat, hotspot) reparabile cu click pentru un mic bonus; ignorate, se rezolvă singure mai încet; research → operatori → diagnoză automată. **Diagnostic Pulse**: click pe modul arată fluxul de date și blocajul (doar informație). Nicio acțiune obligatorie repetitivă (chestionar Q09). |
| chestionar Q91–93 | Nu muți hardware live: Design Mode, Apply cu cost de manoperă și downtime (cluster sau tot sistemul). |

## 6. Prolog și tutorial

| # | Decizie |
|---|---|
| Q33 | Prolog 1946 = **Sala de calcul**: tabel balistic pe coloane, „cărți” de operatori trase pe etape (viteză, rata de erori), erori roșii care se propagă, verificatori, calculatoare mecanice și tabulatoare. Finalul prologului = **programarea primei mașini prin cabluri** (plugboard), care e tutorialul de rutare. Se poate sări. |
| Q36 | Două niveluri de ghidare: **Ghidat / Inginer**. Două dificultăți: **Normal** și **Relaxat** (deadline-uri mai largi, fără pierderea jocului la al doilea faliment). Fizica e aceeași. |

## 7. Economie

Q19: introdusă treptat. Cap. 0: cash, mentenanță, energie cu inflație istorică, împrumut. Cap. 1: granturi, spațiu închiriat sau cumpărat (cumpărarea mult mai scumpă), evenimente (criza RAM etc.). Cap. 2: firmă privată vs IPO cu investitori.
Faliment ca la chestionar Q41 (prima dată salvat, a doua oară pierzi; în Relaxat nu pierzi). Salvage 35%. Dolari istorici. Contracte cu plată redusă proporțional sub SLA (chestionar Q72), hold fără penalizare pentru proiecte de tip voluntar, abandon cu penalizare (chestionar Q71).

## 8. Research și automatizare

- Q20: o monedă, Research Data; doi arbori: Hardware și Software/Algoritmi. Experimente cu șansă afișată; eșecul dă Diagnostic Data care crește șansa următoare. Respec cu bani și timp. Ramuri exclusive unde au sens.
- Q21: automatizare IF/THEN în stil Scratch (care se afișează ca pseudo-cod) din Cap. 1; AND/OR, timere, reguli între clustere ulterior. Răcirea poate funcționa complet automat.

## 9. Campania

- Q22: 3–5 tranziții de generație pe capitol. Ecran cu piese Compatibile / Adaptabile / Învechite, variantă sigură propusă automat; jucătorul alege salvage sau păstrare.
- Q37: Cap. 5 = lanț EUV cu **panou de calibrare** (momentul picăturii, energia pre-pulsului, focalizarea pulsului principal, protecția la debris, grafic live al stabilității plasmei; mai multă putere = stabilitate mai mică). Rețeta bună se salvează și se automatizează.
- Q23: Cap. 6 = o arhitectură principală + max. 2 de suport, capitol mai lung. Cap. 7 = quantum ca accelerator pe al doilea canvas, grafic de coerență care se înroșește, alegerea tehnologiei de qubit, explicată în joc.
- Q24: Singularity Data = rezultatul final; Fundamental Insights = moneda de la Boundary Reset. Întâi upgrade-uri meta cu funcții, apoi bonus endless mic fix. v1 are 5 challenge-uri: Compute Cup, Fixed Budget, Low Power, No Overclock, Speedrun Generation.
- Q27: mesaje scurte de la personaje doar la crize și schimbări de arhitectură. Proiecte militare refuzabile (costă unele granturi, deschid altele). Companii fictive recognoscibile („Closed AI”).

## 10. UI, vizual, meta

- Q38: layout-ul **se decide după mockup-uri** (propunerea: stânga navigație, centru grilă, jos Build Tray cu inventar+catalog, dreapta taskuri/telemetrie/inspector, sus Cash/Useful Compute/Power/Temperatură + dată, log ascunzibil, panouri redimensionabile).
- Q29: aspect care evoluează pe ere (amber CRT → terminal verde → PCB → rack → modern → mov quantum), Matrix mediu, scanlines/glitch moderate, reduced motion / efecte reduse. Autorul a plăcut și stilul artifactului: **2 mockup-uri** (stilul artifactului vs evoluția pe ere), alege el.
- Q28: Info Lens: tooltip scurt → detalii inginerești → formulă → intrare de wiki. Texte scrise de Luna, verificate de orchestrator.
- Q26: ~60 achievements în v1, grilă pe rânduri/coloane ca în Prestige Tree, popup dreapta-sus cu sunet.
- Q25: leaderboard doar local.
- Temperatură în °C pentru infrastructura clasică (K/mK la criogenie quantum), heatmap comutabil, zone normal/portocaliu/critic; rezoluție principală 1920×1080, 1280×720 test de layout compact.

## 11. Modul de lucru (orchestrare)

| # | Decizie |
|---|---|
| — | Reguli de bază: `legacy-docs/OVERCLOCK-orchestrare.md` (Opus orchestrează; Haiku xhigh categoria A; Sonnet high categoria B; scara de escaladare; jurnal în `ORCHESTRATION_LOG.md`). |
| Q8 | Claude (Haiku/Sonnet): arhitectură, simulare, UI, grilă. **Codex Luna**: conținut (taskuri, module, research pe ere, texte istorice), traduceri EN, enciclopedie. **Codex Sol high**: sisteme izolate cu interfață clară (bot de balansare, contracte procedurale, editor de automatizare) + review pe taskurile mari în timpul lucrului. **Astra high**: council de design la început și audit la fiecare milestone. Tot ce scrie GPT se verifică înainte să intre în cod. |
| Q9 | ~3–4 agenți Claude + 1–2 Codex în paralel, pe fișiere separate. Scad când fereastra de 5 h trece de 70%. |
| Q10 | Commit + push pe `v2` după fiecare task trecut de review, fără a întreba. |
| Q11 | Raport de usage (Claude + Codex) la fiecare milestone și când fereastra de 5 h trece de 80%. Niciun agent nou peste 90% din limita săptămânală la oricare plan. |
| Q12 | Autorul joacă fiecare milestone; un bot automat parcurge jocul și raportează blocaje/așteptări. |
| Q40 | Council-ul și construcția rămân în threadul orchestratorului (nu în coordonatorul proiectului). |
| — | Conversația cu autorul în română. Documentația pentru autor în română; brief-urile pentru agenți pot fi în engleză. |

## Q38 — stil UI (22.12.2026)

Direcția: mockup-ul B (evoluție pe ere), cu modificările din `docs/feedback/2026-12-22-mockup-b.md`. Fontul și mărimile de text rămân aceleași în toate erele. Tab Wiki separat. Se mai fac două mockup-uri (B2-dev și C) înainte de UI-ul real.

## Baza nouă (23.12.2026) — câștigă peste tot ce e mai vechi

Sursa: `docs/feedback/2026-12-23-baza-noua.md`.

- Jocul construit de autor în `C:\PC\temp\test_opus` (era tuburilor, 1946–1948) este baza: simulare, interfață, artă, animații, ecran de start, sunet, wiki. Folderul autorului nu se modifică.
- Nivelul lui de calitate e obligatoriu pentru toate erele următoare. Mockup-urile A, B, B2 și C nu mai sunt sursă pentru UI.
- Fără bara de ere din B2. Schimbarea erelor intră în modul de dezvoltare existent (consola `` ` ``).
- Prologul e cel propus de noi (Q33), scris personal de orchestrator (Opus), fără agenți.
- Codex nu mai scrie cod. Rămâne Astra pentru council; deciziile i se scriu autorului, fără a aștepta aprobare.
- Simularea noastră veche (35 de generații) iese din joc și rămâne la tag-ul `v2-sim`. Conținutul ei e material de lucru, nu specificație.
- Unde se contrazic cu baza, deciziile vechi cad: viteze 1×/2×/4× (nu 1/3/10), grilă 24×16, dock în dreapta în loc de magazin jos.

## Erele campaniei (council Astra, 23.12.2026, 02:44; judecat de orchestrator)

Răspunsul întreg: `docs/council/2026-12-23-ere.md`. Autorul a cerut să i se scrie ce s-a decis, fără oprire pentru aprobare; ce nu-i place se reia.

| Temă | Decizie |
|---|---|
| Erele | **Șase**, în locul celor 8 capitole și 35 de generații: I Tuburi (1946–1948, așa cum e), II Tranzistoare și mainframe-uri (se termină cu microprocesorul), III Calculatorul personal (World Wide Web), IV Centrele de date (arhitectura Transformer), V Inteligența artificială (acceleratorul cuantic comercial), VI Calculul cuantic (calculatorul tolerant la erori, final). Nu mai există tranziții de generație în interiorul unei ere. |
| Mecanica proprie | I uzura tuburilor · II alimentarea procesorului cu date (benzi, canale, memorie tampon) · III localitatea datelor (cache) · IV disponibilitatea serviciului (rânduri care cad împreună) · V sincronizarea antrenării (toți așteaptă ultimul) · VI coerența. Mecanica erei vechi dispare sau se automatizează. |
| Tranziția | Rămân firma, distincțiile, enciclopedia, blueprint-urile ca unealtă și muzeul cu mașina exactă. Se închid banii, contractele, inventarul, cercetarea. Sala nouă primește un buget fix. Moștenirea: o piesă gratuită pentru proba de vârf trecută cu mult peste cerință, una pentru proba susținută; se vede ce ai câștigat. |
| Grila | Una singură, 24×16, fără al doilea nivel în v1. O celulă înseamnă alt lucru în fiecare eră. |
| Interfața | Pozițiile, scurtăturile, dock-ul, Design Mode, Pulse, harta termică și două contracte simultane rămân identice. Se schimbă materialele, mecanismele, sunetul, instrumentul din Controls, regula spațială. |
| Ordinea | Era II completă înainte de era III. Mecanica se testează întâi în simulare: trei configurații, șase contracte, fiecare configurație câștigă cel puțin unul. |

Corecturile orchestratorului față de council:
- Era II începe în **1958** (primele calculatoare comerciale cu tranzistoare), nu în 1949.
- Culoarea erei II rămâne **albastrul-gheață** pe care jocul autorului îl capătă deja după dezvăluirea tranzistorului; verdele rămâne pentru era III.
- Durata țintă a erei II e **70–80 de minute**, nu 105: autorul a cerut mai puțină așteptare.
- Tamburul magnetic ia locul „tamponului rapid”: ține doar date, nu și programe, deci are alt rol decât memoria cu ferite.

### Precizări la construirea erelor V și VI (23.12.2026, orchestrator)

- **V**: acceleratoarele matriciale au 6 cifre, contractele științifice cer 8. Rackurile GPU rămân deci utile până la sfârșit, într-un cluster separat.
- **V**: antrenarea nu plătește și întârzierea de cablu; distanța contează o singură dată, prin insule.
- **VI**: fără ventilatoare (zguduie cipurile). Rackurile calde se răcesc prin distanță.
- **VI**: corecția erorilor costă 40% din producție; decodoarele lucrează doar la erori, procesoarele clasice doar la lipit.
- **VI**: oferta estimează cu cea mai bună tăietură și o spune, altfel recomanda „+1137% compute” pentru un circuit care trebuia doar tăiat.
- **Final**: nu există era VII. Ultimul ecran arată cele șase hale exact cum le-a lăsat jucătorul.
