# Audit al codului Codex (Sol/Luna), 22.12.2026

Read-only, pe `v2` @ 89a848e. Experimentele au rulat într-o copie (`council/audit-tmp/repo`). Pe copie: 496/496 teste, build OK.
Typecheck OK pe repo. e2e nerulat (nu s-a schimbat cod). Liniile sunt fără teste; economiile sunt estimări.

## Verdict
1. Bănuiala e **parțial** adevărată: cam 1.100 din 10.400 linii de cod (11%) și 450 din 7.400 linii de teste pot dispărea.
2. Cel mai mare exces e validarea salvărilor: ~970 linii pentru un joc single-player nelansat.
3. Ocolul real: sistemele au fost lipite din afară (handler-e înlocuite, funcții copiate), nu prin interfețe.
4. Unde bănuiala e greșită: fizica și nucleul sunt compacte, testele sunt rapide (40 s în total), codul mort e puțin.
5. Mai grav decât excesul: 6 achievement-uri practic imposibile, ascunse de un fixture de test care schimbă pragurile.

## Pe sisteme
| Sistem (linii) | Ce face | Verdict | Linii economisite | Risc |
|---|---|---|---|---|
| engine, commands, clock, rng, state (488) | tick, comenzi, save/load | păstrează | 0 | – |
| `full-game.ts` (410) | leagă sistemele | simplifică | ~120 | mediu |
| `save-validation` + `system-saves` + `json` (435) | validare adâncă | simplifică | ~300 | scăzut |
| `validate-save` campaign/meta/quantum + `validateSave` inline (~535) | la fel, pe sistem | simplifică | ~350 | scăzut |
| hardware (1.110; Claude) | fizica; `evaluate.ts` e pentru Test Bench (Q35) | păstrează | 0 | – |
| network (553) | cabluri, rutare | păstrează | 0 | – |
| tasks (769; Claude), research (337; Claude) | proiecte, cercetare | păstrează | 0 | – |
| prologue (1.548; Claude), plugboard (462) | prolog, tabel de fire | păstrează | ~20 (`isFloater`, `ITEM_IDS`) | scăzut |
| benchmark (111) | certificări | simplifică: șterge `CH0_BENCHMARKS` (B1) | ~5 | mic |
| economy (384), campaign (398), achievements (263) | bani, ere, premii | păstrează; scoate ramurile „older saves” | ~10 | scăzut |
| automation (484) | IF/THEN (Q21) | păstrează; `isRecord/finite/integer` sunt dublate | ~20 | scăzut |
| ch2-mechanics (417) | funding, cache, ISA, blueprint | păstrează; blueprint se salvează și se șterge, **nu se poate aplica** (vine cu Design Mode) | 0 | – |
| quantum (687) | qubiți (M5, livrat în M1) | păstrează, dar nu-l mai extinde acum | 0 | – |
| meta (736) | reset, upgrade-uri, challenge-uri (M5) | simplifică efectele fără consumator (B5) | ~20 | scăzut |
| `dev/*` (456) | dev mode (Q6) | păstrează funcția, simplifică legătura | ~100 | mediu |
| `content/validate.ts` (532) | rulează doar din teste | simplifică verificările de `NaN/Infinity` pe literali TS | ~150 | scăzut |
| persistence (387; Claude) | sloturi, migrări | păstrează (registrul de migrări e gol, lasă-l) | 0 | – |
| `tools/balance` (935; **Haiku, nu Codex**) | raport static de balans | șterge după calibrare (opțional) | (935) | mic |

## Ocoluri
**1. Validarea salvărilor.** Cu `requireSave` dezactivat complet pică doar 17/496 teste, deci cele ~970 linii sunt slab acoperite.
Q5 cere autosave, 3 sloturi, export/import. Design suficient: versiune, forma de bază, ID-uri existente în catalog, `try/catch`
cu mesajul „salvare coruptă” (~300 linii). `assertJson` pe ieșirea lui `JSON.parse` (`persistence/saves.ts:183`) nu poate eșua.
Ramurile „older saves/legacy” (tasks, economy, meta, achievements, benchmark) apără formate care nu au fost lansate niciodată.

