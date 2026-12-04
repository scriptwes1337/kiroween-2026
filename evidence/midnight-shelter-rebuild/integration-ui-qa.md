# Integration UI QA: layout, keyboard-focus, privacy, feedback (working snapshots, not acceptance)

**Author:** Kiro CLI (integration session). **Status:** the four scripts exist and parse (`node --check`); the last browser runs were against the **mutable Vite dev server on 4192** while other sessions were editing UI and server source. Nothing here is production acceptance, and T16 is **not** passed. No Chrome has been launched since the interruption; this turn changed only the four scripts and evidence files.

## Who wrote what (actual delegation)
Four internal Kiro sub-agents (`general-task-execution`, started with `invoke_sub_agent`) each wrote exactly one file in parallel: `qa/layout.mjs`, `qa/keyboard-focus.mjs`, `qa/privacy.mjs`, `qa/feedback.mjs`. I then reviewed the code (grep for state injection: none, only read-only event listeners), re-ran all four sequentially against 4192, and in this turn reworked the harness code myself. The sub-agents' own run logs are in `raw/qa-*-run*.txt`.

## Interruption and cleanup
My previous turn was interrupted by SIGINT (exit 130). On resuming I listed processes: **no `qa/{layout,keyboard-focus,privacy,feedback}.mjs` node process and no Playwright browser of mine was running**, so nothing needed killing (an unrelated Chrome started 22 h earlier and other Kiro sessions were left alone). `/tmp/midnight-kiro-rebuild-integration-uiqa.log` was copied unchanged to `raw/qa-interrupted-integration-uiqa-sigint130.txt` (SHA-256 prefix `8cf9cf77…`). The result files of my integration run are preserved in `raw/qa-owned4-integration-run-20261203/`; the sub-agents' earlier results are in `raw/qa-owned4-before-final-20261203/`.

## Observed counts (all on 4192, different times; mutable source)
| Script | Sub-agent final run | My integration run (saved result file, `at` UTC) | Notes |
|---|---|---|---|
| layout | 81 pass / 21 fail | 69 / 33 (11:28:25) | I read only the first 14 failure groups (all `touch390x844`); the sub-agent reported both desktop sizes clean. Counts moved because UI source changed between runs |
| keyboard-focus | 66 / 15 | 71 / 9 (11:29:52, 86.7 s) | one of the 9 (`3-6-loss: page ... has been closed`) is a harness/teardown symptom, not an app verdict. The coordinator quoted 51/21; I found no saved file with that count |
| privacy | 30 / 1 | 30 / 1 (11:27:17) | the 1 is the deliberate DEFERRED duel item (no `/ws` behind 4192) |
| feedback | 133 / 8 | 131 / 10 (11:26:24) | see below |

Screenshots: `evidence/midnight-shelter-rebuild/screenshots/{layout,kbfocus,privacy,feedback}-*.png` (93 layout shots). The sub-agents looked at 3 layout and 2 feedback shots; the rest were checked by numbers only. I did not look at screenshots in this turn.

## Candidate UI defects (HISTORICAL snapshot of runs on the mutable 4192 server)
**Update (source-only turn 2):** per the UI owner, the old CSS, launch-text and cut-in items (5, 7, 8 below, and the clipping items in 1) were already addressed in a source pass; they are **historical candidates awaiting a stable production run, not currently confirmed defects**. Item 6 is no longer a defect: it became a **spec decision** (REQ-FDB-06: START AGAIN only for bones/storm; a word typo keeps the word and shows "FIX THE WORD: Backspace"). The UI owner removed the disabled-text dimming. Items 2, 3, 4 and 9 remain unconfirmed until the final run. The list below is kept as written for the record.

