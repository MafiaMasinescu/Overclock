# Stare

**Actualizat 23.12.2026, ~03:20 ora RO.** Branch `v2`.

## Unde suntem

- **Era I, tuburile (1946–1948)**: construită de autor, neschimbată. Botul dă exact același rezultat ca înainte.
- **Prologul**: sala de calcul și mașina cablată, 2–4 minute.
- **Era II, mainframe-uri (1958–1971)**: completă și jucabilă, ~65 min la bot, probabil 70–80 la un om. Mecanica proprie: procesorul așteaptă date de pe benzi și discuri, prin canale. Are sala ei, 12 piese pictate, panoul operatorului, 12 contracte, 11 cercetări, 2 probe, telex, banda slăbită, 11 memo-uri, wiki cu 6 exemple, trecerea din 1948 și finalul cu microprocesorul.
- **Panoul de dezvoltator** (`` ` `` sau Ctrl+Shift+D): 11 salturi, inclusiv 1958, 1964, 1969 și Microprocesor.
- Vechea simulare și conținutul ei: tag `v2-sim`.

## Verificare

`npm run typecheck`, `npm test`, `npm run build`, `npm run examples`, `npm run bot`, `npx tsx tools/bot-mainframe.ts`.
În browser, cu `npm run dev` pornit: `tools/prologue.mjs`, `tools/e2e.mjs`, `tools/mainframe.mjs <folder>` (trecerea și memo-urile erei II, cu mouse-ul), `tools/jump.mjs <salt> <folder> [sec] [pagini]`, `tools/parts.mjs <eră> <png>`, `tools/ending.mjs`. Toate cu `PORT=5210`.

## Cum se adaugă o eră

1. Date: `src/sim/eras/<eră>.ts` (`EraDef`), apoi în `ERAS` din `content.ts`. Mecanica proprie stă în fișierul ei (`feed.ts` pentru era II) și intră prin `signature`.
2. Desene: `src/render/looks/<eră>.ts` (piese), `src/render/rooms/` + `rooms.ts` (sala și lumina), `mechanism.ts` (ce se mișcă).
3. Texte: `src/i18n/<eră>.ts` și `wiki-<eră>.ts`; o cheie `cheie@eră` o înlocuiește pe cea generală cât timp se joacă era.
4. Memo-uri în `tutorial.ts` (`STEPS`), instrument în `src/ui/`, stil în `src/<eră>.css` sub `.era-<eră>`, final în `Cinematics.tsx`, deschiderea vine singură din `EraCard.tsx`.
5. Salturi în `src/app/jumps.ts`, bot în `tools/`, exemple în `src/app/examples.ts`.

## Urmează

1. Era III, calculatorul personal (`docs/council/2026-12-23-ere.md`): localitatea datelor, cache, analizorul logic.
2. Playtest de la autor pentru prolog și era II.
3. Muzică proprie pe eră (acum era II folosește tema de după tranzistor).

## De ținut minte

- Autorul ține pornit propriul server pe portul 5199. Nu îl opri.
- `tools/_dbg.ts` e un fișier de lucru rămas local, neurcat; se poate șterge.
