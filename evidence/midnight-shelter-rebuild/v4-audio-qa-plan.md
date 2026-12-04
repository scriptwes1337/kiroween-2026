# v4 audio QA plan: `qa/v4-audio.mjs` (prepared, NOT run)

Kiro CLI, QA/audio session. The script passes `node --check` and has **not been run**: no Chrome, test, build or server. Runtime source, UI, helpers and the runner were not touched. Processing log: `raw/v4-audio-qa-prepare-20261203T2335.txt`. The CLI transcript is kept separately by root.

**Command:** `MS_BASE=http://127.0.0.1:4182 node qa/v4-audio.mjs`
- One Chrome process with the normal autoplay policy (the existing `launch({ spy: true })` helper), and pages run one after another.
- It writes a fresh `qa/results/v4-audio.json`.
- **Budget:** `new Checks('v4-audio', 420000)`, a 420 s watchdog. A runner entry should hard-kill at 425 s (root owns the runner).
- **Static lists:** imported from `src/services/audio/reactions.ts` (`REACTION_FILES`, 54) and `storyVoices.ts` (`STORY_VOICE_KEYS`, 25). The script does not guess file names.

## Part 0: preflight (fails, never skips)
- `evidence/midnight-shelter-rebuild/media-voices-v4.sha256` must list exactly those 79 paths: `audio/voices-v4/<key>.m4a` and `audio/reactions-v4/<actor>-<kind>-NN.m4a`.
- Each listed file must exist in `public/` with its manifest hash.
- **Today** the manifest does not exist (the nonverbal takes are not accepted yet), so the run would stop here as a failure. That is intended.

## Part 1: file readiness (native decoder; not gameplay, not listening)
For each of the 79 files, the script fetches it from the app server and checks:
- HTTP 200;
- the browser-computed SHA-256 against the manifest;
- a decode with `OfflineAudioContext.decodeAudioData`;
- a duration window: story 1–20 s, laughs 1.5–3.0 s, other cries 0.3–1.5 s;
- RMS above −60 dB and peak at or below −1.9 dBFS.

## Part 2: gameplay routing (real UI and keys only)
- **Tracer (observation only):** an init-script URL tracer maps each started `AudioBufferSourceNode` to the file its buffer was fetched from. It records page time, wall time, and the native `ended` event or a real `stop()`. Nothing calls `onended`, and no engine or app state is read or written.
- **Actions:** sound on by a click; the wizard voice by a click on `[data-group=voice] [data-option="ember"|"ash"]`, then `[data-action=wizard-continue]`; Practice through `[data-action=practice]`, `[data-rival=…]`, `[data-preset=…]` and `[data-action=start-practice]`; spells by real key presses; hints closed with the visible "Got it".
- **Clock:** the Playwright virtual clock in 100 ms page steps, with real time between steps, so loads finish and native sources really play. Before expecting the next take of a kind, the script waits (in real time) for earlier reactions to really end.

**Checks:**
1. **Story path:** Gallery → prologue. The first line starts `/audio/voices-v4/warden-warning.m4a`, not the baseline file.
2. **Four battles at 10 WPM:** Ember vs Grinwick, Ember vs the Pallbearer, Ash vs the Black Veil, Ash vs the Devil. So both player profiles and all four bosses are covered. Each battle checks:

| Moment | Expected | Not allowed |
|---|---|---|
| Rival launch | `sfx/<boss>-attack` and `<boss>-cast-NN` | any hit or hurt sound |
| Real hit on me (Spirit drops) | `sfx/player-hit` and `player-<voice>-hurt-NN` in the profile voice | |
| My finished spell | `sfx/player-attack` and `player-<voice>-cast-NN` | `<boss>-hit` |
| My arrival (rival Spirit drops) | `sfx/<boss>-hit` and `<boss>-hurt-NN` | |
| The whole battle | | any old spoken battle line (`player-*-{cast,hurt,ultimate,defy}`, `<boss>-{attack,memory,laugh}`, `devil-taunt`) |

3. **Variety and cooldown:** Grinwick at 60 WPM. Up to four boss cast reactions, each after the previous one really ended.
   - Consecutive takes must differ.
   - Starts must be at least 5.9 s apart in page time (cooldown 6 s).
   - The attack effect still plays on every launch.

