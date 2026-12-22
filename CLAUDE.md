# OVERCLOCK v2

Browser game: incremental + engineering strategy through the history of computing (1946 → quantum → physical limits).
Single-player, free, itch.io (browser) + Windows build via Tauri later. Author: pinciu. Talk to the author in Romanian.

## Read first (in this order)

1. `docs/STATUS.md` — where the work is right now and what comes next. Always current.
2. `README.md` — what is in the game and how to run it.
3. `docs/DECISIONS.md` — every approved decision. The newest section wins over anything older.
4. `ORCHESTRATION_LOG.md` — one row per finished task.

The base is the first era, built by the author (23.12.2026). The original folder `C:\PC\temp\test_opus` is read-only for us.
Reference only: `content-drafts/` (eras, parts, contracts, texts), `legacy-docs/`, `docs/PLAN.md` (written for the previous build).
The previous simulation lives under git tag `v2-sim`; read it with `git show v2-sim:src/content/ch1/modules.ts`. Do not bring its systems back.

## Quality bar

Every era has to match the first one: parts painted as real objects with light and moving mechanisms, every loss of output with a
visible cause, one signature mechanic with its own instrument, few numbers, one place for actions (the dock), texts that explain.
If a screen could belong to any other game, it is not done. Look at it in a browser before calling it finished.

## Stack

TypeScript, Vite, React (panels), PixiJS (hall), canvas 2D (art baked at start, prologue scenes), Vitest, Playwright tools.
`src/sim` has no DOM/React/Pixi imports. The UI changes the game only through commands that return a `Result`.

## Rules for every agent

- Work on branch `v2`. Touch only the files your brief allows.
- Before reporting done: run typecheck, tests and build (commands in `docs/STATUS.md`); never report done unverified.
- Text shown to players goes through i18n keys (RO first). No hardcoded UI strings.
- Content (modules, tasks, research, eras) lives in data files, not in code.
- Match the code around you: compact, plain, comments only for what the code cannot say.
- Final report ≤150 words, no code: what changed, what was verified, known issues.

## Context preservation (orchestrator)

After every finished task or decision: update `docs/STATUS.md` (state + next step), add a row to
`ORCHESTRATION_LOG.md`, and record new decisions in `docs/DECISIONS.md`. These files must let a fresh session
continue without the conversation.
