# v7 batch 1 handoff: fixed hero, Play game path, guided tutorial, memory UX (root Kiro CLI, 2026-12-03)

**Status: source only.**
- No build, no 4182 restart, no Chrome, no full Node run. The preview still serves the frozen v5 bundle `index-BmiIFo_r.js`, so none of this (nor the v6 casting work) is live.
- The plan was written first: `.kiro/specs/midnight-shelter-rebuild/v7-addendum.md` at 17:44 UTC, before any batch-1 edit.
- Before-copies of every edited file are in `v7/source-before/`. Media are unchanged (no `public/` file touched).

## What changed (actual files)

| Area | Files | Behaviour |
|---|---|---|
| **Fixed hero** | new `src/app/hero.ts` (`FIXED_HERO`, `HERO_NAME`, `DUEL_SEAT_NAME`); `src/services/storage.ts`; `src/app/App.tsx` | One hero: painted Ember, Ember voice, "The Wayfarer". `validateProfile` replaces any stored wizard (look, name, voice, pronouns, bio) with the hero, so old private text is never shown, re-saved or sent. Settings and progress (completed chapters, seen scenes and hints, training) are kept: no reset. The app's `setWizard` is a no-op. |
| **Duel identity** | `src/screens/DuelSlot.tsx` | Both players send the fixed hero look. The name sent is the seat label: host "East Wayfarer", guest "West Wayfarer" (within `NAME_MAX` 20). No new payload field. |
| **Main menu** | `src/screens/Title.tsx` | Play game, Practice, Private duel (Gallery and Credits secondary). "Your wizard" is gone. |
| **Flow** | `src/app/flow.ts` | New screen `opening` and event `opening-done`. Play game: opening (once, `seenScenes: 'opening'`) → story-intro (once) → tutorial (until done) → **map**. The tutorial ends on the map, with the first unbeaten level as the highlighted next node. A map node plays the enemy intro (first time), then the briefing, then the battle. The `wizard` route is unreachable (`open wizard` and `wizard-done` are no-ops). `training-next` uses `TRAINING_STEPS.length`. |
| **Opening** | new `src/content/opening.ts`, `src/screens/Opening.tsx` + `.module.css` | 7 narration cards over existing stills: the town, the Devil, Grinwick/Elias, the Pallbearer/Tomas, the Black Veil/Mara, the Wayfarer, the tower. Original text. Manual only: Enter or Next (repeat and the first 400 ms of each card ignored), Back, Esc or Skip. Labelled "Still storyboard (the opening film is not delivered yet)". `OPENING_FILM` is `pending`, so nothing is requested from it. |
| **Tutorial** | `src/shared/engine/modes.ts` (`TRAINING_STEPS`, 14 steps; `trainingConfig`); new `src/screens/training/lessons.ts`; `src/screens/TrainingScreen.tsx`; `src/battle/BattleView.tsx` + `.module.css`; `src/shared/engine/types.ts` + `battle.ts` (`rivalBreakable`) | Lessons: cast, typo (Spirit cost and rival assist, Backspace), heal, long card (3★+), clash, the five curses (ink, bones, swarm, mirror, storm), memory (Enter to hide early, then a peek), final seal (ward breaks, no gate, keep casting), Soulfire, phases and a rival's named strong move (concept; the real rival meter). Each lesson: a brief with the engine frozen, then Start (Enter or click), then the real action (`lessonDone` reads engine state only), then Continue (explicit, guarded). Failed curse or memory practice gives Retry. Target outlined with a ▼ arrow; the other regions are blurred and dimmed; the instruction stays sharp. `rivalBreakable` lets only the final-seal lesson's rival lose its ward (the training stays nonfatal for the player). |
| **Memory** | `battle.ts` `confirm`; `src/battle/useBattleScreen.ts`; `MemoryPanel.tsx`; `TypingStrip.tsx`; `BattleView.tsx` | Enter during the reveal (or a peek) hides the word early: one `memory` event "You hid the word early. Type it from memory." and one `prepare`. A 400 ms UI guard stops the Enter that started the reveal from also hiding it. The existing peek guard covers the Enter that hid it. The labels say so. The maximum reveal times are unchanged (3.0/2.6/2.2/1.8 s). |
| **Soulfire** | `src/battle/Cutin.tsx` | The "Show still image" button is removed. Reduced motion still shows the poster. |
| **Cinematics** | `src/screens/Cinematic.tsx` | The clip plays once (no `loop`) and holds its last frame; resuming after the end never restarts it. Lines still advance only manually after the guard. |
| **Content** | `content/chapters.json`, `content/snapshot.json` | The unrendered Devil `legacyDescription` loses its stale "97% accuracy" clause. Chapters digest `09decc83c379d30f` → `0b4900f4aa20b74b`; the previous digests are kept in `previousDigests.v6`. |
| **Docs** | `v7-addendum.md`; chronology note in `v6-addendum.md` | The v6 addendum was written after its code; the note says so. |

