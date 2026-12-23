# Stare

**Actualizat 23.12.2026, ~04:10 ora RO.** Branch `v2`.

## Unde suntem

- **Era I, tuburile (1946–1948)**: construită de autor, neschimbată. Botul dă exact același rezultat ca înainte.
- **Prologul**: sala de calcul și mașina cablată, 2–4 minute.
- **Era II, mainframe-uri (1958–1971)**: completă. Procesorul așteaptă date de pe benzi și discuri, prin canale (`feed.ts`, `Console.tsx`). ~65 min la bot.
- **Era III, calculatorul personal (1975–1990)**: completă. Memoria e mai lentă decât procesorul; în soclul rapid al fiecărei plăci intră un cache sau un coprocesor (`cache.ts`, `Analyzer.tsx`). 65–80 min la bot. Se termină cu World Wide Web.
- **Era IV, centrele de date (1996–2017)**: completă. Vizitatorii vin în valuri, iar rackurile de pe același distribuitor cad împreună (`traffic.ts`, `Dispatch.tsx`, zonele desenate în `GridView.drawZones`). ~75 min la bot. Se termină cu Transformerul.
- **Panoul de dezvoltator** (`` ` `` sau Ctrl+Shift+D): 19 salturi, câte unul la începutul, mijlocul și finalul fiecărei ere.
- Vechea simulare și conținutul ei: tag `v2-sim`.

## Verificare

`npm run typecheck`, `npm test`, `npm run build`, `npm run examples`, `npm run bot`, `npx tsx tools/bot-mainframe.ts`, `npx tsx tools/bot-personal.ts`, `npx tsx tools/bot-datacentre.ts` (toate trei și cu `--active`).
În browser, cu `npm run dev` pornit: `tools/prologue.mjs`, `tools/e2e.mjs`, `tools/mainframe.mjs <folder>` și `tools/personal.mjs <folder>`, `tools/datacentre.mjs <folder>` (trecerea și memo-urile erelor II, III și IV, cu mouse-ul), `tools/jump.mjs <salt> <folder> [sec] [pagini]`, `tools/parts.mjs <eră> <png>`, `tools/ending.mjs`. Toate cu `PORT=5210`.

## Cum se adaugă o eră

1. Date: `src/sim/eras/<eră>.ts` (`EraDef`), apoi în `ERAS` din `content.ts`. Mecanica proprie stă în fișierul ei (`feed.ts` pentru era II) și intră prin `signature`.
2. Desene: `src/render/looks/<eră>.ts` (piese), `src/render/rooms/` + `rooms.ts` (sala și lumina), `mechanism.ts` (ce se mișcă).
3. Texte: `src/i18n/<eră>.ts` și `wiki-<eră>.ts`; o cheie `cheie@eră` o înlocuiește pe cea generală cât timp se joacă era.
4. Memo-uri în `tutorial.ts` (`STEPS`), instrument în `src/ui/`, stil în `src/<eră>.css` sub `.era-<eră>`, final în `Cinematics.tsx`, deschiderea vine singură din `EraCard.tsx`.
5. Salturi în `src/app/jumps.ts`, bot în `tools/`, exemple în `src/app/examples.ts`.

## Urmează

1. **Era V, inteligența artificială (2018–2047, viitorul e declarat speculativ)**: sincronizarea antrenării (`docs/council/2026-12-23-ere.md`). Se termină cu acceleratorul cuantic comercial.
   - Mecanica: la fiecare pas toate acceleratoarele îl așteaptă pe ultimul. Un switch rapid leagă direct patru rackuri lipite; grupurile mai mari comunică prin legături lente. Un accelerator în plus poate încetini antrenarea.
   - Instrumentul: diagramă temporală cu bare de lucru și goluri de așteptare pentru fiecare accelerator. Rackurile care așteaptă își sting luminile.
   - Sala: campus industrial, lumină albă printre conducte, beton epoxidic, accent turcoaz (de ales ceva care să nu semene cu albastrul erei IV). Piese: substație, gazdă CPU, rack GPU, accelerator matricial, nod de inferență, rack HBM, switch rapid, legătură fotonică, stocare de modele, distribuitor de lichid, schimbător de căldură.
   - Întreruperi: tarif mare pentru inferență imediată; o pompă pierde presiune.
   - Ordinea care a mers la II, III și IV: date + mecanică + test „trei configurații” → bot → piese pictate (`tools/parts.mjs`) → sală → instrument → texte → memo-uri → wiki cu exemple → final → verificare cu mouse-ul.
2. Era VI, cuantic (coerența), cu finalul jocului și muzeul care compară toate cele șase mașini.
3. Playtest de la autor pentru prolog și erele II, III și IV.
4. Muzică proprie pe eră (de la II încolo se aude tema de după tranzistor).
5. Memo-urile erelor III și IV jucate cu mouse-ul și în engleză (`LANG_UI=en`); până acum doar în română.

## De ținut minte

- Autorul ține pornit propriul server pe portul 5199. Nu îl opri.
- `tools/_dbg.ts` e un fișier de lucru rămas local, neurcat; se poate șterge.
