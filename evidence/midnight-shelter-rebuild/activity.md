# Midnight Shelter rebuild: activity record

## Phase 1: planning and safe setup

**Written before implementation.** The rebuild specification below was created before any rebuild code existed. The earlier [Kiro usage audit](../../.kiro/specs/midnight-shelter/kiro-usage.md) was retrospective: it organised code that already existed. This one is not. At the end of this phase `midnight-shelter-kiro/` does not exist.

**Author:** Kiro CLI, session `sess_bcff60e8-ac3a-43fc-8f7b-1baa3c21e9b0`. No Codex agent was run and no file was edited by anyone else in this phase.

### Baseline

- Branch `kiro/ux-v2`, HEAD `0f3ffa3` ("Build Midnight Shelter campaign and preserve hackathon iterations").
- Uncommitted before I started (left untouched): modified `.kiro/steering/trust-and-rider.md`, `midnight-shelter/README.md`; untracked `.kiro/README.md`, `.kiro/specs/midnight-shelter/kiro-usage.md`, `.kiro/steering/midnight-shelter.md`, `evidence/midnight-shelter/kiro-traceability-audit*.txt`.
- Legacy app served at `localhost:4181` (already running, PID 53486). I did not stop, rebuild or modify it.

### Planning inputs read

`midnight-shelter/{README,CAMPAIGN,CAMPAIGN-ASSETS,ASSETS,AUDIO-ASSETS,TEXT-SOURCES}.md`; `.kiro/specs/midnight-shelter/requirements.md` (and sizes of design, tasks); `.kiro/steering/midnight-shelter.md`; `.kiro/README.md`; excerpts of `src/lib/{campaign-story,levels,encounters,protocol,attack-lane,battle}.ts`, `src/components/Game.tsx` (line-grep only), `server/rooms.ts` (excerpt); file sizes of all components and `globals.css`; the media directories (names, sizes). I did not read every legacy file in full; numbers I could not see (rival cast cadence, per-boss packet damage, ultimate gains other than the 20-per-curse line) are left to task T03 to record from the baseline with tests.

### UI inspection (Chrome, existing Playwright at `/tmp/last-bus-v2-qa`, throwaway scripts in `/tmp/ms-plan`, deleted afterwards)

Against `localhost:4181` at 1280×720 and 390×844 touch:
- Title, prologue cinematic, tutorial lesson 1, practice selection and a practice battle were opened. Four Enter presses moved through the three prologue lines straight into the tutorial.
- Laptop: document 1280×720, no document or nested scroll in title, cinematic and battle. Phone: title page 1304 px tall; tutorial page 2560 px tall; no horizontal overflow measured.
- Observations in [design.md §1](../../.kiro/specs/midnight-shelter-rebuild/design.md): overlapping battle regions and cropped actors, duplicated tutorial text, a leftover cat-era name in tutorial copy, full-screen blur over the lesson, 12 lessons, giant single files. These are my own judgements from one pass, not a full usability study. No human testing was done.

### Files created or changed

| File | Change |
|---|---|
| `.kiro/specs/midnight-shelter-rebuild/requirements.md` | new |
| `.kiro/specs/midnight-shelter-rebuild/design.md` | new |
| `.kiro/specs/midnight-shelter-rebuild/tasks.md` | new (all boxes unchecked) |
| `.kiro/steering/midnight-shelter-rebuild.md` | new |
| `.kiro/README.md` | inserted a rebuild section; legacy section relabelled (untracked file, my edit only touches that heading and the new block) |
| `evidence/midnight-shelter-rebuild/media-manifest.sha256` | new: SHA-256 of 101 files (`assets` 22, `audio` 54 incl. 39 voices, `video` 20, `fonts` 5), paths relative to `midnight-shelter/public/`, generated with `shasum -a 256` |
| `evidence/midnight-shelter-rebuild/activity.md` | this file |

Manifest verify command (from `midnight-shelter/public`): `shasum -a 256 -c ../../evidence/midnight-shelter-rebuild/media-manifest.sha256`. The manifest file's own SHA-256 at creation: `3978fa6fe5336826534070d28e7c633e20bb91fdf3e02434aa2fac52aa1747f8`.

No media, legacy source or existing evidence file was changed or deleted. Nothing was committed, pushed, published or deployed. No dependency was installed. No test, typecheck or build of the rebuild exists yet.

