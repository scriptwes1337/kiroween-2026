# v7 batch 4 handoff: focused preflight (Kiro CLI)

Written 2026-12-03 after the final focused preflight. This batch is **not** the full release pass. That pass runs once on a frozen candidate (command at the end). No git, publish or deploy happened. `duel-fix-handoff.md` is unchanged: it records the `index-hVTE41r4.js` build that the demo used.

## Candidate

Raw record: `raw/b4/02-final-fingerprints.txt`.

| Item | Value |
|---|---|
| Source tree (src, server, content, index.html, package*.json, vite.config.ts, tsconfig.json) | `f36cf0984f482951bd0c2ce1cb460480f0714cca9e831ecf52a77f7292973f77` |
| Tests (`tests/`) | `a5841a5b39524600e0c0c28c46567745965c5e5151defc9391bb1747c76d8dd4` |
| QA scripts (`qa/*.mjs`, `qa/lib/*.mjs`) | `c98bbc2a9dffade4ea9696e711c1d150974b4111138171f7046d2efc537cddbf` |
| `dist/assets/index-o3Uj9Zmt.js` (also the bytes served on 4182) | `19cf842ebd419039a35ccfeb2cfdfdd737c149b9c4e67066313ec0327c7e956c` |
| `dist/assets/index-Cl7Lgv7I.css` (also the bytes served on 4182) | `bc364e313a3058231b0194a711411ef8c9f375e8bb7003f1b84c7e389ac83f2d` |
| `dist/index.html` | `bb4bf6c4cd186e0618c516e796b079175f912a17cf6a32a74565235e70657681` |
| Preview | launchd `local.midnight-shelter-kiro.preview`, PID 2773, 127.0.0.1:4182, serving `dist/` |

Tree hash command: `find src server content index.html package.json package-lock.json vite.config.* tsconfig*.json -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256`.

- **Media:** `npm run -s verify:media public dist` reports 13 manifests and 301 files in both `public` and `dist`, all matching, exit 0 (`raw/b4/03-verify-media.txt`).
- **Provenance:** `npm run -s verify:provenance` reports ok with exit 0 (`raw/b4/04-provenance.txt`).
- **Typecheck and tests:** `npx tsc --noEmit` exited 0 after the last source change. `tests/content.test.ts` gave 12/12, including a new v7 credits test. The full `npm test` was not rerun in this preflight; it belongs to the release pass.

## What changed in this preflight

- **In-game credits** (`content/credits.json`, the old copy is in `source-before-b4/`):
  - MiniMax Design made all audio and every film: the v7 opening and seal voices, the Wayfarer story films, the rival ultimates, the finishers and the neutral defeat film.
  - The built-in image generator made the stills, including the 10 casting poses and the 4 empty arenas.
  - The credits make no customization promise and state "no human listening" and "no legal clearance".
  - Code is credited to Kiro CLI. The primary Codex agent did orchestration, evidence and documentation updates.
  - The Credits screen still fits without scrolling.
- **QA adaptations to the fixed hero** (the app code did not change for these):
  - **`privacy`**: old identities with marker strings are seeded into storage. The suite then checks that they are discarded on load, never shown, never saved again and never sent, in solo play and in duels. Old markup in storage is never rendered. The editor-only checks it replaces are listed in its `RETIRED` block.
  - **`v3-media`**: added native decode of the 10 poses, the 4 arenas and the neutral film. All four rivals are played with the Ember hero. Added a check that the Ember prepare pose shows while typing. The per-preset chooser checks are retired.
  - **`v4-audio`**: the fixed Ember voice is used and the title must have no chooser.
  - **`story-wins`**: the first Devil loss now expects the complete defeat scene, not the death finale.
  - **`duel` core**: the old saves (Ada, Bo) must show as the seat names East/West Wayfarer with the Ember look and the Ember ultimate film.
  - **`first-use`**: covers held Enter to the opening, Back, lesson 1 with Start, and skipping to the map.
  - **`v7-combat`**: reads the two-span cast label from its data attributes.
- **New suite `qa/v7-credits.mjs`**:
  - checks the Credits screen at 1280x720, 1366x768 and 390x844;
  - checks the battle stage at both laptop sizes with 14 px cast labels.
- **`qa/run-all.mjs`**: holds the release list of 33 bounded entries, each with its own result file. `--list` prints them. Old v7 suites, the v7-ult scenarios and v7-credits are registered. The `layout` cap is now 480 s. A `RETIRED` matrix is written into `run-all.json`.
- **Specs**:
  - `v7-addendum.md` has a new "Batch 4 status and reconciliation" section.
  - `tasks.md` has a v7 note.
  - The rebuild steering now covers the v7 hero, first losses, credits and privacy.
  - `v6/request-audit.md` has Supplement 3.

## Focused Chrome results (sequential, against 127.0.0.1:4182)

Suites run in this preflight on the final bundle `index-o3Uj9Zmt.js`:

| Suite | Result | Raw |
|---|---|---|
| v7-credits | 10/0 | `raw/b4/qa/v7-credits-run1.json` |
| v4-audio | 129/0 | `raw/b4/qa/v4-audio-run1.*` |
| story-wins | 22/0 | `raw/b4/qa/story-wins-run1.*` |
| duel core | 62/0 | `raw/b4/qa/duel-core-run1.*` |
| first-use | 25/0 (run 2) | `raw/b4/qa/first-use-run2.json` |
| v7-combat (rattle, moth, devil) | 27/0 (run 4) | `raw/b4/qa/v7-combat-run4.*` |

Suites run in this preflight on `index-CXRKBQxl.js`, the build before the credits change. That change touched only `content/credits.json`.

