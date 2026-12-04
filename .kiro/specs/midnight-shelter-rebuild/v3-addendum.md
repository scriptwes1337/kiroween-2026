# v3 addendum: polish requests after the verified rebuild

> **Final status (2026-12-03):** v3 is verified within the final v5 aggregate (v3-combat 37/0, v3-media 72/0, and every baseline suite green; 24/24, 1179/0 on `index-BmiIFo_r.js`). See `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`. The unchecked boxes below are the plan as written then.

**Status:** in progress, 2026-12-03. Written by Kiro CLI (v3 root and spec owner). **Chronology, corrected:**
- The planning document was written while the engine, battle-UI and art/audio owners were already working in parallel. It does not precede their work and claims nothing about it.
- The root's own v3 work (story, content, schema, theme) is recorded below with the checks that actually ran. The completed rebuild (T00–T18, `evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md`) stays the baseline, and its passing results are not re-claimed for v3.

**Owners:**

| Owner | Writes | Does not write |
|---|---|---|
| v3 root/spec (this session) | specs and steering; `content/*.json` story data, `content/snapshot.json` re-baseline and `src/content/index.ts`; `src/screens/{MapScreen,Briefing,Result}.tsx`; the avatar schema in `src/shared/protocol.ts` and `src/services/storage.ts`, plus their profile and protocol tests (`tests/{storage,server-protocol,profile-v3}.test.ts`, and the one normalised-look assertion in `tests/server.test.ts`); global theme `src/ui/{tokens,base}.css`; `evidence/midnight-shelter-rebuild/v3/`; README/CREDITS at final integration | engine, battle UI, WizardScreen, avatar renderer, audio |
| engine/tests | `src/shared/engine/**` and engine/simulation tests | spec docs |
| battle UI/CSS | `src/battle/**`, `src/screens/WizardScreen.tsx` (chooser), battle-card CSS | spec docs, global tokens |
| player art/audio | new art and audio under additive paths, `src/ui/avatar/**`, the `WizardSvg` compatibility wrapper, `src/services/audio/**`, their tests | spec docs |

All implementation is by Kiro CLI; Codex only orchestrates.

## Art direction (user reference, 2026-12-03)

The user's reference is **Souls-like** (Dark Souls / Elden Ring) in mood, combat feel, audio and characters. In practice that means:
- original dark fantasy: ruined stone, candlelight, tarnished gold, worn cloth;
- mournful and tragic rather than bright arcade Halloween.

This is a mood reference only. No copied characters, logos, UI, music or art. Global tokens follow it (V3-THEME-01).

## User requests

1. The player can keep attacking while the final seal travels. There is no "can't type" lock.
2. The Devil's nominal 120 WPM is too easy (a human beat it at 61 WPM, 98%, 25 words). The rival's speed must be meaningfully balanced.
3. A clearer, more engaging layout, with illustrated spell cards and animations for choosing, casting and impact.
4. A coherent, clear story.
5. Generated human-wizard art that matches the Gothic bosses.
6. Distinct attack and hit sounds for the player and every character.

## Requirements (IDs are stable; each needs its own acceptance check before it counts)

- **V3-BAT-01 (M) Attack during seal flight.**
  - While the player's final seal is in flight (`seal-flight`), the player can choose and cast ordinary cards again: Story, Practice, and a duel whose own ward is intact.
  - The seal still has to arrive and pass the accuracy gate. A countered seal returns to the seal task.
  - New packets follow the normal clash rules and may shield the seal.
  - The duel broken-ward lockout (REQ-DUE-03) still applies to the broken side.
  - *Supersedes* the part of REQ-BAT-10 and design §4 under which `seal-flight` accepts no typing.
  - Acceptance: engine tests (cast during flight, then seal arrives and wins; seal countered, then recast) and one Chrome check that typing works during flight.