1. **Phone (390×844) battle header clips** (every phone battle screen): stage route text `p._route` scrollWidth 288–413 vs 218, chips `TARGET`/`DEFEND` 167/93 vs 66, typing field 367–499 vs 354, stage 414–425 vs 390 in ink/mirror, `body` 404 vs 390 with the Soulfire button. Settings dialog horizontal scroller 402 vs 344 (Motion `<select>`).
2. **Dialogs have no Tab trap**: in pause, settings, quit and hint, Tab/Shift+Tab reaches `document.body` after the last control (REQ-INP-04). Focus never lands on background page controls, so only the trap-around is missing.
3. **Held Escape closes a native `<dialog>`** despite `preventDefault` in `onCancel` (sub-agent run; not in my last run): pause or quit ends up invisible with the engine/screen state unchanged.
4. **Window blur during Tab-out queues a stray pause** after the hint closes (sub-agent run).
5. **Launch text is overwritten**: after a finished spell the strip reads "X finishes Omen Flash." instead of the launch line with damage and "lands in 2.8 seconds" (`launch()` event then `cast` event in `battle.ts` ~228–235; the engine is frozen, so this is an event-order choice for the UI/engine owners).
6. **Failed cast word says "FIX THE WORD: Backspace"**, not "START AGAIN" (a reading of REQ-FDB-06; the spec owner may accept the other wording).
7. **Cut-in sub-line is two sentences** (REQ-FDB-07 says one).
8. **Typed-text contrast**: the dimmed `.next` letter shows 2.95:1 (opacity 0.5) in the previous measurement. That measurement ignored how opacity composites, so it is re-measured with the new harness before it is called a defect (see below).
9. A second wrong key did not restart the shake in my last run (`S:` checks) although it did in the sub-agent's. Cause unknown: either a flaky timing assumption in the harness (virtual-clock sample point) or a UI change. Treat as unresolved, not as a bug.

## Harness problems (mine, fixed this turn without running a browser)
- **Global wall limit and cleanup:** each script now has `QA_MAX_MS` (env; defaults 150 s layout/keyboard-focus/privacy, 120 s feedback). On timeout, SIGINT/SIGTERM, an uncaught exception or an unhandled rejection it records a failure, saves the partial result file, closes **only the browsers it launched** (tracked in a set, each close raced against 8 s) and exits (124/130/143/1). All launches go through `track()`, which also sets a 10 s default action timeout so a failed locator cannot hang. Loops are time-bounded and now also stop when cancelled. The old hard-timeout in `feedback` (which exited without closing browsers) was removed.
- **A bug I introduced and caught before any run:** my first `launch` → `track` rewrite also rewrote the harness's own call (infinite recursion). Fixed and confirmed by counting call sites (`launch` once, in the harness). Syntax check: `node --check` OK for all four.
- **Contrast (feedback):** the measurement now composites group opacity into every layer and the text colour, stacks translucent backgrounds, and for gradients takes the worst case over the stop colours and 5 interpolated samples per segment. A `url()` image background is **unverified** and is listed in the result file (`unverified`), neither passed nor failed. **Disabled controls** (the Soulfire button) are measured and reported as information (`info` in the result file): WCAG 1.4.3 exempts inactive components, but REQ-FDB-08 as written has no exception, so the spec owner must decide. Enabled text still must reach 4.5:1 and the 22 px / 14 px size checks are unchanged. This code has **not** been executed yet.
- **Blur capability (keyboard-focus):** if `bringToFront` does not make `document.hasFocus()` false and fire a window blur, the script records a failing item labelled `HARNESS CAPABILITY (not an app verdict)` and marks the blur/pause/freeze/resume observations inconclusive instead of judging the app. A synthetic event is not accepted as proof. The earlier note stays: `visibilitychange` to hidden was never reachable in headless Chrome; a CDP page-lifecycle test (`Page.setWebLifecycleState`) is planned, not written or run.
- **Retry semantics:** Practice Retry goes straight to the battle and Story Retry goes to the briefing (per `flow.ts`); the keyboard-focus Retry check is the Practice path and says so, and `qa/loss-retry.mjs` owns the Story path.

## Coverage gaps (explicit)
- **Duel privacy:** `qa/privacy.mjs` section D (frames of both clients, key sets, intents only, storage after leaving, wrong-code error text) did not run on 4192. It fails on purpose with `DEFERRED (not a pass)` until a run against the production server on 4182 with a real room. Not verified: duel WebSocket frames.
- **Layout:** duel screens, gallery-on-phone details beyond what the 31 reached screens cover; 1440×900 and 125 % zoom (REQ-LAY-05) not covered; only 3 of 93 screenshots looked at by a person-equivalent reviewer.
- **Keyboard-focus:** `visibilitychange` hidden, the duel "you are away" banner, Story Retry path (covered by `loss-retry`).
- **Feedback:** all items were reached in the sub-agent's run, but the keyboard bot and the `?seed=` practice routes are software runs, not human tests.
- **FLW-08 (Back)** and the shared-duel hand height patch were not browser-verified after the UI owner's patches. Server-side rule/rate/name/IP/code fixes were not re-run by me.
- No Safari, Firefox, screen reader, physical phone, human or listening checks.

