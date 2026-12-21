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
