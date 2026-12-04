# Midnight Shelter Stop hook: reporting, not enforcement

Files: [.kiro/hooks/midnight-shelter-checks.json](../.kiro/hooks/midnight-shelter-checks.json), [scripts/midnight-shelter-hook.mjs](../scripts/midnight-shelter-hook.mjs), [test/midnight-shelter-hook.test.mjs](../test/midnight-shelter-hook.test.mjs). Command shape (`version: v1`, `hooks[]`, `trigger: Stop`, `action: {type: command}`, `timeout`) follows the Kiro hook configuration. The command is run from the workspace root, as written.

## What it does

After each agent turn the runner:

1. finds the repository from its own file location (the working directory does not matter);
2. runs `tsc --noEmit` in `midnight-shelter-kiro/` (timeout 90 s), then, serially, four focused test files: `engine-final`, `engine-cards`, `engine-typing`, `server-protocol` (timeout 60 s). Both children run without a shell and with a minimal environment;
3. appends one JSON line to `evidence/midnight-shelter-rebuild/submission/hook-events.jsonl` and prints a one-line summary.

A line holds: timestamp, allow-listed event name (anything else becomes `unknown`), result (`passed`, `failed`, `skipped`), per step status and exit code, and test counts. It never holds prompts, environment, tool inputs, paths or session or account identifiers.

It never runs the full unit suite, the build, or any Chrome QA suite.

## Reporting versus enforcement

- **Reporting.** The runner always exits 0. A typecheck error or failing test is printed and logged, and the turn completes. It does not block, roll back, retry or loop. Nothing in the repository depends on the hook having run.
- **Enforcement** would be a failing exit code that stops a turn, a pre-commit check or CI. None is configured. The authoritative checks are the explicit commands: `npm run typecheck`, `npm test`, `npm run qa` (see the root README) and their dated records.

## Safety properties (each covered by a test)

- Recursion: the runner sets `MIDNIGHT_SHELTER_HOOK_ACTIVE=1` for its children; if it starts with that variable set it does nothing and writes nothing.
- Timeouts: a step that exceeds its timeout is killed and recorded as `timeout`.
- Missing dependencies: recorded as `skipped: dependencies-not-installed`; nothing is installed or guessed.
- Pause: while a file named `evidence/midnight-shelter-rebuild/submission/HOOK_PAUSED` exists, or `MS_HOOK_DISABLE=1`, the run is recorded as `skipped: paused` and nothing is run. The marker was used from 2026-12-04 while the main Chrome QA batch ran and was **removed later the same day: the hook is now active in this workspace.** Re-create the file to pause it again.
- A missing focused test file makes the result `failed` with reason `missing-focused-tests`. In that case **no test child is started** (with zero file arguments `node --test` would discover and run a whole suite), no counts are recorded, and the typecheck result is still reported.
- A test run counts as passed only with a readable test count above zero and zero failures.

## What has and has not been shown

- **Runner tests:** 14 in `test/midnight-shelter-hook.test.mjs`, using temporary fixture apps with a fake `tsc` (the real game was not touched). Run with `node --test test/midnight-shelter-hook.test.mjs`. On 2026-12-04, `npm run test:launcher` gave 18 of 18 (14 hook + 4 launcher): [raw output](../evidence/midnight-shelter-rebuild/submission/raw/root-test-launcher.txt).
- **Automatic firing: observed.** Codex, independent of the hook's author, ran three fresh tool-free Kiro CLI 3.8.1 sessions in an isolated copy of the current game source. Each wrote a `Stop` line after the agent's turn: a pass (typecheck passed, 53 of 53 focused tests), and a failure (typecheck passed, 54 tests, 53 passed, 1 intentional failure), with the agent's turn completing normally despite the failed test. The runner and definition SHA-256 fingerprints match the files in this repository. An earlier negative probe used a broken fixture (missing import) and is kept and explained. Details: [hook-verification.md](../evidence/midnight-shelter-rebuild/submission/hook-verification.md), sanitized data [hook-observation.json](../evidence/midnight-shelter-rebuild/submission/hook-observation.json).
- **Live workspace: observed.** Live-workspace probe **complete**: Codex observed a fresh tool-free Kiro CLI 3.8.1 session in this workspace after the pause marker was removed. It had 0 tool-call events and exited 0, the log grew from 4 to 5 lines, and the new automatic `Stop` line at 2026-12-03T16:42:30.956Z shows typecheck passed and 53 of 53 focused tests passed ([record](../evidence/midnight-shelter-rebuild/submission/hook-verification.md), data [live-hook-observation.json](../evidence/midnight-shelter-rebuild/submission/live-hook-observation.json)). The pause marker was removed after the main Chrome QA batch, so the hook is active.
- **Limits:** one live session, three isolated sessions, one Kiro version, one machine. Earlier `skipped: paused` lines in `hook-events.jsonl` are history.
