# v7 addendum: one fixed hero, a new Play game path, a guided tutorial, memory UX (plan written before batch 1 code)

Root Kiro CLI, 2026-12-03, 17:44 UTC. This file was written **before** any batch-1 source edit (chronology note: the v6 addendum, by contrast, was written after its casting code, see the note in `v6-addendum.md`). Boxes are checked only with evidence. v5 (`index-BmiIFo_r.js`, 24/24, 1179 checks) and v6 records stay historical.

## Tutorial navigation update (2026-12-05)

This update supersedes the Start and Continue requirements in the original v7 tutorial batches below. The 14 lessons keep their order and real battle actions. Players enter the first lesson at card selection, then see the typing instruction when they select a card. Successful attempts show what happened and advance automatically. The acknowledgement stays visible with the next instruction, and the last lesson leads to the map.

The tutorial panel sits directly below the battle status and above the arena. It gives the current action the most prominent text and groups the lesson label, feedback and controls in the same panel.

All 14 lessons use short examples or live battle cues to explain the mechanic and prompt the next action. In the typo lesson, the player chooses a spell, then watches the game type a short prefix followed by a wrong letter. The player presses Backspace to remove the wrong letter and finishes the spell. Examples in timed drills appear before the clock starts. The memory example keeps the live challenge word hidden.

Lesson 14 opens with **Watch demonstration**. The Wayfarer casts to trigger Grinwick’s power-up, then types a counterspell as Curtain Call winds up. The demonstration succeeds when the spells meet and Curtain Call is stopped. On success, Enter returns the player to the map after the keyboard guard.

Timed curse drills begin when the player activates **Start curse challenge**. A failed attempt offers **Try again**, and **Skip training** remains available. Memory training accepts a correctly recalled word whether it hides on its own or the player presses Enter to hide it. Enter offers a free peek if the player needs one. Pausing or opening Settings holds tutorial progression. The existing keyboard guards continue to apply to battle overlays.

With Sound on, Warden Rowan narrates lesson introductions and key handoffs from bundled MiniMax Design recordings. **Replay instruction** plays the current cue, and timed challenges deliver their introduction before the clock starts. On-screen instructions remain available throughout play.

Sound defaults to on. The first eligible click or keypress starts playback. Players can turn Sound off from the game bar or Settings, and the game remembers that choice.

Successful lessons hold their result for at least three seconds and give longer text more time. The final lesson holds for at least six seconds. A prominent **Next lesson** or **Return to map** button appears in the result panel. Pressing Enter or activating the button continues immediately after the keyboard guard. The short success message stays alongside the next lesson’s instructions for about six and a half seconds. Training gives the initial memory word six seconds and a peek three seconds.

See the [tutorial navigation verification](../../../evidence/midnight-shelter-rebuild/v7/tutorial-navigation-verification.md) for the tested build and results.

## User requests (latest; supersede customization and variant requirements)

