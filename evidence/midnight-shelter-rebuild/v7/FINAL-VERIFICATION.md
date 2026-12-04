# v7 final verification (release pass, Kiro CLI)

Written on 2026-12-03 UTC after the v7 release pass, which ran on 127.0.0.1:4182. This verification batch did not commit, publish, deploy or record video; the separately owned demo production is outside this record. The raw records are in `raw/results-final/`.

## Result

The candidate that passed is **candidate 2**:

| Item | sha256 |
|---|---|
| Production source tree (src, server, content, index.html, package*.json, vite.config.ts, tsconfig.json) | `7ec3a5eb1f4585be5225f96f6eb27a49b6b7f9ec5a71d2f3f0326187ea99b60a` |
| `dist/assets/index-B2dZBKql.js` | `dd074798a122caf86c9ff18a2c3d1a7e49a37692967c1d1dab04dd09ed24459e` |
| `dist/assets/index-Cl7Lgv7I.css` | `bc364e313a3058231b0194a711411ef8c9f375e8bb7003f1b84c7e389ac83f2d` |
| `dist/index.html` | `c7f6ee8a59f3c030464cbc890f4d5309dcb0edf1725b874dc59629990a969230` |
| Tests (`tests/`) | `e6dec662b3f58eeccf8d664bec0c661b466f94f399b8633e011dc4980a52fe17` |
| QA scripts, final (`qa/*.mjs`, `qa/lib/*.mjs`) | `925aea11d79d48a933b75e62fc328747f5f7c5337b6a1e9ebc97d1996492a554` |

Hash commands:
- Tree: `find src server content index.html package.json package-lock.json vite.config.* tsconfig*.json -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256`.
- Tests: the same pipeline over `tests`.
- QA scripts: the same pipeline over `qa/*.mjs qa/lib/*.mjs`.

**Node tests and build** on candidate 2:
- `npm test`: 585 tests, 585 pass, 0 fail, 0 skipped, 0 cancelled (`raw/results-final/01-npm-test.txt`).
- `npm run build` exited 0 (`02-build.txt`). The build runs `tsc --noEmit` first, so it is the typecheck. No separate `npm run typecheck` was run, and no `npm ci`.

**Media and provenance:**
- `npm run -s verify:media public dist` reports 13 manifests and 301 files, all matching in both `public` and `dist`, exit 0. It was run before the browser runs (`03-verify-media.txt`) and again after them (`08-verify-media-after.txt`).
- `npm run -s verify:provenance` reports ok, exit 0 (`04-provenance.txt`).

**Served build:**
- The only listener on 127.0.0.1:4182 is the launchd preview (PID 2773).
- Before and after the browser runs it served exactly the `index.html`, JS and CSS bytes above (`05-candidate-before-browser.txt`, `07-candidate-after.txt`). No other port was used.

**Chrome, `MS_BASE=http://127.0.0.1:4182 npm run qa`** (33 registered entries, run one after another, each in its own process with its own cap):
- **Aggregate run 2** (`raw/results-final/run2/`): 32 of 33 entries passed, with 1,368 passing checks and 1 failure. The failure was in `practice`, from a timing race in the QA script (below).
- **Practice rerun:** the script was fixed, and `practice` alone was rerun three times through the runner on the same served candidate 2. All three runs gave 19/0 (`raw/results-final/practice-rerun/`).
- **Combined on candidate 2:** 33/33 entries, 1,369 passing checks, 0 failures. That is the run 2 aggregate minus its failed practice entry, plus a practice rerun.
- **Caveat:** these 33 entries were not one uninterrupted aggregate. The production bytes were identical throughout; only `qa/practice.mjs` changed between run 2 and the rerun.
- No entry was skipped, missing, stale or killed at its cap. The runner counts a result only if the script wrote it during that run.

Per-entry results of aggregate run 2 (passes/failures), from `run2/qa-results/run-all.json` and `run2/06-npm-run-qa.stdout.txt`:

| Group | Entries |
|---|---|
| Core suites | media 20/0, cinematic 75/0, first-use 25/0, battle-cards 16/0, feedback 140/0, memory-curses 56/0, counters 20/0 |
| Practice | 18/1 in run 2; reruns 19/0, 19/0, 19/0 |
| Layout, focus, privacy, story | layout 168/0, keyboard-focus 82/0, privacy 43/0, loss-retry 51/0, story-wins 22/0 |
| v3 to v5 suites | v3-combat 37/0, v3-media 93/0, v4-audio 129/0, v5-map 15/0 |
| v7 suites | v7-flow 41/0, v7-tutorial 91/0, v7-layout 15/0, v7-credits 10/0, v7-duel 11/0, v7-combat 27/0, v7-seal 10/0 |
| v7-ult scenarios | land-miso 3/0, counter 3/0, soulfire 7/0, lethal 2/0, reduced 2/0 |
| Duel modes | duel core 62/0, duel-lockout 25/0, duel-recast 31/0, duel-phone 18/0 |

## Chronology and retained failures

The two lost v4-cinematics checks were restored first (see Pause coverage), and the QA scripts were frozen after that.

**Candidate 1** was the expected candidate: source `f36cf098…`, `index-o3Uj9Zmt.js` `19cf842e…`, `index-Cl7Lgv7I.css` `bc364e31…`, QA `a4a1b3f2…`. Its records are kept in `raw/results-final/run1-FAILED/`:
- `npm test`: 584/584.
- Build: exit 0.
- Media: 13 manifests and 301 files in public and dist.
- Provenance: ok.
- Aggregate run 1: 31 of 33 entries passed (`run1-FAILED/06-npm-run-qa.stdout.txt`, `qa-results/`, `logs/`).

The two run-1 failures:
- **`v7-ult-counter` 1/2, a real game bug.**
  - What happened: a real spell (20) countered Curtain Call (14). At the same instant the engine emitted the events `counter`, `enemy-ultimate-countered`, `stagger` (the rival staggers) and the first-time `hint`. The strip showed "New: Spells clash." and never showed "The Wayfarer counters Curtain Call. It does nothing."
  - Cause: `nextStrip` only protected an outcome when the event directly before the hint was an outcome.
  - Fix in `src/battle/stripEvent.ts`: any outcome at the same instant now protects it. A regression test was added to `tests/v7-batch4.test.ts`. The pre-fix copies are in `v7/source-before-release/`.
  - The fix invalidated candidate 1 and produced candidate 2.
  - A focused rerun on candidate 2 reproduced the same clash and now shows the counter line: 3/0 (`raw/results-final/focused-recheck/`).
- **`practice`, no result: a QA timing race.**
  - What happened: a first-time "Spells clash" hint opened just as the suite pressed Enter for Peek. Then Esc under the open hint could not open the pause, and the script crashed before saving its result. The runner correctly recorded "no-result".
  - Fix: `qa/practice.mjs` closes an open hint before Peek and before leaving. It passed 19/0 in the focused recheck.

Candidate 2 records:
- `npm test`: 585/585.
- Build: exit 0.
- Media and provenance: as above.
- Aggregate run 2: practice failed 18/1. The hint opened during the 450 ms key-guard wait *after* the first hint close, because the battle keeps running while the memory word is hidden (`run2/practice-FAILED.json`).
- Fix: `qa/practice.mjs` now repeats close-hint and the guard wait until no hint is open, then presses Enter at once. The Peek assertion is unchanged; Spirit is now read right before the press. The run-2 copy of the script is in `v7/source-before-release/practice.run2.mjs`.

All earlier results were copied before being overwritten:
- `run1-FAILED/preserved-qa-results/` (before run 1);
- `preserved-qa-results-before-run2/`;
- the runner's own `qa/results/previous/<timestamp>/`.