- **V3-BAL-01 (M) Meaningful Devil difficulty.**
  - "120 WPM" must stay the honest rival pace in the engine (REQ-BAT-01) unless the spec owner changes it everywhere it appears (see story options §7.3).
  - The Devil becomes harder through other levers: boss Spirit, cadence, packet damage, curse windows and attack plan.
  - Target (software controller, 98% accuracy, fixed seeds, recorded):
    - 60 WPM loses most seeds;
    - 90 WPM wins only some;
    - 120 WPM wins most.
  - Chapters 1–3 must remain winnable at their current controller speeds.
  - These are balance claims about a software controller, not human ones.
  - Acceptance: `tools/balance-sweep.ts` output saved, and simulation tests updated.
- **V3-UI-01 (M) Clearer, more engaging battle.**
  - Illustrated spell cards: card art per spell type, readable stars, text and effect.
  - Choose, cast and impact animations, all disabled under reduced motion with no information lost.
  - The REQ-LAY and REQ-FDB budgets still hold (laptop: no scroll; phone: no horizontal overflow).
  - Acceptance: the `layout`, `feedback` and `battle-cards` suites pass, plus screenshots reviewed.
- **V3-ART-01 (M) Generated human-wizard art, with two avatar modes.**
  - Four painted portraits (`ember`, `rowan`, `ash`, `morrow`) are generated as **additive** assets with normal and stress variants.
  - The profile carries `avatarMode: 'painted' | 'custom'` and `portrait: 'ember' | 'rowan' | 'ash' | 'morrow'`.
  - **Trade-off, stated plainly:** a painted portrait has a fixed face and outfit, so the eight look choices apply only in `custom` mode (the live drawn wizard). Painted mode looks closer to the bosses; custom mode keeps full customisation.
  - **Defaults:** a new wizard defaults to painted Ember. A saved pre-v3 wizard migrates to `custom` so its avatar does not change.
  - **Validation:** both fields are strict enums in the profile and on the duel wire. On the wire they are optional (an older client is valid and normalised to custom/ember). No URLs or free text are accepted.
  - Acceptance: art provenance recorded, plus a visual check.
- **V3-AUD-01 (M) Distinct attack and hit sounds** per character: the player (both voices) and the four bosses. These are additive generated assets with mix levels and cooldowns, and sound stays off until chosen.
  - Acceptance: audio unit tests, a Chrome decode check, and a per-character mapping check.
- **V3-STORY-01 (M) Coherent story.** Implement the approved spine in [`evidence/midnight-shelter-rebuild/v3/story-v3-options.md`](../../../evidence/midnight-shelter-rebuild/v3/story-v3-options.md) (recommended: Pitch A, "The Shelter Ledger"). Every battle frees a named person, three releases open the tower, each mechanic has one plain meaning, and both endings follow the same rule.
  - Existing voice lines are reused **verbatim** or replaced by new voice keys. Voiced text is never edited out of sync with its audio.
  - New explanation goes in non-voiced narrator lines.
- **V3-STORY-02 (S)** Map, Briefing and Result text name the person and the objective (the story options §5 table). This text is preferably read from content fields so it lives in one place.
- **V3-THEME-01 (S) Global theme** in `src/ui/tokens.css` and `base.css`, matching the art direction.
  - Same variable names, every text pair at least 4.5:1 (computed at 6.3:1 or better), borders at least 3:1 on the backgrounds.
  - No-scroll layout and reduced motion unchanged.
- **V3-MED-01 (M) Media policy.**
  - The **original 101 media files remain immutable**: verified by `evidence/midnight-shelter-rebuild/media-manifest.sha256`, never regenerated, re-encoded or deleted.
  - **New** generated media is allowed **additively**, under new paths (proposed: `public/v3/{art,audio,voices}/`). It gets its own SHA-256 manifest (`evidence/midnight-shelter-rebuild/v3/media-v3-manifest.sha256`) and its own provenance record: tool or provider, prompt, date, and processing.
  - Credits must distinguish MiniMax Design, the built-in image generator and code art for the new files as well.
  - This **supersedes** only the earlier "no additional media" reading of the rebuild rules, not the immutability of the original files.

## Tasks (ordered; boxes stay unchecked until the acceptance result exists)

