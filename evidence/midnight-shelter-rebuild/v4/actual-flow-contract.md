# v4 actual flow contract (updated after the asset, audio and policy integration)

**Author:** Kiro CLI (UI/finale owner). I rewrote this file from the current source after the integration. Nothing here has been checked in a browser.

**Source read:**
- `src/app/flow.ts`, `src/app/App.tsx`, `src/app/sceneMusic.ts`
- `src/cinematics/{manifest,keys,duel,audioPlan}.ts` and `src/cinematics/{Finale,FinaleScreen,DuelFinaleView,SealStrike}.tsx`
- `src/battle/Cutin.tsx`, `useBattleScreen.ts`, `useBattleSession.ts`
- `src/screens/{BattleScreen,Result,DuelSlot}.tsx`

## Flow (reduceFlow)

| Event | Result |
|---|---|
| Story win (`battle-won`, mode `story`) | `completed` is recorded **in this transition** (once; no duplicate). Then `finale{kind:'finisher', replay:false}`, then on `finale-done` the result `{outcome:'won', audioHandled:true}`. Only the engine's real `won` produces `battle-won` (`BattleScreen` reports once, StrictMode-safe). A 650 ms `[data-seal-strike]` hold on the frozen battle comes first; click or Enter ends it. |
| Story loss, **first** for that chapter | `seenScenes` gains `finale-death-<chapter>` (for example `finale-death-miso`) in this transition. Then `finale{kind:'death'}`, then on `finale-done` the result `{outcome:'lost', audioHandled:true}`. The flag survives `validateProfile` (unit-tested) and so persists across a reload. |
| Story loss, **repeated** for that chapter | Straight to the result `{outcome:'lost'}` with no `audioHandled`. The panel offers `[data-action=replay-death]`. |
| Practice win or loss | Always straight to the result. No flag, no finale. |
| `finale-done` | Skip, Continue, or Back (`popstate`, origin `system`). Goes to `next`; a result `next` gets `audioHandled: true`. Nothing advances on a timer. |
| `replay-finale {kind, chapter}` | Only from `gallery` or `result`. Sets `replay:true`, records nothing, and returns to the calling screen (`audioHandled: true` when that screen is a result). |
| `retry` | Story goes straight to `briefing`, practice straight to `battle`. Never a cinematic. |
| `watch-defeat` | Unchanged: an optional replay of the original soul-taken scene on a Devil story loss. It no longer plays automatically; the new death finale replaces it. |
| `open` | Ignored while on `finale`. |

## Selectors

**Finale root** (`[data-screen-name="finale"]`, a `<section>`):

| Attribute | Values |
|---|---|
| `data-finale-kind` | `finisher` \| `death` \| `duel-won` \| `duel-lost` |
| `data-finale-id` | `finisher-{clown,undertaker,revenant,devil}`, `death`, `duel-won`, `duel-lost` |
| `data-outcome` | `won` \| `lost` (**new**), from the player's perspective and the real result: story flow, or the duel server's `end` |
| `data-beat` | finisher: `seal, circle, beam, shatter, release` (Devil: `slay`), `title`. Death: `falter, circle, claim, ash, title`. Duel won: `seal, circle, claim, title`. Duel lost: `falter, circle, claim, title`. |
| `data-paused` | `true`/`false` |
| `data-ended` | `true`/`false` |
| `data-media` | `video`/`still` |
| `data-media-status` | `delivered` \| `failed` \| `pending` \| `authored` (all six clips are `delivered` now) |
| `data-elapsed` | 1 decimal |

**Inside the finale:**
- `[data-caption]` (`role=status`) and `[data-finale-title]`, the latter only when ended.
- `[data-still-label]`, only when no video plays.
- `[data-layer=wizard]` contains the live `WizardSvg` (`data-avatar=painted|custom`, `data-pose`).

**Finale actions (unchanged):**
- `[data-action=finale-skip]`, which becomes `finale-continue` on the same element once ended.
- `[data-action=finale-pause]`, not shown with reduced motion.
- `[data-action=finale-next]`, reduced motion only, until ended.

