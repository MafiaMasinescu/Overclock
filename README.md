# OVERCLOCK 0.4

An incremental strategy and engineering game about building computers, from human computers in 1946 to the first chip in 1958. The design follows `GDD.md` v1.1 and `TDD_VERTICAL_SLICE.md`.

## Running it

```bash
npm install
npm run dev        # http://localhost:5199 (REACT_DEBUG=1 brings back React's slower debug build)
npm run build      # static build in dist/ (itch.io-ready, base "./")
npx tsx tools/bot.ts        # headless balance bot (milestones, benchmarks, reveal time)
npx tsx tools/prologue.ts   # checks the rules of the opening
npx tsx tools/programs.ts   # checks the rules of programs, the drum and the change of era
npx tsx tools/guide.ts      # checks that the memos point at the right thing, also after a step is undone
npx tsx tools/bot-solid.ts  # plays 1949 to 1958 (--player=patient|lazy, -v for a diary)
npx tsx tools/examples.ts   # runs every wiki example and checks that it still shows what its text says
```

## What's in it

- **Opening** (`src/sim/prologue.ts`, `src/ui/Prologue.tsx`): it plays in the hall itself, before the calendar starts. First a room of people fills in firing tables, desk by desk (`src/render/roomScene.ts`); then the Army lends a machine that does the same work once the player has cabled its units in the order of the desks (`src/render/machineScene.ts`).
- **Machine hall** (PixiJS 8, 24×16 tiles):
  - 12 modules painted on canvas at start-up (`src/render/art.ts`), with separate glow layers so tubes warm up, flicker and light the floor.
  - Two floors (`src/render/room.ts`): the 1946 hall with drifting daylight, and the cyanotype sheet it dissolves into in Design Mode.
  - Clusters are outlined in their colour, with a tag that looks for a spot clear of machines and cables. Holding a part over the grid tells which cluster it would join.
  - The hall stops drawing while a page covers it.
  - Power and data cables (A* routing plus Auto-route), particles, Diagnostic Pulse. The hall always fits the screen; the wheel zooms towards the pointer.
  - Heatmap (`src/render/heat.ts`): blue is safe, the pale edge is exactly 55 °C, warm colours cost output. Exact degrees per machine, limit lines, airflow arrows and a legend.
- **Dock** (`src/ui/Dock.tsx`): everything you act on sits on the right. Task cards, then collapsible panels for Controls (the brass telegraph, heat and strain gauges), Telemetry and the Inspector. In Design Mode the same place holds the hardware list and the bill, and on the Research page the selected project.
- **Event line** in the header; it opens as a see-through sheet over the hall.
- **Design Mode**: draft, undo/redo, copy/paste, Apply with a full bill, inventory and salvage, blueprints.
- **Deterministic simulator** (`src/sim`, no DOM, 10 ticks/s): pooled power with priorities, per-tile heat, overclocking, stability, ±10% binning, and Useful Compute with every factor explained.
- **Strain** (`src/sim/incidents.ts`): running above rated power tires the tubes. At 100% a bank trips and the cluster drops to Balanced. Tube Burn-in slows strain and unlocks the Governor, which cycles Boost automatically.
- **Telegrams**: rush orders, press visits, grid curtailments and surplus lots arrive every few minutes once the first contract is delivered.
- **The moth**: circles warm tubes now and then. Click it before it lands in a relay.
- **8 tasks**, **10 research nodes**, **2 certificates**. Repeat deliveries of the same contract pay less (×0.75 each time, never below ×0.4).
- **13-step tutorial** whose marker takes the shape of the next real click; Simple, Engineering (the same steps plus the numbers) and Off modes, plus Skip. The first contract cannot be lost: the clock stops until the player boosts, boosts again, or cools the tubes (`tutorialHold` in `src/sim/tutorial.ts`), and as a last resort the client waits. The interface arrives with it: each part appears at the step that first needs it (`src/app/unlocks.ts`), read from the tutorial step and never stored.
- **Wiki** (`src/ui/Wiki.tsx`, texts in `src/i18n/wiki.ts`): how things work, every machine with its present-day equivalent, every tag and every kind of loss. Numbers come from the balance tables. Live examples (`src/app/examples.ts`) run the real simulation in a small hall, with the cases side by side.
- **Saves**: 3 rotating autosaves, a manual slot, export/import with a SHA-256 checksum and migrations from older formats.
- **Endgame**: the transistor cinematic, a Museum exhibit and 14 awards.
- Romanian and English (missing keys fail the typecheck), procedural WebAudio, Reduced Effects, debug console (`` ` ``: also `telegram` and `moth`).

## The second era, 1949 to 1958

It starts from the reveal of the transistor, in the same hall and with everything the company owns (`src/sim/era.ts`). "Start in 1949" on the title screen skips the first era. Content is in `src/sim/transistor.ts`, texts in `src/i18n/solid.ts` and `src/i18n/wiki-solid.ts`.

- **Programs** (`src/sim/programs.ts`): contracts run programs, and a program is a loop of cards on a magnetic drum that never stops. If the next card has gone by when the machine is ready, it waits a whole turn. The player drags cards to better places on the Programs page (`src/ui/Programs.tsx`, `src/render/drumScene.ts`). No code, and an untouched program works too, only slower. All programs share the drum. A second drum adds a ring, the Assembler arranges a program by itself, and a program in core memory never waits.
- **Transistors**: hardly any power, but germanium slows down from 36 °C, so tubes next to it are a problem. Partitions stop heat, silicon does not mind it. The heatmap has its own line for germanium.
- 8 machines (`src/render/art50.ts`), 11 contracts, 10 research projects, 2 tests, 7 memos, 13 wiki pages with live examples, 4 awards, a 1950s look for the hall, and an ending: the chip.
- The era ends with a machine without a single tube that passes both tests.
- The bot finishes the era in about 55 minutes of game time, whether it arranges programs by hand or waits for the Assembler.

## Notes

- The simulator runs on the main thread rather than in a Web Worker. It is DOM-free, so it can be moved.
- Incidents draw from the save's random generator, so a replay of the same save stays deterministic.
- Balance bot policies: `npx tsx tools/bot.ts --policy=baseline|active|eco`.
- `tools/shot.mjs`, `tools/e2e.mjs`, `tools/audio.mjs` and `tools/prologue.mjs` (plays the opening with the mouse, `SPEED=4` to hurry) are Playwright checks. `PORT` picks the dev server and `ANGLE=d3d11` uses the real GPU.
