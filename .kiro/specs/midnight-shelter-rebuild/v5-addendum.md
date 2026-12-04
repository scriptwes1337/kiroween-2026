# v5 addendum: harder memory, no seal gate, journey map, event catalogue, voice atmosphere, NPC and caster art

Written by the root Kiro CLI session on 2026-12-03, **before** any v5 code; statuses updated after the final verification. A box is checked only after its acceptance command has run and passed. **Final record: `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`** (frozen build `index-BmiIFo_r.js`).

## 0. Starting point (true status)

- v4 is **not final**.
  - Source and visual checks passed on interim bundles (`evidence/midnight-shelter-rebuild/v4/root-readiness.md`).
  - The full 23-suite run on one combined bundle has not run.
  - The 79 v4 audio files are still being finalised by the audio worker. 54 reaction files are present in `public/audio/reactions-v4/` now, but no final manifest has been handed over.
- **Running preview:** `index-DAcjtnMp.js`, launchd PID 89534.
  - It already contains the v4 Devil taunt ("You freed three names from my ledger": `grep` on `dist/assets/index-DAcjtnMp.js` matches).
  - It still has the **old** story-intro narrator line: "is the First Contract" is in dist, "is a copy of the First Contract" is not. Only that narrator line changed after the last build.
- v5 must keep all of these byte-identical:
  - the original 101 media files;
  - the 22 v3 additions;
  - the 12 v4 video files (6 clips, 6 posters);
  - the 12 painted wizard images (part of the 22);
  - the 79 v4 audio files once final.

  New art and video are **additional versions under new paths** with their own manifest and provenance.

## 1. User requirements (V5, 2026-12-03)

1. Harder enemies get a progressively shorter word-memorisation display.
2. More varied, harder and more complex memory words.
3. Remove the FINAL SEAL accuracy gate. The seal is still typed exactly, and typos are still penalised. Ordinary spell gates are unchanged.
4. Story UI: an animated world/journey map. The wizard travels from enemy to enemy on real progression. Original Gothic style, inspired by the Swords & Sandals 3 progression feel, with no copied assets.
5. A full list of every real game, story and system event, for cutscene, voice and animation production.
6. Creepy voice reverb and effects that keep the natural performances clear.
7. New art for Warden Rowan and the other cutscene NPCs and scenes, matching the enemies. Updated seal-break and ultimate cinematics featuring **the player's wizard** (confirmed by the user). Personalised identity must be handled honestly: never claim that every custom robe or hair choice is baked into a universal video.

## 2. Requirements (IDs stable)

