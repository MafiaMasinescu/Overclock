# OVERCLOCK — Vertical Slice 0.1

An incremental strategy and engineering game about building computers, from human computers in 1946 to the reveal of the transistor. The design follows `GDD.md` v1.1 and `TDD_VERTICAL_SLICE.md`.

## Running it

```bash
npm install
npm run dev        # http://localhost:5199
npm run build      # static build in dist/ (itch.io-ready, base "./")
npx tsx tools/bot.ts        # headless balance bot (milestones, benchmarks, reveal time)
```

## What's in it

- **Prologue**: 8 human computers split between computing and verifying, Marchant calculators, and Firing Table No. 7.
- **Machine hall** (PixiJS 8, 24×16 tiles):
  - 12 modules painted on canvas at start-up (`src/render/art.ts`), with separate glow layers so tubes warm up, flicker and light the floor.
  - Two floors (`src/render/room.ts`): the 1946 hall with drifting daylight, and the cyanotype sheet it dissolves into in Design Mode.
  - Power and data cables (A* routing plus Auto-route), heatmap, particles, Diagnostic Pulse, eased camera (wheel, drag, arrow keys).
- **Control desk**: a brass engine telegraph sets Eco / Balanced / Boost / Manual, next to heat, strain and clock gauges and a bar showing where compute is lost.
- **Design Mode**: draft, undo/redo, copy/paste, Apply with a full bill, inventory and salvage, blueprints.
- **Deterministic simulator** (`src/sim`, no DOM, 10 ticks/s): pooled power with priorities, per-tile heat, overclocking, stability, ±10% binning, and Useful Compute with every factor explained.
- **Strain** (`src/sim/incidents.ts`): running above rated power tires the tubes. At 100% a bank trips and the cluster drops to Balanced. Tube Burn-in slows strain and unlocks the Governor, which cycles Boost automatically.
- **Telegrams**: rush orders, press visits, grid curtailments and surplus lots arrive every few minutes once the first contract is delivered.
- **The moth**: circles warm tubes now and then. Click it before it lands in a relay.
- **8 tasks**, **10 research nodes**, **2 certificates**. Repeat deliveries of the same contract pay less (×0.75 each time, never below ×0.4).
- **15-step tutorial** whose spotlight follows the next real click; Simple, Engineering and Off modes, plus Skip.
- **Saves**: 3 rotating autosaves, a manual slot, export/import with a SHA-256 checksum and a v0→v1 migration.
- **Endgame**: the transistor cinematic, a Museum exhibit and 14 awards.
- Romanian and English (missing keys fail the typecheck), procedural WebAudio, Reduced Effects, debug console (`` ` ``: also `telegram` and `moth`).

## Notes

- The simulator runs on the main thread rather than in a Web Worker. It is DOM-free, so it can be moved.
- Incidents draw from the save's random generator, so a replay of the same save stays deterministic.
- Balance bot policies: `npx tsx tools/bot.ts --policy=baseline|active|eco`.
- `tools/shot.mjs`, `tools/e2e.mjs` and `tools/audio.mjs` are Playwright checks. `PORT` picks the dev server and `ANGLE=d3d11` uses the real GPU.
