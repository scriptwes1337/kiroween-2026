# Release verification: The Midnight Shelter v5 (`midnight-shelter-kiro/`)

Root record, 2026-12-04 (Singapore), compiled by the Kiro CLI root/docs session from the raw files linked below. The checks were run by the main owner's Kiro CLI session, whose report is [v5/FINAL-VERIFICATION.md](../v5/FINAL-VERIFICATION.md); its counts, bundle hash and restore account agree with this record.

## Result

| Check | Result | Raw evidence |
|---|---|---|
| `npm run typecheck` | passed, no errors printed | [v5-root-11-typecheck.txt](../v5/raw/v5-root-11-typecheck.txt) |
| `npm test` (game, Node test runner) | **520 tests, 520 pass, 0 fail** (92 suites) | [v5-root-12-test.txt](../v5/raw/v5-root-12-test.txt) |
| `npm run build` | passed; bundle `assets/index-BmiIFo_r.js`, `assets/index-zT6_a0M0.css` | [v5-root-13-build.txt](../v5/raw/v5-root-13-build.txt) |
| `npm run verify:media` on `public/` and `dist/` | **236 of 236 files match in both**, 7 disjoint manifests (101 original, 22 v3, 12 v4 video, 79 v4 audio, 4 v5 NPC, 2 v5 scenes, 16 v5 wizard films), exit 0 | [v5-root-14-verify-media.txt](../v5/raw/v5-root-14-verify-media.txt) |
| `npm run verify:provenance` | `provenance ok: no legacy imports or paths in src, server, tests, qa` | [v5-root-15-provenance.txt](../v5/raw/v5-root-15-provenance.txt) |
| Production server restarted on the new build | served `index-BmiIFo_r.js` at 2026-12-03T16:39:47Z | [v5-root-16-server-restart.txt](../v5/raw/v5-root-16-server-restart.txt) |
| `npm run qa` (all Chrome suites, one at a time, one bundle) | **24 of 24 suites passed, 1179 checks, 0 failed**, finished 2026-12-03T16:57:17.291Z | [v5-root-17-qa-full-final.txt](../v5/raw/v5-root-17-qa-full-final.txt), [results-final/](../v5/raw/results-final/), snapshot [final-acceptance/qa-results/](final-acceptance/qa-results/) |

Times: the typecheck, tests and build ran at about 16:39 UTC, QA ran from 16:39:59 to 16:57:17 UTC, all on 2026-12-03 (2026-12-04 in Singapore).

Per suite (checks passed, all 0 failed): media 20, wizard 29, cinematic 75, first-use 25, tutorial 38, battle-cards 16, feedback 140, memory-curses 56, counters 20, practice 19, layout 102, keyboard-focus 82, privacy 38, loss-retry 52, story-wins 22, v3-combat 37, v3-media 72, v4-cinematics 56, v4-audio 129, v5-map 15, duel 62, duel-lockout 25, duel-recast 31, duel-phone 18.

## Bundle fingerprint

- `midnight-shelter-kiro/dist/assets/index-BmiIFo_r.js`: SHA-256 `c2aa787118f71a04948deeec1fdae77219537e0e9452f28e26a033e1cd4b76c3` (checked on the restored `dist/`)
- `midnight-shelter-kiro/dist/assets/index-zT6_a0M0.css`: SHA-256 `d301de2fc66727cff8334780b658180177b0e5f4e60571b79ed870d16b0dd5af`
- Full lists: [dist-final.sha256](final-acceptance/dist-final.sha256) (239 files), [source-final.sha256](final-acceptance/source-final.sha256) (212 files).

## Earlier failure, source freeze and restoration (plain record)

- The first full run of this v5 build ended **23 of 24**: one counters HUD assertion failed. It is kept as history in [v5-root-10-qa-full-r1.txt](../v5/raw/v5-root-10-qa-full-r1.txt). The fix was followed by a fresh full run of all 24 suites (the green result above), not by merging targeted reruns.
- After that green run, late unverified edits were made to `src/screens/Cinematic.tsx` and `src/screens/Cinematic.module.css`, `dist/` was rebuilt (`index-BvBKyvd2.js`) and a second QA run was started. The main owner discarded those edits, stopped that run, and restored the tested source and build. **That partial second run is not acceptance evidence**, and its results are not in the snapshot. A source manifest taken while the late edits existed is kept, clearly labelled, under [final-acceptance/historical-unverified/](final-acceptance/historical-unverified/).
- After the restore, the bundle hash above matched again. The main owner's rebuild after the revert reproduced `index-BmiIFo_r.js` with that hash ([v5-root-23-build-restore.txt](../v5/raw/v5-root-23-build-restore.txt)). This session checked the hashes and file names of the restored `dist/` and did not rebuild.

## Other test counts (separate, not added together)

| Set | Count | What it covers |
|---|---|---|
| Game Node tests | 520 | engine, flow, storage, input, content, media, audio, protocol, server |
| Chrome checks | 1179 in 24 suites | browser flows on the production bundle: a different kind of check, not more unit tests |
| Root launcher and hook tests | 18 (14 hook runner, 4 launcher) | root `scripts/` only ([raw](raw/root-test-launcher.txt)) |
| Root legacy tests | 79 | archived Last Bus Teletext app ([raw](raw/root-test-legacy.txt)) |
| Hook focused tests | 53 | a **subset** of the 520 game tests (4 files), run automatically after a Kiro turn; not extra coverage |

## Limits

Chrome only, run by automation on one Mac. The story and duel flows were driven by a software keyboard bot. No human playtest, listening review, Safari, Firefox, screen reader, physical phone, real LAN, proxy or Internet duel test. Public hosting, video and submission are owner steps ([SUBMISSION_CHECKLIST.md](../../../SUBMISSION_CHECKLIST.md)).
