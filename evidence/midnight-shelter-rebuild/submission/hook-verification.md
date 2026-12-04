# Stop hook verification: automatic firing observed in fresh Kiro sessions (source copy)

Record date 2026-12-04. Observer: **Codex**, independent of the author of the hook (Kiro CLI wrote the hook, runner and tests). Data: [hook-observation.json](hook-observation.json), a sanitized summary copied byte for byte from the observer's file. Raw session protocols were **not** copied here, and no session or account identifiers or account paths are included.

## Method

- Kiro CLI **3.8.1**, three **fresh, tool-free** sessions (the agent had no tools to run anything). Each sent one prompt and let the agent finish its turn.
- Each ran in an **isolated copy of the current game source** with this repository's hook definition and runner, with the game's installed dependencies linked in. No account configuration was copied in. The live workspace and the app were not changed. The fixture was never copied back.
- Fingerprints of what was observed (SHA-256), equal to the repository files on 2026-12-04:
  - `scripts/midnight-shelter-hook.mjs`: `f0b7e81ae8f861025315c484dfa4ecdfa55605f3d65566c1ec10df643bc3c7f6`
  - `.kiro/hooks/midnight-shelter-checks.json`: `2852140159e1bd1ff582bdddd1507eff090adcaae9cc78e73dc5d8b0388cf201`

## Results

| Probe | Protocol events | Tool-call events | Agent turn completed | Hook line written (event `Stop`) |
|---|---|---|---|---|
| positive | 21 | 0 | yes | `passed`: typecheck passed (exit 0); focused tests **53 of 53 passed**, 4 files |
| negative (first) | 21 | 0 | yes | `failed`: typecheck **failed** (exit 1) and tests failed (54 tests, 53 passed, 1 failed) |
| negative-corrected | 22 | 0 | yes | `failed`: typecheck **passed** (exit 0); tests **54 run, 53 passed, 1 intentional failure** |

What this shows: Kiro runs the hook automatically after an agent turn in a fresh session; the runner reports a pass and a failure honestly; and the agent's turn completed normally in all three sessions, **including when a test failed**. That is the intended reporting-only behaviour (the runner exits 0, nothing blocks or retries). It is not an enforcement gate.

## The first negative probe was a fixture error

The first negative fixture added a failing test that called `test()` **without importing it**. That made the typecheck fail and the test module fail for the wrong reason. It was a mistake in the probe fixture, not a defect in the live app, and the failing fixture was **never the live app or this workspace**. The record is kept as it happened. The corrected fixture imports `test` under another name (`hookProbeTest`), so the typecheck passes and exactly one intentional test fails, which is the clean negative result in the table.

## Limits

- Observed in isolated copies, not in this live workspace. At the time, the live workspace's hook was paused (`HOOK_PAUSED` marker) for the main owner's Chrome QA run (marker since removed, see the release status note below); the live `hook-events.jsonl` then held only `skipped: paused` lines.
- Three sessions on one machine, using Kiro CLI 3.8.1.
- Timestamps in the summary are the hook's own clock as recorded.
- The hook is a reporting aid. The authoritative checks remain the explicit commands and their dated reports.

## Release status note (added later, observations above unchanged)

After these observations the live workspace's pause marker `HOOK_PAUSED` was removed, so the hook is now active in the live workspace. Everything above remains a record of the isolated source-copy sessions only. The separate live-workspace observation follows below.

## Live workspace observation (current workspace, after the pause marker was removed)

Separate from the isolated source-copy sessions and the negative fixtures above, which are unchanged. Data: [live-hook-observation.json](live-hook-observation.json) (sanitized, copied unedited from the observer's file).

- **Observer:** Codex, independent of the hook's author. **Method:** a fresh Kiro CLI 3.8.1 session in the real workspace; the agent was told to use no tools, files or tests.
- **Result:** 0 tool-call events, agent exit 0, agent completed. The log grew from 4 to 5 lines. The new line, written automatically by the hook: event `Stop`, result `passed`, typecheck passed (exit 0), 4 focused files, 53 tests, 53 passed, 0 failed, timestamp 2026-12-03T16:42:30.956Z (the hook's own clock).
- **Fingerprints:** runner and definition SHA-256 are unchanged from the section above.
- **Also in the log, not part of the independent observation:** one earlier automatic `Stop` line at 2026-12-03T16:41:12.963Z (the end of the author's turn right after the marker was removed), also `passed` with 53 of 53. Earlier `skipped: paused` lines remain as history.
- **Limits:** one live session, one Kiro version, one machine. This shows the hook fires and reports in the live workspace; it is not an enforcement gate.