## Part 3: controls, defeat and Finale
- **Mute** (Settings, "Mute everything"): master gain 0, and no reaction starts while muted.
- **Pause** (Escape): any reaction still playing is stopped, and none starts during 3 s of paused time.
- **Sound off** (`[data-action=sound]`): the context is closed and nothing starts. After Sound on, reactions play again.
- **Counter** (zero-damage arrival): the strongest card meets a rival packet in mid-air. Expected: the `counter` cue, my Spirit unchanged, and no `sfx/player-hit` or player hurt reaction.
- **Defeat:** a real loss through typo keys. The Result screen starts `player-ember-death-NN`, and `clown-laugh-NN` starts only after the death take's native `ended`.
- **Finale:** `[data-action=replay-death]` on the Result screen.
  - While it runs, the music bus is held at 35 % of its level (`setCinematicDuck`) and the music keeps playing.
  - `[data-action=finale-skip]` restores the level, and no finale effect source is left playing (`cancelCues`).

## Unit-only (cannot be reached in the UI; not claimed as browser passes)
- **Story dialogue blocking and stopping a reaction:** a story line and a battle reaction never overlap in the UI. Covered by `tests/audio.test.ts` "story dialogue always wins".
- **Cinematic duck combined with the dialogue duck:** the Finale plays no dialogue. Covered by `tests/audio.test.ts` "setCinematicDuck() overlapping with dialogue".
- **Unknown duel opponent never using the local voice:** covered by `tests/audio-director.test.ts`. A two-browser duel run belongs to the duel and root QA.

## Known risks
- **Scope:** root's v4 combat and finisher QA owns the visual sequence; this script does not repeat the full story game.
- **Timing:** reactions use the controller's 450 ms late-start guard. A slow machine may drop a reaction, which would show up as a failure, not a pass.
- **Pause stop check:** it needs a reaction that is still playing when Escape is pressed. If every take had already ended, the check reads `stillOpen === 0` against an empty or finished set and still requires at least one reaction before the pause.
- **Selectors:** taken from the current source (`WizardScreen.tsx`, `Practice.tsx`, `Gallery.tsx`, `Result.tsx`, `Finale.tsx`, `SettingsDialog`). A UI change would need a script update.

## Update: duration policy aligned with root's policy v2 (script still NOT run)

**Change:** root superseded the 1.5 s cry and 3.0 s laugh caps; whole natural performances are valid. `qa/v4-audio.mjs` changed in four places, and it still passes `node --check`. The first diff is kept as `raw/v4-audio-qa-duration-align-diff-20261204T0005.txt`; the follow-up fix in item 1 was a one-line change.

1. **Duration check (Part 1):**
   - Reaction durations are now a **sanity range of 0.15–5.0 s**. Story stays at 1.0–20 s (recorded 2.92–14.27 s).
   - The **strict** check is the natively decoded duration against the duration **recorded at ingest**, within **±0.06 s**.
     - Story values come from `v4-story-source-jobs.json` → `ingest.durationSeconds`.
     - Reactions use the latest accepted ingest block in `v4-reaction-source-jobs.json` that records a duration: `ingestV2.finalSeconds` or `ingest.durationSeconds`.
   - A file with no recorded duration fails.
   - **Today** this resolves 25 story files and 33 reactions, recorded at 0.58–3.84 s.
   - **Follow-up fix:** the first version picked the latest accepted block even when it had no duration. That would have failed the 13 v1 files, whose `ingestV2` only says "accepted, unchanged".
2. **`waitReactionsDone()`:**
   - Before: a fixed 4 s.
   - Now: waits for native `ended` or `stop` of every playing reaction. It is bounded by the **actual buffer durations** still playing (+1 s), at least 1 s and capped at 6 s.
3. **Result chain:** the wait for the boss laugh after the death take is now 10 s (was 8 s), so a longer natural death take can finish natively first.
4. **Header comment:** Part 1 now names the recorded-duration comparison.

**Unchanged:**
- the 79-file preflight (fails, never skips; the manifest is still unwritten until all 54 reactions are accepted);
- hash, decode and signal checks, and the peak at or below −1.9 dBFS;
- all routing, mute, pause, sound-off, counter and Finale checks;
- the 420 s watchdog (root's driver uses 425 s) and the fresh `qa/results/v4-audio.json`.

**Not run:** no Chrome, test or build.
