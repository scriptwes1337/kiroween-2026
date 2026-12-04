# v4 voice effects (real-time, voice-only reverb)

Date: 2026-12-03. Author: Kiro CLI (QA/audio session). Raw output: `raw/v4-voice-effects-20261203T153627Z.txt`.

## What changed

| File | Change |
|---|---|
| `midnight-shelter-kiro/src/services/audio/voiceEffects.ts` | New. Profiles, profile lookup, synthetic impulse response, wet chain build and kill. |
| `midnight-shelter-kiro/src/services/audio/controller.ts` | Story voices (`playVoice`, `playVoiceNext`) and reactions (`reaction`) start through `startVoiceSource`, which adds the wet send. Tail lifecycle (`releaseFx`, `fadeKill`, `killAllFx`). `AudioStatus.voiceFx` (count of live wet chains). Public switch `audio.voiceEffects` (default `true`). |
| `midnight-shelter-kiro/tests/audio-voice-fx.test.ts` | New focused unit tests (fake WebAudio context). |
| `midnight-shelter-kiro/qa/v4-audio.mjs` | Native graph-observation checks added. Not run. |

Music, ambience and effect cues still use `startSource` and get no wet send. No pitch, playback-rate or asset processing was added.

## Runtime profiles (exact values, `VOICE_PROFILES`)

| Profile | Used for | Wet send | Pre-delay | Wet low-pass | IR length | IR decay power |
|---|---|---|---|---|---|---|
| player | `player-*` story keys and Ember/Ash reactions | 0.12 | 8 ms | 6000 Hz | 0.6 s | 3.2 |
| warden | `warden*` story keys | 0.10 | 12 ms | 5000 Hz | 0.8 s | 3.0 |
| enemy | `clown`, `undertaker`, `revenant`, `devil` story keys and reactions | 0.20 | 25 ms | 2800 Hz | 1.6 s | 2.4 |

Any other key gets no wet send (dry only). The impulse response is stereo noise with a `(1 - t/len)^power` envelope from a fixed xorshift seed, so it is deterministic. It is built once per context and profile and the convolver uses `normalize = true`. The dry gain stays at 1 for every profile.

## Routing

```
source -> line gain ----------------------------------------------> voice bus -> master -> compressor -> out
               \-> send gain -> delay (pre-delay) -> low-pass -> convolver -> wet gain -/
```

The wet chain hangs off the same per-line gain as the dry path and returns to the same voice bus. Voice volume, the dialogue duck, the cinematic duck, mute and master therefore apply to the tail exactly as to the dry line.

## Dry source preservation

- No asset file was read for writing, re-encoded or replaced. The effect exists only in the live WebAudio graph.
- Manifests re-verified with `shasum -a 256 -c` from `midnight-shelter-kiro/public/`: `media-manifest.sha256` 101 OK, `media-additions.sha256` 22 OK, `media-voices-v4.sha256` 79 OK, 0 not OK. No manifest or provenance file was edited.

## Fallback

The line plays dry (no error, same callbacks) when any of these hold:
- the context has no `createConvolver`, `createBiquadFilter` or `createBuffer`;
- building the chain throws;
- `audio.voiceEffects = false`.

Without WebAudio at all, sound stays off as before.

## Lifecycle

- Natural end of the dry line: the completion callback runs at the dry `onended`, once. The tail rings for `preDelay + irSeconds + 0.1 s`, then every node is disconnected.
- A new story line or reaction: any still-ringing tail fades out (`setTargetAtTime(0, now, 0.015)`) and is disconnected after 100 ms. Tails never stack.
- Explicit cancel, mute, pause and sound off: the wet gain is set to 0 and every node is disconnected at once (`cancelVoice` calls `cancelReaction` and `killAllFx`; `pause()` and `disable()` call `cancelVoice`).
- A pre-empted reaction (higher priority) has its chain killed with its source.
- A line cancelled while loading never builds a chain (the token check runs before the source starts).

## Commands and results (cwd `midnight-shelter-kiro/`)

1. `npx tsc --noEmit`, first run: exit 1, TS4114 "must have an 'override' modifier" in the new test's fake classes. Fixed in the test.
2. Focused tests, first run: 15 failures. Cause: the test helper `chainOf` picked the voice bus as the send gain. Fixed the helper to pick the gain that feeds a DelayNode.
3. Focused tests, second run: 1 failure, "an old tail fading to 0". Cause: `playVoice` called `cancelVoice` first, which hard-killed a naturally ringing tail. Fixed in `playVoice`: lingering tails fade before the internal cancel.
4. Final: `npx tsc --noEmit` exit 0.
5. Final: `node --experimental-strip-types --test --test-reporter=spec tests/audio-voice-fx.test.ts tests/audio.test.ts tests/audio-director.test.ts tests/media-voices-v4.test.ts`: 104 tests, 104 pass, 0 fail, 0 skipped. `audio.test.ts` and `audio-director.test.ts` (the existing fake-context tests) were not edited in this pass and pass.
6. `node --check qa/v4-audio.mjs`: exit 0.

Not run: Chrome, build, server, `npm test` (full suite), `qa/v4-audio.mjs` itself.

### What the unit tests cover (`tests/audio-voice-fx.test.ts`)

Profile lookup and values; dry plus wet both reaching the voice bus with each profile's wet, pre-delay and low-pass; music and cues never wet; fallback without a convolver, with a throwing convolver and with `voiceEffects = false`; cancel, mute, pause and sound off cutting tails; natural end ringing then freed, with `then()` called once; a ringing tail cleared by pause; no stacked tails; no chain for a line cancelled while loading; one chain per line in a sequence; priority pre-emption killing the chain; story blocking reactions; cinematic duck composition with the dialogue duck.

## Native QA additions (`qa/v4-audio.mjs`, prepared, not run)

The tracer now records `AudioNode.connect` edges (kept after disconnect) and every `createConvolver` with its disconnect time. New checks:
- the Warden prologue line has a path to a ConvolverNode, and music started there has none;
- in each of the four Practice battles every reaction source reaches a ConvolverNode and no effect or music source does;
- right after pause every ConvolverNode created so far is disconnected;
- while muted no ConvolverNode stays connected.

These checks observe graph wiring only. Profile values, tail timing and callback counts are listed as UNIT-ONLY in the script output.

## Limits

- No browser run of these effects yet. Graph routing in Chrome is pending root's run of `qa/v4-audio.mjs`.
- No human listening. Whether the tails sound tasteful, and whether articulation stays clear on every line, is unreviewed. The wet levels are conservative starting values and may need tuning by ear.
- Unit coverage uses a fake context. It checks wiring, values and lifecycle, not real convolver output, clipping or loudness. The convolver is normalized, but the summed dry plus wet peak on loud lines has not been measured.
- For the UI or root: `audio.voiceEffects = false` turns the effect off for new lines (no settings control was added).