**2. Dev mode.** `dev/integration.ts` modifică global `coreHandlers` la import și înlocuiește `network.connectivity.prepare`
ca să injecteze evenimente și „fără căldură”. `dev/progress.ts:completeTask` rescrie plata din tasks (și a divergat: B2).
`grantEvidence` există de două ori. Există două seturi de comenzi (`dev/addResources`, `setSpeedFree`, `jumpToYear` în core;
`addCash`, `setSpeed`, `jumpToEra` în dev). Simplu: tasks exportă `complete()`, un singur set de comenzi, hardware primește
un `modifyStats` ca opțiune.

**3. `full-game.ts`.** Reatribuie `campaign/advance`, `dev/jumpToEra`, `dev/completeTask`, împachetează hw/research, iar pentru
Low Power face `structuredClone` pe toată starea și rulează comanda „de probă” doar ca să afle consumul. Simplu: hook-uri
în opțiunile sistemelor și o funcție `demandAfter(cmd)` din layout.

## Teste
36 fișiere, 496 teste, 39,6 s timp de test cumulat. Lente: `full-game` „Quantum … Boundary Reset” 11,2 s (Codex, ~150 linii);
`prologue` „machine accumulates alone” 7,2 s, „invariants” 3,9 s, „seed 1-24” 2,3 s (Claude). Restul sub 1,1 s.
Numărul 496 e umflat de `it.each`: 36 de sărituri de eră și 33 de cazuri de număr invalid.

| Mutație (cod stricat în copie) | Teste picate | Concluzie |
|---|---|---|
| validarea salvărilor oprită | 17 | slab acoperită |
| bonusul meta de compute susținut ignorat | **0** | netestat |
| telemetria predictivă nu mai rulează | **0** | netestat |
| bonusul de retry „documented experiment” = 0 | **0** | netestat |
| benchmark book nu se mai păstrează la reset | **0** | netestat |
| pragurile `peak` din Cap. 0 ×1000 | **0** | accesibilitatea achievement-urilor nu e testată |
| prețul energiei nu mai afectează research | 1 | acoperit |
| `dev/completeTask` ignoră întârzierea | 1 | acoperit |
| mentenanța nu se mai facturează | 2 | acoperit |
| difuzia de căldură oprită | 8 | bine acoperită |

**De șters sau comasat** (~450 linii):
- `ch1..ch7.test.ts`, „registers … content”: repetă `validateContent` și numără conținutul (16/18/24 etc.). Un singur
  `it.each` pe capitole în `content.test.ts` care verifică textele.
- `ch1..ch6` „replaces Chapter 0 offers …” și `ch7` „draws Chapter 7 offers …”: un singur `it.each`.
- `ch7` „preserves task and hardware units …”: recitește valorile din date. Șterge.
- Păstrează `ch1` „opening civil project in 30 to 60 seconds”; mută `ch7` „rejects invalid meta-upgrade costs” în `content.test`.
- `content.test` „the real content passes the same checks” (dublează „loads and validates”); tabelul de 33 cazuri → 5.
- `meta.test` „rejects inconsistent meta checkpoints” (×6) și `quantum.test` „rejects saves with …” (×9): dispar cu validarea.
- `full-game.test` „Quantum … Boundary Reset”: taie ce e deja în `meta.test`/`quantum.test`; păstrează drumul reset → rulare nouă.
- Păstrează: hardware, tasks, economy, plugboard, cele 36 de sărituri de eră (ieftine, prind ere stricate).

## Buguri
**B1. Achievement-uri imposibile (mediu).** `ch0-03`, `ch0-04`, `eng-02`, `eng-03`, `eng-05` cer benchmark-urile `peak`/`sustained`
din `CH0_BENCHMARKS`: 1e12 și 1e11 FLOPS (ținta finală din Cap. 7 e 3,2e10). Repro: `prologue/skip`, generator + 2 tube-bank +
drum, auto-route, `bench/start ch0-g1-peak` → trecut (1440 FLOPS); `bench/start peak` → `usefulFlops`, `ch0-03` nedeblocat.
`achievements.test.ts` trece pentru că fixture-ul înlocuiește `peak`/`sustained` cu benchmark-uri fără prag.

