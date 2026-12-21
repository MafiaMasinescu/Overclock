# OVERCLOCK v2 — Verdictul consiliului de design

**Aș aproba direcția, cu restructurarea M1 și M5 înainte de implementare.** Planul acoperă bine sistemele, dar verifică prea târziu dacă interacțiunea dintre ele produce un joc captivant. Cel mai important criteriu este ca jucătorul să înțeleagă de ce o modificare aparent bună i-a îmbunătățit sau înrăutățit sistemul.

## 1. Cele mai mari cinci riscuri

| Risc | Cum l-aș reduce |
|---|---|
| **1. M1 devine jumătate din joc.** Fizică, economie, campanie, tutorial, două simulatoare, blueprint-uri și developer mode înaintea primului playtest serios. | Împart M1 în trei versiuni jucabile interne. Autorul testează prima buclă înainte să fie terminată economia. Păstrez integral obiectivele Q39. |
| **2. Moștenim ritmul greșit din conținutul vechi.** Botul anterior termina primul task în 178–179 s, întâlnea primul blocaj după 356–357 s și avea o așteptare forțată de 299 s. | Refolosesc conceptele și definițiile, recalibrez operațiile, costurile și recompensele. Testez întâi la 1x. Viteza 10x nu trebuie să ascundă timpi morți. |
| **3. Strategia dominantă devine cumpărarea următorului modul.** Formula multiplicativă poate crea iluzia complexității chiar dacă există o singură configurație optimă. | Fiecare generație primește minimum două profiluri de sarcini cu cerințe opuse. Aceeași investiție trebuie să fie excelentă pentru unul și discutabilă pentru celălalt. |
| **4. Competitor Gap produce o spirală de faliment.** Jucătorul rămas în urmă primește mai puțini bani exact când are nevoie de investiții. | Asigur permanent o cale de recuperare accesibilă cu hardware-ul existent. Un proiect guvernamental poate avansa echipament contra unei cote din veniturile viitoare. Testez explicit o partidă cu două investiții greșite consecutive. |
| **5. Simularea nu scalează la rack-uri și 1000x.** O grilă termică pentru fiecare server multiplicat devine costisitoare. | Din M1 verific dacă un blueprint poate fi evaluat izolat. În M3, instanțele identice cu aceeași încărcare împart calculele, iar simularea detaliată rămâne pentru configurațiile distincte. |

## 2. Modificări concrete în PLAN.md

### M0 — Fundația

- **T0.6 primul**, conform STATUS. Ambele mockup-uri trebuie să arate același sistem supraîncălzit, un contract activ și o modificare în Design Mode. Comparăm lizibilitatea în gameplay.
- **T0.7 împărțit.** Shell și randare în M0. Plasarea validată, rotația, inventarul și heatmap-ul funcțional odată cu simularea.
- **T0.8 împărțit.** În M0 intră viteza, resursele, marcajul dev și snapshot-urile. Comenzile specializate apar odată cu sistemele controlate.

### M1 — Trei versiuni jucabile interne

| Etapă | Conținut |
|---|---|
| **M1a — Campania** | T1.7 separat în timeline, tranziții, muzeu gol și final accesibil prin dev. Competitor Gap intră ulterior, împreună cu economia. |
| **M1b — Primele 10 minute** | T1.1 + T1.2 + T1.3 simplificat, Prolog, Boost, Diagnostic Pulse, trei contracte și primul upgrade. Primul playtest al autorului. |
| **M1c — Foundations complet** | Restul economiei, cercetării, certificărilor, generațiilor, recuperării, blueprint-urilor, Test Bench și finisajelor. |

**Taskuri lipsă sau poziționate greșit**

- Adaug explicit **Design Mode, inventar, Apply, salvare la 35%, manoperă și downtime**. Sunt centrale în deciziile aprobate și insuficient reprezentate în plan.
- Mut T1.14 înainte de finalizarea conținutului. Botul raportează prima recompensă, primul blocaj și cea mai lungă perioadă fără investiție sau realocare utilă.
- Integrez tutorialul și Info Lens progresiv. T1.13 devine verificarea experienței complete.
- Salvez configurația la fiecare tranziție încă din M1, chiar dacă muzeul rămâne vizual gol.
- Adaug Workload Suite ulterior, când există profiluri suficient de diferite pentru a justifica certificarea.

### M2–M6

Aș separa M3 în rack/facility și apoi portofoliu/acceleratoare. Aș împărți obligatoriu M5 în **M5a Beyond Silicon, M5b Quantum, M5c Epilog și meta**. Fiecare introduce suficiente riscuri pentru un playtest propriu.

Buget orientativ pentru o campanie de 12 ore, în minute, pentru capitolele 0–7: **45 / 60 / 75 / 85 / 90 / 100 / 130 / 105**. Rămân 30 de minute pentru Prolog și Epilog. Duratele vechi din GDD depășesc ținta v2.

## 3. M1 — Primele zece minute