- [x] **V3-T00 Planning.** This addendum, `v3/story-v3-options.md` and the steering update.
- [x] **V3-T01 Story decision.** The root selected **Pitch A, "The Shelter Ledger"** (the critique-corrected version) as a user-authorised refinement. *Recorded here and in `v3/story-v3-options.md` §9.*
- [x] **V3-T02 Content baseline.**
  - `content/snapshot.json` was re-baselined **explicitly**: story and chapters digests recomputed exactly the way `tests/content.test.ts` does. The old digests are kept under `previousDigests`, and the counts are unchanged (30 spells, 10 scenes, 39 voices).
  - The legacy extractor was not run. `tests/content.test.ts` was not edited.
  - *Engine/tests owner to be notified by the root.*
- [x] **V3-T03 Story content.**
  - `story.json`: brief narrator bridges, never as a scene's first line; the three repeated player lines removed; every other voiced line verbatim and in order.
  - `chapters.json`: objectives, map subtitles, result lines, `newHere`, and story memory words (`lantern`, `roads`, `ledger`, `midnight`).
  - *Focused checks: content, audio-director, flow, storage, protocol, profile-v3 = 92 pass and 1 skip (the audio owner's undelivered effects); engine and simulation 161/161.*
- [ ] **V3-T04 New voice lines: CONDITIONAL, currently not needed.**
  - This came from the root's plan, not from a user requirement. All new explanation is non-voiced narration, so no new voice key is referenced anywhere.
  - Only if voices are later wanted: generate the story-options §6 lines additively, with their own manifest.
  - No voice key is faked.
- [ ] **V3-T05 Engine: attack during seal flight** (V3-BAT-01). Acceptance: engine tests and a Chrome check.
- [ ] **V3-T06 Engine: Devil balance** (V3-BAL-01). Acceptance: sweep recorded and simulations green.
- [ ] **V3-T07 Battle UI and illustrated cards** (V3-UI-01). Acceptance: the layout, feedback and battle-cards suites, plus screenshots.
- [ ] **V3-T08 Wizard art** (V3-ART-01). Acceptance: provenance and a visual check.
- [ ] **V3-T09 Character sounds** (V3-AUD-01). Acceptance: audio tests and a Chrome check.
- [ ] **V3-T10 UI story text** (V3-STORY-02).
  - *Implemented by the root in `MapScreen`, `Briefing` (still three list items) and `Result`, which keeps "Your Spirit is gone", the accuracy line and the typo line. Typecheck is clean.*
  - **Not yet browser-verified.** Acceptance: the first-use, story-wins and loss-retry suites at integration.
- [x] **V3-T12 Avatar schema** (V3-ART-01 profile/wire part). *`protocol.ts` and `storage.ts` done: enums, migration and normalisation. Focused tests: storage, server-protocol and profile-v3 31/31; server 59/59; avatar 9 pass and 1 skip (stress art not delivered).*
- [ ] **V3-T13 Global theme** (V3-THEME-01). *Tokens and base CSS changed, with contrast computed. **Not yet browser-verified**: the layout and feedback suites at integration. Other owners' files still hard-code old plum colours (see the root report).*
- [ ] **V3-T11 v3 integration.** Full typecheck, test and build; `verify:media` (original 101) plus the v3 manifest; provenance; the 19-suite aggregate; then README, CREDITS and a new v3 verification record. Acceptance: all green on one stable build.

- [ ] **V3-T14 QA integration** (prepared, not run).
  - Duel audio uses `foe: 'wizard'`.
  - The 10-key appearance whitelist is in the wizard, privacy and duel QA.
  - `qa/v3-combat.mjs` is written.
  - run-all has 21 entries and preserves earlier results.
  - Open blockers: **B1** (the v3 engine reverses the REQ-DUE-03 broken-ward lockout; the root must decide and update the spec and `qa/duel.mjs lockout`) and **B2** (the WizardScreen avatar-mode selector contract). See `evidence/midnight-shelter-rebuild/v3/integration-prep.md`.

## Out of scope (owner decisions)

Public release, deployment, submission, video recording, human participants. (Licence: the owner later chose MIT for software and docs.)
