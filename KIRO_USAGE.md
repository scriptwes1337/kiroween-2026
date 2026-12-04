# How Kiro was used

**Kiro CLI planned and implemented The Midnight Shelter’s rebuild, including its combat engine, browser interface, duel server, tests and browser QA.** Requirements, design and tasks defined the initial rebuild. Steering carried project rules into later sessions, and the Stop hook reported focused checks after Kiro turns. The [Kiro directory](.kiro/README.md) links to all three. Codex coordinated sessions and reviewed results. The [credits](midnight-shelter-kiro/CREDITS.md) record media production and authorship.

## Specs to implementation to tests

| Step | Artefact |
|---|---|
| Requirements with stable IDs, design, ordered tasks, written **before** implementation (plan accepted, then executed task by task) | [requirements](.kiro/specs/midnight-shelter-rebuild/requirements.md), [design](.kiro/specs/midnight-shelter-rebuild/design.md), [tasks](.kiro/specs/midnight-shelter-rebuild/tasks.md) |
| Later waves used addenda with new IDs and file owners | [v3](.kiro/specs/midnight-shelter-rebuild/v3-addendum.md) (combat/media polish), [v4](.kiro/specs/midnight-shelter-rebuild/v4-addendum.md) (finishers, voices, duels), [v5](.kiro/specs/midnight-shelter-rebuild/v5-addendum.md) (memory, no seal gate, map, art) |
| Plans from Kiro sessions kept as logs | `evidence/midnight-shelter-rebuild/kiro-plan.txt`, `kiro-combat-v3-plan.txt`, `v5/kiro-v5-plan.txt`, `v5/kiro-v5-memory-seal-plan.txt` |
| Implementation sessions | `kiro-core.txt`, `kiro-duel-implementation.txt`, `v5/kiro-memory-seal-implementation.txt`, `v5/kiro-v5-map-implementation.txt` and the rest of `evidence/midnight-shelter-rebuild/kiro-*.txt`, `kiro-logs-final/` |
| Tests next to the code | `midnight-shelter-kiro/tests/*.test.ts` (engine, flow, storage, input, content, media, audio, protocol and server tests), `qa/*.mjs` (33 Chrome entries) |
| Acceptance records | baseline: [FINAL-VERIFICATION.md](evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md) (2026-12-03). v5 (historical): [v5 FINAL-VERIFICATION.md](evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md) and [RELEASE-VERIFICATION.md](evidence/midnight-shelter-rebuild/submission/RELEASE-VERIFICATION.md): 520 of 520 Node tests, 24 of 24 Chrome suites with 1179 checks, 236 of 236 media files. The first full v5 run ended 23 of 24 (one counters HUD assertion); it was fixed and a fresh full run passed |

The [v3 addendum](.kiro/specs/midnight-shelter-rebuild/v3-addendum.md) explicitly records that its planning overlapped engine, battle UI and art/audio work already underway. The initial rebuild and the v5 memory and seal update have separate records showing the plans that preceded implementation.

Example chain (V5-SEAL-01): requirement "remove the final-seal accuracy gate" in the [v5 addendum](.kiro/specs/midnight-shelter-rebuild/v5-addendum.md), plan in [memory-seal-plan.md](evidence/midnight-shelter-rebuild/v5/memory-seal-plan.md), implementation and results in [memory-seal-completion.md](evidence/midnight-shelter-rebuild/v5/memory-seal-completion.md) (76 focused tests, 76 passing at that time; the two old gate tests were replaced by a test that a low-accuracy seal wins in all four chapters), raw output `evidence/midnight-shelter-rebuild/v5/raw/v5-focused-tests.txt`.

## Concrete bugs found and fixed (from the saved records)

1. **Phone-width duel overflow.** The 390 px duel page laid out 906 px wide because a no-wrap footer hint set the minimum width. The QA harness had compared the window width with itself and could not see it. Fix: the hint shrinks (`flex: 1 1 0; width: 0`) and the harness now measures against the device width and lists the offending elements. Record: [FINAL-VERIFICATION.md](evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md), "Failures found by the first acceptance run".
2. **Clipped glyphs and oversized cards at 1280 and 1366 px.** A 22 px line height clipped a 23 px glyph and phone hand cards were 60 px for 136 px of content. Fix: CSS rules; layout suite re-run. Same record.
3. **Broken-ward duel rule.** A side with 0 Spirit must not start or cast new spells but may defend a curse and cast a valid seal if the opponent's ward is also broken. Implemented, then checked with a mutation probe (`evidence/midnight-shelter-rebuild/raw/engine-duel-broken-mutation.txt`) and documented in [integration-engine-review.md](evidence/midnight-shelter-rebuild/integration-engine-review.md).
4. **Wrong diagnosis corrected.** A read-only Kiro diagnosis of a failing loss-retry check assumed three chapters failed on the death-cry check; the raw data showed the harness baseline was taken too late. The diagnosis file records the correction ([diagnosis-loss-r6.md](evidence/midnight-shelter-rebuild/diagnosis-loss-r6.md)).

