# v4 audio: implementation and API contract (Kiro CLI, QA/audio session)

**Status:** the source and API are done, and the focused Node tests pass. **All v4 media are still pending**: no file exists yet in `public/audio/voices-v4/` or `public/audio/reactions-v4/`. Until they arrive:
- Story lines fall back to the baseline files.
- Reactions are skipped silently while the effects still play.

Nothing about v4 media is claimed as done. `qa/v4-audio.mjs` is **not written yet** (planned after the media or a frozen UI contract).

## Counts (derived from code, provisional until media are final)
- **Story voices (v4): 25 keys**, `STORY_VOICE_KEYS` in `src/services/audio/storyVoices.ts`, derived from `content/story.json` for both wizard voices. Files go to `/audio/voices-v4/<key>.m4a`. The spoken text equals the frozen displayed line; see `v4-voice-plan.md` for the text of each key.
- **Nonverbal reactions: 54 files**, `REACTION_FILES` in `src/services/audio/reactions.ts`.
  - 6 actors: `player-ember`, `player-ash`, `clown`, `undertaker`, `revenant`, `devil`.
  - 9 takes each: 3 `cast`, 2 `hurt`, 2 `laugh`, 1 `ultimate`, 1 `death`.
  - Path: `/audio/reactions-v4/<actor>-<kind>-<nn>.m4a`, for example `clown-cast-01.m4a`.
- **Not regenerated:** the old 10 spoken battle barks (`player-*-{cast,hurt,ultimate}`, `<boss>-attack`). The director no longer emits them, nor the memory, defy or ultimate barks.
- **Baselines immutable:** the 39 baseline voices, the 101 baseline files and the 22 v3 additions are unchanged. `content/voices.json` is unchanged, because `tests/content.test.ts` relies on its 39-key baseline catalog.

## Previews already generated (orchestrator; probed read-only)
MiniMax `generate_speech:seed-audio-1.0`, project `p_411d7fb9039494767da791b0`, composition `cmp_aa5685c90fe4`. Probed with `ffprobe` and `ffmpeg astats`; not copied into the app yet.

| Use | File (`…/store/`) | Task | Format | Duration | Peak | RMS | Decode errors |
|---|---|---|---|---|---|---|---|
| `player-ember-promise` | `ver_685739158d0b.wav` | `tsk_20c6826a0f0b` | PCM 16-bit, 44.1 kHz, stereo | 8.68 s | −7.3 dBFS | −25.5 dB | 0 |
| `devil-taunt` | `ver_852f179c9c87.wav` | `tsk_2b77712430f0` | PCM 16-bit, 44.1 kHz, stereo | 12.60 s | −8.2 dBFS | −30.4 dB | 0 |
| `clown-cast-01` | `ver_a4895b4f6e50.wav` | `tsk_5e6b17b10a25` | PCM 16-bit, 44.1 kHz, stereo | 1.78 s | −16.0 dBFS | −32.0 dB | 0 |

None are clipped (flat factor 0). No listening approval is claimed. The ASR text check is the orchestrator's.

## API contract (for the UI owner)
From `src/services/audio/controller.ts` (`AudioController`); the types are also exported from `src/services/audio/reactions.ts`.

```ts
type ReactionActor = 'player-ember' | 'player-ash' | 'clown' | 'undertaker' | 'revenant' | 'devil';
type ReactionKind = 'cast' | 'hurt' | 'laugh' | 'ultimate' | 'death';
audio.reaction(actor: ReactionActor, kind: ReactionKind, then?: () => void, opts?: { cooldownMs?: number }): boolean;
audio.cancelCues(): void;
```

**`reaction` returns false (nothing plays) when:**
- sound is off, paused or muted;
- a **story line** is loading or playing (story always wins; `playVoice` also stops a running reaction);
- a reaction of equal or higher priority is playing or loading;
- `opts.cooldownMs` for this actor and kind has not passed.

**`reaction` behaviour once it starts:**
- **Priority:** `hurt`, `ultimate` and `death` = 3; `cast` = 2; `laugh` = 1. A higher one pre-empts a lower one.
- **Take choice:** anti-repeat, so the same actor and kind never repeats the previous take.
- **Missing file:** skipped silently. There is never a speech fallback.
- **Late start:** dropped after 450 ms.
- **`then`:** runs only when this take ends naturally.
- **Stopped by:** `cancelVoice()`, `pause()`, mute and `disable()`.

**Result screen** (UI swap, not done by me): replace `playVoiceSequence([\`player-${voice}-death\`, \`${boss}-laugh\`])` with:
```ts
app.audio.reaction(voice === 'ash' ? 'player-ash' : 'player-ember', 'death', () => app.audio.reaction(c.boss, 'laugh'));
```
Leaving the screen already calls `cancelVoice()`, which ends the chain.

**`cancelCues()`:**
- Stops every playing one-shot effect (`playCue`) and invalidates every effect still loading.
- Music, ambience, story voice and reactions are untouched, and no bus is reset.
- Use it for a finisher skip or a screen exit.

**Director (`actionsFor`, back compatible):** reactions are sent as the existing `bark` action with key `nv:<actor>:<kind>`. `audio.bark()` routes these keys to `reaction()` with the cooldown, so the current call sites in `useBattleScreen.ts` and `DuelSlot.tsx` need **no change**. There is no `voice` action from battles any more.

