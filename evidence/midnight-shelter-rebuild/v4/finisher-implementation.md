# V4 finisher, ultimate and death: implementation record

**Author:** Kiro CLI. All repository edits and test runs below are mine.
- I ran **no** browser, Chrome, full build, full suite or server restart.
- Nothing is staged, committed or published.
- I did not edit or delete any existing media, nor anything in `public/v4/` (see "Assets").

Plan followed: [`v4-finisher-plan.md`](../v4-finisher-plan.md).

## Changed and new files

| File | Change |
|---|---|
| `src/shared/engine/balance.ts` | `BALANCE.ultimate.cutinSeconds` 1.2 → **3.0** (the prepared ultimate clip length). No other balance value changed. |
| `tests/engine-ultimate.test.ts` | The timing tests now use 3.0 s:<br>- freeze through 2.9 s, playing again after 3.05 s;<br>- "lasts exactly 3.0 s";<br>- the wave timing;<br>- the bounded `step()` needs three calls. |
| `src/app/flow.ts` | New `Screen` `finale { kind: 'finisher' \| 'death', chapter, mode, next, replay }`. New events `finale-done` and `replay-finale`.<br>- A story `battle-won` records progress **first**, then goes to the finisher, then `result`.<br>- A story `battle-lost` goes to the death finale, then `result`. This replaces the automatic Devil soul-taken scene, so two death cinematics never play in a row; "Watch the town fall" still opens it.<br>- Practice goes straight to `result`.<br>- `replay-finale` (from the gallery or a result) records nothing.<br>- `open` is refused while a finale is showing. |
| `tests/flow.test.ts` | Existing cases updated for the finale step. New suite "v4 finale" (4 tests): once-only, no re-entry from the result, a second `battle-won` is ignored, practice is direct, replays are optional and record nothing, a held key or a key inside 400 ms cannot skip while a pointer skips at once, no `open` from the finale. The trap and loop exploration includes the new events. |
| `src/app/App.tsx` | Renders `FinaleScreen`; `screenKey` includes the finale kind, so the voice is cancelled on exit; browser Back on a finale is `finale-done` (skip). |
| `src/app/sceneMusic.ts` | Finale: music and ambience stop (a duck API is requested, see handoffs). |
| `src/cinematics/manifest.ts` (new) | Pure data:<br>- `FINISHERS` (four bosses, 8 s), `DEATH` (6 s), `ULTIMATE` (3.0 s, tied to `BALANCE.ultimate.cutinSeconds`), and `DUEL_WON`/`DUEL_LOST` (authored only, identity-neutral).<br>- Beats with captions, local-flash flags and existing cue keys; `beatAt` and `wantsVideo`.<br>- **Every clip has `status: 'pending'`**, so no video is requested. |
| `src/cinematics/keys.ts` (new) | Pure finale key rules: Enter or Esc skip, held or early keys ignored, focused buttons handle their own keys, Space pauses, reduced motion steps captions with Enter. |
| `src/cinematics/Finale.tsx`, `Finale.module.css` (new) | The finale screen:<br>- one rAF timeline drives the clip (when delivered), the authored layers and the captions;<br>- authored layers are the boss stress still, occult circle, staff beam, ash motes, soul silhouette, letterbox, a one-time camera punch and a local bloom;<br>- the **live** `WizardSvg` (painted or custom) uses the avatar anchors, the left-staff flip, and pose `cast` during the beam (`panic` in death or a duel loss);<br>- caption region (`role=status`), title card, Continue at the end (nothing advances on a timer);<br>- Skip, Pause and, under reduced motion, Next;<br>- a still-image label whenever no video plays. |
| `src/cinematics/FinaleScreen.tsx` (new) | Flow wrapper: `finale-done`, cue playback with existing keys, `audio.pause`/`resume` with the pause, `cancelVoice` on skip. |
| `src/cinematics/SealStrike.tsx`, `.module.css` (new) | The 650 ms "The seal strikes X." hold on the frozen battle, shown before the finisher. |
| `src/cinematics/DuelFinale.tsx`, `.module.css` (new) | An identity-neutral, inline, non-blocking duel ending ("DUEL WON" / "DUEL LOST"), shown only on the duel result screen after the server's authoritative `end`; it has a Hide button. |
| `src/screens/BattleScreen.tsx` | The terminal report is StrictMode-safe (`sent` ref, re-armable timer). A story seal win shows `SealStrike` for 650 ms, then `battle-won` (click or Enter ends the hold); losses report at once. A pause during the cut-in is allowed and holds the engine. |
| `src/battle/useBattleSession.ts` | Optional `hold` ref: while true the rAF loop does not step the engine. |
| `src/battle/useBattleScreen.ts` | `hold` is true while a pause is wanted during the cut-in; it returns `held`. |
| `src/battle/BattleView.tsx`, `Cutin.tsx`, `Cutin.module.css` | The cut-in follows the engine clock (`left`):<br>- the ultimate clip, when delivered, is synced to the elapsed engine time and paused with `held`;<br>- the live wizard is in front with pose `cast`;<br>- "Resolves in N s" plus an honest still-image note;<br>- "Show still image" only swaps the picture. The engine still holds the full 3.0 s. |
| `src/battle/Stage.tsx`, `Stage.module.css` | A boss phase banner (2 s of engine time when `botMoveView().phaseIndex` changes) and a wider ember staff streak when the launch is the final seal. |
| `src/battle/TypingStrip.tsx`, `.module.css` | A word-commit glint: one gold underline per committed word (keyed by `task.linked`), hidden under reduced motion. |
| `src/screens/DuelSlot.tsx` | One line: `<DuelFinale won={won} />` above the result headline when there is a winner. Nothing else changed. |
| `tests/cinematics.test.ts` (new, 6 tests) | Manifest completeness and durations, ultimate = engine cut-in = 3.0 s, monotonic timelines with captions, flash budget, innocents released / Devil slain / duels with no story rescue, `/v4/video/` paths, pending clips never requested, fallback stills exist, finale key rules. |
| `qa/v4-cinematics.mjs` (new, **not run**) | Real-Chrome checks, listed below. |