| ID | Requirement (from the code as it is now) | Acceptance |
|---|---|---|
| V5-MEM-01 | Today the reveal time is global: `BALANCE.memory.firstRevealSeconds = 3` and `peekRevealSeconds = 2` (`balance.ts:23`). It becomes per chapter and non-increasing from miso to rattle to moth to devil (engine worker chooses the values; proposal 3.0, 2.5, 2.0, 1.5 s, with peek following). The engine event text "The word shows for 3 seconds" (`battle.ts:218`), the peek text (`:779`) and the `memory` hint must state the **actual** value. | Engine tests per chapter; feedback and memory-curses suites; the text matches the value |
| V5-MEM-02 | Today there is one memory word per chapter (`chapters.json` `memoryWord`: lantern, roads, ledger, midnight; read at `battle.ts:213`). It becomes a seeded pool per chapter of harder and more varied words: longer words, mixed case or punctuation only if the typing rules allow them. Selection is deterministic for a seed and never repeats within a battle. The jinx resistance of memory tasks is unchanged. | Engine tests: pool, determinism, no repeat, ASCII rules; content snapshot re-baselined explicitly (never the legacy extractor) |
| V5-SEAL-01 | The **only** accuracy gate in the engine is the final seal check (`battle.ts:419–420`, `final-failed`). **No ordinary-spell accuracy gate exists in the code** (`config.gate` is read only there), so "ordinary gates unchanged" means there is nothing to change. Remove the seal gate: an arriving seal wins regardless of accuracy. Unchanged: exact typing, typo Spirit cost and the 0.4-word rival assist, the jinx resistance of the seal, the countered-seal recast, and duel rules. Remove or rewrite the UI that promises a gate: `Briefing.tsx:21` ("you need N% accuracy for the seal"), `Stage.tsx:45/78` with `format.ts:22` (`data-seal-gate` note), `TypingStrip.tsx:44` ("need N%"), and `Result.tsx:34` ("(needed N%)"). Steering updated in the same change. | Engine-final and simulation tests updated; v4-cinematics A's failed-seal scenario (which used the gate) is replaced by a positive check that a low-accuracy seal wins; feedback and layout re-run |
| V5-MAP-01 | Today `MapScreen.tsx` is a static list of four chapter cards. It becomes an animated journey map: original Gothic art (new image); nodes for Kiro Town / Shelter, carnival, graveyard, library and clock tower; the player's wizard token travels **only** on real progression. Travel starts on map entry after a chapter win (from `progress.completed`), never on a timer and never for a loss. The chapter buttons, lock text, Practice and Gallery stay. Reduced motion: no travel animation, the token is shown at its node and a text line says where it moved. Keyboard and 44 px targets; 1280×720 and 1366×768 with no scroll; 390 px with no horizontal overflow. | UI tests; layout suite measures the map; screenshots |
| V5-EVT-01 | A complete event and asset catalogue derived from the code. | `evidence/midnight-shelter-rebuild/v5/event-asset-catalog.md` (this turn) |
| V5-AUD-01 | Voice-only atmosphere: a reverb or effect on the voice bus only (story lines and reactions). Effects and music stay dry. Character-appropriate wet levels: bosses and the Devil more, player and Warden subtle. Intelligibility is kept (a wet ceiling; no pitch change to the performance). Mute, Sound off and the cancel rules are unchanged. | Audio unit tests (graph topology, wet levels); v4-audio; human listening is an owner review, not claimed |
| V5-ART-01 | New NPC and scene art, additive under new paths: a human Warden Rowan based on the existing registry and `WardenSvg`; freed human portraits for Elias, Tomas and Mara; the map background. See the art brief. | Files, hashes and provenance; visual review by eye |
| V5-ART-02 | Seal-break and ultimate clips featuring the player's wizard: one version **per painted preset** (ember, rowan, ash, morrow). Custom (drawn) avatars never get a baked video; they get an honest framed presentation (art brief §5). The existing 6 v4 clips stay as the caster-free fallback. | Native playback probe; v4-cinematics extended per preset; screenshots |

## 3. Design notes

- **Event catalogue first.** Production uses the catalogue (V5-EVT-01).
- **Full cutscenes** stay reserved for chapter boundaries, endings, finishers and death, as now. Frequent battle events stay as native VFX, short SFX and sparse reactions; the catalogue marks frequency.
- **Seal gate removal** keeps `config.gate` as data until the engine worker decides. Recommendation: remove the field and the UI strings together, so no dead "need N%" text can return.
- **Memory difficulty** belongs to the engine: chapter config, not UI timers. Hints and strips read the engine's value.
- **Map travel** is a pure function of `progress` (previous completed node to next open node), so a reload never re-animates a move that was already shown. Needs one new seen key per travel, from the existing bounded `seenScenes` (for example `map-travel-<chapter>`), using the established profile rule (≤ 48 characters, ≤ 32 ids).
- **Identity honesty.**
  - A baked video can only show a painted preset.
  - The custom drawn avatar is shown as itself in a framed panel. It is never composited onto a photoreal scene, which is the cartoon-over-video mismatch seen in v4 screenshots `v4-finisher-2-beam.png` and `duel-v4-finale-core-*.png`.
- **Name collision to handle.** `rowan` is also a **player painted preset** ("A wizard in a dark grey travelling cloak with a crystal staff", `src/ui/avatar/painted.ts:42`), while Warden Rowan is the NPC. The NPC art must look clearly different from that preset. The preset's display label is an owner decision; do not rename the stored enum, because profiles and the wire protocol use it.

## 4. Ownership (no overlapping files)

