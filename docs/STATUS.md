# Starea curentă

Actualizat: 2026-12-21

## Unde suntem

- Grill-ul cu autorul s-a încheiat (3 runde). Deciziile: `docs/DECISIONS.md`.
- Branch `v2` creat din `main` (65b8640). Codul vechi eliminat din `v2`, păstrat sub tag `gpt-legacy`.
  În `v2` au rămas doar `legacy-docs/` (GDD/TDD vechi, conținut JSON vechi, dosarul de transfer, regulile de orchestrare).
- Scaffold T0.1 gata: Vite 8 + TS 5.9 strict + React 19 + Pixi 8 + Vitest + Playwright (npm, Node 24).

## Ce urmează (în ordine)

1. ~~Council~~ făcut 21.12 → `docs/PLAN.md` revizuit, raport în `docs/council/`.
2. Mockup-urile sunt gata (`docs/mockups/`; artifacte: A https://claude.ai/artifact/MERfCALCcJKbHTtRYX3kNN , B https://claude.ai/artifact/T2GwkdhT2URrxLSZAVZBBX ). Așteaptă alegerea autorului (stil + layout, Q38).
3. Gata: T0.2 sim core (`src/sim`), T0.3 conținut + scheletul campaniei (`src/content`, ani întregi, prologul în afara calendarului), T0.5 i18n (`src/i18n`). În lucru: T0.4 save (`src/persistence`, Haiku), T1.1 fizica hardware (`src/sim/systems/hardware`, Sonnet), T1.8a logica prologului (`src/sim/systems/prologue`, Sonnet). Sistemele noi NU editează fișierele de bază din `src/sim`; orchestratorul le leagă.
4. După alegerea stilului: T0.7 shell UI + grid, T0.8 dev mode, UI prolog; apoi T1.2 conexiuni, T1.3 taskuri, T1.7 campania (M1a/M1b).

## Întrebări deschise pentru autor

- Q38 layout: după mockup-uri.

## Comenzi

`npm run dev` (port 5173) · `npm run typecheck` · `npm test` · `npm run build` · `npm run e2e`
Structura: `src/sim` (pur, fără DOM/React/Pixi — test de graniță), `src/content`, `src/render`, `src/ui`, `src/i18n`, `src/dev`, `e2e/`.

## Usage (ultimul raport)

- 2026-12-21 ~10:45 UTC — Claude: 7% / 5 h, 19% săptămânal (reset 22.12 10:00 ora RO). Codex: 4% / 5 h, 1% săptămânal.

## Coada: întărirea nucleului (din review-ul Sol, `docs/council/2026-12-21-sol-review-1.md`)

De făcut DUPĂ ce termină agenții din `src/sim/systems/*` (ca să nu schimbăm API-ul sub ei):
- #1 `loadGame` validează structura și referințele; #2 starea doar JSON (validare la snapshot);
- #3 tick-urile restante păstrate între apeluri la viteze mari (progres independent de FPS);
- #4 ordinea sistemelor declarată (`after: [...]`) și validată;
- #5 contract de conținut `readonly` comun sim/content, cu cataloagele pentru fizică/taskuri/research;
- #6 calendarul pornește la intrarea în Cap. 0 (prologul nu consumă ani); #13 testul de graniță verifică și importurile locale spre `ui`/`render`.
Fixurile #7–#12 (content/i18n) sunt în lucru (Haiku).

## Agenți activi (actualizat 21.12, ~12:55 ora RO)

- Gata și urcate: T0.4 save, T1.1 hardware (`src/sim/systems/hardware`), T1.4 research (`src/sim/systems/research`). NELEGATE încă în engine: orchestratorul le leagă la „wiring + întărirea nucleului”.
- În lucru Claude: T1.8a prolog (Sonnet, `systems/prologue`), fixuri review content/i18n (Haiku), T1.3 taskuri (Sonnet, `systems/tasks`).
- În lucru Codex (prompturi și ieșiri în `C:\PC\miscelanous\Overclock\council\*.md` / `*.out.md`, loguri `*.log`; terminat = „tokens used” în log):
  Luna `luna-ch0` → `content-drafts/ch0-design.md` (de revizuit, apoi convertit în `src/content/ch0`);
  Sol `sol-plugboard` → `systems/plugboard`; Sol `sol-network` → `systems/network` (T1.2); Luna `luna-bench` → `systems/benchmark` (T1.6).
- Usage la 12:55: Claude 49% / 5 h (reset 17:10 ora RO), 25% săptămânal. Ardem repede: max 2 agenți Claude până la reset, restul pe Codex.
- Commit-uri: DOAR cu căi explicite (`git add <folder>`), niciodată `-A` cât lucrează alți agenți.
- Așteptăm de la autor: alegerea stilului și layout-ului din mockup-uri (A sau B) → apoi T0.7 shell UI, T0.8 dev mode, UI prolog.

## Update 21.12 ~13:05 ora RO

Gata și urcate (nelegate încă în engine): hardware, research, tasks (`systems/tasks`, primul proiect în 39,9 s), benchmark, plugboard; fixuri review #7–#12.
Încă în lucru: prolog (Sonnet), Codex `luna-ch0` (conținut Cap. 0), Codex `sol-network` (T1.2).
Următorul pas al orchestratorului când termină prologul și rețelele: un task „wiring + întărirea nucleului” (fixurile #1–#6, #13 din review + legarea tuturor sistemelor într-un `createGameWithSystems()` cu ordinea declarată: hardware → network/connectivity → tasks → research → benchmark → prologue/plugboard; evidence comun).

## Update 21.12 ~14:00 ora RO

Gata pe v2 (364 teste): toate sistemele simulării legate în `createFullGame` (src/sim/full-game.ts): network → hardware → tasks → research → benchmark → campaign (+ prologue, plugboard, dev). Cap. 0 complet în date (`src/content/ch0`, inclusiv `goals.ts`, `encyclopedia.ts`). Dev mode în simulare (`systems/dev`).
În lucru Codex: `sol-economy` (T1.10 economie + Competitor Gap), `luna-ch1` (draft Cap. 1 → content-drafts/ch1-design.md).
Lecții: Luna e bună la drafturi de design, slabă la conversii mari cu constrângeri (folosește Sol). Testul prologului durează ~8 s: în paralel poate da timeout.
Usage 13:40: Claude 73%/5 h (reset 17:10 ora RO), 28% săpt.; Codex 47%/5 h, 8% săpt.
Blocat pe autor: alegerea mockup-ului (Q38) → T0.7 shell UI, grila Pixi, panoul dev, UI prolog.

## Update 21.12 ~14:15 ora RO

Gata pe v2 (375 teste): + campania (`systems/campaign`), economia + Competitor Gap (`systems/economy`), Cap. 1 complet în date (`src/content/ch1`). Drafturi de design: ch0–ch3 în `content-drafts/`.
În lucru: `sol-ch2-convert` (Cap. 2 în date). Rețeta care merge: Luna scrie draftul (prompt `council/luna-chN.md`), Sol îl convertește (prompt `council/sol-chN-convert.md`).
Usage 14:11: Claude 76%/5 h (reset 17:10), 28% săpt.; Codex 72%/5 h (reset 14:33), 12% săpt.

## Update 21.12 ~15:15 ora RO

Gata pe v2 (383 teste): Cap. 0–5 complete în date (`src/content/ch0..ch5`). Drafturi: ch0–ch7 (+ epilog, meta, challenge-uri) și `achievements.md` (60) în `content-drafts/`.
În lucru: `sol-ch6-convert`. Apoi: Cap. 7 + epilog (conversie), achievements (sistem + date), traducerea EN, apoi feature-urile marcate `unlockFeature` (listă în rapoartele `council/sol-chN-convert.out.md`).
Usage 15:11: Claude 82%/5 h (reset 17:10), 29% săpt.; Codex 25%/5 h, 17% săpt. Orchestratorul ține efort mic ca să nu ardă fereastra Claude.

## Update 21.12 ~16:15 ora RO — regulă nouă de la autor

- **Toată munca se face de Codex** (Luna drafturi/traduceri, Sol cod/conversii/review-uri). Claude doar orchestrează: briefuri, verificare, commit, documente. Nu porni agenți Claude.
- Status joburi Codex + usage: `powershell -File C:\PC\miscelanous\Overclock\council\status.ps1`.
- Gata pe v2 (427 teste): achievements, EN complet, automatizare IF/THEN, fixuri conținut review 2 + `src/content/reachability.test.ts`.
- În lucru: `sol-fix-sim` (fixurile de simulare din review 2).
- Usage 16:13: Codex 85%/5 h (reset 19:34), 26% săpt.; Claude ~85%/5 h (reset 17:10).
- Următorii pași (Codex): mecanicile Cap. 2–7 marcate `unlockFeature` (listă în `council/sol-chN-convert.out.md`), Boundary Reset + challenge-uri, apoi UI după alegerea mockup-ului.

## Update 21.12 ~16:30 ora RO

- Gata pe v2 (436 teste): fixurile de simulare din review 2.
- Codex 94%/5 h → pauză până la 19:34. Coada pregătită în `council/`: `sol-mech-ch2..ch7.md` (mecanicile marcate `unlockFeature`; ch7 include quantum + Boundary Reset + challenge-uri). Rulare: `council/queue.sh <job>` (secvențial: toate ating `full-game.ts`). ch2 pornește automat la 19:36.

## Update 21.12 ~22:45 ora RO

- Reguli noi de la autor: se lucrează iar pe AMBELE conturi (înlocuiește „totul pe Codex”). Când un cont trece de **50% din fereastra de 5 h**, nu mai pornește nimic nou pe el: se termină taskurile active, apoi pauză. Sonnet = versiunea 5.6.
- Jobul programat pentru 19:36 nu a pornit (așteptarea în fundal s-a oprit cu eroare); Codex a stat între 16:24 și 22:41. Nu te baza pe `sleep` lung pentru programare.
- În lucru: Codex Sol `sol-mech-ch2` (singurul care are voie în `full-game.ts`); tot Codex Sol, în paralel, doar în folderele lor: `sol-quantum` (`systems/quantum`) și `sol-meta` (`systems/meta`: Singularity Data, Boundary Reset, Insights, meta-upgrade-uri, challenge-uri). Ele înlocuiesc jobul `sol-mech-ch7`; legarea lor în `full-game.ts` se face după ce termină mecanicile de capitol.
- Coada Codex: `sol-mech-ch3` → `ch4` → `ch5` → `ch6`, secvențial.
- Autorul lucrează la răspunsul pentru mockup (Q38).
- Sonnet 5.6: în sesiunea curentă aliasul `sonnet` pornește Sonnet **5.5**, deci NU pornim Sonnet până nu se rezolvă. Agent fixat pe 5.6: `C:\PC\miscelanous\.claude\agents\overclock-sonnet.md` (nu a fost recunoscut în sesiunea deja deschisă; de încercat într-una nouă; verifică modelul în transcript).

## Update 21.12 ~23:20 ora RO

- Gata pe v2 (496 teste): mecanicile Cap. 2, quantum și meta (Singularity Data, Boundary Reset, challenge-uri), toate legate în `createFullGame`; `startNextRun` pentru un run nou.
- **Codex în pauză**: 55%/5 h (peste pragul de 50%), reset 03:41. Reluare programată la 03:46: `sol-mech-ch3` → `ch4` → `ch5` → `ch6`.
- Claude 14%/5 h: rulează doar auditul de echilibrare (Haiku, `tools/balance/` + `docs/balance/2026-12-21-audit.md`), fără modificări de conținut.
- De verificat după audit: `powerSupply` de 22.460 pus pe orchestratorul din Cap. 6 (rezolvă bilanțul, dar nu se potrivește cu rolul modulului); bonusul meta de downtime la retrofit nu are încă efect.

## Update 21.12 ~23:45 ora RO

- Auditul de echilibrare e gata: `docs/balance/2026-12-21-audit.md`, rerulare `npx tsx tools/balance/audit.ts`. Estimări (fără bonusuri de research, mecanici de capitol sau quantum): **Cap. 6–7 par nejucabile ca numere** (layout plauzibil = 2–12% din pragurile taskurilor și benchmarkurilor; venit de 25–600× prea mic). Cap. 0–5: mai ales marcaje „prea rapid”.
- Coada Codex după 03:46: `sol-mech-ch3` → `ch4` → `ch5` → `ch6` → **`sol-balance-late`** (brief gata în council).

## Update 22.12 ~01:40 ora RO

- Direcția UI: mockup B + feedback (`docs/feedback/2026-12-22-mockup-b.md`). În lucru: `docs/mockups/mockup-b2-dev.html`, `docs/mockups/mockup-c.html` (Sonnet 5.6, agent `overclock-sonnet`). UI-ul real așteaptă alegerea autorului.
- Audit cod: `docs/audit/2026-12-22-codex-audit.md` (~1.100 linii de cod și ~450 de teste de scos; 6 achievement-uri imposibile; evenimentele nu se declanșează încă în joc normal).
- **Coada după resetul de la 03:41**: `cleanup-1` → `cleanup-2` → `sol-mech-ch3` → `ch4` → `ch5` → `ch6` → `sol-balance-late`. După fiecare: verificat, commit, push. La review se verifică și simplitatea.
- De făcut, fără brief încă: planificatorul de evenimente (70 de evenimente în conținut, pornite doar din dev mode).

## Update 22.12 ~01:55 ora RO

- Mockup-urile B2 și C sunt gata și trimise autorului; UI-ul real așteaptă alegerea (recomandarea orchestratorului: C).
- `cleanup-1` e GATA și urcat: −1.583/+257 linii, 445 de teste (testele care numărau conținutul au dispărut). Achievement-urile imposibile sunt reparate, mai puțin `ch1-04` (cere planificatorul de evenimente). Salvările se verifică doar la versiune, formă și id-uri.
- Ambele conturi în pauză (Claude ~49%, Codex 55%). Coada de la 03:46 începe cu **`cleanup-2`**, apoi `sol-mech-ch3`…`ch6`, `sol-balance-late`.

## Update 22.12 ~05:10 ora RO

- Gata și urcate pe v2 (525 de teste): `cleanup-2` (un singur set de comenzi dev, hook-uri ca opțiuni), evenimentele în joc normal (`systems/events`, 240–480 s între ele, cel mult unul temporar activ), mecanicile Cap. 3, 4, 5 și 6 (`systems/chN-mechanics`).
- `demandAfter` propus de Sol pentru Low Power a fost respins: repeta logica a 8 comenzi. A rămas proiecția pe o copie a stării.
- Salturile dev păstrează o singură ramură din fiecare `exclusiveGroup`, dedus din conținut. Listele scrise de mână au dispărut.
- Un job Codex a stricat diacriticele din 5 texte (`?` în loc de ă, ț, ș). Reparat; `i18n.test.ts` prinde acum cazul, iar regula e în `AGENTS.md`.
- În lucru: echilibrarea (`sol-balance-late.md`) la agentul Sonnet 5.6. Codex în pauză la 63%/5 h, reset 08:46; după aceea: review Sol pe Cap. 3–6.
- Commit doar dacă testele trec (`npm test && git commit`): ece11b8 a fost urcat cu un test picat și reparat în c49b588.
- Mecanicile Cap. 3–6 nu au încă interfață; comenzile lor (`ch3/…`–`ch6/…`) intră în brieful UI după alegerea mockup-ului.

## Update 22.12 ~05:50 ora RO

- Echilibrarea e gata și urcată (e83496b): `src/content/balance.test.ts` joacă un layout real pentru fiecare din cele 35 de generații (0,5–1,5× din `targetMinutes`; ch0-g1 e exceptat la limita de jos, 0,30×). Cap. 6–epilog erau nejucabile (de 2–270× prea lente); acum 15–35 min pe generație. Modul nou: `ch6-fusion-substation`.
- `tools/balance` și tabelele din audit descriu valorile vechi; reperul e `balance.test.ts`.
- `en.ts` avea 629 din 2.298 de texte în română stricată (din traducerea Luna; verificarea de atunci se uita doar la chei și placeholdere). Traduse; testul din `i18n.test.ts` prinde ambele tipuri de stricăciuni.
- 560 de teste. Urmează la 08:49: `council/queue.sh sol-review3` (review doar în citire pe Cap. 3–6 + echilibrare).
- Nerezolvat: funcțiile Cap. 3–6 nu sunt evaluate individual (inutile/obligatorii); răcirea din Cap. 6+ e ușoară; playtest cu UI.
- UI-ul real așteaptă alegerea autorului: B2 sau C.

## Update 22.12 ~18:30 ora RO

- Review-ul Codex pe Cap. 3–6 (`council/sol-review3.out.md`): 14 constatări, 13 reparate în be428ed. A 14-a (ritmul era estimat, nu jucat) e rezolvată prin jucătorul automat de mai jos.
- `src/content/balance-player.ts` joacă fiecare generație cu comenzi normale, pornind de la hala, banii și cercetarea generației anterioare. `npm run test:pacing` = toate cele 35; `npm test` joacă doar două probe. Cu cifrele vechi 16 din 35 falimentau sau se blocau; acum toate se termină în 0,5–1,5× din țintă (ch0-g1 la 0,24×, exceptat la limita de jos).
- Limite: fiecare generație pornește separat dintr-o stare ideală, fără evenimente, cu un singur plan de hală. Nu e un playthrough continuu și nu înlocuiește playtestul cu UI.
- De verificat la playtest: `minCash` nu mai crește uniform (18 mil. în Cap. 6 G4, 2,3 mil. în Cap. 7 G1–G3, apoi 32 mil. în G4), deci obiectivul de bani poate fi îndeplinit deja la intrarea în Cap. 7.
- UI-ul real așteaptă alegerea autorului: B2 sau C.

## Update 22.12 ~18:50 ora RO

- `src/ui/session.ts`: jocul real rulează în pagină (rAF, autosave la 60 s și la ascunderea paginii, încărcarea celui mai nou autosave; un save stricat e păstrat separat la `overclock.damaged.*`). React citește prin `useGame(session)`.
- `src/dev/`: panoul de dezvoltare (`Ctrl+Shift+D` sau `?dev=1`), cu salt în orice generație și un tabel de stare. E neutru vizual, nu ține de B2/C.
- Lipsește: orice ecran de joc. După un salt hala e goală și contractele nu pot fi acceptate din pagină. Dacă autosave-ul eșuează, jucătorul nu e anunțat (de făcut în shell).
- Următorul pas, după alegerea stilului: T0.7 (shell + grilă Pixi pe `useGame`).