The checks in `qa/v4-cinematics.mjs`:
- **A.** A seeded story win: the finisher opens only after the battle's last line is the engine's "final seal arrives"; the media status is honest; the live custom avatar is drawn; the pose is `cast` during the beam; Space pauses; a held Enter skips once to the won result.
- **A, countered seal.** Reported as **NOT REACHED** if the seeded run never shows a countered seal. It is not claimed.
- **B.** A real story loss leads to the death finale with the live avatar; Skip goes to the lost result with Retry focused; Retry goes to the briefing.
- **C.** Training Soulfire lesson: pausing during the cut-in holds `data-cutin-left`, and the total wall time is at least 3.0 s plus the pause.
- **D.** Reduced motion: a still and no `<video>`; every caption can be stepped with Enter; the title appears.

## State coverage matrix (battle and story states, and what plays)

| State | Visual (native SVG/CSS unless stated) | Blocking? | Source |
|---|---|---|---|
| idle | Stage figures, lane, route line (18 px) | no | `Stage.tsx` |
| choose | Engraved cards deal in (translate only), hover/focus lift, rarity frames | no | `Hand.tsx`, `cards/*` |
| typing | Parchment incantation, next-letter block, typed moss ink, wrong letters on oxblood, cues (WRONG KEY / FIX THE WORD / START AGAIN) | no | `CastPanel.tsx`, `Incantation`, `TypingStrip.tsx` |
| word commit | One gold underline glint per committed word (**new**) | no | `TypingStrip.tsx` |
| launch | Gold staff streak and ember sparks at the staff anchor, lane end flare; the boss gets a red streak at its hand | no | `Stage.tsx`, `Lane.tsx`, `fx/*` |
| travel | Lane tokens with the card motif or rival chevron, source, damage and ETA; LETHAL / FINISHING tags | no | `Lane.tsx` |
| impact / hurt | Shards at the chest anchor, recoil, "−N", health-bar pulse and trail; panic pose | no | `Stage.tsx`, `Meter.tsx`, `wizardPose` |
| counter | Clash star at the engine `pos`, "CLASH −removed" | no | `Lane.tsx`, `fx/Fx.tsx` |
| curse | Curse panel (DEFEND sigil, timer, order or pad, START AGAIN) | no (gameplay) | `CursePanel.tsx` |
| boss phase | Phase banner for 2 s (**new**), "Phase n/m" in the HUD | no | `Stage.tsx`, `Hud.tsx` |
| ultimate | Cut-in for **exactly the engine's 3.0 s freeze**: ultimate clip when delivered (pending now, so the authored ring), live wizard pose `cast`; pause holds engine and clip together | yes (engine freeze) | `Cutin.tsx`, `useBattleSession` hold |
| seal | Accuracy-gate status, seal-in-flight line, wider ember streak at seal launch (**new**), double-ruled lane token | no | `Stage.tsx`, `Lane.tsx` |
| win (story) | "The seal strikes" hold (650 ms, frozen battle), then the **finisher**: clip when delivered (pending now, so the still-image finale), live avatar, circle, beam, ashes, release or slaying, title | finale screen (skippable) | `SealStrike.tsx`, `Finale.tsx` |
| death (story) | **Death finale**: clip when delivered (pending now, so the soul-taken still fallback), live avatar in panic then ashen, the claimed soul | finale screen (skippable) | `Finale.tsx` |
| duel end | Identity-neutral inline banner after the server's `end` | no | `DuelFinale.tsx` |
| practice end | Direct result. `replay-finale` is available in the flow; the button is a handoff | no | `flow.ts` |

