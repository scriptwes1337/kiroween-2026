# Final verification: The Midnight Shelter rebuild (`midnight-shelter-kiro/`)

**Date:** 2026-12-03. **Who:** Kiro CLI (final integration session, sole source and test owner for this stage). Codex only launched and monitored sessions. **What was verified:** the production build served by `npm start` at **http://127.0.0.1:4182/** (bundle `dist/assets/index-2f_xZQie.js`, `index-yT339BAI.css`). The legacy app on 4181 was not touched.

Nothing here claims a human playtest, a listening review, Safari, Firefox, screen-reader, physical-phone or Internet testing, a public release, a licence choice or a submission. None of those were done.

## Commands and results (raw output under `raw/`)

| Step | Command | Result | Raw file |
|---|---|---|---|
| Preflight | stop the old 4182 server (PID 28573) and the 4192 Vite dev server (PIDs 56583/56510); 4181 left alone | done | `final-00-preflight.txt` |
| 1 | `npm ci` | exit 0 | `final-01-npm-ci.txt` |
| 2 | `npm run typecheck` | exit 0 (re-run on final source: `final-11-typecheck.txt`) | `final-02-typecheck.txt` |
| 3 | `npm test` | **341 tests, 341 pass, 0 fail** (re-run on final source: same, `final-12-test.txt`) | `final-03-test.txt` |
| 4 | `npm run build` | exit 0; final build `final-13-build.txt` | `final-04-build.txt` |
| 5 | `npm run verify:media`, `node scripts/verify-media.mjs public dist` | **101/101** in `public` and in `dist` (final: `final-14-verify-media.txt`) | `final-05a/05b-*.txt` |
| 6 | `npm run verify:provenance` | exit 0, no legacy imports or paths (final: `final-15-provenance.txt`) | `final-06-provenance.txt` |
| 7 | `npm start` (detached), smoke | index 200, mp4 and m4a 200 as `video/mp4` and `audio/mp4`, traversal 400, missing 404, same-origin `/ws` opens, foreign Origin refused with 403 | `final-07-server-smoke.txt`, final server `final-16-*` |
| 8 | `MS_BASE=http://127.0.0.1:4182 npm run qa` (first run) | **10/19 suites passed**: the first failures, kept as found | `final-08-qa.txt`, `final-acceptance-run1/` |
| 8b | fixes (below), rebuild, restart, re-run of each affected suite | `final-r2` … `final-r9` logs | `final-r*.txt`, `final-intermediate-r9/` |
| 9 | full aggregate on the final build | **19/19 suites, 823 checks, 0 failures** (12:40 UTC) | `final-17-qa-aggregate.txt`, `final-acceptance-aggregate/` |
| 10 | headful isolated-profile blur probe (`QA_FORCE_HEADFUL=1`, keyboard-focus only) | suite 83/0; the headful window was **not** blurred by the OS (`hasFocus` stayed true, no events), recorded as no-blur | `final-18-keyboard-focus-headful.*` |
| 11 | legacy and secrets | legacy media 101/101 against the manifest, `git diff -- midnight-shelter` only the pre-existing 2-line README change, rebuild not tracked or staged, no secret patterns in the rebuild, docs, evidence or copied logs | `final-19-legacy-and-secrets.txt` |

## Final aggregate per suite (`raw/final-acceptance-aggregate/run-all.json`)

| Suite | Pass | Fail | Wall time |
|---|---:|---:|---:|
| media | 20 | 0 | 8.2 s |
| wizard | 26 | 0 | 4.4 s |
| cinematic | 75 | 0 | 32 s |
| first-use | 25 | 0 | 16.8 s |
| tutorial | 38 | 0 | 38.3 s |
| battle-cards | 16 | 0 | 6 s |
| feedback | 140 | 0 | 8.5 s |
| memory-curses | 56 | 0 | 55.3 s |
| counters | 20 | 0 | 6.8 s |
| practice | 19 | 0 | 13.2 s |
| layout | 102 | 0 | 37.4 s |
| keyboard-focus | 82 | 0 | 55.9 s |
| privacy | 38 | 0 | 56.3 s |
| loss-retry | 41 | 0 | 34 s |
| story-wins | 13 | 0 | 200.9 s |
| duel (core) | 51 | 0 | 33.2 s |
| duel-lockout | 20 | 0 | 24.3 s |
| duel-recast | 25 | 0 | 19 s |
| duel-phone | 16 | 0 | 5.8 s |

The working-tree `qa/results/keyboard-focus.json` and `qa/results/run-all.json` were later overwritten by the single headful keyboard-focus run (step 10). The authoritative aggregate is the copy in `raw/final-acceptance-aggregate/`.

## What the suites exercise (real Chrome, real keys, clicks and taps; no state injection)

- **Story:**
  - all four chapters won through every cinematic (`story-wins`);
  - each chapter lost once (`loss-retry`), with the result panel, Retry to the briefing and no automatic restart;
  - the optional soul-taken scene after the first Devil loss;
  - the death cry followed by the boss laugh on the defeat panel.
