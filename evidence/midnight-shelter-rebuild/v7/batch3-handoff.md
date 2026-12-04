# v7 batch 3 handoff: combat mechanics, interactive teaching and engine gaps (source frozen)

Author: Kiro CLI (this session wrote the code, tests and records below). This batch is source and focused tests only. I did not build, restart the 4182 preview (it still serves the frozen v5 bundle `index-BmiIFo_r.js`), run Chrome or run the full test suite. No media was generated or changed: `verify:media` inputs are unchanged since batch 2 (295/295). The balance and rules were written into `.kiro/specs/midnight-shelter-rebuild/v7-addendum.md` ("Batch 3 balance and rules") before any code. Copies of the files as they were before this batch are in `v7/source-before-b3/`.

## Rules as implemented

### Phase power-up (`src/shared/engine/battle.ts` `updatePhase`, `powerupFacts`, `currentPowerup`; UI `src/battle/RivalHold.tsx`)

- When a rival's plan advances a phase, the engine enters the new phase `powerup`. `step()` is a no-op there, so battle time, the lane, curses, jinxes, memory and the bot all stay frozen and no damage happens. Typing intents are refused.
- Only `confirm` from the player resumes. In the UI that is Enter, refused for 400 ms after the layer appears and on key repeat (`useBattleScreen` `holdGuarded`), or a click, which acts at once.
- **The text is derived from `BOSS_PLANS`:**
  - typing speed (Devil Inferno: "Typing speed unchanged: 120 WPM.", because its tempo is 1.0);
  - the recovery change in percent;
  - the new move order by name;
  - on the first change only, the ultimate unlock with its exact damage, effect and counter.
- One `powerup` event per change. A jump over a phase gives one notice for the phase reached.
- The power-up never appears after the rival's ward breaks (the bot stops ticking) or while a hint, cut-in or ultimate film is open (the bot ticks only while `playing`).
- **Layer:** the canonical enemy still (`/assets/<boss>.webp`) with a single Kiro-authored CSS surge and ring, the title and the fact list. With reduced motion the same text shows without motion. It steps aside while a pause, quit or settings dialog is open.

### Enemy ultimates (`balance.ts` `ULTIMATES`, `ENEMY_ULT_COST`, `ENEMY_ULT_FILM_SECONDS`; `battle.ts` `nextMove`, `fireMove`, `ultimateLands`, `closeUltHit`, `enemyUltView`)

| Rival | Ultimate | Windup chars | Damage (= strength) | Effect, on arrival only | Recovery |
|---|---|---|---|---|---|
| Grinwick | Curtain Call | 24 | 14 | ink curse, unless already cursed or defending | 2.0 s |
| The Pallbearer | Last Bell | 28 | 20 | heals the rival by the Spirit it removed (capped at its maximum) | 2.0 s |
| The Black Veil | Mourning Choir | 32 | 16 | word jinx on the current or next word (the existing memory-ward and seal resistance applies: 4 Spirit) | 1.8 s |
| The Devil | Contract Eclipse | 40 | 18 | drains 50 Soulfire charge | 1.5 s |

- **Charge:**
  - 0 in phase 1.
  - The first phase change fills it to 100.
  - Each ordinary rival launch afterwards adds 20 (tested).
  - When the charge is full, the next move after the current windup is the ultimate.
  - Launching it consumes 100 (tested).
- **Telegraph:**
  - One urgent `enemy-ultimate` event, for example "The Devil begins Contract Eclipse! 18 damage and it drains 50 of your Soulfire charge, in about 4 s. Counter it with a spell of 18 or more, or clear it with Soulfire."
  - The rival meter names the move.
  - A thin rival charge bar and "Name N%" appear in the HUD once it is unlocked.
  - The director plays the curse sting and the rival's laugh.