### Chosen stack (see design §2)

Vite + React 19 + strict TypeScript client; Node 22 `http` + `ws` same-origin server on port 4182; shared pure engine in `src/shared`; `node:test` and Playwright (installed Chrome). Registry versions seen: vite 8.4.1, playwright 1.65.2, react 19.3.1. Node v22.23.5, npm 10.9.9.

### What remained after phase 1

All of T01–T18; phase 2 below did T01–T05.

### Verification record (append below as work proceeds)

- Manifest self-check against the legacy `midnight-shelter/public` (shasum -c): 101 files, 0 failures. This only shows the manifest matches the baseline, not that any rebuild copy exists.
- No rebuild check has been run.

## Phase 2: foundation (T01–T05) and plan corrections

**Author:** Kiro CLI, same session. Every file below was written by Kiro CLI. No Codex edits or tests.
**Brief (owner, paraphrased):** accept the phase 1 plan and execute it without further approval; first correct five planning issues; then build T01–T05 (scaffold, media copy, content extraction, pure shared engine, full-battle simulations, flow, storage, input) with no full UI; run typecheck, tests, build and the media and provenance checks; fix own failures; tick only the tasks whose acceptance passed; record commands, results, failures and fixes.

### Plan corrections made first

1. **Privacy wording.** `REQ-WIZ-03` and `REQ-DUE-05`, design §9, the steering file and the tests now separate: pronouns, biography and settings never leave the browser; duel keystroke intents necessarily go to the same-origin authoritative server, live only for the match and are never persisted; no analytics or unrelated personal data; lobby payloads carry a name and appearance enums only. The earlier "no typed text ever leaves the browser" claim was removed.
2. **Word jinx kept** as `REQ-CHL-05` and design §4.6 (telegraph, big label, old to replacement, rewrites only the unfinished word, keeps attempts and accuracy, one frozen first-occurrence hint, memory and final seal resist with bounded reported damage).
3. **Input guard** is keyboard-only (`REQ-FLW-03`); clicks and taps are never delayed. A curse is a gameplay phase whose timer runs; only hints, the ultimate cut-in and pause freeze clocks.
4. `.kiro/README.md` intro now says the rebuild specs were written before implementation; the retrospective disclaimer sits on the legacy usage-audit row. T00 is checked.
5. `/tmp/midnight-kiro-rebuild-plan.log` was copied byte-for-byte to `evidence/midnight-shelter-rebuild/kiro-plan.txt` (SHA-256 `fbe4dafc…09b7`, identical before and after; the original was not touched).

### What was built (all under `midnight-shelter-kiro/`)

- **T01:** `package.json` (exact-pinned deps, lockfile), `tsconfig.json` (strict, `noUncheckedIndexedAccess`), Vite config, a shell page, `server/index.ts` (static server only, path traversal refused), scripts `copy-media.mjs`, `verify-media.mjs`, `check-provenance.mjs`. 101 media files copied byte-for-byte; `qa/run-all.mjs` exits 2 on purpose.
- **T02:** `tools/extract-legacy-content.mjs` (one-off, reads baseline data, not part of the bundle) wrote `content/{spells,chapters,characters,story,voices,videos,snapshot}.json`; `credits.json` and the typed loader `src/content/index.ts` are mine.
- **T03:** `src/shared/rng.ts` and `src/shared/engine/{balance,types,typing,spells,lane,curses,jinx,battle,modes}.ts`.
- **T04:** `tests/controller.ts` (software controller) and `tests/simulation.test.ts`; `tools/balance-sweep.ts`.
- **T05:** `src/app/flow.ts`, `src/services/storage.ts`, `src/services/input.ts`.
- Tests: 196 in 17 files (typing, cards and wards, lane, curses, memory and hints, jinx, ultimate, final seal, modes and bounds, simulations, flow, storage, input, content, media, provenance, engine purity).

### Commands and results

Raw output is in `evidence/midnight-shelter-rebuild/raw/` (not hand-edited):

