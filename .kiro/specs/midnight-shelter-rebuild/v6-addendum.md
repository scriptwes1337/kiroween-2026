# v6 addendum: casting states (prepare and release), story films with the player's wizard, pose art

Root Kiro CLI, 2026-12-03, written after the v5 freeze.
- v5 stays historical: `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`, build `index-BmiIFo_r.js`, 236 media files, 24/24 suites, 1179 checks.
- Planning overlaps the media work. A box is checked only after its acceptance check ran.
- The request ledger is `evidence/midnight-shelter-rebuild/v6/request-audit.md` (UI auditor). The live gate proof is `v6/final-seal-audit.md` (gate agent).

> **Chronology note (added 2026-12-03, v7 batch 1).** The v6 casting plan was given in the prompt before coding, but **this file was written after the casting source edits** (the session's own output reads "Now the v6 spec addendum" after the code). It is not a pre-code spec. The v7 addendum was written before its code (`v7-addendum.md`).

## 1. Requirements

| ID | Requirement | Acceptance |
|---|---|---|
| V6-CAST-01 | Choosing a card, or beginning the seal or a hidden memory word, emits **one** `prepare` event per side per spell. Never per key, per hover or per render. The caster shows a preparing pose while typing. Panic and hit (typo, 1 s) and defending a curse take priority; when they end, the underlying state returns. | Engine and pose unit tests |
| V6-CAST-02 | A real packet **launch** (not an impact) shows the release pose for `RELEASE_SECONDS` = 0.85 s of engine time (frozen while paused), then the next state. | Unit tests; Chrome later |
| V6-CAST-03 | The rival: each move's windup start emits one `prepare` and shows the preparing pose; its launch shows release. The pace, pattern and cadence are unchanged. | Unit test (first launch at the move's characters ÷ pace) |
| V6-CAST-04 | PvP: both peers see the correct caster state, from the public snapshot only (stage, panic, events with the public `spell` name). No bio, voice, settings or other new field. | Server test (event keys exactly `at,id,kind,side,spell,target,text`); unit test for the opponent view |
| V6-CAST-05 | A non-blocking pop-up per actor: "Preparing: <spell>", then "Released: <spell>". It never covers typing, curse words, countdowns or cards; it takes no focus and is not a modal. The event strip stays the one announced live region, and `prepare` is not announced again. | Unit test (strip); Chrome layout later |
| V6-CAST-06 | One preparation cue at the start of each spell, distinct from the release (attack) effects. Today it is the existing charged cue `cast.m4a`; a distinct per-actor preparation sound is a **future asset**. No spoken barks. Music, voice priority, cooldowns and reverb unchanged. Mute, pause, Sound off and cancel follow the existing controller. | Director unit test; v4-audio later |
| V6-ART-01 | 16 pose paintings, `public/v6/poses/{ember,rowan,ash,morrow,clown,undertaker,revenant,devil}-{prepare,release}.webp`, registered in `src/ui/poseArt.ts`. They are used only once marked `delivered`. The existing idle and stress images stay untouched. The custom drawn wizard has its own staff and arm poses and never gets painted pose art. | Unit test (all pending now); hash manifest when delivered |
| V6-FILM-01 | 40 story films (10 scenes × 4 painted presets), with every character physically inside the clip (media worker plan: `v6/story-media-plan.md`). A custom wizard keeps the neutral clips with a framed avatar. | Media manifest, native probe, in-flow selection (later) |
| V6-GATE-01 | **No accuracy gate** (removed in v5; `config.gate` ignored in every mode). Exact typing, the typo Spirit cost and the rival assist are unchanged. The two stale lines that still promised accuracy are fixed in source (`CastPanel.tsx`, `BattleView.tsx`), and a source-scan test blocks new ones. | Unit test; the live 4182 proof is in `v6/final-seal-audit.md` (it shows the stale copy in the **served** v5 bundle until the next build) |
| V6-GAP-01 | Known open gap reopened by the user: on a 390 px phone the dawn ending's scene title and note cover the top of the reunion painting (v5 limit). To be fixed during the film and scene UI integration. **Not fixed yet.** | Phone screenshot after the fix |
| V6-GAP-02 | Audit P1: the duel HUD shows "Pace 0 WPM", because snapshots omit the key log. | Later |

## 2. Design

- **Engine** (`src/shared/engine/battle.ts`, `types.ts`):
  - a new `EventKind` `'prepare'` and an optional `GameEvent.spell`;
  - `prepare()` is called only from state transitions: `choose`, `beginFinal`, the memory hide, the bot's `nextMove`, and the first windup at `startGame`;
  - `launch` events carry `spell`.
  - No change to pace, damage, accuracy or randomness.
- **Pose:** `actorPose(b, side)` in `src/battle/fx/events.ts` is pure, engine time only. Priority: panic/hit, then release, then defend, then prepare, then idle. `poseOf` maps it to the renderer `WizardPose` (adds `'prepare' | 'release'`).
- **Renderers:**
  - `PaintedWizard` (full view) and `BossBody` use a `delivered` pose painting, otherwise the idle image plus a stance glow;
  - `data-pose` / `data-pose-art` say which;
  - the drawn wizard (`WizardSvg`) gets a raised staff with a chest glow (prepare) and a staff thrust with the arm out (release), kept inside its viewBox.
- **Pop-up:** `CastNote` (`src/battle/CastNote.tsx`), `aria-hidden`, absolutely placed over the actor, `pointer-events: none`. Text comes from `castCaption()`. It is used in `Stage` and in `DuelSlot`.
- **Duel:** the server event view adds `spell` for `prepare` and `launch`; `toBattle` keeps it. The opponent's preparing pose comes from its last `prepare` event not yet followed by a launch.

## 3. Tasks (ordered; truthful status)

- [x] **V6-T00** This addendum.
- [x] **V6-T01** Engine prepare events plus the spell name on launches (V6-CAST-01/03/04). *Focused tests pass (see handoff).*
- [x] **V6-T02** Pose state, renderers, pop-up and preparation cue in source (V6-CAST-02/05/06, V6-ART-01 registry). *Unit-tested only, not yet in a browser or a build.*
- [x] **V6-T03** The stale accuracy copy in source plus a guard test (V6-GATE-01). *Not yet built or served.*
- [ ] **V6-T04** Asset owner: copy the 16 pose paintings, hash them and record provenance, then flip `POSE_ART` entries to `delivered`.
- [ ] **V6-T05** Root: integrate the 40 story films (selection by preset; custom framed) and fix the phone ending overlay (V6-FILM-01, V6-GAP-01).
- [ ] **V6-T06** QA: Chrome checks for the pose transitions, the pop-up layout (laptop and phone), the preparation cue lifecycle, both duel peers, and no stale accuracy copy; then the full aggregate on one final build; a new media manifest.
- [ ] **V6-T07** Docs and verification record for v6.