- **Windup speed:** the windup is typed at the rival's real pace times the phase tempo. At base WPM in phase 2 that is about 8.2, 7.6, 7.3 and 4.0 s.
- **Counter:**
  - The ultimate is an ordinary lane packet. A spell of equal or greater strength removes it: `enemy-ultimate-countered`, no damage, no effect, no film, and the usual stagger (tested). A weaker spell only weakens it.
  - Soulfire clears it ("Soulfire clears <name>. It does nothing."; tested).
- **Landing:**
  - Only a packet that really arrives applies its surviving damage and its effect, once.
  - The phase becomes `ult-hit` and `ultHit` records the name, damage, effect text, lethal flag and the native film length (158/24 s).
  - The film clock runs during `ult-hit`. Battle time, curse countdowns and the lane stay frozen. When the film ends it holds the last frame until `confirm`; it never closes by itself.
  - Continue or Skip resumes play (tested). A pause holds the engine and the video together, through the same hold as the Soulfire cut-in.
- **Lethal landing:** `lose()` is deferred while `ultHit` is set. The damage applies once, the film plays, and `confirm` calls `lose()`, which ends the battle and starts the normal loss flow (tested: 1 `lost` event, winner b).
- **Same-step seal:** if the player's seal lands in the same 50 ms step, the win stands and `ultHit` is cleared, so no film plays (tested).
- **Training:** the boss lesson uses the same rule (Curtain Call) and stays nonfatal.

### Rival typing errors (`createBattle`, `errorInterval`, `botTick`)

- **Scope:** story and practice rivals only (`BossPlan.errorEvery`). Training rivals and human duel opponents never err.
- **Rate:** the mean characters between errors are miso 70, rattle 90, moth 120 and devil 180, each interval jittered ×0.75–1.25.
- **Randomness:** a separate seeded stream (`bot.errRng`), so `b.rng`, curses and draws are untouched. No Date and no Math.random.
- **First error:** never before the first launch. The first launch time is identical to the same rival with errors switched off (tested).
- **Cost of an error:** one wrong key plus one Backspace at the raw rate (2 ÷ chars-per-second) with no windup progress, a 1.0 s rival panic portrait, and a `typo` event on side b with 0 damage ("X fumbles a key and fixes it.").
- **What does not change:** no Spirit change for anyone. The raw rate shown stays the configured WPM, and net throughput is lower.
- **Tests:** errors are deterministic for a seed, and the easier rival errs more often per character than the Devil.

### Duel pace and fixed seats (`server/duels.ts`, `src/shared/protocol.ts`, `DuelSlot.tsx`, `Hud.tsx`)

- **Pace:**
  - The self and foe views carry `pace { wpm, accuracy, spanSeconds, keys }` from `effectivePace`: correct keys in the last 10 s of battle time.
  - Duels never pause, and the Soulfire cut-in does not advance battle time, so it is not counted.
  - No key log, typed text, bio, voice or settings is sent.
  - The client stores it as `SideState.paceView`, and `effectivePace` returns it.
  - Both HUDs show it.
  - Server test: zero before input; after 10 keys the typist's aggregate is greater than 0, the opponent sees the same aggregate, and the idle player stays at 0.
- **Seats:** the server ignores the client's name and look. The host is "East Wayfarer", the guest "West Wayfarer", and both get the fixed hero look (`parseLook(FIXED_HERO)`). Server tests updated.

### Prepare announcement (`src/battle/stripEvent.ts` `announcesPrepare`)

- The one polite strip announces a `prepare` as a minor event only when no same-side, same-instant `choose`, `final`, `memory` or `enemy-ultimate` already names it. In practice that means the rival's windups.
- Urgent notices are never replaced within 1.5 s.
- Memory notices and the new ultimate and power-up events are now urgent.

### Release anchors (`src/ui/avatar/anchors.ts` `RELEASE_ANCHORS`, `Stage.tsx`)