**B2. `dev/completeTask` ignoră `payFactor` (mic, doar dev).** Repro: ofertă cu `payFactor = 0.6`, `pay` 1800. Joc normal:
1080 (+200 premiu). Cu `dev/completeTask`: 1800.

**B3. `ch4-02` se deblochează în Cap. 0 (de confirmat).** Trigger-ul e „orice benchmark sub 80 °C”, fără filtru de capitol
(+150 USD). Repro: pașii din B1 → `unlocked: [ch4-02, eng-01]`. Draftul îl listează la Cap. 4.

**B4. Evenimentele nu se declanșează în joc.** 70 de evenimente în conținut; doar `dev/triggerEvent` le pornește, iar după
900 s de joc normal nu apare niciunul. Planificatorul ține de M2, dar `ch1-04` cere un eveniment, deci azi e imposibil.

**B5. Upgrade-uri plătite cu efect lipsă.** `standardized-retrofit` promite și downtime redus: `retrofitDowntimeFactor` nu are
consumator. `boundary-notebook` promite intrările Encyclopedia: nimic nu scrie `systems.encyclopedia` (`full-game.ts:406` e mort).

## Ce e în regulă (unde bănuiala nu se confirmă)
- Nucleul simulării e mic și clar; fără replay, hash sau lock-uri, conform Q5.
- Cele 14 definiții `OK/fail` sunt ~30 de linii, nu merită un agent.
- Exporturile nefolosite sunt în mare parte API pentru UI-ul care nu există încă (saves, format, pseudo-code).
- Cele 12.200 de linii de conținut sunt date cerute de proiect, nu cod redundant.
- Excesul nu e doar GPT: testele lente din prolog și `tools/balance` sunt scrise de Claude.

## Căldura (`hardware/physics.ts`)
Generator `ch0-generator` singur, grilă 16×10, 600 s, ambient 24 °C, folosind `HardwarePhysics`:

| Poziție | centru | N | E | S | V | NE | SE | SV | NV |
|---|---|---|---|---|---|---|---|---|---|
| (7,4), mijloc | 25,069 | 24,406 | 24,405 | 24,404 | 24,405 | 24,252 | 24,250 | 24,250 | 24,252 |
| (1,1), lângă margine | 25,334 | 24,801 | 24,581 | 24,581 | 24,801 | 24,519 | 24,366 | 24,519 | 24,742 |

**Simularea e simetrică** (diferențe ≤0,002 °C la mijloc). Lângă margine căldura se adună pe partea peretelui, ceea ce e fizic.
Ce a văzut autorul vine din `mockup-b-era-evolution.html`: vecinii sursei au 39,18 °C, pragul de colorare e ~38,9 °C, iar
pâlpâirea `±0,6·sin(t + 0,7x + y)` îi aprinde și stinge pe rând. E o eroare de mockup, nu de simulare.

## Plan de curățare (ordinea valorii, un agent pe pas)
1. **Achievement-uri:** șterge `CH0_BENCHMARKS`, leagă cele 5 de `ch0-gN-peak/sustained`, filtru de capitol la `ch4-02`,
   test fără fixture: fiecare ID cerut există în conținut și pragul e atins de un layout real.
2. **Validare:** redu la versiune + formă de bază + ID-uri; șterge `json.ts` și ramurile legacy (−650 cod, −80 teste).
3. **Teste de conținut și mega-testul** din `full-game` (−370 teste).
4. **Dev mode:** un set de comenzi, `complete()` reutilizat (repară B2), fără modificări globale (−100).
5. **Meta:** repară sau scoate textul pentru B5; câte un test pentru cele 4 mutații cu 0 eșecuri.
6. **`full-game.ts`:** hook-uri în loc de handler-e reatribuite; consum calculat, nu clonat (−120). Adaugă în `AGENTS.md`:
   „fără validatoare noi peste ID-uri, fără teste care numără conținutul”.
