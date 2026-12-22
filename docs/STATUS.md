# Stare

**Actualizat 23.12.2026, ~00:50 ora RO.** Branch `v2`.

## Unde suntem

- Baza nouă e în repo: era tuburilor, construită de autor (vezi `README.md`). `npm run dev` pornește pe http://localhost:5210.
- Prologul nou e gata și verificat în browser (RO 1600×900, EN 1366×768, 60 fps): două tabele de tragere făcute de oameni la birouri, apoi mașina împrumutată cablată de jucător, apoi sala goală. Durează 2–4 minute.
- Vechea simulare și conținutul ei: tag `v2-sim`.

## Verificare

`npm run typecheck`, `npm test`, `npm run build`, `npm run examples`, `npm run bot`. În browser, cu serverul pornit: `PORT=5210 ANGLE=d3d11 node tools/prologue.mjs <folder>` și `tools/e2e.mjs`, `tools/shot.mjs`.

## Urmează

1. Council cu Astra pentru ere (`council/astra-eras.md`); Codex și-a atins limita, se reia după 02:38. Deciziile se trec în `DECISIONS.md` și i se scriu autorului.
2. ~~Modul de dezvoltare~~ gata: panou (`` ` `` sau Ctrl+Shift+D) cu 7 puncte de salt în era 1. Erele noi se adaugă în `src/app/jumps.ts`.
3. Motorul pentru mai multe ere, început: datele erei 1 sunt în `src/sim/eras/tube.ts` (`EraDef` în `src/sim/era.ts`), `Game.era` citește `campaign.era`. Rămân legate de tuburi: desenele (`render/art.ts`, `room.ts`), paleta din CSS, muzica, uzura și molia din `incidents.ts`, tutorialul, scena de final, tranziția. Se separă când se construiește era 2, nu înainte.
4. Era a doua, completă, la calitatea primei. Apoi celelalte, pe rând.

## De ținut minte

- Autorul ține pornit propriul server pe portul 5199. Nu îl opri.