## This submission's preparation (root/docs session)

A separate Kiro CLI session did the archive, root launcher, licence files, root docs and the new Stop hook, with Codex coordinating and observing. Plain stdout logs, checked for identifiers before copying: [submission/kiro-records/](evidence/midnight-shelter-rebuild/submission/kiro-records/README.md). A concrete fix from that work: review found that the hook runner would start `node --test` with no file arguments if every focused file disappeared, which makes Node discover and run a whole suite. The runner now refuses to start tests unless all focused files exist and treats a zero test count as a failure, with a regression test using a decoy suite (`test/midnight-shelter-hook.test.mjs`, [record](evidence/midnight-shelter-rebuild/submission/kiro-records/03-kiro-review-fixes.txt)).

## Steering strategy

[midnight-shelter-rebuild.md](.kiro/steering/midnight-shelter-rebuild.md) applies whenever files under `midnight-shelter-kiro/` are touched (`fileMatch`). It holds the rules that kept parallel sessions consistent: fresh code only, media immutable with hash manifests, a pure shared engine, no overall Story timer, one blocking overlay at a time, privacy limits, and evidence honesty (check a task box only after its command passed; log failures; do not call bot simulations human tests). Steering was updated in the same change as a rule changed. The main owner keeps it in step with the current source.

## CLI session collaboration

Several Kiro CLI sessions worked in one checkout with agreed file owners (engine, UI, audio, server, QA). Saved session stdout logs were copied into `evidence/`; not every session is guaranteed to have one. A root session wrote specs, steering and docs. Codex coordinated and did not edit the rebuild's code. Sessions sometimes ended early; interrupted logs are kept with `interrupted` in the name.

## Stop hook

- [.kiro/hooks/midnight-shelter-checks.json](.kiro/hooks/midnight-shelter-checks.json) runs [scripts/midnight-shelter-hook.mjs](scripts/midnight-shelter-hook.mjs) after a turn: typecheck plus four focused test files, one log line, always exit 0 (reporting only, never a gate). Its runner has 14 isolated tests (14 pass in the 2026-12-04 run) ([docs](docs/MIDNIGHT_SHELTER_HOOK.md)). **Firing was observed by Codex** (the independent observer) in three fresh tool-free Kiro CLI 3.8.1 sessions on an isolated copy of the current source: a pass (53 of 53 focused tests, typecheck passed) and a failure (54 tests, 53 passed, 1 intentional failure, typecheck passed) with the agent's turn completing normally in both. A first negative probe used a broken fixture and is explained in the record. See [hook-verification.md](evidence/midnight-shelter-rebuild/submission/hook-verification.md). After the pause marker used during the main QA run was removed, Codex also observed it fire in this live workspace in a fresh tool-free session (0 tool calls; `Stop` line: typecheck passed, 53 of 53 focused tests). The hook is active.

## Release verification and tutorial update

The [v7 candidate-2 report](evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) records the production build used for the demo capture. Candidate 2 is `index-B2dZBKql.js` (the full source/bundle hashes are recorded). It passed 585 Node tests and the build's TypeScript check; 301 shipped media files matched 13 manifests in source and output, and provenance passed. The combined browser result is 33/33 entries and 1,369 passing checks, replacing the aggregate's failed Practice entry with its passing focused rerun. This was not one uninterrupted aggregate. A real ultimate-counter strip bug invalidated candidate 1; a Practice hint timing race required a QA-script correction on unchanged candidate-2 production bytes. Both failures remain in the report.

Later requirements and tasks are in the [v6](.kiro/specs/midnight-shelter-rebuild/v6-addendum.md) and [v7](.kiro/specs/midnight-shelter-rebuild/v7-addendum.md) addenda. The current game has a fixed Wayfarer, opening → story → guided training → map, real casting poses, enemy ultimates and the revised duel flow. The [tutorial update checks](evidence/midnight-shelter-rebuild/v7/tutorial-navigation-verification.md) show the later guided examples, narration, Enter navigation and live counterspell demonstration. Seeded bot runs in `tests/simulation.test.ts` and `tools/balance-sweep.ts` were used to evaluate combat balance.

The [revised demo](deliverables/demo-v7/README.md) uses real automated UI capture and editorial character-dialogue overlays. Codex produced the edit and submission documentation; MiniMax Design generated its narration, score and three demo-only origin films and the animated dawn reunion, as well as the game's existing character voices/films. The [media credits](midnight-shelter-kiro/CREDITS.md) identify the tools used for each asset.
