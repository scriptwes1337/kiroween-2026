# Documentation integration record

**Author:** Kiro CLI, documentation-integration stage (2026-12-03). **Scope:** documentation only, while other Kiro sessions finish UI, server, audio and QA. No runtime, test, QA or package file was touched. I ran no build, server or test; the only command beyond reading and copying files was one read-only `node scripts/verify-media.mjs public` hash check at the end (101/101 match).

## What changed

| File | Change |
|---|---|
| `midnight-shelter-kiro/CREDITS.md` | New. Separates MiniMax Design (music, ambience, effects, 35 spoken lines, 4 laughs, 2 crowds, Devil score, 10 silent videos) from the built-in image generator (boss stills; earlier stills kept but unused) and from new SVG/CSS code art. Lists the OFL fonts, the public-domain passages and the original text. States what was retained from the legacy app and that all rebuild code is Kiro CLI. Lists what is not claimed. |
| `midnight-shelter-kiro/README.md` | From "foundation only" to an honest in-progress status; only existing commands; QA known incomplete (`npm run qa` is a stub); ports 4182 (rebuild) and 4181 (legacy); intended sequence (title, wizard, prologue, five lessons, intro, briefing, fight, result, release/map); no forced defeat cinematic or auto-retry; architecture (typed flow, pure engine, server-authoritative duel); the clash and broken-ward rules versus the original; fresh code versus retained data and media; no runtime imports from legacy. |
| `.kiro/specs/.../requirements.md` | Status header now says in progress and keeps the planning-only sentence as historical. `REQ-FLW-03` covers key-origin and battle-end transitions. `REQ-INS-02` notes six engine configs for five lessons. `REQ-DUE-03` gains the exact broken-ward contract. `REQ-QUA-03` now describes saved working-tree results and preserving failed results. `REQ-PRV-04` names the existing `CREDITS.md`. (`REQ-BAT-08` clash text and `REQ-BAT-14` were already updated in phase 2.) |
| `.kiro/specs/.../design.md` | Header marks §§1–12 as historical plan with §13/§14 taking precedence; declares one active description of layout, flow and duel; new §14 (broken-ward implementation, residual risk, UI/server contract). |
| `.kiro/specs/.../tasks.md` | Header corrected (T00–T05 checked, T06–T18 unchecked); new status-snapshot table and the rule for the final run. No box changed. |
| `.kiro/steering/midnight-shelter-rebuild.md` | Broken-ward rule, keyboard-only guard with battle-end `system` events, optional defeat cinematic, QA stub note, credits and result-file preservation rules. |
| `.kiro/README.md` | Index rows for this record, the engine review, README/CREDITS and the two new log copies; status stays "in progress, not complete". |
| `evidence/midnight-shelter-rebuild/activity.md` | Appended the integration phase with actual scopes and counts. Older sections were not edited. |
| `evidence/midnight-shelter-rebuild/kiro-integration-engine.txt` | New copy of `/tmp/midnight-kiro-rebuild-integration-engine.log` (identical SHA-256). |

## Unresolved rules and findings (not decided here)

1. **Two seals launched within 2.8 s clash** (equal strength 5) and both players recast; no tiebreak. Product decision.
2. **Rate limit** in the duel server (as built per the earlier audit: about 40 frames/s, burst 80) versus the design target of 30 intents/s. Server owner to align code or the design wording.
3. **Open UI defects** in `integration-checklist.md` (quit-dialog guard origin, typing-strip wrap, raw hint ids in the event strip, missing START AGAIN for cast words, possible primary-panel clipping, staff cropped from the bust, packet labels). Owned by the UI session; none are marked fixed here.
4. **QA failures last saved:** `memory-curses` (3), `cinematic` (2), `duel` (1) at the time of writing; `tutorial` improved to 38/0 after an earlier 36/2 save. Counts change as the QA session works; the final run is authoritative.
5. **Persistence wording:** name, pronouns and bio are stored in `localStorage` on this device by design. Docs say "stays on this device", never "nothing is stored".
6. **`qa/run-all.mjs` is still a stub** that exits 2. Until it lands, the final run is "start the production server, run each `qa/*.mjs`, record every result".
7. **Stale historical text** in the older sections of `activity.md` and design §§1–12 is kept on purpose as a record; the first lines of each point to the current facts.

## Release prerequisites (owner decisions; nothing here has been done)

Public release, licence choice, legal clearance of the media and fonts for the intended distribution, human playtests and listening review, Safari/Firefox/screen-reader/physical-phone testing, Internet multiplayer testing, recording a demo, publishing or submitting. None is claimed anywhere in the docs.

## Final verification (waits for an explicit instruction; all sessions idle)

From `midnight-shelter-kiro/`, with nothing listening on 4182 or 4183:

```sh
git -C .. diff --stat -- midnight-shelter          # expect only the pre-existing README.md change
npm ci
npm run typecheck
npm test
npm run build
npm run verify:media && node scripts/verify-media.mjs public dist
npm run verify:provenance
cp qa/results/*.json ../evidence/midnight-shelter-rebuild/raw/qa-results-before-final/   # preserve failures first
npm start &                                         # production server on 4182
for f in first-use loss-retry battle-cards memory-curses story-wins tutorial wizard cinematic media duel; do node qa/$f.mjs; done
kill %1
```

(Add any further `qa/*.mjs` that exist then, or `npm run qa` once `run-all.mjs` is real.) Log every command's raw output under `evidence/midnight-shelter-rebuild/raw/`, tick `tasks.md` boxes only for tasks whose acceptance result is green, and record the real total number of tests; no figure is claimed in advance. If any command fails, record the failure, fix it, and re-run; do not weaken an assertion.

**Docs status: frozen** until the final verification instruction or a reported contradiction.
