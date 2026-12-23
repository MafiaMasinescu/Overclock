# Jurnal de rutare

O linie după fiecare task. Categorii: A (Haiku xhigh), B (Sonnet high), C (decizie a autorului), X (Codex: Luna / Sol / Astra).

| Data | Sarcină | Categorie | Model(e) | Runde | Escaladat? | Rezultat / lecție |
|---|---|---|---|---|---|---|
| 2026-12-21 | Grill (3 runde), repo `v2`, documente de context | C | Opus | — | nu | Toate deciziile în `docs/DECISIONS.md`. |
| 2026-12-21 | Council de design pe plan | X | Astra 6.3 high | 1 | nu | Bun: M1 împărțit în M1a/b/c, Design Mode lipsea, bot mai devreme, M5 în 3. ~3 min, 4% din 5 h Codex. |
| 2026-12-21 | 2 mockup-uri vizuale + salvarea artifactului vechi | B | Sonnet high | 1 | nu | Livrat din prima, verificat la 1080p și 720p. ~205k tokeni subagent. |
| 2026-12-21 | T0.1 scaffold | A | Haiku xhigh | 1 | nu | Toate cele 4 verificări trec, verificat și de orchestrator. ~102k tokeni. |
| 2026-12-21 | T0.2 nucleul simulării | B | Sonnet high | 1 | nu | 711 linii cu teste, 20 teste noi, curat. ~88k tokeni. |
| 2026-12-21 | T0.3 schema de conținut + scheletul campaniei | B | Sonnet high | 2 | nu | Runda 2: ani fracționari → întregi, prologul scos din calendar. ~110k tokeni. |
| 2026-12-21 | T0.5 i18n | A | Haiku xhigh | 1 | nu | Curat, toate verificările trec. |
| 2026-12-21 | T0.4 save | A | Haiku xhigh | 2 | nu | Runda 2: sloturi corupte afișate ca „damaged”. ~155k tokeni. |
| 2026-12-21 | Review cod v2 (nucleu, conținut, i18n) | X | Sol 6.2 high | 1 | nu | 9 importante, 4 minore; toate reale. Bun ca verificare independentă. |
| 2026-12-21 | T1.4 research | A | Haiku xhigh | 1 | nu | Curat. Lecție orchestrator: commit doar cu căi explicite, nu `git add -A` cât lucrează alți agenți (am inclus din greșeală fișiere WIP în d2918cf). |
| 2026-12-21 | T1.1 fizica hardware | B | Sonnet high | 1 | nu | 22 teste, 0,018 ms/tick la 24×16. Boost limitat de memorie (momentul din minutul 8) testat. |
| 2026-12-21 | T1.8b puzzle plugboard | X | Sol 6.2 high | 1 | nu | 3 puzzle-uri, diagnostice, teste. Curat. |
| 2026-12-21 | T1.6 benchmark-uri | X | Luna 6 high | 1 | nu | Curat; typecheck blocat doar de prologul în lucru. |
| 2026-12-21 | Fixuri review #7–#12 (content, i18n) | A | Haiku xhigh | 1 | nu | Toate cu teste de regresie. |
| 2026-12-21 | T1.3 taskuri și contracte | B | Sonnet high | 1 | nu | Primul proiect în 39,9 s (ținta 45). Plata serviciilor de reechilibrat cu conținutul real. |
| 2026-12-21 | T1.2 rețele de cabluri | X | Sol 6.2 high | 1 | nu | 12 teste, rutare <20 ms. Curat. |
| 2026-12-21 | T1.8a logica prologului | B | Sonnet high | 2 | nu | Runda 2: primul blocaj structural (1:48–1:53 pe toate seed-urile 1–24); rata de eroare observată, nu cea reală. |
| 2026-12-21 | Draft conținut Cap. 0 + enciclopedie | X | Luna 6 max | 1 | nu | 14 module, 16 taskuri, 20 research, 8 evenimente, 27 intrări. Calitate bună. De rezolvat la conversie: unitățile compute (draftul e în FLOP/s, hardware-ul folosește 400 FLOPS/unitate). Conversia după wiring. |
| 2026-12-21 | Wiring + întărirea nucleului | X | Sol 6.2 high | 1 | nu | 306 teste. Primul proiect 45,9 s cap-coadă cu toate sistemele. A atins și content/schema + persistence (justificat: contract comun). |
| 2026-12-21 | T0.8 dev mode (simulare) | X | Sol 6.2 high | 1 | nu | 50 de teste noi; jumpToEra validat pe toate cele 35 de ere. |
| 2026-12-21 | Conversia Cap. 0 în date | X | Luna 6 high | 1 | da → Sol | Incompletă: doar module și taskuri; a stricat testele. Pusă deoparte în council/wip. Luna nu e bună pentru conversii mari cu multe constrângeri. |
| 2026-12-21 | Conversia Cap. 0 (reluare) | X | Sol 6.2 high | 1 | nu | Completă, 202 chei RO, primul proiect 37,5 s. Testele de fizică/taskuri trecute pe fixture-uri proprii (decuplate de conținut) — corect. |
| 2026-12-21 | T1.7 campania (M1a) | B→X | Sol 6.2 high | 1 | nu | 364 teste. Test prolog lent (~8 s) dă timeout ocazional în paralel — de mărit timeout-ul. |
| 2026-12-21 | Draft conținut Cap. 1 | X | Luna 6 max | 1 | nu | De convertit cu Sol după ce se termină economia. |
| 2026-12-21 | T1.10 economie + Competitor Gap | B→X | Sol 6.2 high | 1 | nu | 372 teste; testul cu două investiții greșite trece. |
| 2026-12-21 | Drafturi Cap. 2 și Cap. 3 | X | Luna 6 high | 1 | nu | Complete, structura Ch0. |
| 2026-12-21 | Conversia Cap. 1 | X | Sol 6.2 high | 1 | nu | 375 teste, 222 chei RO. |
| 2026-12-21 | Conversia Cap. 2 | X | Sol 6.2 high | 1 | nu | 377 teste; 8 feature-uri noi marcate ca unlockFeature (de implementat). |
| 2026-12-21 | Conversia Cap. 3 | X | Sol 6.2 high | 1 | nu | 379 teste. testTimeout global 60 s (prologul cu 24 de seed-uri e lent). |
| 2026-12-21 | Drafturi Cap. 4, 5, 6 | X | Luna 6 high | 1 | nu | Complete. |
| 2026-12-21 | Conversia Cap. 4 | X | Sol 6.2 high | 1 | nu | 381 teste; 20 feature-uri unlockFeature de implementat. |
| 2026-12-21 | Draft Cap. 7 + epilog; draft achievements (60) | X | Luna 6 high | 1 | nu | Complete. |
| 2026-12-21 | Conversia Cap. 5 | X | Sol 6.2 high | 1 | nu | 383 teste. |
| 2026-12-21 | Conversia Cap. 6 | X | Sol 6.2 high | 1 | nu | 385 teste. |
| 2026-12-21 | Conversia Cap. 7 + epilog | X | Sol 6.2 high | 1 | nu | 389 teste. Toată campania e în date. Ritmul primului proiect Ch7 > draft: de calibrat la playtest. |
| 2026-12-21 | Traducere EN (1.949 chei) | X | Luna 6 high | 1 | da | A renunțat fără să scrie nimic: prea mare dintr-o bucată. Reluare pe loturi după achievements. |
| 2026-12-21 | Sistemul de achievements | X | Sol 6.2 high | 1 | nu | 60/60 (58 exact, 2 adaptate), 405 teste. 5 așteaptă sistemul de challenge. |
| 2026-12-21 | Traducere EN (reluare) | X | Luna 6 low ×11 + medium ×2 | 2 | nu | Loturi de ~140 chei, răspuns JSON direct în -o (Luna eșuează la scrierea fișierelor mari prin PowerShell). 2.158/2.161; scriptul de merge verifică cheile și placeholderele. |
| 2026-12-21 | Review 2 (tot codul) | X | Sol 6.2 high | 1 | nu | 3 critice (soft-lock Ch5 G4, dovadă pierdută Ch7, primul faliment în Normal), 4 ridicate (exploit recuperare, împrumut, retrofit), 6 medii. Fixuri: conținut acum, sim după automatizare. |
| 2026-12-21 | Automatizare IF/THEN (Cap. 1) | X | Sol 6.2 high | 1 | nu | 20 teste; scenariul termic trece. |
| 2026-12-21 | Fixuri conținut review 2 + test de accesibilitate | X | Sol 6.2 high | 1 | nu | Testul nou a găsit încă 5 generații subfinanțate; reparate. 427 teste. |
| 2026-12-21 | Fixuri simulare review 2 | X | Sol 6.2 high | 1 | nu | 9/9 cu teste de regresie; 436 teste. |
| 2026-12-21 | Quantum + meta (prima pornire) | B | Sonnet 5.5 (cerut 5.6) | 0 | da → Sol | Oprite după ~1 min: aliasul `sonnet` = 5.5, autorul vrea 5.6. Verifică modelul real imediat după pornire. |
| 2026-12-21 | Mecanicile Cap. 2 | X | Sol 6.2 high | 1 | nu | 8 feature-uri: 5 complete, 2 simplificate, 1 doar în simulare. |
| 2026-12-21 | Sistemul quantum (Cap. 7) | X | Sol 6.2 high | 1 | nu | 24 teste. Nelegat încă. |
| 2026-12-21 | Meta: Singularity, Boundary Reset, challenge-uri | X | Sol 6.2 high | 1 | nu | 22 teste. Nelegat încă; plafoanele de calibrat la playtest. |
| 2026-12-21 | Legarea quantum + meta | X | Sol 6.2 high | 1 | nu | 496 teste, cap-coadă până la un run nou No Overclock. A găsit alimentarea din Cap. 7 de ~27× prea mică: de auditat bilanțul pe toate capitolele. |
| 2026-12-21 | Audit de echilibrare pe toate capitolele | A | Haiku 5.5 xhigh | 1 | nu | 399 de marcaje (estimări); a descoperit nepotrivirea de scară din Cap. 6–7. Testul de accesibilitate verifica bani și dovezi, nu și dacă un layout real atinge pragurile. |
| 2026-12-22 | Audit riguros al codului (cerut de autor) | A | Sonnet 5.6 | 1 | nu | Bănuiala de overclutter e parțial adevărată: ~11% din cod. Mutațiile au arătat 5 comportamente netestate; CH0_BENCHMARKS verificat și de orchestrator. |
| 2026-12-22 | Mockup B2-dev și mockup C | B | Sonnet 5.6 ×2 | 1 | nu | Verificate de orchestrator în 6 ere: fără text tăiat, un font, colțuri consecvente, popup-ul din B2 apare abia după așteptare. |
| 2026-12-22 | Curățarea codului, trecerea 1 | A | Sonnet 5.6 | 1 | nu | −1.326 linii net; 445 de teste. A corectat două afirmații ale auditului (o cale „legacy” era folosită). |
| 2026-12-22 | Curățarea codului, trecerea 2 | A | Sol 6.2 high | 1 | parțial | Bună, mai puțin proiecția Low Power (cerută chiar de brief): refăcută de orchestrator, −65 de linii. |
| 2026-12-22 | Planificatorul de evenimente | X | Sol 6.2 high | 1 | nu | 6 teste. Scoasă migrarea pentru salvări vechi (joc nelansat). |
| 2026-12-22 | Mecanicile Cap. 3, 4, 5 | X | Sol 6.2 high ×3 | 1 | parțial | 50 de funcții, ~12–20% din fereastra de 5 h fiecare. Cap. 5 a stricat diacriticele din 5 texte; testele nu verificau. |
| 2026-12-22 | Mecanicile Cap. 6 | X | Sonnet 5.6 | 1 | parțial | 13 funcții, cel mai simplu cod din cele patru (~7 min). A semnalat singur salturile dev care completau ambele ramuri; reparat generic de orchestrator. |
| 2026-12-22 | Echilibrare în simularea reală | X | Sonnet 5.6 | 1 | nu | ~39 min; 35 de layout-uri jucate în test (~10 s). A găsit un exploit de bani și un obiectiv blocat în Cap. 5 G2. |
| 2026-12-22 | Repararea textelor EN | A | Sonnet 5.6 | 1 | nu | 629 de texte; lecție: la traduceri se verifică și limba textului, nu doar cheile. |
| 2026-12-22 | Review Cap. 3–6 + echilibrare | review | Sol | 1 | da | 14 constatări, toate confirmate. Nu a rulat la 08:49 (sesiune oprită), reluat la 15:57. |
| 2026-12-22 | Repararea a 13 constatări | X | Sol | 1 | nu | 568 teste; ~15% din fereastra de 5 h. |
| 2026-12-22 | Ritm jucat, generație cu generație | X | Sonnet 5.6 | 1 | nu | ~2 h; jucător automat de 492 de linii, dar testele au scăzut la 2 probe implicite. |
| 2026-12-22 | Sesiunea de joc în browser + panou dev | B | Sonnet 5.6 | 1 | nu | ~12 min, ~700 de linii. Corectat de mine: scurtătura (brief-ul meu cerea F2, decizia e Ctrl+Shift+D) și cercetarea finalizată după calendar în loc de generația jucătorului. |
| 2026-12-23 | Baza autorului pusă în repo | — | Opus | 1 | nu | Simularea veche scoasă (tag v2-sim). Lecție: calitatea vizuală se judecă pe piese pictate și mecanisme, nu pe panouri. |
| 2026-12-23 | Prologul: sala de calcul și mașina cablată | — | Opus | 1 | nu | Cerut de autor fără agenți. Verificat jucându-l cu mouse-ul prin Playwright. |
| 2026-12-23 | Panoul de dezvoltator cu salturi | — | Opus | 1 | nu | Test: fiecare salt lasă un joc care rulează un minut fără opriri. |
| 2026-12-23 | Datele erei 1 scoase în `EraDef` | — | Opus | 1 | nu | Dovada că jocul nu s-a schimbat: botul dă exact același rezultat înainte și după. |
| 2026-12-23 | Misiunile se bifează și pe pauză | — | Opus | 1 | nu | Raportat de autor. Pașii și distincțiile se verificau doar în tick. |
| 2026-12-23 | Council pentru ere | C | Astra high | 1 | nu | Folositor: șase ere cu câte o mecanică. Corectat: anul de start, culoarea, durata. |
| 2026-12-23 | Era II completă | — | Opus | 1 | nu | ~40 min. Mecanica testată întâi în simulare (trei săli, fiecare câștigă alte contracte), abia apoi desenată. Lecție: capturile de ecran au prins ce testele nu văd (titlu descentrat, text de muzeu din altă eră). |
| 2026-12-23 | Era III completă | — | Opus | 1 | nu | ~35 min. Botul s-a blocat de două ori și a arătat două probleme reale: un contract acceptat fără piesa cerută de partea a doua (acum avertizează) și garajul care se încălzea fără leac. |
| 2026-12-23 | Era IV completă | — | Opus | 1 | nu | ~30 min. Zonele de avarie au ieșit din rețeaua de curent existentă, fără un sistem nou: o zonă stinsă e o zonă fără curent. |
| 2026-12-23 | Era V completă | — | Opus | 1 | nu | ~45 min. Contractele științifice cer 8 cifre, iar acceleratoarele matriciale au 6: de aceea insula GPU rămâne utilă până la sfârșit. Formatele de numere au fost extinse până la T, TiB și MW. |
| 2026-12-23 | Era VI și finalul jocului | — | Opus | 1 | nu | ~55 min. Corecția erorilor era gratuită și câștiga mereu, acum costă 40% din producție. Testul cu buget fix pedepsea laboratoarele mari, acum măsoară energia pe operație. Textele generale din erele târzii nu mai vorbesc despre tuburi. |
| 2026-12-23 | Tura a doua: căutare de erori | — | Opus | 1 | nu | Clickuri la întâmplare, jucător la întâmplare, campanie dintr-o bucată. Reparate: ecran negru la wiki după schimbarea erei, companie ruinată fără ieșire în erele IV–VI, unități greșite în muzeu. |
