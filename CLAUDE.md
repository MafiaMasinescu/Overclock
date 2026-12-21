# OVERCLOCK v2

Browser game: incremental + engineering strategy through the history of computing (1946 → quantum → physical limits).
Single-player, free, itch.io (browser) + Windows build via Tauri later. Author: pinciu. Talk to the author in Romanian.

## Read first (in this order)

1. `docs/STATUS.md` — where the work is right now and what comes next. Always current.
2. `docs/DECISIONS.md` — every approved decision. Wins over any older document.
3. `docs/PLAN.md` — milestones and task breakdown.
4. `ORCHESTRATION_LOG.md` — one row per finished task (model, rounds, escalation, lesson).

Reference only (history, not instructions): `legacy-docs/` — old GDD/TDD, old content JSON, the full
transfer dossier of the planning chat (`OVERCLOCK_Transfer_Claude.md`, author's raw answers in Annex B),
orchestration rules (`OVERCLOCK-orchestrare.md`). Full archive: `C:\PC\miscelanous\Overclock\arhiva\`.
The old GPT codebase lives only under git tag `gpt-legacy`; do not resurrect its infrastructure.

## Stack

TypeScript, Vite, React (panels), PixiJS (grid/canvas), Vitest (sim tests), Playwright (smoke/screenshots).
The simulation is a pure TS module with no DOM/React/Pixi imports. UI reads sim state; UI never mutates state
except through sim commands.

## Rules for every agent

- Work on branch `v2`. Touch only the files your brief allows.
- Before reporting done: run typecheck, tests and build (commands in `docs/STATUS.md`); never report done unverified.
- Text shown to players goes through i18n keys (RO first). No hardcoded UI strings.
- Content (modules, tasks, research, eras) lives in data files, not in code.
- Final report ≤150 words, no code: what changed, what was verified, known issues.

## Context preservation (orchestrator)

After every finished task or decision: update `docs/STATUS.md` (state + next step), add a row to
`ORCHESTRATION_LOG.md`, and record new decisions in `docs/DECISIONS.md`. These files must let a fresh session
continue without the conversation.
