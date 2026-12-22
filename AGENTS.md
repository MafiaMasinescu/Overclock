# OVERCLOCK v2 — instructions for Codex agents

Read `CLAUDE.md` first: it holds the project summary, stack, reading order and the rules every agent follows.
The same rules apply to you. In addition:

- Keep it light. No contracts, ADRs, evidence ledgers or performance gates unless your brief asks for them.
- Do not add process documents. Update only the files your brief names.
- Start with the simplest design that meets the brief. Prefer small, plain, readable code.
- Skip validators for IDs already checked elsewhere.
- No migrations or fallbacks for old saves: the game is unreleased.
- Write files as UTF-8 without BOM and keep Romanian diacritics. PowerShell redirection breaks them.
- Write one test per behavior. Skip tests that count or restate content.
- Never commit or push; the orchestrator does that after review.
- After changing content numbers (prices, pay, work, goals), also run `npm run test:pacing` (about one minute).