Propun următorul traseu la **1x, Normal, Ghidat**. Timpii sunt ținte de balansare, fără blocaje artificiale impuse prin cronometru.

| Timp | Ce face jucătorul |
|---|---|
| **0:00–1:00** | Prolog. Primește un tabel scurt și trei operatori. Îi distribuie între calcul și verificare. La **0:45** livrează primul proiect, primește bani și vede numărul de rânduri validate pe minut. |
| **1:00–2:00** | Acceptă un tabel mai mare. Alege între un operator rapid cu erori și unul precis. Erorile încep să se propage între coloane. |
| **2:00–3:00** | **Primul blocaj.** Verificarea nu mai ține pasul. Poate muta un calculator uman la verificare sau cumpăra un calculator mecanic. Vede imediat diferența de debit valid. |
| **3:00–4:00** | Cumpără tabulatorul. Programează prima mașină prin plugboard, conectând alimentarea și traseul datelor. Aceeași lucrare se termină spectaculos mai repede. |
| **4:00–5:00** | Cap. 0. Primește instalația funcțională rezultată din Prolog. Alege un proiect de traiectorii sau unul civil de prognoză. Pornește și serviciul de recensământ în al doilea slot. |
| **5:00–6:00** | Distribuie capacitatea între serviciu și proiect. Încearcă Boost. Temperatura și consumul cresc, iar timpul estimat scade vizibil. |
| **6:00–7:00** | Apare primul hotspot. Diagnostic Pulse arată pierderea termică. Poate reveni la Balanced sau investi în ventilație prin Design Mode. |
| **7:00–8:00** | Livrează proiectul. Alege prima cercetare între alimentare mai bună și optimizarea procesării datelor. Vede beneficiul estimat înainte de alegere. |
| **8:00–9:00** | Acceptă un studiu intensiv în memorie. Descoperă că Boost aproape nu ajută. Explain Loss indică memoria drept limitare dominantă. |
| **9:00–10:00** | Alege între registre suplimentare, reorganizarea instalației și eliberarea capacității serviciului. Compară rezultatul și vede obiectivul următoarei generații. |

La Skip Prolog, ofer o configurație echivalentă și un prim contract electronic calibrat pentru aproximativ 45 s.

**Momentul decisiv este minutul 8.** Jucătorul descoperă singur că mai multă frecvență poate însemna doar o factură mai mare. Aici începe strategia inginerească.

## 4. Identitatea mecanică a celor opt capitole

Trei idei per capitol, reutilizând grila, profilurile de taskuri, telemetria și automatizarea.

| Capitol | Ideea 1 | Ideea 2 | Ideea 3 |
|---|---|---|---|
| **0. Foundations** | Tuburi rapide și fierbinți | Trasee care consumă spațiu | Program stocat care elimină recablarea |
| **1. Integrated Circuits** | Densitate contra yield | Adaptoare între standarde | Primele reguli IF/THEN |
| **2. Microprocessor** | Cache contra RAM | Emulare contra compatibilitate nativă | Specializare RISC/CISC |
| **3. Networked Compute** | Replicarea serverelor | Congestie între rack-uri | Capacitate donată inițiativelor globale |
| **4. Power Wall** | Împărțirea CPU/GPU | Buget energetic între locații | Trasee de răcire cu lichid |
| **5. Chiplets & AI** | Calibrare EUV | Chiplet-uri mici contra costului interconectării | HBM pentru training sau inference |
| **6. Beyond Silicon** | Arhitectură principală cu limitare proprie | Suporturi care compensează limitarea | Reutilizarea infrastructurii existente |
| **7. Quantum** | Execuție în fereastra de coerență | Qubiți utili contra redundanță | Capacitate clasică rezervată corecției erorilor |

## 5. Contradicții și riscuri în DECISIONS.md

- **Q27 și Q33 — proiectele militare refuzabile.** Prologul balistic poate rămâne, cu o alternativă civilă. Mai grav, în `legacy-docs/content/tasks.json`, numai proiectul balistic acordă `evidence-tube-failure-log`, cerut obligatoriu în `research.json`. Acord aceeași dovadă și printr-un proiect civil.
- **Q7 versus PLAN M6.** EN este aprobat la fiecare milestone. M6 trebuie să conțină revizia finală a traducerilor.
- **Temperatura exclusiv în °C versus Quantum.** Păstrez °C pentru infrastructura clasică și folosesc K/mK pentru criogenie, conform intenției originale.
- **Q12/Q14 versus vechiul Q34.** Aș trata 60–90 s drept reperul actual. Cele 2–3 minute sunt toleranța istorică depășită.

Nu văd motive pentru redeschiderea celorlalte decizii aprobate.

**Recomandarea principală pentru Opus:** după scheletul campaniei, prioritizează primul moment în care jucătorul identifică singur un blocaj, încearcă o soluție și măsoară rezultatul. Dacă acel moment este satisfăcător, OVERCLOCK are o fundație pe care merită construite toate cele opt capitole.