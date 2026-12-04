# Diagnosis: v4 cinematics Part C (ultimate pause) and video proof (read-only)

**Author:** Kiro CLI. I wrote only this file. I ran no test, browser, build or server, and edited no source, QA or media.

**Inputs read:**
- `v4/raw/v4-root-07-qa-visual-r1.txt` (lines 320–336)
- `qa/v4-cinematics.mjs` lines 151–175
- `src/screens/TrainingScreen.tsx` (current file)
- `src/screens/BattleScreen.tsx`
- `src/battle/useBattleScreen.ts`
- `src/battle/Cutin.tsx`
- `src/battle/BattleView.tsx`
- file modification times

## 1. Part C: `dialog[data-dialog=pause][open]` timeout after Escape during the cut-in

### Verdict: an app bug in my earlier TrainingScreen code, not the harness (high confidence)

- **Timing.** The failing run log `v4-root-07-qa-visual-r1.txt` was written at 22:49:45. `TrainingScreen.tsx` was modified **after** that, at 22:50:59. The run therefore used the earlier TrainingScreen, which I wrote.
- **What that version did.** It rendered the training pause dialog only when `localPause && !app.settingsOpen && b.phase !== 'cutin'`. During the cut-in, Escape did set `localPause` (`useBattleScreen.ts:120`), and `holdRef` held the engine (`useBattleScreen.ts:56`). But **no dialog was drawn**, so the harness's 2 s wait for `dialog[data-dialog=pause][open]` (`qa/v4-cinematics.mjs` around line 166) timed out. The player would see a cut-in frozen with no pause dialog: a real defect.
- **Inconsistency.** `BattleScreen.tsx:72` had already dropped the cut-in exclusion (`showPause = localPause && !showHint && !quitOpen && !app.settingsOpen && b.phase !== 'won' && b.phase !== 'lost'`). Only Training kept it.
- **Current source.** `TrainingScreen.tsx:77` now reads `{localPause && !app.settingsOpen ? (<Dialog … id="pause">`, so the exclusion has been removed (by root, after the run). The dialog's `id="pause"` produces `data-dialog="pause"`, so the selector matches.

### A second app defect remains in the current source (high confidence)

- `TrainingScreen.tsx:60` destructures `{ b, actions, inputRef, localPause, setLocalPause }` but **not `held`**. Line 76 renders `<BattleView … />` without `held={held}`.
- BattleView passes `paused={held}` to `Cutin` (`BattleView.tsx`, the `Cutin … paused={held}` line). In Training it is therefore always `false`.
- The effect while paused:
  - The engine and the `data-cutin-left` clock **are** held, because `useBattleScreen` sets `holdRef` for any screen.
  - The audio is held too (`heldNow`, `useBattleScreen.ts:64–66`).
  - But the clip is **not** paused: the Cutin effect calls `play()` because `paused` is false. It keeps being re-seeked to the frozen elapsed time only when its drift exceeds 0.15 s, so it judders.
  - `[data-region=cutin][data-paused]` stays `"false"`.
- **The next assertion will fail:** "C: pausing during the cut-in holds its clock (engine and clip together)" checks `l1 === l2 && data-paused === 'true'`. `l1 === l2` should pass and `data-paused` will fail. This is a real UI defect (the clip does not pause), not a harness issue.

### Minimal root fix (one file)

In `src/screens/TrainingScreen.tsx`:
1. Line 60: `const { b, actions, inputRef, localPause, setLocalPause, held } = useBattleScreen({ … })`.
2. Line 76: add `held={held}` to `<BattleView … />`.

No reducer change is needed. Pause is local UI state; flow `reduceFlow` has no pause event. Training uses the same `useBattleScreen` escape path as battles (`keyToAction` → `kind: 'escape'` → `setLocalPause(true)`; no `interceptKey` match for Escape).

### Harness note

The harness sequence itself is valid as written, and it needs no seed or scenario changes:
- `skip-step` ×5 reaches lesson `ultimate`;
- Shift+Enter opens the cut-in;
- the 800 ms wait is inside the 3.0 s cut-in;
- then Escape.

**One caveat:** `nativeControl` (`useBattleScreen.ts:22–26`) ignores Escape when the focused element is a BUTTON. Focus is on the typing field here, because the TrainingScreen remount re-focuses the input. If a future harness clicks a button just before pressing Escape, the pause will not open.

## 2. Video assertions: what is proven and what is not

**Current Part A check:** a `video[src="/v4/video/clown.mp4"]` exists when `data-media-status=delivered`, or a still label when `failed`.

**Current Part C check:** `data-media ∈ {video, still}` and `data-media-status ∈ {delivered, failed}`.

Both prove only that the DOM chose a path. They do **not** prove that any clip decoded or played. Four of the six clips (undertaker, revenant, devil, death in a duel) are never reached by this script. Death is reached in story (Part B), but never measured.

### Recommended native checks (not run)

**A. Playback proof**, per clip. Keep it separate from the fallback checks below.

1. **Capture play() outcomes.** Before load, add an init script that wraps `HTMLMediaElement.prototype.play` and records each call's promise outcome (`{src, ok: true}` or `{src, ok: false, name: err.name}`), ignoring `AbortError`. The harness already uses `--autoplay-policy=no-user-gesture-required`, and the clips are muted.
2. **Measure on the element in the page:**
   - `v.error === null`
   - `v.readyState >= 2` (HAVE_CURRENT_DATA)
   - `v.videoWidth === 1344 && v.videoHeight === 768`
   - `|v.duration − expected| < 0.05`, with expected 8 for the bosses, 6 for death, 3 for ultimate
   - `!v.paused`
   - `currentTime` rises by at least 0.3 s over 500 ms of wall time while not paused
   - optionally, `requestVideoFrameCallback` fires at least once (Chrome)
3. **Pause pairing:** after Space (finale) or Escape (cut-in), `v.paused === true` and `currentTime` stays within 0.05 s over 500 ms.
4. **Cut-in sync:** `|v.currentTime − (3 − Number(cutin.dataset.cutinLeft))| < 0.25`, and the element is detached the moment `[data-region=cutin]` is removed.
5. **Covering all six:** a seeded story run reaches clown (win) and death (first loss). For the other three bosses there is no UI path until root adds the Gallery `replay-finale` buttons; four story wins also work but are slow.
   - **Option A, a capability probe:** on the app page, create a detached muted `<video>` for each of the six `/v4/video/*.mp4` URLs, `await play()`, and run checks 2a–2f. This proves native decode and playback of the six files in this Chrome. It does not prove the in-flow wiring.
   - **Option B, in flow:** report the clips not reached in the flow as **NOT REACHED**. Do not count them as passes.

**B. Fallback correctness**, for legitimately blocked playback. Run this only when a play() rejection other than `AbortError`, or `v.error`, is recorded:
- assert the finale root `data-media-status="failed"` and `data-media="still"`;
- `[data-still-label]` is visible and reads "the video could not be played";
- the poster `img[src="/v4/video/<id>.webp"]` is visible with `naturalWidth > 0`;
- captions and controls still work.

The case must be labelled "fallback verified, playback NOT proven", never a blanket pass or fail.

**Confidence:** high for section 1, since it follows from the code and file times. The section 2 checks are a design and are unverified.