Older records keep their own counts, and those counts are not current claims:
- `duel-fix-handoff.md` (the `index-hVTE41r4.js` build the demo used);
- `batch4-handoff.md` (the focused preflight on `index-o3Uj9Zmt.js`).

The last line of `batch4-handoff.md` says a rebuild changes the bundle name. That is too broad. Vite names are content hashes, so an unchanged input keeps its name, as `index-Cl7Lgv7I.css` did here. Only the changed JS got a new name.

## Pause coverage restored (were "NOT replaced" after retiring `qa/v4-cinematics.mjs`)

Both checks were run alone on candidate 1 (`raw/b4/qa/v7-ult-soulfire-pause-run1.*`, `raw/b4/qa/v7-seal-finale-pause-run1.*`), then again in aggregates 1 and 2. The `RETIRED` matrix in `qa/run-all.mjs` now names them; the "NOT replaced" note was removed only after they passed.

**Space inside a real finale: `qa/v7-seal.mjs` section F.**
- Setup: a Practice battle is really lost, with no typing against Grinwick at 150 WPM, and goes straight to the Result. Then the Result's "Replay the death" plays the real finale (the neutral film `/v7/video/defeat-neutral.mp4`). The Result offers no finisher replay after a win, and pausing the winning finisher would cancel the seal recitation that the S checks need.
- Space pauses the finale for 1.4 s: `data-elapsed` holds (0.7 s) and the native video holds (0.6048 s).
- Space again resumes: elapsed reaches 1.5 s and the video 1.41 s.
- Skip then returns to the Result.
- The separate recitation Skip and Pause checks (S) are unchanged.

**Single-player Soulfire cut-in held while paused: `qa/v7-ult.mjs soulfire`.**
- After Shift+Enter, the cut-in's native Ember clip (`wizard-ember-ultimate`) was playing.
- Esc opened the pause. The engine clock `data-cutin-left` stayed at 2.6 and the clip at 0.3091 s for 1.4 s.
- Resume advanced both (2.2 left, clip at 0.71 s), and the cut-in ran to 0.
- Measured unpaused time was 3.0 s, out of 4.7 s of wall time.
- No "Show still image" control appeared.
- The Soulfire clear, no damage, no drain and the CONTRACT ECLIPSE lane label still pass.
- The authoritative duel is not paused (it cannot be).

## Visual review

The primary agent independently viewed and accepted these screenshots (see `independent-b4-screenshot-review.md`):
- `screenshots/v7b4-34-credits-1280x720.png` and `screenshots/v7b4-34-credits-390x844.png`;
- `screenshots/v7b4-35-stage-font14-*.png`.

New in this pass, and not separately reviewed by a person: `screenshots/v7rel-finale-paused.png`. The aggregate runs also refreshed the suites' own screenshots.

## Known limitations

- **Not tested:** no human playtest or study, no listening review, no Safari or Firefox, no VoiceOver or other screen reader, no physical phone (only touch emulation at 390x844), no two-machine LAN duel (both duel players were contexts on one machine), no real Coolify deployment, no legal clearance of the generated media. Nothing has been publicly released or submitted.
- **Bot automation:** bot and Chrome automation are software players, not human results.
- **QA-script hashes:**
  - aggregate run 1 used QA `a4a1b3f2…`;
  - aggregate run 2 used `de922ec6…`;
  - the practice reruns and the final tree use `925aea11…`.
  - Only `qa/practice.mjs` differs between run 2 and final.
- **Other owner's Chrome:** an idle Chrome started on 2026-12-02 by another owner's `/tmp/last-bus-visitor-browser.cjs` was running during the pass. It is not part of this work and was left alone. No additional QA browser from this work ran concurrently with the sequential runner; duel entries used their required two contexts.
- **Not checked by Chrome:** visibilitychange-to-hidden, and Space inside a duel finale.

## After this pass

Source, tests, QA scripts and media for candidate 2 are frozen. Only documentation changes are allowed now. Any later code or media change needs the checks its impact requires before it may claim this result.
