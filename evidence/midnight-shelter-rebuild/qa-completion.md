# QA/audio slice: completion record (Kiro CLI, QA/audio session)

**Status: owned source frozen, browser QA incomplete.** This file lists only results that actually ran, with failed and interrupted runs included. Nothing here claims human playtesting, listening review, a device test, or coverage in Safari, Firefox or a screen reader. Every browser run was headless Chrome driven by Playwright.

## Ownership (this session)
`src/services/audio/**`, `tests/audio.test.ts`, `tests/audio-director.test.ts`, `qa/{wizard,cinematic,media,counters,tutorial,loss-retry,practice}.mjs`, `qa/lib/chrome.mjs`, `qa/run-all.mjs`. The root session owns layout, keyboard-focus, privacy and feedback. The UI session owns first-use, battle-cards, memory-curses, story-wins and `qa/lib/{bot,journey,practice}.mjs`. The duel session owns `qa/duel.mjs`. I edited none of those files.

## Audio service changes
- `controller.ts`:
  - `disable()` now closes the AudioContext and clears the pause state.
  - A voice `onended` callback fires `then()` at most once.
  - Music or ambience that was requested, or finished loading, during a pause now starts on resume (previously it was lost).
- `director.ts`: the Devil has no `devil-memory` voice file, so its memory bark now uses `devil-taunt` (previously the bark failed silently).

## Results that ran (exact)

| Check | Base | Result | Notes |
|---|---|---|---|
| `node --test tests/audio.test.ts tests/audio-director.test.ts` | n/a | **47 pass / 0 fail** | Uses a fake audio graph, so it checks call order and state, not sound. Raw output: `raw/qa-audio-unit-tests-20261203T1935.txt` |
| `npm test` (whole suite) | n/a | **337 pass / 0 fail** | Ran after the audio changes |
| `npm run typecheck` | n/a | exit 0 | |
| `qa/media.mjs` | 4182, with the old `--autoplay-policy` flag | 19 / **1 fail** | Harness bug: the byte size was read after `decodeAudioData` detached the buffer. Fixed. |
| `qa/media.mjs` | 4182, with the flag | 20 / 0 | |
| `qa/media.mjs` | **4192, default Chrome policy** | **20 / 0** | All 54 audio files decode natively, all 10 videos play muted and advance past 0.5 s, all 10 posters decode |
| `qa/cinematic.mjs` | 4182, with the flag | 71 / **2 fail** | Both were harness issues: Sound off expected a `close()` the stale build lacked, and a case-sensitive "video unavailable" match |
| `qa/cinematic.mjs` | 4192, default policy | 72 / **1 fail** | Harness: the audio-request filter matched `/src/services/audio/*.ts` module loads. Fixed with `^/audio/`. |
| `qa/cinematic.mjs` | **4192, default policy** | **73 / 0** | Sound turned on by a real click. All 10 scenes pass: muted video, a dock exactly 168 px at the viewport bottom, line-1 voice ducking music to 35 % of its level, Space pausing video and voice together, Next replacing the voice, and Esc releasing media and the duck. Also passing: mute, master 0 and 100, voice 0, Sound off closing the context, reduced motion showing the still, and the poster fallback. |
| `qa/wizard.mjs` | 4182 (stale build) | **23 / 0, plus 1 SKIP** | The duel create payload was skipped because the build had no lobby. Not re-run on 4192. |
| `qa/tutorial.mjs` | 4182 | 36 / **2 fail** | Harness: the test pressed Enter in the window just after a *line* change, which the guard does not cover. Rewritten to use a screen transition. |
| `qa/tutorial.mjs` | 4182 (stale build) | **38 / 0** | All 5 lessons (6 steps) played by real keys, held Enter, the 400 ms guard, skip paths, and no typed text in storage. Not re-run on 4192. |
| `qa/loss-retry.mjs` | 4182, with the flag, real clock | 35 / **4 fail** | 3 death-cry checks failed, plus 1 HTTP 404 console error with an unknown URL (the helper now logs the URL) |
| `qa/loss-retry.mjs` | 4192, default policy, virtual clock | 35 / **8 fail** | 4 death-cry checks failed. Sound turned itself off before chapter 3, so the chapter 3 and 4 defeat and victory cue checks also failed (4 more). |
| `qa/loss-retry.mjs` | 4192, virtual clock | 34 / **5 fail, timed out** | 4 death-cry checks failed, and the run exceeded its 120 s cap during the chapter 4 retry win. Saved as `raw/qa-audio-results-20261203T1922/loss-retry.json`. |
| `qa/loss-retry.mjs` | 4192 | **interrupted** | The orchestrator stopped it with SIGINT. No result was saved. |
| `qa/counters.mjs`, `qa/practice.mjs` | none | **never run** | Written and reviewed read-only. Two review findings (the first-clash strip text and page-time measurement) were fixed in the scripts. `node --check` passes. |

