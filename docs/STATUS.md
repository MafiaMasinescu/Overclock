# Stare

**Actualizat 23.12.2026, ~03:45 ora RO.** Branch `v2`.

## Unde suntem

- **Era I, tuburile (1946–1948)**: construită de autor, neschimbată. Botul dă exact același rezultat ca înainte.
- **Prologul**: sala de calcul și mașina cablată, 2–4 minute.
- **Era II, mainframe-uri (1958–1971)**: completă. Procesorul așteaptă date de pe benzi și discuri, prin canale (`feed.ts`, `Console.tsx`). ~65 min la bot.
- **Era III, calculatorul personal (1975–1990)**: completă. Memoria e mai lentă decât procesorul; în soclul rapid al fiecărei plăci intră un cache sau un coprocesor (`cache.ts`, `Analyzer.tsx`). 65–80 min la bot. Se termină cu World Wide Web.
- **Panoul de dezvoltator** (`` ` `` sau Ctrl+Shift+D): 15 salturi, câte unul la începutul, mijlocul și finalul fiecărei ere.
- Vechea simulare și conținutul ei: tag `v2-sim`.

## Verificare

`npm run typecheck`, `npm test`, `npm run build`, `npm run examples`, `npm run bot`, `npx tsx tools/bot-mainframe.ts`, `npx tsx tools/bot-personal.ts` (amândouă și cu `--active`).
În browser, cu `npm run dev` pornit: `tools/prologue.mjs`, `tools/e2e.mjs`, `tools/mainframe.mjs <folder>` și `tools/personal.mjs <folder>` (trecerea și memo-urile erelor II și III, cu mouse-ul), `tools/jump.mjs <salt> <folder> [sec] [pagini]`, `tools/parts.mjs <eră> <png>`, `tools/ending.mjs`. Toate cu `PORT=5210`.

## Cum se adaugă o eră

1. Date: `src/sim/eras/<eră>.ts` (`EraDef`), apoi în `ERAS` din `content.ts`. Mecanica proprie stă în fișierul ei (`feed.ts` pentru era II) și intră prin `signature`.
2. Desene: `src/render/looks/<eră>.ts` (piese), `src/render/rooms/` + `rooms.ts` (sala și lumina), `mechanism.ts` (ce se mișcă).
3. Texte: `src/i18n/<eră>.ts` și `wiki-<eră>.ts`; o cheie `cheie@eră` o înlocuiește pe cea generală cât timp se joacă era.
4. Memo-uri în `tutorial.ts` (`STEPS`), instrument în `src/ui/`, stil în `src/<eră>.css` sub `.era-<eră>`, final în `Cinematics.tsx`, deschiderea vine singură din `EraCard.tsx`.
5. Salturi în `src/app/jumps.ts`, bot în `tools/`, exemple în `src/app/examples.ts`.

## Urmează

1. **Era IV, centrele de date (1996–2017)**: disponibilitatea serviciului (`docs/council/2026-12-23-ere.md`). Se termină cu arhitectura Transformer.
   - Mecanica: cererile vin în valuri; ce depășește capacitatea se pierde. Rackurile alimentate de același distribuitor formează o zonă de avarie și cad împreună. Întrebarea: câtă rezervă ții ca să supraviețuiești pierderii unui rând?
   - Instrumentul: panoul dispecerului (cereri servite, pierdute, capacitatea rămasă după cea mai rea avarie).
   - Sala: hală fără ferestre, podea perforată, neoane reci, accent albastru. Întreruperi: trafic triplu dintr-un portal, distribuitor scos în mentenanță.
   - Ordinea care a mers la II și III: date + mecanică + test „trei configurații, șase contracte” → bot → piese pictate (`tools/parts.mjs`) → sală → instrument → texte → memo-uri → wiki cu exemple → final → verificare cu mouse-ul.
2. Era V, inteligența artificială (sincronizarea antrenării), apoi era VI, cuantic (coerența).
3. Playtest de la autor pentru prolog și erele II și III.
4. Muzică proprie pe eră (II și III folosesc tema de după tranzistor).

## De ținut minte

- Autorul ține pornit propriul server pe portul 5199. Nu îl opri.
- `tools/_dbg.ts` e un fișier de lucru rămas local, neurcat; se poate șterge.
