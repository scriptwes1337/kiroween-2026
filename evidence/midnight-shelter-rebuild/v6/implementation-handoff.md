# v6 casting states: implementation handoff (root Kiro CLI, 2026-12-03)

**Status:** source only, frozen for handoff.
- No build, no server restart, no Chrome or QA run.
- The production preview on 4182 still serves the v5 bundle `index-BmiIFo_r.js`, so **none of this is live yet**.
- Before-copies of every edited file are in `v6/source-before/`. v5 evidence is untouched.

## Files changed

| File | Change |
|---|---|
| `src/shared/engine/types.ts` | `EventKind` gains `'prepare'`; `GameEvent` gains optional `spell` |
| `src/shared/engine/battle.ts` | `prepare()` helper. One `prepare` on: card `choose` (spell = card name), `beginFinal` ("Final seal"), the memory word hiding ("Memory ward"), each bot `nextMove`, and the first bot windup at `startGame`. `launch` events carry `spell` (card name, move name, "Final seal" or "Soulfire Convergence"). Pace, damage, accuracy and randomness are unchanged. |
| `src/shared/protocol.ts`, `server/duels.ts` | `EventView.spell?`, sent only on `prepare` and `launch` events (the public name, already in `text`) |
| `src/screens/DuelSlot.tsx` | `toBattle` keeps `spell`; both duel actors use `actorPose`; `CastNote` for both |
| `src/battle/fx/events.ts` | `RELEASE_SECONDS = 0.85`, `actorPose(b, side)`, `poseOf`, `castCaption`; `wizardPose` kept as a wrapper |
| `src/battle/Stage.tsx` | the player and boss poses from `actorPose`; `CastNote` for both |
| `src/battle/CastNote.tsx` + `.module.css` | new non-blocking pop-up (`aria-hidden`, `pointer-events: none`, keyed per prepare or release event) |
| `src/battle/stripEvent.ts` | `prepare` events are never announced in the strip (one live region) |
| `src/services/audio/director.ts` | `prepare` → one cue, `PREPARE_CUE = 'cast'` |
| `src/ui/poseArt.ts` (new) | the 16-file pose registry, all `pending`; `poseArtFor`, `poseArtState`, `poseArtPath` |
| `src/ui/avatar/painted.ts`, `PaintedWizard.tsx` + `.module.css` | `WizardPose` adds `prepare` and `release`; a delivered pose painting is used for the full view; stance glow; `data-pose-art` |
| `src/ui/Portraits.tsx` | `BossBody` gains `pose`; a delivered pose painting, else the existing image; `data-pose`, `data-pose-art` |
| `src/ui/WizardSvg.tsx` | drawn wizard: prepare (staff raised, chest glow) and release (staff thrust, arm out), inside the viewBox |
| `src/battle/CastPanel.tsx`, `src/battle/BattleView.tsx` | the stale accuracy copy fixed: "Type it exactly; it wins when it arrives." and "If it arrives, the contract breaks." |
| Tests | new `tests/v6-casting.test.ts` (11 tests); `tests/ui-cards.test.ts` (wizard pose contract: release 0.85 s); `tests/server.test.ts` (+1: the PvP prepare event, public keys only) |

## Event and API semantics

- **`prepare`:** `{ kind: 'prepare', side, target, spell, cardId?, text: "<name> prepares <spell>." }`.
  - Emitted once per spell, from state transitions only. Keys, typos, Backspace, time, renders and hovers never emit one.
- **`actorPose(b, side)`**, in priority order:
  1. `panic` / `hit` (engine `panicLeft`; `hit` if real damage landed within 1 s);
  2. `release` (a launch by that side within 0.85 s of engine time);
  3. `defend` (an active curse);
  4. `prepare` (a human typing a card, the seal or a hidden memory word, or the last `prepare` not yet followed by a launch in the duel opponent view; a bot in windup without stagger);
  5. `idle`.
- **`castCaption(b, side, rivalMoveName?)`:** `{ kind: 'prepare' | 'release', spell, id }` or null.
- **Renderer data attributes:** `data-pose` (idle, prepare, release, hit, panic), `data-pose-art` (`pending` | `delivered`), `data-cast-note` (a | b), `data-cast-kind`, `data-cast-spell`. The drawn wizard also has `data-staff` and `data-arms`.

## Focused results (no full Node or Chrome run, as instructed)

| Command | Result | Raw |
|---|---|---|
| `node --test tests/v6-casting.test.ts tests/engine-*.test.ts tests/audio-director.test.ts tests/ui-cards.test.ts tests/server.test.ts tests/simulation.test.ts tests/content.test.ts` | **300 tests, 300 pass, 0 fail** | `v6/raw/v6-05-focused-tests-final.txt` (earlier rounds `v6-01` with 1 fail, the old 0.5 s cast contract, updated; then `v6-02`, `v6-04`) |
| `npx tsc --noEmit` | exit 0 | `v6/raw/v6-06-typecheck-final.txt` |
| `npm run verify:provenance` | ok | — |

## Pending (not done, not claimed)

- **Assets** (asset owner):
  - `public/v6/poses/{ember,rowan,ash,morrow,clown,undertaker,revenant,devil}-{prepare,release}.webp` (16 files), plus a hash manifest and provenance;
  - then set each entry in `src/ui/poseArt.ts` `POSE_ART` to `delivered`;
  - check the per-pose framing (hands, staff and feet inside the frame); add per-pose anchors if needed.
- **Optional new SFX:** a distinct preparation sound per family (player, clown, undertaker, revenant, devil), for example `public/v6/audio/sfx/<family>-prepare.m4a`. Until it exists, the existing `cast.m4a` is used for every preparation. No file was generated or claimed.
- **Root:**
  - the 40 story films and the phone ending overlay (V6-GAP-01);
  - the duel HUD pace (V6-GAP-02);
  - then a build, the 4182 restart, Chrome checks of the pose transitions, the pop-up layout (laptop and phone), the cue lifecycle (mute, pause, Sound off, cancel), both duel peers, and the full aggregate on one final build.