| Owner (Kiro CLI) | Scope |
|---|---|
| Memory and final-seal engine worker (session 38da) | `src/shared/engine/**` (memory per chapter, pools, seal gate removal), its tests, `content/chapters.json` memory fields (snapshot through root), and the engine-derived text. Publishes exact paths before editing. |
| UI worker | `MapScreen.tsx` and its CSS, the journey-map components, and the map assets' integration point. Gate-text UI files only with coordination (`Briefing`, `Stage`, `format.ts`, `TypingStrip`, `Result`). |
| Audio worker | Finishes the 79 dry v4 files first, then owns the voice-only reverb in `src/services/audio/**`, the audio tests and `qa/v4-audio.mjs`. |
| Root (this session) | Specs, steering, docs and the event catalogue; NPC and cinematic artwork generation (built-in image generator; MiniMax for video), copying, encoding, manifests and provenance; content snapshot updates; integration of NPC and cinematic art; common `App`/`flow` only by coordination; and later the broad tests, build, 4182 restart and full QA. |

Codex only orchestrates. Every edit and test is by Kiro CLI.

## 5. Tasks (ordered; unchecked until acceptance exists)

- [x] **V5-T00 Plan.** This addendum, the event catalogue and the art brief (`evidence/midnight-shelter-rebuild/v5/`). Plan only.
- [x] **V5-T01 Engine: seal gate removal** (V5-SEAL-01) plus the UI text and steering. *Engine worker (engine), root (UI strings, steering).* Evidence: v4-cinematics A, the low-accuracy seal wins; practice; 520 Node tests.
- [x] **V5-T02 Engine: per-chapter memory reveal** (V5-MEM-01). Reveal 3.0/2.6/2.2/1.8 s, Peek 2.0/1.7/1.5/1.2 s. The panel text comes from `memoryExposure`.
- [x] **V5-T03 Engine and content: memory word pools** (V5-MEM-02). Banks of 22/22/22/24, seeded, never repeating the last 2 (`src/shared/engine/memory.ts`). No `chapters.json` change was needed.
- [x] **V5-T04 UI: journey map** (V5-MAP-01), with the painted bitmap. Evidence: `qa/v5-map.mjs` 15/0.
- [x] **V5-T05 Audio: voice-only reverb** (V5-AUD-01): player 12 %, Warden 10 %, enemies 20 %. Graph checked in v4-audio 129/0. Human listening is **not** claimed.
- [x] **V5-T06 Art: still batch** (V5-ART-01): 4 NPC portraits and 2 scenes (built-in image generation), integrated (`src/ui/npc.ts`, the dawn reunion staged still). Known limit: on a 390 px phone the scene title and note overlay the top of the reunion painting (see FINAL-VERIFICATION).
- [x] **V5-T07 Video: per-preset seal-break and ultimate** (V5-ART-02): 8 MiniMax H3 films at 1280×720, 3.0 s, integrated (`wizardFilms.ts`, `Finale.tsx`, `Cutin.tsx`, duel cut-in), with the custom framed path. The native probe and in-flow playback pass.
- [x] **V5-T08 QA.** Final aggregate: **24/24 suite entries, 1179 checks, 0 failures** on `index-BmiIFo_r.js` (`evidence/midnight-shelter-rebuild/v5/raw/v5-root-17-qa-full-final.txt`).
  - Update QA scripts for the changed behaviour: v4-cinematics A (gate removed), feedback and memory-curses (reveal times), layout (map), a new map travel check, and the per-preset clip probe.
  - Then all suites on one stable bundle. The count is 23 plus any new script, and is recorded when real.
- [x] **V5-T09 Docs.** `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`, the app README and CREDITS, and the refreshed event catalogue. README, CREDITS (new images and videos), `v5/FINAL-VERIFICATION.md`. The v4 and baseline records stay historical.

## 6. Out of scope and unverified

Publishing, deployment, a recording, human listening or playtests, Safari/Firefox, real devices and hidden-tab behaviour. A countered seal in Story is unreachable by an engine invariant (`v4/diagnosis-seal-cinematics-r1.md`).