- **First use and lessons:** first use with a held-Enter guard, and the five Training Hall lessons (`first-use`, `tutorial`).
- **Practice:** 10–150 WPM, real defeat, no gate (`practice`).
- **Cards and typing (`battle-cards`, `feedback`):**
  - cards chosen by 1/2/3 and by tap;
  - typo cost and rival assist with no history erase;
  - wards heal only on completion;
  - panic for 1 s of active time, pause freezing, reduced motion;
  - the START AGAIN reset for bones/storm, and "FIX THE WORD: Backspace" for word typos (spec decision REQ-FDB-06);
  - Soulfire cut-in ≥ 1.2 s;
  - launch versus arrival text;
  - no raw hint ids;
  - computed font sizes and contrast (opacity composited; disabled controls reported as information).
- **Counters and challenges:**
  - mid-air clashes in both directions, impact only on arrival, ward break, seal flight and win (`counters`);
  - memory lock and peek, the five curses and the word jinx (`memory-curses`).
- **Duel (two browsers, production server, server-authoritative):**
  - lobby, ready, counter and finish, disconnect result (`duel`);
  - a broken-ward loser cannot cast or use Soulfire while the winner's seal resolves (`duel-lockout`);
  - the final seal is countered by an in-flight strong spell, recast and wins on arrival (`duel-recast`);
  - the phone duel at 390 px (`duel-phone`);
  - frames contain only create/join/ready/intent/leave, name plus appearance enums, and intents.
- **Wizard, privacy and media:**
  - wizard persistence, and markup rendered as text (`wizard`, `privacy`);
  - every request stays on the same origin;
  - pronouns and bio are never sent;
  - typed text is never stored;
  - real duel WebSocket frames are checked (`privacy` section D ran on 4182, not deferred);
  - 54 audio files and 10 videos decode, muted cinematics, skip, pause, reduced motion and poster fallback (`media`, `cinematic`).
- **Layout and focus:**
  - every reachable screen at 1280×720, 1366×768 and 390×844 touch: no desktop scroll, no phone horizontal overflow, no clipped text, 44 px targets (`layout`);
  - modal Tab trap and focus restore, Escape, a real window blur pausing, held-key guards, rapid cinematic Enter, browser Back (`keyboard-focus`).

## Explicitly not verified

- **`visibilitychange` to a hidden tab:** never produced on this machine, either headless or headful. A synthetic event was not accepted. Window blur (`hasFocus()` false plus a trusted blur) was verified headless.
- **Final seal countered, then recast, in Story or Practice:** this cannot happen by real input there, because the rival stops launching once its ward breaks. It is proven in the duel and in engine tests.
- **Story-wins and loss-retry use a software keyboard bot:** fixed WPM and seeded mistakes. That proves the flows work, not human difficulty.
- **No human checks at all:** no human playtest or comprehension study, no subjective audio listening, no Safari, Firefox, screen reader, physical phone or Internet multiplayer test. The server listens on 127.0.0.1 only.

## Failures found by the first acceptance run and how they were fixed

Each fix was followed by a rebuild, a restart of 4182 when runtime code changed, and a re-run of the affected suite before the full aggregate.

| Suite (first run) | Cause | Kind | Fix |
|---|---|---|---|
| layout 83/19 | phone hand cards were 60 px tall for 136 px of content; hand title line-height 22 px clipped a 23 px glyph at 1280/1366; six bones keys (338 px) overflowed the 324 px phone panel | **app (CSS)** | `Hand.module.css` phone rules and a 24 px title line; `CursePanel.module.css` wrap plus 44 px keys on the phone |
| duel-phone 8/1 | the duel footer's nowrap hint set the page's min-content width, so a 390 px phone laid out 906 px wide; the harness compared `innerWidth` with itself and could not see it | **app (CSS)** plus **harness** | `.footText { flex: 1 1 0; width: 0 }`; overflow measured against the device width, listing the elements that cross it; covered-check scrolls the element into view (the phone may scroll vertically); intent-count minimum per mode |
| feedback 138/2 | the UI's merged launch line now names the spell ("casts Omen Flash: 6 damage at …"); stale regex | harness | regex allows the spell name, still requires caster, damage, target and 2.8 s |
| counters 16/4 | part B's card led into the memory ward, whose ready state freezes the lane by design | harness | press Enter at the memory ward like a player, finish the ward with real keys |
| keyboard-focus 80/2 | two checkboxes shared a description (9 of 10 distinct); typing probe gave up before a 1 s curse telegraph ended | harness | identity by position among the dialog's controls; bounded 4 s probe that handles every curse kind |
| privacy 20/1 | 4-character wrong code (codes are 6); check read "Connecting…"; Escape already opens the duel leave dialog | harness | wrong code of the real length; wait for the server's answer; click Leave only if Escape did not open the dialog |
| loss-retry 37/4 | the voice baseline was taken after the death cry had already started; a probe showed the app plays the death cry and then the boss laugh in every chapter | harness | baseline before the battle, laugh required after the death cry |
| duel-lockout 11/2 | the intended winner was worn down during setup; stale snapshots made `typeLive` press keys twice | harness | echo-confirmed typing with a jinx guard; the loser breaks its own ward with real wrong keys |
| duel-recast 11/1 | stale double key presses failed the accuracy gate; then a 3 ms race between the launch and the break | harness | echo-confirmed typing; wait until the launch is visible before the break key |