| Suite | Result | Raw |
|---|---|---|
| privacy | 43/0 | `raw/b4/qa/privacy-run1.json` |
| v3-media | 93/0 | `raw/b4/qa/v3-media-run1.json` |
| layout (sequential, 14 lessons) | 168/0 | `raw/b4/qa/layout-sequential-run2.txt` |
| v5-map | 15/0 | `raw/b4/qa/v5-map-run5.txt` |

Passing results reused from earlier batch-4 builds (`index-CXRKBQxl.js` or before), not rerun here:

- media 20/0, cinematic 75/0, battle-cards 16/0, feedback 140/0, memory-curses 56/0, practice 19/0, counters 20/0;
- v3-combat 37/0, keyboard-focus 82/0, loss-retry 51/0;
- duel-lockout 25/0, duel-recast 31/0, duel-phone 18/0;
- v7-flow 41/0, v7-tutorial 91/0, v7-layout 15/0, v7-duel 11/0, v7-seal 5/0;
- v7-ult: land-miso 3/0, counter 3/0, soulfire 4/0, lethal 2/0, reduced 2/0.

No full aggregate `npm run qa` was run.

## Failures in this batch (kept as evidence)

- **privacy run 0** stopped on the removed editor (`raw/b4/qa/privacy-run0-editor-FAILED.json`).
- **first-use run 1** gave 3/2. The adapted script expected Back on the opening to go to the title. The app ignores Back there and stays on the same passage. The assertion now checks the actual behaviour (`raw/b4/qa/first-use-run1-FAILED.txt`).
- **v7-combat:**
  - The earlier runs 1 and 2 timed out under the 900 s monolith.
  - The miso debug run was interrupted (`v7-combat-miso-debug-FAILED.json`).
  - Run 3 gave 24/3. All three failures were the pose check reading the new two-span label as glued text ("PreparingBanish"). The QA reader was fixed; run 4 gave 27/0 (`v7-combat-run3-FAILED.*`).
- **Earlier batch-4 failures** for layout and v7-layout stay in `raw/b4/qa/*-FAILED.txt`.

## Retired suites and replacement matrix

These files are kept but no longer run. The full text is in `qa/run-all.mjs` `RETIRED` and in `run-all.json`.

**`qa/wizard.mjs`**
- Covered: the editor, preview, voice choice, name length, HTML in the fields and restore on reload.
- Status: superseded, because no editor exists.
- Replacement coverage:
  - fixed identity and migration: v7-flow A/B and privacy M/B/C;
  - no chooser anywhere: v7-flow B, v3-media and v4-audio;
  - wire name and look: privacy D, v7-duel and duel core;
  - name bound: `tests/server-protocol.test.ts`.

**`qa/tutorial.mjs`** (the old 5-lesson tutorial)
- Replacement coverage:
  - v7-tutorial for all 14 lessons;
  - layout and v7-layout for the lesson texts;
  - first-use for lesson 1, the Back pause and the skip;
  - v7-flow A for "nothing typed is stored".

**`qa/v4-cinematics.mjs`**
- Replacement coverage:
  - v7-seal and story-wins: finisher after the real seal, and click skip;
  - v7-flow D/E and loss-retry: first-loss films, Esc skip and watching to the end;
  - v7-ult soulfire/reduced and duel core: cut-in film and the reduced-motion still;
  - cinematic: Space pause in the story films;
  - media and verify:media: the clips.
- Custom-wizard framing is superseded.
- **Not replaced:** Space pause inside a finale, and the cut-in held longer while paused.

## Known limitations

- Space pause inside a finale and the paused cut-in hold have no current Chrome check (see the matrix above).
- Browser Back on the opening does nothing; the opening's own Back button steps through the passages. This is recorded as the current behaviour, not changed.
- Many passing results come from earlier batch-4 builds. Only the suites listed above ran on `index-o3Uj9Zmt.js`. The release pass reruns everything on one candidate.
- Bot and Chrome automation only. No human playtest, listening review, Safari, Firefox, screen-reader or physical-device test. No legal clearance of generated media.
- The rowan, ash and morrow painted presets and the old intro backdrops still ship as unused files. They are covered by the hash manifests.

## Screenshots (`evidence/midnight-shelter-rebuild/screenshots/`)

- **New in this preflight:**
  - `v7b4-34-credits-{1280x720,1366x768,390x844}.png`
  - `v7b4-35-stage-font14-{1280x720,1366x768}.png`
  - `v7-story-devil-first-loss-defeat.png`
  - `privacy-*.png` (1, 3–7, 10, 11, 13)
  - `v3-media-ember-after-hit.png`
  - `first-use-*.png`
  - `duel-*.png`
  - `story-ch*-won.png`
  - `v4-story-finisher-ch*.png`
  - `v7b4-15..18-*-{undertaker,revenant,devil}.png`
- **Earlier in batch 4:** `v7b4-01` to `v7b4-33`, as listed in the earlier records.

## Remaining: the one full release pass (on this frozen candidate, from `midnight-shelter-kiro/`)

```sh
export PATH=/opt/homebrew/opt/node@22/bin:$PATH
npm run typecheck && npm test && npm run build && npm run verify:media public dist && npm run verify:provenance
# confirm 4182 serves the new build (curl the index and the assets' sha256), then:
MS_BASE=http://127.0.0.1:4182 npm run qa      # 33 sequential entries; see `node qa/run-all.mjs --list`
```

A rebuild changes the bundle name. Record the new JS and CSS sha256 with the results. Any fix after that pass invalidates the affected results.