## State of the four files (frozen for one serialized production aggregate)
- `qa/layout.mjs`, `qa/keyboard-focus.mjs`, `qa/privacy.mjs`, `qa/feedback.mjs` parse and are runnable with `MS_BASE=http://127.0.0.1:4182 node qa/<name>.mjs` (normal Chrome through the shared helper; the scripts add no autoplay flags). Optional: `QA_MAX_MS=180000`.
- Before the final aggregate overwrites `qa/results/*.json`, the current result files (all with failures) are already preserved under `raw/qa-owned4-integration-run-20261203/`; copy again if they change.
- **T16 is not passed.** Any green final run must still be reviewed against the checklist above (Tab trap, phone clipping, held Escape, blur, duel privacy on 4182).

## Source-only update 2 (no Chrome, no build, no server)
- **Spec decision applied narrowly:** `REQ-FDB-06`, design (reset-cue row) and `tasks.md` notes were updated. `qa/feedback.mjs` now asserts for a failed cast word: the cue says "FIX THE WORD" and names Backspace, the typed word is retained (typed text unchanged, the wrong key pending), and the cue does not say START AGAIN. The earlier START AGAIN expectation and its failing result stay preserved in `raw/qa-feedback-integration-run.txt` and `raw/qa-owned4-*`. Bones/storm START AGAIN checks are unchanged. Contrast: enabled text still needs 4.5:1; a disabled control is information only (REQ-FDB-08 now says so).
- **Real-blur probe in `qa/keyboard-focus.mjs`** (written, **not run**): section 2 tries the headless `bringToFront` blur; section 2b launches a dedicated headful Playwright Chrome with a temporary profile directory (deleted in `finally`, registered in the global cleanup set; never the user's profile), disables CDP focus emulation, activates another tab, and accepts only `document.hasFocus() === false` plus a **trusted** `blur` event (or `visibilityState === 'hidden'` plus a trusted `visibilitychange`). It then checks: pause dialog opens, nothing advances while away, return gives trusted focus, no auto-resume, focus inside the dialog, Resume restores typing, and a separate assertion for the real hidden lifecycle. A verdict item says whether a real blur was produced; if neither mode could, it fails labelled `UNVERIFIED ... NOT an app verdict` and `notReached` records it. The result file carries `blurProbe: { headless, headful, visibilityHidden }`. Env: `QA_NO_HEADFUL=1` skips the probe (reported, never a pass), `QA_FORCE_HEADFUL=1` runs it even if the headless blur worked. **If it is not observed, the pipeline must not claim focus behaviour verified.** The headless Tab-trap checks are unchanged and must pass on the real controls.
- **Syntax:** `node --check` OK for `qa/keyboard-focus.mjs` and `qa/feedback.mjs` (the other two were not touched this turn).
- **Log:** `/tmp/midnight-kiro-rebuild-integration-qa-prepare.log` copied to `kiro-owned4qa-prep.txt` (SHA-256 prefix `0b5f3a56…`).

## Prepared production verification commands (run only on the coordinator's token, after the UI owner releases Chrome)
From `midnight-shelter-kiro/`, production server already running on 4182 (`npm start` after `npm run build`), nothing else on 4182/4183:

```sh
cp qa/results/{layout,keyboard-focus,privacy,feedback}.json ../evidence/midnight-shelter-rebuild/raw/qa-owned4-before-final-aggregate/   # preserve any failing results first (mkdir the folder)
export MS_BASE=http://127.0.0.1:4182 QA_MAX_MS=180000
for n in feedback privacy layout keyboard-focus; do node qa/$n.mjs > ../evidence/midnight-shelter-rebuild/raw/qa-$n-final.txt 2>&1; echo "$n exit=$?"; done
```
Run them one at a time (the headful probe in keyboard-focus needs a visible, uninterrupted window). Expected honest outcomes: privacy section D now runs against the real `/ws`; feedback reports `info` (disabled) and `unverified` lists in its result file; keyboard-focus reports `blurProbe`. Any red item is recorded, not weakened. T16 is checked only if every requirement it names has a passing result.

**Sources frozen** for these four scripts and for the spec edits above, awaiting the final production aggregate.