- **Measurement:** I found the centroid of the white-hot flash pixels (alpha > 60, R > 245, G > 215, B > 150) on the casting side of each delivered release image, then checked the positions by eye on a marked sheet.
- **One correction:** clown's automatic centroid landed on the robe, so I set it from the visible quill flash (0.055/0.29).
- **Values used:** ember 0.08/0.18, clown 0.055/0.29, undertaker 0.113/0.394, revenant 0.122/0.311, devil 0.13/0.36.
- **When they apply:** only while the delivered release image is shown. The idle anchors stay for every other pose. Ember's point is mirrored with the sprite. Silhouettes are not cropped.

### Seal recitation and the first Devil loss

- **Seal:** `playSeal` now replaces a line still loading or playing when a new real launch comes in, for example after a counter. Each engine event id is still handled once, so a re-render never repeats it. Cancel on pause, mute, Sound off, Skip/Continue and non-battle screens is unchanged. Impact never speaks.
- **First Devil loss:** `flow.ts` sends the first Devil story loss to the complete `defeat` scene, which plays the corrected film. That screen's `next` is the result with `audioHandled: true`, so the result plays no second death cry or laugh. The death flag and `defeat` are recorded at once. There is no generic death finale before or after it. Repeated losses go to the fast result, and "Watch the town fall" stays available. Other chapters keep the death finale on the first loss (tested).
- **Captions:** the defeat scene's voiced lines are unchanged. The owner's frame review of the replacement film describes the soul claim, the cursed Wayfarer rising with hollow eyes, five distinct figures marching, and townspeople fleeing with Warden Rowan. That review supersedes my batch-2 note ("dark aura only; townsfolk walk"). No new caption claims an anatomical change.

### Tutorial (`src/screens/training/lessons.ts` `lessonFocus`, `lessonDoneText`; `TrainingScreen.tsx`; `BattleView.module.css`)

- **The batch-1 bug:** a fixed `focus` blurred regions the lesson needed, such as the typing echo during counter and cast, and the cards during typo.
- **The fix:** focus is now computed from the live stage. `data-focus-target` lists every target of the current action, and `data-focus-regions` lists every sharp region. For example:
  - counter while typing: cast, typing and lane sharp across primary, typing and stage;
  - curses: curse and typing;
  - final: cast and typing, then the lane while the seal flies;
  - Soulfire: HUD and stage.
- **Highlights:** outlines are drawn inside the target (`outline-offset: -4px`), and arrows sit inside the card or button at 2 px from the top. A parent with `overflow: hidden` (the primary panel) therefore cannot clip them.
- **Start:** Start moves focus to the typing field and sends nothing to the engine.
- **The boss lesson is real practice:**
  - `trainingConfig('boss')` is a slow, nonfatal echo of Grinwick (`TRAINING_BOSS_PLAN`: 30 WPM, 40 Spirit, phase 2 at 70 %, the real Curtain Call rule).
  - One spell triggers the real power-up (Enter), then Curtain Call winds up.
  - The lesson completes only after a real counter, a Soulfire clear, or a landed hit whose film was closed.
  - The done text names what happened (tested on both the hit path and the counter path).
- **Unchanged:** Start, Continue and Retry stay explicit, and the step count still comes from `TRAINING_STEPS`.

## Files

- **New:**
  - `src/battle/RivalHold.tsx` and `.module.css`;
  - `tests/v7-batch3.test.ts` (20 tests).
- **Changed:**
  - engine: `src/shared/engine/{types,balance,battle,modes}.ts`;
  - protocol and server: `src/shared/protocol.ts`, `server/duels.ts`;
  - flow: `src/app/flow.ts`;
  - battle UI: `src/battle/{BattleView.tsx,BattleView.module.css,Hud.tsx,Hud.module.css,Stage.tsx,stripEvent.ts,useBattleScreen.ts,useBattleSession.ts}`;
  - screens: `src/screens/{BattleScreen,DuelSlot,TrainingScreen}.tsx`, `src/screens/training/lessons.ts`;
  - audio: `src/services/audio/{controller,director}.ts`;
  - anchors: `src/ui/avatar/anchors.ts`.