| Command | Result | File |
|---|---|---|
| `npm ci` in a temporary copy of `package.json` + lockfile | exit 0, 0 vulnerabilities | `phase2-npm-ci.txt` |
| `npm run typecheck` (tsc 7.0.2) | exit 0 | `phase2-typecheck.txt` |
| `npm test` | 196 tests, 196 pass, 0 fail | `phase2-test.txt` |
| `npm run build` (tsc + vite build) | exit 0 | `phase2-build.txt` |
| `npm run verify:media` (public) and `node scripts/verify-media.mjs public dist` | 101/101 in both | `phase2-verify-media*.txt` |
| `npm run verify:provenance` | exit 0 | `phase2-verify-provenance.txt` |
| deliberate tamper of the copy `public/audio/hit.m4a` (+1 byte) | verify exit 1 "changed audio/hit.m4a"; after restoring the exact bytes exit 0 and `cmp` equals the baseline | `verify-media-tamper.txt` |
| `npm start` and curl | index 200, mp4 200, traversal 400, missing 404; port freed afterwards; legacy 4181 still 200 | `phase2-server-smoke.txt` |
| `tools/balance-sweep.ts` | controller win/loss table per chapter | `phase2-balance-sweep.txt` |

The legacy `midnight-shelter/` files and the 101 baseline media files were not modified (`git status` shows only my new files plus the pre-existing uncommitted ones).

### Failures found and fixed along the way (honest list)

- `sed -i` without a backup argument failed on macOS and silently skipped the `typing.ts` heredoc; I noticed the missing file and wrote it again with the editor.
- Test helper bug: packets from side b arrive at lane position 0, not 1, so my first forced curses and jinxes never arrived. Fixed the tests, not the engine.
- A real engine bug found by a test: a practice battle with a NaN pace produced a NaN rival WPM. `createBattle` now treats non-finite pace as 0 (practice then clamps it to 10).
- Controller bug: a leftover `|| waitedFor === ''` bypassed typing speed, so every skill typed at 240 WPM. Fixed; the first simulation table was discarded.
- **Balance and rules rework.** The first simulations showed that rival packets almost never landed: linked-word packets (2 damage each) filled the lane and one-for-one cancel made player and rival packets annihilate each other. Changes: removed linked-word packets (only a finished card launches), replaced one-for-one cancel with a **strength clash** (smaller strength subtracted from both; equal packets vanish; curse 6, jinx 6, final seal 5), added per-boss Spirit (60/90/130/220), rival damage 8/10/12/12 and cast thresholds 5/5/4/5. `REQ-BAT-08`, `REQ-BAT-14` and design §13 record this. This departs from the accepted plan's "cancel one-for-one"; equal-strength packets still cancel each other.
- Several of my own tests expected the old rules (counter by a 5-strength packet, 100 damage breaking a 130-Spirit ward); updated them to the real rules rather than weakening assertions.
- The flow trap test first reported false traps because the exploration cap cut off successors; states are now merged by screen, completed chapters and training status.

### What the simulations do and do not show

With the controller at 99% key accuracy over 8 fixed seeds: chapter 1 is won from 10 WPM (4 WPM loses); chapter 2 from about 25 (8 loses); chapter 3 from 40 (15 loses); the Devil is lost at 40, mostly lost at 50, mostly won at 60 and always won from 75 up (120 WPM wins in about 99 s). A sloppy controller (85% accuracy) cannot pass the 97% gate. These are software-controller numbers (it has perfect memory of the words and no fatigue). They are not human thresholds. Chapters take 60–250 s for the controller, which may be too long; this needs human tuning later.

### Not done / limits

No UI beyond a shell page, no audio controller, no duel server, no Chrome QA, no phone or keyboard-focus QA, no human playtest. `npm run qa` exits 2 by design. Tasks T06–T18 are unchecked. Nothing was committed, pushed, published or deployed. No account configuration was touched.

### Attribution

This foundation is Kiro CLI implementation. The rules, engine, tests and documents were written in this session; the authored story, spell cards, characters and media come from the baseline through `content/` and `public/`. No Codex code changes.

### Next steps (UI and server)

T06 design system and layout shell; T07 title, wizard, credits, gallery; T08 cinematic screen and audio controller; T09–T11 battle UI and its Chrome QA (cards, feedback, memory, curses, counters); T12 story flow screens; T13 practice; T14 server and protocol using `src/shared/engine` with `duelConfig`; T15 duel UI and a two-browser test; T16 keyboard, focus, reduced motion and phone; T17 production verification; T18 docs.

## Phase 3 (Kiro CLI): solo user experience, started