**Result:** `[data-outcome]`, `[data-action=retry]`, `result-continue`, **new** `[data-action=replay-death]` (on every lost result), and `watch-defeat` (Devil, story).

**Duel:**
- The app wrapper stays `[data-screen=duel]`. The inner finale has `data-finale-kind=duel-won|duel-lost` and `data-outcome=won|lost`, with the same controls.
- After Skip or Continue, the plain duel result shows (`[data-duel-result]`, `duel-rematch`, `duel-back`).

**Cut-in** (`[data-region=cutin]`): `data-media` (`video`|`still`), `data-media-status` (`delivered`|`failed`), `data-paused`, `data-cutin-left` (1 decimal; story, practice and training only), `[data-cutin-status]`, `[data-action=cutin-still]`.

## PvP routing (strict)

- `duelFinaleKind(end)` returns a kind **only** when `end.reason === 'seal'` and `end.winner !== null`. The actual enum is `EndReason = 'seal' | 'opponent-left' | 'idle'`; a closed room (`t:'closed'`) never reaches it. It returns `duel-won` if `winner === you`, else `duel-lost`.
- It is shown once per server `end` object, from the result screen only, after the match is over. The client decides nothing and blocks nothing during play.
- Both sides use the neutral `death.mp4`, with the **defeated** wizard's live avatar and name. The winner sees "RIVAL SEALED" with the rival avatar and name; the loser sees "SOUL CLAIMED" with their own.
- There is no story character, no rescue and no slaying beat.
- Vocals: the loser hears their own death reaction. The opponent's voice is not in the duel payload, so no opponent sound is played.

## Timelines and media

| Finale | Clip | Duration | Beats (s) |
|---|---|---|---|
| finisher ×4 | `/v4/video/{clown,undertaker,revenant,devil}.mp4` (+ `.webp`) | 8 | 0, 0.8, 2.2, 3.8, 5.4, 7.2 |
| death | `/v4/video/death.mp4` | 6 | 0, 1.2, 2.6, 4.0, 5.0 |
| duel-won / duel-lost | `/v4/video/death.mp4` | 6 | 0, 1.2, 2.6, 5.0 |
| ultimate cut-in | `/v4/video/ultimate.mp4` | **3.0**, which equals `BALANCE.ultimate.cutinSeconds` | follows the engine `cutin.left` |

How media behaves:
- With reduced motion, or a failed or refused `play()` (anything but `AbortError`), the delivered poster `.webp` is shown with an honest label. The timeline, captions and controls keep working.
- The cut-in is mounted only while the engine phase is `cutin`. It seeks to the engine's elapsed time, including on `loadedmetadata`, and never starts from 0 or loops.
- A pause during the cut-in holds engine, clip and audio together. "Show still image" cannot shorten the freeze.

## Keys

- **Flow guard:** 400 ms after any key or system transition; key `repeat` is dropped; pointer events are never delayed.
- **Finale:**
  - Enter or Esc skips, ignored with `repeat` or in the first 400 ms.
  - Under reduced motion, Enter steps through the captions, then finishes; Esc skips.
  - Space pauses and resumes (not on repeat, not with reduced motion).
  - A focused button handles its own Enter and Space.
  - An open dialog blocks finale keys.
  - Back skips.

## Audio (actual frozen API)

- **Duck:** `setCinematicDuck(true)` while a finale is mounted. It is released on done, skip, exit and unmount. The chapter score keeps playing under it (`sceneMusic`: finale gives the boss music).
- **Cues:** beat cues use the existing keys only (`sfx/player-attack`, `ultimate`, `counter`, `victory`, `sfx/devil-hit`). Skip and exit call `cancelCues()`.
- **Story death:** `reaction(player-<voice>, 'death', () => reaction(<boss>, 'laugh'))`. The callback runs only if the death cry finishes naturally, and `cancelVoice()` on skip, exit or StrictMode cleanup drops it.
- **Result:**
  - With `audioHandled`, the result plays nothing.
  - Without it (practice, or a repeated story loss): a win plays its victory or celebration cue; a loss plays the `defeat` cue, then the same death-then-laugh reaction pair.
- **Pause:** the finale's Space calls `audio.pause()`/`resume()`. A battle pause during the cut-in pauses audio too.