- **Tests adapted to the new behaviour (no assertion weakened):**
  - `tests/controller.ts`: the simulated player presses Continue on a power-up or film after its reaction time.
  - `tests/engine-combat-v3.test.ts`: the phase test now asserts the `powerup` freeze, then confirms.
  - `tests/server.test.ts`: seat names and the fixed look replace the client's name and look; new pace test.
  - `tests/flow.test.ts`: the first Devil loss goes to the defeat scene.
  - `tests/audio.test.ts`: a new real seal launch replaces the old line.

## Checks run (raw files in `v7/raw/`)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 (`v7-b3-01-typecheck.txt`, rerun after the last source edit) |
| Focused tests: all 13 engine files, simulation, v6-casting, v7-batch1/2/3, ui-cards/map/strip, flow, audio-director/voice-fx/audio, server, server-protocol, cinematics, avatar, input, provenance | 502 tests, 502 pass, 0 fail (`v7-b3-02-focused-tests.txt`, command line inside) |
| `npm run verify:provenance` | ok (`v7-b3-03-provenance.txt`) |

- **Failures during development (kept here, all fixed):**
  - The first engine run had 7 failures: the 6 simulation suites stalled because the simulated player never pressed Continue on the new power-up, and the phase test did not expect the freeze. I updated the controller and the test.
  - The next run had 6 failures, for the expected behaviour changes in the server seat names (3), the Devil defeat flow, the duel typo text and the seal replace rule. I updated those tests.
  - One new recharge test had a wrong expectation of its own (it waited past the film); I corrected the test.
- **After the focused run:** one edit came later, to `src/battle/useBattleSession.ts`, so the rAF loop also steps the `ult-hit` film clock. No test imports that file, and the typecheck was rerun after it.
- **The Stop hook record of this session has not been seen by me; no hook pass is claimed.**
- **Not run, by instruction:** the full suite, the build, a server restart, all Chrome suites, and any human testing.

## CLI stdout archive

`v7/raw/cli-v7-batch1.sanitized.log` and `cli-v7-batch2.sanitized.log` are copies of `/tmp/midnight-kiro-v7-batch1.log` and `batch2.log`. The sanitizer replaced home paths and email addresses. Neither file contained any, so both copies are byte-identical to their sources. Neither contains account data.

## Remaining QA before a release pass

- **Chrome suites that must be updated:**
  - Story, practice and controller-driven suites must press Continue on the new power-up and ultimate layers.
  - The tutorial suite reads `data-focus-regions` (renamed from `data-focus-region`) and the real boss lesson.
  - `qa/v4-cinematics.mjs` still expects the v5 seal prefix and `/v4/video/clown.mp4` (left over from batch 2).
  - Duel suites must expect the seat names "East Wayfarer" and "West Wayfarer".
- **Layout and playback are unverified in a browser:**
  - `RivalHold` at 1280x720 (no scroll) and 390 wide (no horizontal overflow);
  - the 8 px rival charge bar inside the 72 px HUD;
  - inside outlines and arrows on every lesson;
  - the hit film playing, pausing with the hold and holding its last frame;
  - focus returning to the typing field after Continue.
- **Balance is a starting point.** Ultimate damage, windups and error rates passed the existing win and loss simulations (the 40/50/60/120-WPM controllers still win every sampled seed, and losses still happen). This is bounded sampling, not human playtesting.
- **Known limits:**
  - While a seal recitation plays, it refuses every reaction, including the rival's death sound on the winning `won` event (batch-2 limit, unchanged).
  - The power-up layer does not repeat the rival's tempo change in the HUD after it closes; the HUD shows the live WPM.
  - Practice rivals err at their chapter's rate whatever the chosen WPM.
- **Owner decisions not taken here:** publication, deployment, recording, licence changes and human testing.