1. One fixed main wizard: the existing painted **Ember** protagonist, named **The Wayfarer**, with the Ember voice, everywhere. No customization at all: no look editor, no drawn mode, no name, pronouns, bio or gender UI. Old stored looks or private text never show or leave the browser. Duels: both players are the same hero; names are seat labels.
2. Main menu: **Play game**, **Practice**, **Private duel**.
3. Play game: an opening (story premise, the hero's role, a roll call of the enemies; original narration, mood inspired by Dark Souls III, no quotes), then the existing story intro conversation, then a highly interactive guided tutorial covering **all** mechanics, then the **map** with the first level highlighted. Selecting a node plays the enemy intro, then the battle. No character-creation detour; no automatic jump from the tutorial into an enemy. Existing progress is kept (no reset).
4. Cutscenes: natural flow, no looping clip; hold the last frame; never auto-advance unread text; manual Next after the guard; pause, skip, Sound off and reduced motion stay complete.
5. Memory ward: Enter during the reveal hides the word early and starts typing; Peek (Enter) works afterwards as a distinct state; no accidental double advance; the reveal times stay the maximum.
6. Remove the "Show still image" control from the Soulfire cut-in (reduced motion and Sound off still cover accessibility).
7. Batch 2 (plan and asset brief only now): enemy identity QC, a phase-2 power-up cutscene, a unique ultimate per enemy, an Ember voice reciting the final seal at seal launch, a new opening film and narration, Ember in every film.

## Batch 1 scope (source only; no build, restart or Chrome)

| ID | Requirement | Acceptance |
|---|---|---|
| V7-HERO-01 | `FIXED_HERO` in one module; the app wizard is always it; the stored profile keeps no look, name, pronouns or bio (migration drops them); duel payload = fixed look, seat-label name | Storage and flow unit tests |
| V7-FLOW-01 | Title: Play game / Practice / Private duel (Gallery, Credits secondary). Play game: opening → story-intro → training → map. Map node → intro → briefing → battle. `wizard` screen unreachable. Progress kept. | Flow unit tests |
| V7-OPEN-01 | Opening screen: a storyboard of real canonical stills (the four enemies, the town) with full narration text, Next/Back/Skip, guarded; marked as a still storyboard until the generated film exists | Flow test; registry pending |
| V7-TUT-01 | Data-driven lessons (count from the list): cast a word; typo, Backspace, self Spirit and enemy assist; phrase or paragraph card; a clash with an incoming packet; the five curses; memory with early hide and a peek; the final seal (no gate, keep casting while it flies); Soulfire; phase power-up and boss ultimate (concept only until batch 2, labelled so). Each lesson first explains with the engine frozen (Start, Enter), then needs the real action; Continue is explicit. Target highlighted (outline and arrow), the rest blurred; instructions stay clear. A failed curse offers Retry. | Unit tests for the lesson list and done rules; flow test for the count |
| V7-MEM-01 | Engine: `confirm` during the reveal hides early (one event, one prepare); UI guard so the Enter that started the reveal cannot hide it; the label says "Enter hides it now" | Engine unit tests |
| V7-CUT-01 | Story cinematic clip plays once and holds its last frame (no loop) | Source review (Chrome later) |
| V7-ULT-01 | No "Show still image" button | Source review |

Remaining gaps carried from v6 (not in batch 1): duel HUD pace 0, seeded bot mistakes with a 1 s bot panic, a low-priority spoken announcement of `prepare`, the phone ending overlay, the 16 pose files (batch 2 delivered 10 of them; the other 6 are no longer needed).

## Batch 1 status (after the code; evidence in `evidence/midnight-shelter-rebuild/v7/batch1-handoff.md`)

- [x] V7-HERO-01, V7-FLOW-01, V7-OPEN-01 (still storyboard; the film is pending), V7-TUT-01 (14 lessons), V7-MEM-01, V7-CUT-01, V7-ULT-01: source plus focused unit tests (381 + 29 pass, typecheck exit 0). **Not built, not served, not checked in Chrome.**
- [x] Batch 2 media and wiring (source only), see below.
- [x] Batch 3 (source and focused tests only; 502/502 focused tests, typecheck exit 0; not built, not served, no Chrome): V7-PHASE-01, V7-ULT-03, V7-BOT-01, V7-DUEL-01, V7-ANN-01, V7-POSE-02, V7-SEAL-02, V7-LOSS-01, V7-TUT-02. Evidence: `evidence/midnight-shelter-rebuild/v7/batch3-handoff.md`. Still open: the phone dawn-ending overlay (V6-GAP-01) and every browser check.

## Batch 2 scope and status (evidence: `evidence/midnight-shelter-rebuild/v7/batch2-handoff.md`)

The owner supplied 18 completed external MiniMax jobs (11 films, 7 voices), the 10 Ember story films from the v6 index and 10 of the 16 pose images. Nothing was regenerated. 59 new files under new paths; the 236 earlier files are byte-identical (`verify:media`: 11 manifests, 295 files).

| ID | Requirement | Status |
|---|---|---|
| V7-OPEN-02 | The opening is three passages: film (plays once, holds the last frame, contain) plus one Warden narration line; the full line is the subtitle, word for word. Next, Back, Skip, Space pause, 400 ms key guard; no auto-advance. A plain note says narration needs Sound on. The storyboard label is gone. | Source + unit tests |
| V7-FILM-01 | Story scenes play the Ember film once, whole, holding the last frame. The victory film plays from line 1 (the v5 dawn painting applies only to a scene that keeps an old clip). Title, chapter and note sit in a header row above the art. | Source + unit tests (all ten scenes). The first defeat film was withheld (the Black Veil appears twice); the shipped defeat film is the targeted replacement `ver_6b8b9591a48c`. |
| V7-SEAL-01 | The player's final seal recites its chapter line (Ember voice) exactly at packet launch, once, in Story, Practice, Training and Duel (duel: the Devil seal). It refuses reactions and barks while it plays, survives the battle-to-finisher change, and stops on pause, mute, Sound off, quit, Skip/Continue and any non-battle screen. The exact words show under the flying seal. | Source + unit tests |
| V7-FIN-01 | Each boss finisher is its v7 film (hero and boss, 6.583 s native), no seal-break prefix, captions limited to what the film shows, no authored overlays on it. The v4 boss films stay as unused files. | Source + unit tests |
| V7-ULT-02 | The four enemy-ultimate films are registered (`ENEMY_ULTIMATES`, `wired: false`) for batch 3: they may play only on a real uncountered enemy-ultimate impact. | Registry + unit test |
| V7-POSE-01 | 10 pose images delivered (Ember, clown, undertaker, revenant, devil; prepare and release); the 6 preset images are `unused` and not shipped. | Registry + unit test |

Not run in this batch by instruction: build, server restart, Chrome suites. Chrome suites that still expect the v5 seal-film prefix, `/v4/video/<boss>.mp4` finishers or the old storyboard will need updating before a release pass.

## Batch 3 balance and rules (written before the batch 3 code)

Source and focused tests only (no build, preview restart, Chrome or full suite). Base rival WPM stays 32/40/48/120.

**Phase power-up (V7-PHASE-01).** When a story/practice rival's plan advances a phase (`updatePhase`), the engine enters a new frozen phase `powerup` (no battle time, lane, curse, jinx, memory or bot clock moves). One notice per phase change; a jump over a phase gives one notice for the phase reached. It never starts after the battle is terminal or the rival's ward is broken (the bot no longer ticks), and never during a hint, cut-in or ultimate hit (the bot only ticks while `playing`). Only `confirm` (Enter after the 400 ms UI guard, no repeat; pointer at once) resumes. The text is derived from `BOSS_PLANS` (`powerupFacts`): windup tempo change (or "unchanged", e.g. Devil Inferno 1.0), recovery change in percent, the new move order by name, and the ultimate unlock. Kiro-authored CSS animation on the canonical still; reduced motion shows the same text without motion.

**Enemy ultimates (V7-ULT-03).** One per rival, a real move typed at the rival's real pace (windup = chars / (WPM x 5 / 60 x phase tempo)):

| Rival | Ultimate | Windup chars (time at base WPM, phase 2) | Strength = damage | Extra effect on arrival only | Recovery |
|---|---|---|---|---|---|
| Grinwick | Curtain Call | 24 (8.2 s) | 14 | an ink curse, if you are not already cursed or defending | 2.0 s |
| The Pallbearer | Last Bell | 28 (7.6 s) | 20 | the Pallbearer heals exactly the Spirit it removed (to its maximum) | 2.0 s |
| The Black Veil | Mourning Choir | 32 (7.3 s) | 16 | a word jinx on your current or next word (memory ward and final seal resist it: 4 Spirit, existing rule) | 1.8 s |
| The Devil | Contract Eclipse | 40 (4.0 s) | 18 | drains 50 of your Soulfire charge | 1.5 s |

- Charge: the rival's charge meter is 0 in phase 1. The first phase change fills it to 100. From then on every ordinary launch adds 20. When it is full, the NEXT move (after the current windup) is the ultimate; launching it consumes all 100.
- Telegraph: one urgent event "X begins <name>" at the windup start, the Rival casting meter names it, and the HUD shows the rival charge.
- Counter: it is a normal lane packet. A spell of equal or greater strength counters it fully (no damage, no effect, no film, normal stagger). A weaker spell only weakens it. Soulfire clears it.
- Hit: only a packet that really arrives applies its (surviving) damage and effect and starts the frozen `ult-hit` phase. That phase holds the clocks while the film plays (native 158 frames, 6.583 s). It never ends by itself: Continue or Skip (`confirm`) ends it, and pause holds it. A lethal hit applies its damage once, the loss is deferred until the film is closed, then the normal loss flow runs. If the player's seal arrives in the same 50 ms engine step, the win stands and no film plays.

**Bot typing errors (V7-BOT-01).** Story and practice rivals only (not training, not duels). Seeded per battle (its own random stream, so curses and draws do not change). Mean characters between errors: miso 70, rattle 90, moth 120, devil 180 (harder = more accurate), each interval jittered x0.75 to x1.25. The first error never comes before the first launch. An error costs the rival one wrong key plus one Backspace at its raw rate (2 / chars-per-second seconds with no windup progress) and a 1.0 s panic portrait. Event `typo` (side b, 0 damage). Raw keystroke rate stays the configured WPM; net windup throughput is lower. No HP change for anyone.

**Duel pace (V7-DUEL-01).** The server puts `effectivePace` (correct keys in the last 10 s of battle time, which never pauses in a duel; the cut-in freezes battle time) into each side's public view (`pace: { wpm, accuracy, spanSeconds, keys }`). No key log, words, bio, voice or settings. Both HUDs show it. The server ignores client name and look: seats are "East Wayfarer" (host) and "West Wayfarer" (guest), look is the fixed hero.

**Prepare announcement (V7-ANN-01).** The single polite event strip announces a `prepare` only when no other announced event of the same side at the same time already names it (choose, final, memory). It is not urgent, so it never replaces a curse, jinx, hit or memory notice held for 1.5 s.

**Release anchors (V7-POSE-02).** Release-pose spells start from the measured flash point of each delivered release image (normalised, before mirroring): ember 0.08/0.18, clown 0.055/0.29, undertaker 0.113/0.394, revenant 0.122/0.311, devil 0.13/0.36.

**Seal and loss (V7-SEAL-02, V7-LOSS-01).** A new real seal launch replaces a recitation still playing (event ids already prevent re-render duplicates). The FIRST Devil story loss plays the complete defeat scene (the corrected film) and then the result with ending audio already handled; no generic death finale before it. Other chapters keep the death finale on the first loss; repeated losses go straight to the result.

**Tutorial (V7-TUT-02).** Focus is computed from the lesson and the live stage (`lessonFocus`): every region needed for the current action stays sharp (cards, cast text, typing echo and input, lane when timing matters, HUD for Soulfire and the rival meter). The boss lesson is real: a slow nonfatal echo of Grinwick (30 WPM, 40 Spirit, phase 2 at 70 %), so one spell triggers the real power-up, then Curtain Call winds up. It completes after a real counter, a Soulfire clear, or a real landed hit whose film was closed, and the done text names what happened.

## Batch 4 status and reconciliation (evidence: `evidence/midnight-shelter-rebuild/v7/batch4-handoff.md`)

Built, served on 127.0.0.1:4182 and checked with focused sequential Chrome suites. **Not the full release pass**: that runs once on the frozen candidate named in the handoff. Behaviour as implemented (the spec follows the code here):

- **Hero.** One fixed hero, the painted Ember, named The Wayfarer, Ember voice. No editor, chooser, name, pronouns, bio, voice or drawn-mode control on any screen. A stored older identity is replaced by the fixed hero on load; settings and progress are kept. Duel seats are East Wayfarer (host) and West Wayfarer (guest) with the fixed look; the server projects and validates that look (`projectLook`, the batch 4 crash fix).
- **Tutorial.** 14 lessons (cast, typo, heal, long, counter, five curses, memory, final, ultimate, boss), each with a brief, Start, the real action and a guarded Continue.
- **First losses.** The first Devil story loss plays the complete defeat scene (the Ember townfall film). The first loss in any other chapter plays the neutral Wayfarer defeat film (`/v7/video/defeat-neutral.mp4`, one Ember, no rival; also the duel ending film for both sides). Repeat losses go straight to the result.
- **No accuracy gate** anywhere (unchanged since v5): accuracy is a score only.
- **Arenas.** Every battle stands in an empty arena (`/v7/arenas/<boss>.webp`; the duel uses the revenant arena). The old intro backdrops with the rivals baked in stay as unused files.
- **Browser Back on the opening** is ignored (it stays on the same passage); the opening's own Back button steps passages.
- v5 and v6 results (counts, bundles) are historical and are not release claims for v7.

| ID | Requirement | Status |
|---|---|---|
| V7-ARENA-01 | Empty arenas for the four rivals and the duel | Built; Chrome: v7-layout A, v7-combat |
| V7-LOSS-02 | Neutral first-loss film for non-Devil chapters and duel endings | Built; Chrome: v7-flow E, loss-retry, v7-duel |
| V7-GAL-01 | Gallery thumbnails are the Ember story film posters | Built; Chrome: v7-layout S |
| V7-QA-01 | Release QA list in `qa/run-all.mjs`: legacy suites adapted to the fixed hero; `wizard`, `tutorial` and `v4-cinematics` retired with a replacement matrix (recorded in `run-all.json`) | Done; focused runs in the handoff |
| V7-CRED-01 | In-game credits: MiniMax for audio and films (incl. v7 opening and seal voices, story films, ultimates, finishers, neutral defeat); built-in image generation for the 10 poses and 4 arenas; no customization promise; Kiro code, Codex orchestration and docs | Done; `tests/content.test.ts`, Chrome: v7-credits |

## Release pass status (evidence: `evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md`)

- [x] **V7-REL-01, release pass on candidate 2** (`index-B2dZBKql.js` `dd074798…`, `index-Cl7Lgv7I.css` `bc364e31…`, source `7ec3a5eb…`).
  - Node and build: `npm test` 585/585; build (includes `tsc --noEmit`) exit 0.
  - Media and provenance: `verify:media public dist` reports 13 manifests and 301 files; provenance ok.
  - Chrome: aggregate run 2 passed 32 of 33 entries. The failure was `practice`, a QA timing race. It was fixed and rerun 3x at 19/0 on the same served bytes.
  - Result: 33/33 entries, 1,369 checks, 0 failures.
- [x] **V7-PAUSE-01, pause coverage restored.**
  - Space inside a real finale: `qa/v7-seal.mjs` F.
  - Soulfire cut-in held while paused: `qa/v7-ult.mjs soulfire`.
  - Both are listed in the `qa/run-all.mjs` RETIRED matrix.
- **Release-blocking fix (V7-STRIP-02):** a first-time hint at the same instant can no longer hide an enemy-ultimate counter outcome when the rival's stagger event sits between them (`src/battle/stripEvent.ts`, `tests/v7-batch4.test.ts`). Candidate 1 (`index-o3Uj9Zmt.js`) failed on this, and its records are kept.
