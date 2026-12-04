# Diagnosis: v3-media r1, the one failing check (bark cooldown)

Kiro CLI, QA/audio session, read-only. I edited no code and ran nothing in a browser. Log: `/tmp/kiro-v3-diagnosis-media-r1.log`.

## The failure
`qa/results/v3-media.json` (at `2026-12-03T13:56:05Z`): **67 pass, 1 fail**. The only failure:

> bark cooldown: two rival launches 4-7 s apart (page time) play the attack effect twice but the clown bark only once, with `{"gapSeconds":3.408,"attacks":2,"barks":1}`

## Verdict: a stale timing assumption in the harness, not an audio defect

**Proven, from the source and the measurement:**
- The 4–7 s window came from the old rival model (`castWords` 5 at 60 WPM, so one launch every 5 s).
- Combat v3 (`balance.ts BOSS_PLANS`) types each move's windup at the rival's pace (WPM × 5 characters a minute) and adds a recovery.
- Practice Grinwick at the 60 preset gives 5 characters a second. The pattern begins `pie, pie`, and `pie` is `chars 12, recovery 1.0`.
- So the gap between the first two launches is **1.0 s recovery + 12/5 = 2.4 s windup = 3.4 s**. The measured 3.408 s matches.
- **Clock unit:** `plays[].at` is the page's `performance.now()` in milliseconds, recorded by the script's URL tracer at `AudioBufferSourceNode.start()`. That is Playwright clock page time, not `AudioContext.currentTime`. The script waits in 100 ms page steps, so a resolution of about ±0.1 s is expected.
- **No unrelated events in the count:** `atk` holds only starts whose buffer URL is `/audio/sfx/clown-attack.m4a`, taken after this battle began. The wait stops at the second one, so `atk[0]` and `atk[1]` are the first two rival launches (both `pie`, both damage).
- **The audio results are correct:** 2 attack-effect starts, and 1 `voices/clown-attack` bark start inside 3.4 s, which is below the 9 s cooldown.

**Inferred, a causality gap to close:**
- The player is idle, so the first pie lands at about 2.4 + 2.8 = 5.2 s and starts the `player-ember-hurt` bark (about 1.9 s long).
- The second launch is at about 5.8 s, while that voice is probably still playing.
- `AudioController.bark()` returns false both when a voice is playing and when the cooldown blocks it. So "only one clown bark" does not by itself prove that the **cooldown** blocked it.
- I could not check the hurt-bark start time: the saved JSON does not keep the raw voice-start list for this section.

## Smallest fix (in `qa/v3-media.mjs`, not applied)
1. **Gap check:** replace `gap >= 4 && gap <= 7` with two parts:
   - `gap > 0 && gap < 9`, the cooldown contract: the second launch falls inside the 9 s bark cooldown.
   - The engine's expected cadence, `Math.abs(gap - 3.4) <= 0.3`. This is Grinwick's `pie` recovery plus windup at 60 WPM; note the source values in a comment so a balance change shows up as a clear failure.
2. **Cause check:** prove which rule suppressed the second bark.
   - Use the existing helper spy (`audioSnapshot(p).starts`, which has `bus`, `at` and `dur`) to find whether any voice-bus source was still playing at `atk[1]`. That means a start with `at <= atk[1] < at + dur*1000`.
   - **If none was playing:** keep the assertion `barks.length === 1 && barks[0] <= atk[0] + 500` and label it "suppressed by the 9 s cooldown".
   - **If one was playing:** report "second bark suppressed by a busy voice, cooldown not isolated" as a failure. To make it isolatable, take the second launch before the first arrival. With Grinwick, though, the first pie lands at about 5.2 s, before the second launch at about 5.8 s, so the arrival can't be avoided this way.
   - The cleanest isolatable setup is to pick a pace where windup plus recovery is under 2.8 s, so the second launch comes before the first arrival:
     - At 120 WPM: windup 1.2 s, gap 2.2 s, first arrival at 4.0 s.
     - Use the `120` preset and an expected gap of `1.0 + 12/10 = 2.2 ± 0.3` s.
     - Assert that no voice-bus source is active at `atk[1]` other than the first clown bark, which is still within its own duration and so is a busy voice. Only `barks.length === 1` is then the cooldown outcome.
   - If even that overlaps the first bark's own playback (the bark is about 3.6 s), the honest contract is: two launches inside 9 s, one bark, and a cause recorded as cooldown, busy voice or both. In that case the unit tests (`tests/audio.test.ts`, "barks respect their cooldown and never interrupt a playing voice") remain the proof of the cooldown rule itself.

**Recommendation:**
- Apply fix 1 now. It is the stale-value correction and keeps the same behaviour meaningful.
- Add fix 2's busy-voice reading as a detail field, so the cause is visible rather than inferred.
- Do not widen the check to any gap.
