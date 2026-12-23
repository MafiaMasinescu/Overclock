# Stare

**Actualizat 23.12.2026, ~08:20 ora RO.** Branch `v2`. **Campania e completă: șase ere, 1946–2064, cu final.**

## Unde suntem

- **Era I, tuburile (1946–1948)**: construită de autor, neschimbată. Botul dă exact același rezultat ca înainte.
- **Prologul**: sala de calcul și mașina cablată, 2–4 minute.
- **Era II, mainframe-uri (1958–1971)**: completă. Procesorul așteaptă date de pe benzi și discuri, prin canale (`feed.ts`, `Console.tsx`). ~65 min la bot.
- **Era III, calculatorul personal (1975–1990)**: completă. Memoria e mai lentă decât procesorul; în soclul rapid al fiecărei plăci intră un cache sau un coprocesor (`cache.ts`, `Analyzer.tsx`). 65–67 min la bot. Se termină cu World Wide Web.
- **Era IV, centrele de date (1996–2017)**: completă. Vizitatorii vin în valuri, iar rackurile de pe același distribuitor cad împreună (`traffic.ts`, `Dispatch.tsx`, zonele desenate în `GridView.drawZones`). ~75 min la bot. Se termină cu Transformerul.
- **Era V, antrenarea (2018–2047, a doua jumătate speculativă)**: completă. La fiecare pas toate acceleratoarele îl așteaptă pe ultimul (`sync.ts`), un Switch rapid leagă patru rackuri într-o insulă, iar în hală cine a terminat se stinge (`GridView.trainingSteps`, `drawNotes`). Instrumentul e cronograma (`Timeline.tsx`). ~69 min la bot. Se termină cu acceleratorul cuantic.
- **Era VI, cuantic (2048–2064, speculativă)**: completă. Cipurile uită, deci circuitul se taie în bucăți (muncă pentru procesoarele clasice) sau i se corectează erorile (muncă pentru decodoare); compresoarele țin rece și zguduie (`quantum.ts`, `Scope.tsx`, `GridView.drawShaking`, `shots`). 63–65 min la bot. Producția se măsoară în QOPS (`EraDef.unit`).
- **Finalul**: calculatorul tolerant la erori (`drawTolerant`), apoi pagina cu cele șase hale ale jucătorului (`Finale` în `Cinematics.tsx`).
- **Panoul de dezvoltator** (`` ` `` sau Ctrl+Shift+D): 27 de salturi, câte unul la începutul, mijlocul și finalul fiecărei ere.
- Vechea simulare și conținutul ei: tag `v2-sim`.

## Verificare

`npm run typecheck`, `npm test`, `npm run build`, `npm run examples`, `npm run bot`, `npx tsx tools/bot-mainframe.ts`, `npx tsx tools/bot-personal.ts`, `npx tsx tools/bot-datacentre.ts`, `npx tsx tools/bot-training.ts`, `npx tsx tools/bot-quantum.ts` (toate cinci și cu `--active`).
În browser, cu `npm run dev` pornit: `tools/prologue.mjs`, `tools/e2e.mjs`, `tools/mainframe.mjs <folder>` și `tools/personal.mjs <folder>`, `tools/datacentre.mjs <folder>`, `tools/training.mjs <folder>`, `tools/quantum.mjs <folder>` (trecerea și memo-urile erelor II–VI, cu mouse-ul; ultimul joacă și finalul), `tools/jump.mjs <salt> <folder> [sec] [pagini]`, `tools/parts.mjs <eră> <png>`, `tools/ending.mjs`. Toate cu `PORT=5210`. `tools/monkey.mjs <salturi> [sec] [seed]` apasă la întâmplare pe orice, schimbând erele, și raportează ce crapă; `random-player.test.ts` face același lucru în simulare.

Campania dintr-o bucată: `TO=1.json npx tsx tools/bot.ts`, apoi `FROM=1.json TO=2.json npx tsx tools/bot-mainframe.ts` și așa mai departe (`tools/carry.ts`). Prima trecere completă: ~6 h 20 min la 1×.
Cine rămâne fără mașină și fără bani primește diferența până la prima mașină a erei (`Game.rescue`), iar demontarea e permisă oricând.

## Cum se adaugă o eră

1. Date: `src/sim/eras/<eră>.ts` (`EraDef`), apoi în `ERAS` din `content.ts`. Mecanica proprie stă în fișierul ei (`feed.ts` pentru era II) și intră prin `signature`.
2. Desene: `src/render/looks/<eră>.ts` (piese), `src/render/rooms/` + `rooms.ts` (sala și lumina), `mechanism.ts` (ce se mișcă).
3. Texte: `src/i18n/<eră>.ts` și `wiki-<eră>.ts`; o cheie `cheie@eră` o înlocuiește pe cea generală cât timp se joacă era. Ce e la fel în toate erele de după prima stă în `later.ts` (`cheie@later`) și `wiki-later.ts`. `texts.test.ts` verifică să nu lipsească nimic, în nicio limbă.
4. Memo-uri în `tutorial.ts` (`STEPS`), instrument în `src/ui/`, stil în `src/<eră>.css` sub `.era-<eră>`, final în `Cinematics.tsx`, deschiderea vine singură din `EraCard.tsx`.
5. Salturi în `src/app/jumps.ts`, bot în `tools/`, exemple în `src/app/examples.ts`.

## Urmează

1. **Playtest de la autor**: prologul și erele II–VI. Nimeni în afară de bot și de scripturile cu mouse-ul nu le-a jucat cap-coadă; ritmul și dificultatea sunt reglate după bot.
2. Muzica erelor III–VI ascultată de autor: e scrisă și măsurată (`tools/music.mjs`), dar n-a auzit-o încă nimeni.
3. Dificultatea și ritmul, după ce le joacă un om (`tools/fps.mjs` măsoară fluiditatea halelor).
4. itch.io: `npm run build` dă în `dist/` un joc de 2,6 MB care merge și dintr-un subfolder (verificat); de încărcat doar cu acordul autorului. Windows (Tauri): neînceput.

## De ținut minte

- Autorul ține pornit propriul server pe portul 5199. Nu îl opri.
- `tools/_dbg.ts` e un fișier de lucru rămas local, neurcat; se poate șterge.