| Event | Effect | Reaction (cooldown) |
|---|---|---|
| `launch` side a | `sfx/player-attack` | your `cast` (6 s) |
| `launch` side b (boss) | `sfx/<boss>-attack` | boss `cast` (6 s) |
| `impact` with amount > 0 on you | `sfx/player-hit` | your `hurt` (2.5 s) |
| `impact` with amount > 0 on the boss | `sfx/<boss>-hit` | boss `hurt` (2.5 s) |
| `impact` with amount 0 | silent | none |
| `counter` | `counter` | none |
| `curse`, `jinx` | `curse` | none |
| `curse-failed` (on you) | `hit` | boss `laugh` (9 s) |
| `curse-broken` (yours) | none | your `laugh` (9 s) |
| `typo` (yours) | none | boss `laugh` (9 s); typing itself is silent |
| `phase` | none | boss `laugh` (9 s) |
| `stagger` | none | boss `hurt` (2.5 s) |
| SOULFIRE, side a | `ultimate` | your `ultimate` |
| SOULFIRE, other side | `ultimate` | none |
| `won` by you | none | boss `death` |
| `lost` | left to Result | |
| `cast`, `memory` and other events | silent | none |

**Unknown duel opponent** (`foe: 'wizard'`): their events produce effects only. Your own events still use your local profile actor.

**Story voices:** `playVoice(key)` for one of the 25 story keys tries `/audio/voices-v4/<key>.m4a`, then the baseline `/audio/voices/<key>.m4a`. Other keys, such as old laughs or barks, load only the baseline file, as before.

**Unchanged:** mute, master, ducking, pause and resume, the bark cooldowns for legacy spoken keys, the SFX mapping and its generic fallback.

## Checks that ran
- `npx tsc --noEmit`: exit 0.
- `node --experimental-strip-types --test --test-reporter=spec tests/audio.test.ts tests/audio-director.test.ts tests/avatar.test.ts tests/media-additions.test.ts`: **88 tests, 88 pass, 0 fail, 0 skipped**. Raw output: `raw/v4-audio-focused-tests-20261203T2230.txt`.
- **New regressions cover:**
  - reaction priority and pre-emption, including while loading;
  - story dialogue protection (loading and playing);
  - anti-repeat;
  - sparse cooldown through the `nv:` bark path, per actor;
  - a missing take skipped with only the reaction URL tried;
  - mute, pause, `cancelVoice` and sound off;
  - the late-start guard;
  - the Result death-then-laugh chain;
  - `cancelCues` (playing stopped, the pending-load race, other buses untouched, an ended cue forgotten);
  - v4 story path, baseline fallback, and baseline-only for non-story keys;
  - director: no spoken battle line in any context, zero impact silent, an unknown duel opponent gives effects only, all 4 bosses and both players.
- **Not run:** Chrome, build, full suite, server.

## Pending
- **Media (orchestrator):** 25 story files and 54 reactions. Then I convert or copy them, write `media-voices-v4.sha256` and its provenance, and add no-skip existence tests.
- **UI owner:** the Result swap above. `cancelCues()` at the finisher skip or exit, if wanted.
- **Me, after media:** `qa/v4-audio.mjs`, for root's serialized browser run.

## Update: `setCinematicDuck(active)` (for the UI Finale)

```ts
audio.setCinematicDuck(active: boolean): void
```

- **`true`:** holds the music bus at **35 % (`DUCK_LEVEL`) of the configured music level**.
- **`false`:** restores the full level, **unless a story voice still holds the dialogue duck**.
- **Combining:** `voiceDuck OR cinematicDuck`, never multiplied, so an overlap is still 35 %, not 12 %.
- **Music keeps playing:** there is no stop or fade-out.
- **Volume:** a music-volume change while ducked becomes 35 % of the new level. Master and mute work as before.
- **Pause and resume:** keep the state.
- **`disable()`** (Sound off) clears it. A request made while sound is off is remembered and applies on `enable()`.
- **Reactions** do not duck, and neither they nor `cancelCues()` change it.
- **Status:** `status().cinematicDuck` reports it; `status().ducked` still means the dialogue duck only.
- **UI contract:** call `true` on Finale mount and `false` on skip, exit or unmount. UI owns the call sites; I did not touch them.

**Tests:** `node --experimental-strip-types --test --test-reporter=spec tests/audio.test.ts tests/audio-director.test.ts`: **78 tests, 78 pass, 0 fail, 0 skipped**. The new `setCinematicDuck()` block covers:
- hold and restore with the music not stopped;
- overlap with dialogue (a single duck; `false` during the voice keeps it; the voice ending does not lift the cinematic duck);
- a volume change while ducked, plus master and mute;
- pause and resume;
- sound-off reset and a request held from before sound was on;
- reactions and `cancelCues` leaving it unchanged.

Raw output: `raw/v4-cinematic-duck-tests-20261203T2300.txt`.

**`npx tsc --noEmit`** reports one error, **outside my files**: `tests/storage.test.ts(151,35): 'wizard' does not exist in type 'Wizard'`. That file belongs to the profile/UI owner and appears to be mid-change. My files type-check clean.

## Nonverbal progress (read-only note, nothing processed this pass)
- The first two 9-reaction sheets were rejected (`v4-nonverbal-sheet-check.md`) and were not shipped.
- The orchestrator now generates isolated takes. For example, cast task `tsk_24cf57aabab4` returned 3 versions: `ver_9a9a54b1c5b1.wav` 1.6 s, `ver_e352d137dc71.wav` 2.5 s, `ver_1296c6324a22.wav` 1.28 s. 29 more category jobs are queued, for 54 takes in all.
- Story: the new Devil taunt source is `ver_b192d8b2f27a`; the old preview is an identity reference only.
- I have processed none of these yet.
