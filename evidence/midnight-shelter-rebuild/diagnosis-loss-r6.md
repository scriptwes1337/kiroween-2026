> **Status: resolved. This file is a historical r6 snapshot.** The note was added when I read `raw/final-r8-affected.txt`. That file shows `loss-retry: 41 passed, 0 failed` (33.3 s). In r8 the check "the result panel plays the wizard's death cry, then the boss laugh" passes in all four chapters: `death: true`, `laugh: true`, and `player-ember-death` appears in each chapter's `since` list. The final operator had already fixed the voice harness before r8. Everything below describes the r6 data (`loss-retry.json` at 12:25:02Z, 38 pass / 3 fail) and is kept unchanged as history. It proposes nothing new. Raw files and `qa/results/` may have changed again after this read.

# Diagnosis: loss-retry death-cry and laugh check after r6 (read-only)

**Author:** Kiro CLI, UI session, in a read-only role. I wrote only this file. I ran no test, browser, build or server, and edited no source or QA file.

**Inputs read:**
- `raw/final-r6-affected.txt`, loss-retry section (lines about 425–483)
- `qa/results/loss-retry.json` (12:25:02Z, 38 pass / 3 fail)
- `qa/loss-retry.mjs` (whole file)
- `qa/lib/chrome.mjs`: `AUDIO_SPY`, `until`, the virtual clock
- `content/story.json` voice keys
- `src/screens/Result.tsx` and `src/app/App.tsx`, from my earlier reads

## Correction to the premise

The raw output does not match "chapters 1–3 false, chapter 4 passes". `final-r6-affected.txt` and the current `loss-retry.json` agree:

| Chapter | Check | `since` (voices after the baseline) | `last` (final 3 voices in the spy list) | `data-voice` at check | ducked |
|---|---|---|---|---|---|
| 1 miso | **PASS** | `player-ember-death, clown-laugh` | `clown-attack, player-ember-death, clown-laugh` | `clown-laugh` | true |
| 2 rattle | FAIL | `undertaker-laugh` | `undertaker-attack, player-ember-death, undertaker-laugh` | `undertaker-laugh` | true |
| 3 moth | FAIL | `revenant-laugh` | `revenant-attack, player-ember-death, revenant-laugh` | `revenant-laugh` | true |
| 4 devil | FAIL | `devil-laugh` | `devil-attack, player-ember-death, devil-laugh` | `devil-laugh` | true |

Every chapter's "defeat cue plays" check passed.

## Evidence

In all four chapters, at the moment of the check:
- The app's `data-voice` is the right boss laugh and the music is ducked.
- The spy's last three entries are `<boss>-attack → player-ember-death → <boss>-laugh`. Death comes before the laugh, so the chain looks intact.
- The laugh was seen after the baseline in every chapter.

The only difference between the passing chapter and the failing ones is **where `player-ember-death` sits relative to `voiceBase`**:
- In chapter 1 it is after the baseline.
- In chapters 2–4 it is before the baseline, so `slice(voiceBase)` does not contain it.
- `sawDeath` is then false, and `sawLaugh` is short-circuited to false.

This is data from the `data-voice` attribute. It is not proof of audible playback.

## Inference: two harness mechanisms

### A. Chapter 4: the dedupe hides the second death cry (high confidence)

1. The Devil loss plays the soul-taken scene first. Its line 1 voice is `player-{voice}-death`.
2. The harness presses Escape. Skip cancels the voice, so `data-voice` becomes empty.
3. The result panel then plays `player-ember-death` again.
4. The spy's `seen()` ignores empty values and pushes only when the value differs from the **last recorded** entry (`spy.voiceSeen[len-1]?.k !== v`).
5. The result panel's death cry therefore equals the last entry (the cinematic's death) and is **never pushed**.

So the cry the check needs is invisible to `voiceSeen` by construction. That fits `since = [devil-laugh]`.

### B. Chapters 2–3: the attack bark and the death cry were recorded before the baseline (mechanism not established)

- `voiceBase` is read right after `waitScreen(battle)` and `audioSnapshot`, before `loseBattle()`.
- Yet `<boss>-attack` and `player-ember-death`, both of which can only come from this chapter's battle and result panel, sit at indices below `voiceBase`.
- Chapter 1 shows the same oddity for `clown-attack` (it is before the baseline too), but its death cry landed after the baseline.

The one rule difference I can find:
- Chapter 1's typo damage is 1, so losing takes 100 wrong keys. The recorded loss time is 2 s.
- Chapters 2–4 have typo damage 2, so losing takes 50 wrong keys. The recorded loss time is 1 s.

A faster loss puts more of the sequence on the wrong side of a baseline that is evidently read later than the harness assumes.

**Why it is read late: not established from the data.** Candidates, none verified:
- The page clock under `useVirtualClock` advanced independently of the harness steps.
- `waitScreen` returned later than the screen change.

I found no app path that plays `player-ember-death` outside the result panel and the soul-taken scene (`story.json`; `Result.tsx`). So this is an observation-window problem, not an extra voice from the app.

### App side

I see no source defect in this data:
- The chain plays in order on all four result panels.
- The App leave-cleanup cancel does not cut it off, because the final `data-voice` is the laugh.
- Retry cancels it, because the next check shows `voice: ""` passing in every chapter.

Confidence that the app chain works: moderate to high, limited to the `data-voice` evidence.

## Minimal recommendation (harness only; owner is the QA/root operator)

1. **Record every start, not only changes.** In `AUDIO_SPY` `seen()`, reset the last value when `data-voice` goes empty. That is, track `lastRaw` including blanks and push whenever a non-empty value follows an empty one or a different value. A repeat of the same key after a cancel is then recorded. This fixes mechanism A.
2. **Use a page-side time window instead of an index baseline.** When the result panel appears, record a page timestamp, for example `performance.now() - spy.t0` read right after `waitScreen(result)`. Then assert that some `voiceSeen` entry with `at ≥ resultAt` is `player-ember-death` and a later one is `<boss>-laugh`. The entries already carry `at`. Read `resultAt` with the same page clock that stamps the entries, so the virtual clock cannot skew the comparison. This fixes mechanism B without depending on how long `waitScreen` takes.
3. **Optional cross-check.** On the voice bus, `spy.starts` should show a source of about 2.17 s (the death cry) started after `resultAt`, followed by one of about 4.0 s (the laugh). These are the durations from ffprobe of the shipped files.

Keep the existing order requirement: death, then laugh. No app source change is recommended on the basis of this data.