**Rules that apply to every state:**
- Videos are used only for the ultimate, the finisher and death.
- Frequent states use native SVG or CSS only.
- Each finale has at most 2 local blooms (unit-tested), and nothing flashes the full screen.
- Reduced motion shows stills with the same captions stepped by hand. The ultimate under reduced motion uses the static card for the same engine 3.0 s.

## Assets: honest status

**The manifest (`src/cinematics/manifest.ts`) has every clip as `status: 'pending'`**, at the planned names:
- `/v4/video/finisher-{clown,undertaker,revenant,devil}.mp4` and `.webp`
- `/v4/video/death-ritual.mp4` and `.webp`
- `/v4/video/ultimate-soulfire.mp4` and `.webp`

The UI therefore requests no video and shows the authored still-image finale with the label "Still-image finale: the video is not delivered yet." Fallback stills are existing originals, unchanged:
- `/video/<boss>-release.webp` for the three innocents
- `/video/town-dawn.webp` for the Devil
- `/video/soul-taken.webp` for death
- the boss stress art

**Observed but not integrated.** While I was working, files appeared in `public/v4/video/`. I did not write them, and **delivery paths were not sent to me**, so I have **not** wired them or claimed them. ffprobe (read-only):

| File | Codec | Size | Duration | SHA-256 (first 16 hex) |
|---|---|---|---|---|
| `clown.mp4` | H.264 | 1344×768 | 8.0 s | `ada8d6fa8614db33` |
| `undertaker.mp4` | H.264 | 1344×768 | 8.0 s | `fa8b4452868ba69c` |
| `revenant.mp4` | H.264 | 1344×768 | 8.0 s | `3e82122d3c9681c6` |
| `devil.mp4` | H.264 | 1344×768 | 8.0 s | `2fd16eab9510dc98` |
| `death.mp4` | H.264 | 1344×768 | 6.0 s | `66a026d6de9ff4fc` |
| `ultimate.mp4` | H.264 | 1344×768 | 3.0 s | `eac28a9ee7f08f52` |

Each has a `.webp` poster beside it.

**Also present:** six **0-byte files with command-line names**, such as `" -ss 0.48 -i clown.mp4 -ss 2.8 -i clown.mp4 …"`. They look like a mis-quoted ffmpeg contact-sheet command. I left them untouched: not mine, and deleting needs the owner. They would be copied into `dist/` by a build.

**Integration, once root or the orchestrator confirms these are the delivered clips:**
1. Either rename them to the manifest names, or change the six `video`/`poster` paths in `manifest.ts`.
2. Set `status: 'delivered'`.
3. Record full SHA-256 hashes and provenance in `evidence/midnight-shelter-rebuild/v4/`.
4. Remove the 0-byte files (owner decision).

The layers, timeline and QA need no other change.

## Tests (focused Node only)

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `v4/raw/v4-finisher-typecheck.txt` |
| `node --check qa/v4-cinematics.mjs` | syntax ok | same file |
| `node --experimental-strip-types --test tests/cinematics.test.ts tests/flow.test.ts tests/ui-cards.test.ts tests/ui-strip.test.ts tests/engine-*.test.ts tests/simulation.test.ts tests/input.test.ts` | **227 tests, 227 pass, 0 fail** | `v4/raw/v4-finisher-focused-tests.txt` |

The engine tests ran because the cut-in length changed. Simulations still pass with the 3.0 s freeze.

