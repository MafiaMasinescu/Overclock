# OVERCLOCK

An incremental strategy and engineering game about building computers, from human computers in 1946 to a fault-tolerant quantum computer in 2064. The first era was built by the author; it is the base and the quality bar for the eras that follow.

## Running it

```bash
npm install
npm run dev        # http://localhost:5210 (REACT_DEBUG=1 brings back React's slower debug build)
npm test           # simulation tests
npm run build      # static build in dist/ (itch.io-ready, base "./")
npx tsx tools/bot.ts        # headless balance bot (milestones, benchmarks, reveal time)
npx tsx tools/examples.ts   # runs every wiki example and checks that it still shows what its text says
```

## The second era, 1958 to 1971

Same interface, different problem: transistors are fast, reels are not (`src/sim/feed.ts`). Tapes and disks bring characters through channels into memory; whatever the processor asks for and memory does not have yet is time spent waiting. A channel serves two readers that touch it, one at a time.

- Computing centre, 12 painted parts and their moving mechanisms: `src/render/looks/mainframe.ts`, `mechanism.ts`, `rooms/centre.ts`.
- Operator panel with READ, COMPUTE and WAIT lamps: `src/ui/Console.tsx`.
- 12 contracts, 11 research projects, 2 timing runs, telex offers, slack tapes, 11 memos, its own wiki pages with 6 worked examples.
- The move from 1948 (`Game.startNextEra`, `src/ui/EraCard.tsx`): company, awards, blueprints and the Museum go along, everything else stays; benchmarks passed with 20% to spare earn a free part each.

`npx tsx tools/bot-mainframe.ts` plays it headless; `docs/STATUS.md` says how to add another era.

## The third era, 1975 to 1990

A computer fits on a bench, and its memory cannot keep up (`src/sim/cache.ts`). Every processor board has one fast socket on its right side: a cache for programs that return to the same data, or a coprocessor for real numbers. Programs that share a machine empty the cache for each other.

- Workbench and 12 painted boards: `src/render/looks/personal.ts`, `rooms/bench.ts`. Logic analyzer: `src/ui/Analyzer.tsx`.
- 12 contracts, 11 research projects, 2 tests, fax offers, chips creeping out of their sockets, 10 memos, wiki pages with 5 worked examples, and an ending in which the player's own machines become the first nodes of the web.

`npx tsx tools/bot-personal.ts` plays it headless.

## The fourth era, 1996 to 2017

Services instead of deliveries (`src/sim/traffic.ts`). Visitors come in waves, and whoever gets no answer is lost. Every rack hangs on the nearest distributor, and everything on the same one goes dark together every few minutes, so a service needs two rows that can each do everything. Batch work fills the quiet hours.

- Hall and 12 painted racks: `src/render/looks/datacentre.ts`, `rooms/hall.ts`. Dispatcher's screen: `src/ui/Dispatch.tsx`.
- 12 contracts, 11 research projects, a load test and a pulled plug, pager offers, dead disks, 9 memos, wiki pages with 2 worked examples, and an ending in which a sentence starts to read itself.

`npx tsx tools/bot-datacentre.ts` plays it headless.

## The fifth era, 2018 to 2047

Many accelerators learn one thing together, in steps, and nobody starts the next step before the slowest has finished (`src/sim/sync.ts`). A fast switch joins the four racks that touch it into an island; islands talk to each other over long links. One accelerator more can make the whole group slower. The second half of the era is openly a guess.

- Campus and 12 painted parts: `src/render/looks/training.ts`, `rooms/campus.ts`. Racks that wait go dark. Timing chart: `src/ui/Timeline.tsx`.
- 12 contracts, 11 research projects, two tests, urgent requests for answers, leaking pumps, 8 memos, wiki pages with 4 worked examples, and an ending in which a golden refrigerator comes down out of the dark.

`npx tsx tools/bot-training.ts` plays it headless.

## The sixth era, 2048 to 2064, and the ending

A quantum chip forgets (`src/sim/quantum.ts`). Every contract has a circuit, and the longer it runs, the fewer results are right. Cut it into pieces and classical processors have to stitch them together, or correct errors and give up 40% of the output. The compressors that keep the chips cold also shake them. All of it is openly a guess.

- Laboratory and 12 painted parts: `src/render/looks/quantum.ts`, `rooms/cavern.ts`. Chips light up and fade along their real curve. Oscilloscope: `src/ui/Scope.tsx`.
- 12 contracts, 11 research projects, two tests, doubting committees, chips out of tune, 10 memos, wiki pages with 3 worked examples.
- The last page shows the player's six halls side by side, exactly as they were left.

`npx tsx tools/bot-quantum.ts` plays it headless.

## What's in the first era

- **Prologue** (`src/sim/prologue.ts`, `src/render/roomScene.ts`, `machineScene.ts`, `src/ui/Prologue.tsx`): people fill in firing tables desk by desk, in the hall where the machine will stand. The slowest desk piles up sheets, adding is serial, and one slip bends the curve for every later row. Then a borrowed machine does the same work once its units are cabled in the order of the desks. It plays inside the normal shell and has its own clock.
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
- **Saves**: 3 rotating autosaves, a manual slot, export/import with a SHA-256 checksum and a v0→v1 migration.
- **Endgame**: the transistor cinematic, a Museum exhibit and 14 awards.
- Romanian and English (missing keys fail the typecheck), procedural WebAudio, Reduced Effects, developer panel (`` ` `` or Ctrl+Shift+D): jumps through the campaign (`src/app/jumps.ts`), cheats, a command line. A game made by a jump is not autosaved.

## Notes

- The simulator runs on the main thread rather than in a Web Worker. It is DOM-free, so it can be moved.
- Incidents draw from the save's random generator, so a replay of the same save stays deterministic.
- Balance bot policies: `npx tsx tools/bot.ts --policy=baseline|active|eco`.
- `tools/prologue.mjs` (plays the prologue with the mouse), `tools/shot.mjs`, `tools/e2e.mjs` and `tools/audio.mjs` are Playwright checks. `PORT` picks the dev server and `ANGLE=d3d11` uses the real GPU.