- Copied `/tmp/midnight-kiro-rebuild-core.log` to `evidence/midnight-shelter-rebuild/kiro-core.txt` (371 lines; the raw log of the phase-2 core stage, copied by Kiro CLI).
- Scope this phase: T06–T13 (design system, all solo screens and flow, original wizard SVG, audio and cinematics, battle UI, practice) in `midnight-shelter-kiro/` on port 4182. T14–T15 (duel server and UI) are not in this phase and stay unchecked. The legacy app (port 4181) and `midnight-shelter/` are untouched.
- Results, failed attempts and fixes are recorded further down in this file and in `evidence/midnight-shelter-rebuild/raw/phase3-*`.

## Integration phase (2026-12-03, Kiro CLI): engine rule, then documentation sync

Facts only; older sections above are unchanged and still describe their own phases (including the phase-2 claims about 196 tests, which were true at that time).

### Reviewer and engine stages
- **Read-only integration audit** (this reviewer session): four read-only sub-agent audits plus my own checks produced [integration-checklist.md](integration-checklist.md). No tests, build or server were run. Logs copied: `kiro-server-partial.txt` (server log), `kiro-integration-review.txt` (this audit's output, SHA-256 `ce158569…`). `kiro-ui-partial.txt` and `kiro-core.txt` were already in place.
- **Engine stage** (`src/shared/engine/**` only): diagnosed that a zero-Spirit duel side could keep casting spells that counter the opponent's final seal, and added the broken-ward rule. Details, contract and the tests are in [integration-engine-review.md](integration-engine-review.md). Actual checks: **161 focused engine and simulation tests passed, 0 failed (exit 0)**; **57 adjacent tests passed (flow, storage, input, content, media, provenance), 0 failed (exit 0)**; whole-tree `tsc --noEmit` exit 0 at that moment; a deliberate mutation run failed 12 of the 22 new tests as expected, and the source was restored. Raw output: `raw/engine-*.txt`. The full `npm test` (which now also includes audio and server tests being written by other sessions), the build and the Chrome QA were **not** run in this stage; no total of 200, 246 or any other full-suite figure is claimed.
- **Checklist corrections:** the QA result files are saved working-tree files, not committed (nothing in the rebuild is committed or staged: `git ls-files midnight-shelter-kiro` lists nothing). The failing `memory-curses`, `cinematic` and `tutorial` results were copied unchanged to `raw/qa-results-failed-snapshot-20261203T1105/` before any final run can overwrite them. `kiro-integration-engine.txt` is the copy of the engine stage's output (copied in the documentation stage).

### Documentation stage (this entry)
- **Scope:** documentation only. No runtime, test, QA or package file was edited; no build, server or test was run.
- **Files written or changed:** `midnight-shelter-kiro/CREDITS.md` (new), `midnight-shelter-kiro/README.md` (rewritten from "foundation only" to an in-progress status), `.kiro/specs/midnight-shelter-rebuild/{requirements,design,tasks}.md`, `.kiro/steering/midnight-shelter-rebuild.md`, `.kiro/README.md`, this file and the new [integration-docs.md](integration-docs.md). `kiro-integration-engine.txt` was copied from `/tmp/midnight-kiro-rebuild-integration-engine.log` (identical hash).
- **Task boxes:** T00–T05 remain checked; T06–T18 remain unchecked. A status snapshot table was added to `tasks.md`; it is not acceptance.
- **Media:** no media file was touched. At the end of this stage I ran the read-only hash check `node scripts/verify-media.mjs public` once: 101/101 files match the manifest (output not saved to a raw file).
- **Attribution:** all new rebuild implementation and documentation is Kiro CLI. Story text, spell cards and the 101 media files are retained from the legacy project as data and bytes (see `CREDITS.md`).

## Final production integration (2026-12-03, Kiro CLI; sole source and test owner in this stage)

**Scope.** All other workstreams (UI, server, QA/audio) were source-frozen. Codex only launched and monitored the sessions. Every source, test, QA and doc edit and every command in this stage was made by this Kiro CLI session. Parallel Kiro read-only audits wrote `diagnosis-{ui,qa,duel}-production.md`. I checked their findings against the code and my own probes before fixing anything. Only one Chrome suite ran at a time.

**Preflight.** I stopped the stale new-app server on 4182 (PID 28573) and the 4192 Vite dev server (PIDs 56583/56510) after checking their command and working directory. I left 4181, the user's Chrome and other processes alone. The pre-existing results were snapshotted to `raw/final-preexisting-snapshot/`.

**Harness and config fixes before the first run:**
- `qa/run-all.mjs` gives story-wins `QA_MAX_MS=MS_QA_TIMEOUT_MS=360000` (Checks 375 s, kill 380 s).
- `npm start` no longer hardcodes `PORT`; the server defaults to 4182 and honours `PORT`.

**First acceptance run** (production build, `npm run qa`): **10/19 suites passed**. Every failing JSON, log and screenshot is kept in `raw/final-acceptance-run1/`. The causes and fixes are in `FINAL-VERIFICATION.md`.

**Real app bugs fixed (CSS only):**
- the phone hand card height and the hand title line-height (`Hand.module.css`);
- the phone bones key row (`CursePanel.module.css`);
- the duel footer hint widening a 390 px phone page to 906 px (`DuelSlot.module.css`). I found this one with a diagnosis-only probe that hid one region at a time.

The other failures were harness problems, fixed without weakening any assertion:
- the stale launch-text regex;
- the memory-ward freeze in counters;
- the checkbox identity collision and the short typing probe;
- the 4-character wrong code, the early read of "Connecting…", and Escape opening the duel leave dialog;
- the loss-retry voice baseline. Two probes showed the app plays the death cry and then the boss laugh, so I recorded no app audio bug.
- duel `typeLive` pressing keys twice on stale 20 Hz snapshots;
- the lockout setup that wore down the winner;
- the recast launch/break race;
- the phone overflow check comparing `innerWidth` with itself.

After each runtime change I rebuilt, restarted 4182 and re-ran the affected suite first (`raw/final-r2`…`r9`).

**Final gates on the final source:**
- `npm run typecheck` exit 0 and `npm test` **341/341**;
- `npm run build` exit 0, and media **101/101** in `public` and `dist`;
- `verify:provenance` exit 0;
- `npm run qa` **19/19 suites, 823 checks, 0 failures** (`raw/final-17-qa-aggregate.txt`, `raw/final-acceptance-aggregate/`).

A headful isolated-profile blur probe passed 83/0. The OS never blurred that window, so the probe is recorded as no-blur, and `visibilitychange` to hidden stays **unverified**. The legacy app is untouched apart from the pre-existing README change, legacy media is 101/101, nothing is committed or staged, and no secrets were found (`raw/final-19-legacy-and-secrets.txt`).

**Docs updated after the evidence existed:**
- `tasks.md`: T06–T18 checked, each with its acceptance path. T11's recast is proven by `qa/duel.mjs recast`.
- `requirements.md`: status line, and the 6-character room code in REQ-DUE-01.
- `design.md` §15, and the steering commands.
- `midnight-shelter-kiro/README.md` (complete and verified, with run instructions) and `CREDITS.md` (Kiro session authorship).
- New `FINAL-VERIFICATION.md`, the `.kiro/README.md` index, and a small banner on the root README with the legacy content unchanged.

**Logs:**
- `/tmp/midnight-kiro-rebuild-final-production.log` was copied to `kiro-final-production-part1.txt`.
- The other completed workstream logs were copied to `kiro-logs-final/` (28 files) and scanned for secrets (none found).
- The continuation log `/tmp/midnight-kiro-rebuild-final-production-continue.log` was still being written when this entry was made, so it is not claimed complete here.

**Left running.** Production server PID 54798 at http://127.0.0.1:4182/.

## Handoff (2026-12-03 12:49 UTC, Kiro CLI)

- **Logs:**
  - The completed continuation stdout was archived as `kiro-final-production-complete.txt`.
  - `kiro-final-production-part1.txt` is labelled as the interrupted first final-production turn.
- **Server:**
  - The production server from the previous session did **not** survive that session's exit: nothing was listening on 4182 at the check.
  - It was restarted, with no code or bundle change, in its own session: PID 68610, serving `index-2f_xZQie.js` and `index-yT339BAI.css`, index HTTP 200.
- **Integrity:** media 101/101, 0 staged files, no commit, push or deploy, no secret or account files. Raw: `raw/final-20-handoff.txt`.
- **Tasks:** `tasks.md` has T00–T18 all checked and none unchecked. Only the owner-only items (publishing, deployment, submission, video, licence, human participants, removing the legacy app) remain, explicitly out of scope.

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