**Not run:** the full `npm test`, the build, any browser or Chrome QA, the server.

## Handoffs and API requests

| To | Request |
|---|---|
| **Audio** (controller and director owner) | 1. A `cancelCues()` or `stopEffects()` call, so Skip and leaving cut finale cues; today only voices can be cancelled.<br>2. `duckMusic(on)` for the finale, instead of stopping music.<br>3. Original finale cue keys (`finisher-seal`, `-charge`, `-beam`, `-shatter`, `-release`, `-devil-burn`, `death-claim`, `ultimate-surge`). The manifest uses existing keys (`hit`, `curse`, `cast`, `counter`, `victory`, `celebration`, `defeat`) until those exist.<br>4. The death cry and laugh policy: `Result.tsx` still plays them after the death finale. Confirm whether they should move into the death finale. |
| **Root** (QA, Gallery, Result, docs) | - Run `qa/v4-cinematics.mjs` serially.<br>- Update the QA expectations that assumed result-after-win, result-after-loss, or the automatic Devil soul-taken scene (`story-wins`, `loss-retry`, `first-use` battle end, `feedback`, `layout`). The finale now sits in between; use `[data-action=finale-skip]` or Enter.<br>- Optional buttons: "Watch the finisher" on a won Practice result and in the Gallery, sending `{ type: 'replay-finale', kind, chapter }`.<br>- Requirements text for the finale and the 3.0 s cut-in. |
| **Orchestrator / media** | Confirm the delivered clip paths and hashes (see "Assets"), and decide on the 0-byte files. |
| **Engine / server** | Nothing needed. The duel uses the server's `end` only; the client decides no winner and blocks nothing during play. |

## Limits

- Nothing here is browser-verified.
- The finale geometry (beam from the staff anchor to the boss chest) is calculated, not measured.
- With a delivered clip, the authored boss still is hidden. The clip is expected to show the boss, and the circle, beam and ashes are drawn on top.
- Bot runs are a software controller, not human play.

## Integration round: delivered assets, audio contract, first/repeat death policy, PvP

**Author:** Kiro CLI. I ran no browser, build, server or full suite. I did not touch or rename the 12 assets.

### Assets: DELIVERED and wired

The manifest (`src/cinematics/manifest.ts`) now uses the **actual** names with `status: 'delivered'`. The full SHA-256 of each mp4 and webp is in `ClipAsset.sha256`, copied from `v4/finisher-assets.sha256`. A unit test re-hashes the files in `public/` and checks them against that record.

| Clip | Paths | Length |
|---|---|---|
| Finisher ×4 | `/v4/video/{clown,undertaker,revenant,devil}.{mp4,webp}` | 8 s each |
| Death | `/v4/video/death.{mp4,webp}` | 6 s |
| Ultimate | `/v4/video/ultimate.{mp4,webp}` | 3.000 s (72 frames) |

**Provenance** (prompts, task and version ids, processing) is in `v4/finisher-assets.json` and `.md`, from the separate asset worker.

**My frame check:** I viewed one contact sheet (`death-contact.jpg`) only. It shows the horned contract-maker drawing a soul-flame along chains; the left area is room interior with no player figure. This is not playback review.

**Policy note:** the death clip shows the horned contract-maker as the claimant. Root decided to reuse this clip for PvP, so in a duel the claimant figure is still visible, though no slaying or rescue beat is shown. **Root decision recorded; it may need review.**

### Changed this round