## Focused results (this batch)

| Command | Result | Raw |
|---|---|---|
| `node --test` v7-batch1, flow, storage, profile-v3, v6-casting, engine-*, content, simulation, ui-cards, audio-director, server, ui-map, v5-npc-films | **381 / 381 pass** | `v7/raw/v7-b1-01-focused-tests.txt` |
| `node --test` avatar, input, server-protocol | **29 / 29 pass** | `v7/raw/v7-b1-02-focused-tests-extra.txt` |
| `npx tsc --noEmit` | exit 0 | `v7/raw/v7-b1-03-typecheck.txt` |
| `npm run verify:provenance` | ok | — |

Tests changed because the behaviour changed by request:
- flow first-use, guard and no-trap tests now follow the opening → tutorial → map path;
- the storage and profile tests now expect the fixed hero, plus the private-text drop and progress kept.

New file: `tests/v7-batch1.test.ts` (8 tests).

## Asset brief for batch 2 (root generates externally; Kiro ingests additively)

- **Canon:**
  - Hero: `/assets/wizard/ember.webp` (stress `ember-stress.webp`), "The Wayfarer", Ember voice.
  - Enemies: `/assets/{clown,undertaker,revenant,devil}.webp` (Grinwick/Elias, the Pallbearer/Tomas, the Black Veil/Mara, the Devil).
  - NPC: `/v5/npc/warden-rowan.webp`.
- **Opening film:** `/v7/video/opening.mp4` + poster, about 40–60 s, following the 7 cards in `src/content/opening.ts`. Narration `/v7/audio/opening-narration.m4a` reads those exact texts; until it exists the cards are the full text.
- **Ember in every film:** the 10 story scenes with Ember inside the frame (the media worker already has the jobs; only the 10 Ember versions are needed now).
- **Final-seal recitation** (Ember voice, emotional, played once at **seal launch**), exact text per chapter:
  - miso: "Elias, your name is your own."
  - rattle: "Tomas, your family is waiting."
  - moth: "Mara, no promise can own your soul."
  - devil: "By this name, the last seal breaks."

  No such audio exists yet.
- **Phase-2 power-up:** one short clip or animation per enemy, plus text of the real change (speed and move pattern from `BOSS_PLANS`), with the clock paused.
- **Unique boss ultimate:** an engine move (telegraph, cost, counter or recovery) plus a film of Ember being hit, per enemy.
- **Enemy identity QC:** check every film against the canonical stills and replace mismatches (no colour wash).

## Remaining gaps (not done, not claimed)

- **Batch 2:** all items in the asset brief above, plus the phase and boss-ultimate engine work.
- **Carried from v6:**
  - duel HUD "Pace 0 WPM";
  - seeded bot typing mistakes with a 1 s bot panic;
  - a low-priority spoken announcement of `prepare` (today the strip skips it and `CastNote` is visual only);
  - the phone dawn-ending overlay;
  - the 16 pose files (`POSE_ART` stays `pending`).
- The old `src/screens/WizardScreen.tsx` and the drawn-wizard renderer stay in the tree but are unreachable from navigation. The drawn renderer is still the fallback if a painted image fails.
- Existing Chrome suites that walk the wizard screen (`wizard`, `first-use`, `privacy`, `story-wins`, `loss-retry`, `v4-cinematics`, `v3-media` voice choice, and others) **will need updating** for the new path before any full run. Not done in this batch.
- No build, restart or Chrome run. The 300 v6 focused tests are historical, not acceptance for v7.