Preserved result files: `raw/qa-audio-results-20261203T1922/{media,cinematic,wizard,tutorial,loss-retry}.json`. Session logs, still partial: `kiro-qa*-partial-20261203T1935.txt` and `kiro-qa*-historical-interrupted-20261203T1945.txt`.

## Genuine app bugs found (not harness), for the UI owner
1. **Defeat voice chain is always cancelled (REQ-AUD-04).**
   - `Result.tsx` starts `player-<voice>-death` then `<boss>-laugh` in its mount effect.
   - `App.tsx` then runs `useEffect(() => { if (flow.screen.name !== 'cinematic') audio.cancelVoice(); }, [screenKey…])`. Parent effects run after child effects, so the cancel always wins.
   - Seen in all 4 chapters across 3 runs. The Devil check passed once only because the soul-taken scene plays the same death line.
   - Suggested fix (UI-owned): use `useLayoutEffect` for that cancel in `App.tsx`, or cancel on screen exit instead.
2. **Sound turned itself off mid-journey (one run, 4192, virtual clock).**
   - The cause is not confirmed. It is likely an Enter key landing on a focused AppBar "Sound" button.
   - `qa/loss-retry.mjs` now records a per-chapter trail of sound state and focused element, and it checks that sound stays on. Not yet re-run.

## Known by reasoning, not by a browser run
- A countered final seal that needs a recast cannot be produced by real input in Story or Practice:
  - In `engine/lane.ts`, any two opposing packets in flight always meet.
  - `botPressure` stops rival launches once the rival's ward breaks.
- `qa/counters.mjs` part C checks this premise in the UI and records the recast as not reached. It is reachable only in a duel (duel owner) and in `tests/engine-final.test.ts`.

## Helper and runner contract (updated: caps aligned with root and UI)
- **Chrome:** `chromium.launch({ channel: 'chrome', headless: true })` with **no autoplay override**. Audio starts only after the real Sound click.
- **`launch({spy:true})`:** only observes Web Audio calls.
- **`useVirtualClock(page)`:** makes `sleep` advance the Playwright clock. Page time still flows too, so durations are measured with in-page `performance.now()`.
- **External requests:** http(s) and ws(s) requests to any other host count as external.
- **Exports:** unchanged.
- **Watchdog (`new Checks(name, maxMs)`):**
  - The effective cap is the **larger** of the explicit `maxMs` and the `QA_MAX_MS` env value.
  - With neither set, the cap is 180 s. It is never infinite.
  - On expiry the partial result is saved with `timedOut: true` and one failing check, and the script exits 124.
- **Runner (`qa/run-all.mjs`):**
  - Runs **19 child processes strictly one at a time**: 15 scripts plus `qa/duel.mjs` in four modes (`core`, `lockout`, `recast`, `phone`). Each mode has its own id, result file (`duel`, `duel-lockout`, `duel-recast`, `duel-phone`) and log. There is no all-modes wrapper and nothing runs in parallel. It runs against an already running `MS_BASE`. It never builds or starts a server, and exits 3 if no app answers.
  - Each child gets `QA_MAX_MS` = its cap:
    - story-wins: the runner sets `MS_QA_TIMEOUT_MS=360000` for the script's own 360 s journey watchdog. Its `Checks` cap is 375 s (`QA_MAX_MS=375000`, matching the UI owner's `LIMIT_MS + 15000`). The runner's hard kill comes at **380 s**.
    - keyboard-focus **240 000** ms
    - layout, feedback and privacy **180 000** ms
    - all others (media, wizard, cinematic, first-use, tutorial, battle-cards, memory-curses, counters, practice, loss-retry) **180 000** ms
    - duel modes, set to each mode's own script budget: core **170 000**, lockout **120 000**, recast **90 000**, phone **60 000** ms. The duel script sets no explicit cap, so the helper uses this value and the 180 s default does not apply. The hard kill comes 5 s later (175 / 125 / 95 / 65 s).
  - Hard kill = cap + **5 s** grace, so the script's own watchdog fires first and saves its result.
  - Each child runs in its own detached process group. At the hard cap the group gets SIGTERM, then SIGKILL 3 s later. The group is also SIGKILLed after every exit, so no Chrome outlives its script.
  - If the runner kills a child that saved no fresh result, it writes a failed result (`timedOut: true`, "killed by qa/run-all.mjs at N s").
  - A result counts only if it was written during that run.
  - If a script's explicit cap exceeds the runner cap, the runner's kill wins and the status is `killed-at-cap`.
  - Writes `qa/results/run-all.json` and `qa/results/logs/<name>.txt`. Exits 0 only if every script passed.
  - Only `node --check` has run on it since this change. It has not been run against an app.

## Remaining, blocked until root grants the serialized browser token on a fresh production build
- Re-run every owned script on the new 4182 production build: media, cinematic, wizard, tutorial, loss-retry, counters and practice.
- The loss-retry death-cry checks will keep failing until UI bug 1 is fixed.
- The wizard duel-payload check needs the duel lobby UI.
- Full `npm run qa` run by root.
- Not claimed: human listening, real phones, other browsers, screen readers.