Other change: `npm start` no longer hardcodes `PORT=4182`. The server default is 4182 and `PORT` overrides it. `qa/run-all.mjs` passes `QA_MAX_MS=MS_QA_TIMEOUT_MS=360000` to story-wins (Checks 375 s, hard kill 380 s).

## Media and provenance

The 101 media files are byte-identical to the baseline manifest in `public/` and `dist/`, and the legacy copies are unchanged. MiniMax Design made the music, ambience, effects, 35 spoken lines, 4 laughs, 2 crowd atmospheres, the Devil score and the 10 silent videos. The boss stills and their panic variants came from the built-in image generator. The wizard, the Warden, the cards, the lane, the effects and the UI are SVG/CSS code art written in the rebuild. See `midnight-shelter-kiro/CREDITS.md`.

## Server left running

`npm start` in `midnight-shelter-kiro/`, listening on 127.0.0.1:4182 (log `raw/final-16-server.log`). Stop it with `kill $(lsof -tiTCP:4182 -sTCP:LISTEN)`.

## Handoff note (2026-12-03 12:49 UTC, after the final CLI session ended)

- **Logs:**
  - The completed stdout of the final production continuation was copied unchanged to `kiro-final-production-complete.txt` (SHA-256 prefix `e2762f94…`).
  - `kiro-final-production-part1.txt` is the stdout of the first final-production turn. That turn was **interrupted**: the orchestrator paused it after a completed command to deliver the read-only diagnoses. It is kept as a partial record.
- **Server:** the PID 54798 server did **not** survive the end of the previous CLI session. At the handoff check nothing was listening on 4182.
  - It was restarted from the same, unchanged `dist/` bundle in its own session (POSIX `setsid`): **PID 68610**, cwd `midnight-shelter-kiro/`, log `raw/final-20-server.log`.
  - Index returned HTTP 200 and references `index-2f_xZQie.js` and `index-yT339BAI.css`, the bundle verified above. The JS asset and `video/town-dawn.mp4` returned 200.
  - Whether this restarted process outlives the current CLI session can only be observed afterwards, so it is not claimed here.
- **Integrity:** media is still 101/101 in `public/` and `dist/`. Nothing is staged (0 files), the rebuild is untracked, there are no git remotes, and no account or secret files were found in the new paths. Raw: `raw/final-20-handoff.txt`.

## Server persistence (2026-12-03 12:51 UTC)

- **The earlier restart did not last either.** The orchestrator found PID 68610 (started with `setsid` and `nohup`) gone after that CLI session exited. My check confirmed nothing was listening on 4182.
- **New technique: a temporary launchd user job** (`launchctl submit`), outside the CLI's process tree:
  - label `local.midnight-shelter-kiro.preview`, absolute node `/opt/homebrew/opt/node@22/bin/node` v22.23.5;
  - cwd `midnight-shelter-kiro/`, `NODE_ENV=production`, `PORT=4182`, output in `/tmp/local.midnight-shelter-kiro.preview.out` and `.err`;
  - no job with this label existed before, and no other job was touched.
- **Observed right after submit:**
  - PID 69693, parent `/sbin/launchd`, listening on `localhost:4182` only;
  - index HTTP 200, referencing `index-2f_xZQie.js` and `index-yT339BAI.css`; the JS asset returned 200.
- **Stop command:** `launchctl remove local.midnight-shelter-kiro.preview`. launchd restarts the job if it exits until it is removed.
- **Not claimed:** that it survives this CLI session's exit. The orchestrator checks that afterwards.
- **Archive:** the handoff log was copied to `kiro-handoff.txt`.
- **Raw record:** `raw/final-21-server-persistence.txt`.
- **Unchanged:** bundle, test counts (19/19 suites, 823 checks; 341 Node tests) and media (101/101).

## After-exit check (2026-12-03 12:52 UTC, observed, not predicted)

- **The server survived.** The previous CLI session exited (exit 0), and both the orchestrator's `ps` and this Kiro check found the server still running.
  - The launchd job `local.midnight-shelter-kiro.preview` is listed as PID 69693, parent 1 (launchd), up 1 min 15 s.
  - It listens on `localhost:4182` only.
  - The index returned HTTP 200, referencing `index-2f_xZQie.js` and `index-yT339BAI.css`, and that JS asset returned 200 (372,371 bytes).
- **Tasks and git:** 0 unchecked tasks and 0 staged files.
- **Logs:** the completed persistence log is archived as `kiro-server-persistence.txt`.
- **Raw record:** `raw/final-22-after-exit.txt`.
- **Stop command:** `launchctl remove local.midnight-shelter-kiro.preview`.