| File | Change |
|---|---|
| `src/cinematics/manifest.ts` | Actual paths, `delivered` status and hashes. `CUE` holds the confirmed existing keys. Death and duel beats have no cues (vocals come from the reaction API). Duel endings are now 6 s on the neutral death clip, with `{name}` captions. New `ULTIMATE_CLIP_SECONDS = 3.0`, `stillOf()` and `withName()`. |
| `src/app/flow.ts` | `deathFlag(chapter)` = `finale-death-<chapter>` in `seenScenes`: the first real story loss of a chapter plays the death finale, and later losses go to a fast result. `result.audioHandled` is set by `finale-done`. Practice always gives a direct result. |
| `src/app/sceneMusic.ts` | The finale keeps the chapter's boss score, ducked by `setCinematicDuck`. |
| `src/cinematics/Finale.tsx` | `data-outcome` added. The drawn subject's name is a prop (the duel draws the defeated wizard). `onVocals` runs once per mount and is cancelled in cleanup, so it is StrictMode-safe. `play()` errors other than `AbortError` fall back to the poster with an honest label. Seek on `loadedmetadata`. The delivered poster is the still. |
| `src/cinematics/FinaleScreen.tsx` | Cinematic duck on and off. `cancelCues()` and `cancelVoice()` on done, skip and unmount. The death finale plays `reaction(player, 'death', () => reaction(boss, 'laugh'))`. |
| `src/cinematics/audioPlan.ts` (new) | `playerActor()`, and `resultAudio()`: none after a finale, otherwise a win cue or death-then-laugh. |
| `src/cinematics/duel.ts` (new) | `duelFinaleKind(end)`: a finale only for `reason 'seal'` with a winner. |
| `src/cinematics/DuelFinaleView.tsx` (new) | The PvP finale over the neutral clip, drawing the defeated wizard and their name. Cinematic duck. Only the loser's own death reaction plays (the opponent's voice is not in the payload). |
| `DuelFinale.tsx` / `.css` | **Removed.** These were my earlier inline banner, now replaced. |
| `src/screens/DuelSlot.tsx` | The result screen shows `DuelFinaleView` once per server `end` (when `duelFinaleKind` gives a kind), then the plain result. Nothing else changed. |
| `src/screens/Result.tsx` | Narrow, audio entry and one button only; the story copy is unchanged. The audio follows `resultAudio`, so it stays quiet after a finale, and the old spoken `playVoiceSequence` death and laugh is replaced by the reaction pair. New `[data-action=replay-death]` on lost results. |
| `src/battle/Cutin.tsx` | Delivered clip seeked to engine elapsed time, including on load. Poster plus honest label on error or a refused play. It unmounts with the engine cut-in, as before. |
| `src/battle/useBattleScreen.ts` | A pause during the cut-in also pauses audio. |
| `tests/cinematics.test.ts`, `tests/flow.test.ts` | New and updated tests, listed below. |
| `qa/v4-cinematics.mjs` | Checks for `data-outcome`, the delivered clip (`video[src="/v4/video/clown.mp4"]`, or honest `failed`), first death then repeat fast result, `replay-death`, and the ultimate media status. PvP is marked **not covered** (needs two browser contexts). **Not run.** |

New and updated tests:
- the delivered names and hashes;
- `ULTIMATE_CLIP_SECONDS` = cut-in = 3.0;
- the cue keys;
- strict PvP reason routing (`opponent-left`, `idle`, others give null);
- duel captions never say "Your wizard";
- result audio plan;
- first versus repeated death per chapter;
- the flag surviving `validateProfile`;
- Replay the death returns quietly;
- practice always fast;
- a story win followed by a quiet result.

### State coverage (update)

Unchanged from the matrix above, except:
- the finisher, death and ultimate now play **delivered video**;
- death plays automatically only on the first loss per chapter;
- the duel end is a 6 s neutral finale after a server `seal` result.

Frequent states stay native SVG/CSS and never block. Skipping a finale changes only what is shown; the engine outcome and progress were already recorded.

### Tests (Node only)

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | **exit 1, one error outside my ownership**: `tests/storage.test.ts(151,35) TS2353 'wizard' does not exist in type 'Wizard'`. That is the root/storage owner's test; I did not edit it. No error in my files. | `v4/raw/v4-integration-typecheck.txt` |
| `node --check qa/v4-cinematics.mjs` | ok | same file |
| `node --experimental-strip-types --test tests/cinematics.test.ts tests/flow.test.ts tests/ui-cards.test.ts tests/ui-strip.test.ts tests/engine-*.test.ts tests/simulation.test.ts tests/input.test.ts` | **236 tests, 236 pass** | `v4/raw/v4-integration-focused-tests.txt` |

### Readiness and remaining items

**My source is frozen and ready for root's serialized QA.**

| Owner | Item |
|---|---|
| Root | Fix `tests/storage.test.ts:151` (blocks a clean typecheck). |
| Root QA | Old QA assumed a direct result after a story win or loss. They need the finale step (Enter or `finale-skip`) and the first versus repeat death rule (a repeated loss now goes straight to the result). |
| Root | Gallery "Replay" buttons (`replay-finale`). |
| Root, policy | Reusing the death clip (with the contract-maker visible) for PvP. |
| Root, server, privacy | PvP opponent vocals would need the opponent's voice id in the payload. |

No human playback or listening claims are made.
