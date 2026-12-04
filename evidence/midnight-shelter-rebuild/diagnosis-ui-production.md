# UI production failure diagnosis (read-only)

**Author:** Kiro CLI, UI session, in a read-only role. I edited no source, QA, spec or package file. I launched no browser, test, build or server.

**Inputs read:**
- `raw/final-08-qa.txt`
- `qa/results/layout.json` and `qa/results/loss-retry.json`
- `src/battle/{Hand,CursePanel,BattleView}.module.css`
- `qa/loss-retry.mjs` lines 1–115
- `qa/lib/chrome.mjs` (`AUDIO_SPY`, `Checks`, the virtual clock)
- `src/app/App.tsx` and `src/screens/Result.tsx`, from earlier reads and unchanged since
- the built bundle `dist/assets/index-Yv_w8W0Y.js` (19:48:15). It is newer than the App voice fix (19:44:39), so production includes that fix.
- media durations: `player-ember-death.m4a` is 2.17 s; every boss laugh is 4.00 s (ffprobe).

None of the causes below was confirmed by a run. Confidence is my estimate from the code.

## 1. Layout

### 1a. Phone (390×844): cards are 60 px tall, content is 136–158 px (high confidence: a real source bug)

`Hand.module.css` keeps desktop sizing on the phone:
- `.cards { flex: 1 1 0; min-height: 0 }`, inside `.hand { height: 100% }`.
- `.card { min-height: 0; overflow: hidden }`. The phone rule only adds `min-height: 64px`.

On the phone, `.primary` is `min-height: 260px`, so `.hand` is about 248 px. The cards grid gets what is left after the wrapped title. That is about 200 px for three implicit `auto` rows.

A grid item with `overflow: hidden` has an automatic minimum size of 0. So each row shrinks to about 64 px border-box, which is the 60 px client height in the report, and the card content is cut.

**Minimal fix** (phone media block only):
- `.hand { height: auto; overflow: visible }`
- `.cards { flex: none; grid-auto-rows: auto }`
- `.card { overflow: visible; min-height: 44px }`

The page is allowed to scroll vertically on the phone.

### 1b. Desktop (1280×720, 1366×768): Hand title clipped by 1 px (high confidence: real, cosmetic)

`.title { font-size: 18px; line-height: 22px; white-space: nowrap; overflow: hidden }`. IM Fell English draws a glyph box about 23 px tall (report: text `16,357..394,380` clipped to `358..380`). The box clips the top pixel.

**Minimal fix:** `line-height: 24px` on `.title`. The card budget still fits: the earlier estimate was about 167 px needed of 176 px, and 174 px remain.

### 1c. Phone curse-bones: body 404 px wide; the Soulfire button reported clipped (390 → 394) (high confidence: real; it is not the shake)

The bones order row is `.keys { display: flex; gap: 10px }` with no wrap, and six `.key { min-width: 48px }`. That needs 6×48 + 5×10 = **338 px**. The space available is 390 − 32 (`.primary` padding) − 34 (curse panel padding and border) = 324 px. The difference is 14 px, which is exactly the 404 − 390 overflow. The overflow widens the document, so the HUD's Soulfire button is then measured past the viewport edge.

Storm uses five keys (280 px), which fits, and that matches the failure appearing only for curse-bones. The START AGAIN badge shake (±8 px translate inside an absolutely positioned badge 14 px from the panel edge) stays inside the panel, so it is not the cause.

**Minimal fix:** `.keys { flex-wrap: wrap; justify-content: center }`, plus a phone rule of `.key { min-width: 44px }` and `gap: 6px` (6×44 + 5×6 = 294 px fits).

## 2. loss-retry: "death cry, then boss laugh" false in all 4 chapters after the App fix

### Most likely: a harness observation-window bug (confidence about 75%)

`qa/loss-retry.mjs` lines 80–83:
```js
const a1 = await audioSnapshot(p);
const base = await p.evaluate(() => window.__spy.voiceSeen.length);
const sawDeath = await until(p, n => window.__spy.voiceSeen.slice(n).some(v => /player-ember-death/.test(v.k)), base, 3000);
const sawLaugh = sawDeath && await until(/* -laugh */ …, base, 6000);
```

- `voiceSeen` gets an entry when the app's `data-voice` attribute changes. `Result.tsx` starts `playVoiceSequence([death, laugh])` in its mount effect. `data-voice` becomes `player-ember-death` once the 2 s clip loads and decodes from localhost, which should take tens of milliseconds.
- `base` is read only after a long run of steps:
  1. `waitScreen(result)`
  2. reading `[data-outcome]`
  3. `innerText` of the panel
  4. two `c.ok` checks with focus `evaluate`s
  5. `mark()`, which makes two `evaluate`s
  6. a screenshot in chapter 1
  7. `audioSnapshot`
- So the death entry is almost certainly already in `voiceSeen` before `base` is taken. `slice(base)` then never contains it, and `sawDeath` is false after 3 s.
- `sawLaugh` is short-circuited by `sawDeath &&`, so it is also false. That holds even if the laugh shows up about 2.2 s into the panel, inside that same 3 s wait.
- This explains a **deterministic** `{death:false, laugh:false}` in all four chapters. The results do not separate it from the old cancel bug: before the App fix the voice never started at all (the token was bumped before the load resolved), which gives the same output.

**Evidence that sound worked at that moment:**
- "the defeat cue plays" passed in all four chapters (an effects-bus start recorded by the spy right after mount).
- The trail shows `afterResult<n>:on:result:retry`, meaning sound was on and Retry was focused.
- So the context was enabled and not suspended.

**Why the source path looks correct now:**
- App cancels the voice in the cleanup of the screen being left (`useEffect(() => () => audio.cancelVoice(), [audio, screenKey])`).
- React runs passive cleanups before passive mount effects in a commit. The cancel lands before Result's `playVoiceSequence` and never after it.
- No other source cancels while the panel is mounted:
  - The Cinematic cleanup runs before the mount (it only applies to the Devil chapter, where the cinematic comes first).
  - BattleScreen and `useBattleScreen` call only `resume()` on unmount.
  - `setLevels` cancels only when mute changes.
  - `setMusic` does not touch the voice.

**Minimal harness fix:** QA-owned. I did not edit it.
- Take `base` **before** the defeat, for example right after `mark('beforeBegin…')`, or before `loseBattle()` returns.
- Or search the whole `voiceSeen` list after the `afterResult` mark.
- Alternatively, assert on the spy's voice-bus `starts` (`a1.starts.filter(s => s.bus === 'voice')`), which does not depend on the timing of an attribute change.
- Keep the order check: death before laugh.

### Less likely real-source causes (about 25% combined)

1. **Virtual clock** (`useVirtualClock(p)` at line 15).
   - `page.clock.install()` fakes the page's timers and `performance.now`.
   - The voice chain depends on `fetch` and `decodeAudioData`, then on `AudioBufferSourceNode.onended` in Web Audio real time, and React renders through its scheduler. I expect none of these to be faked by the clock.
   - The 450 ms late-cue guard uses `performance.now`, but it applies only to `playCue`, not to voices.
   - If any of these were faked, the laugh, which needs `onended`, would be at risk, but the death start would not.
2. **Voice blocked at mount.** `playVoice` returns early if `paused` or `levels.muted`. `pause()` is called only while the battle phase is `paused` or the document is hidden, and BattleScreen's unmount calls `resume()` before Result mounts. The defeat cue passing suggests the controller was not paused (`playCue` also returns early when paused). So this is unlikely.

**How to tell them apart without changing the app:** after the harness fix above, if `voiceSeen` contains `player-ember-death` but not `*-laugh`, look at `onended` under the virtual clock (cause 1). If neither appears even with `base` taken before the defeat, the source path is wrong after all, and the next place to look is the cancel ordering on the battle → result commit.

## Not diagnosed here

The following failures were outside the request, and I did not analyse them:
- `feedback` launch-text (the strip text looks right; its damage parse fails)
- `counters`
- `keyboard-focus` settings Tab (9 of 10)
- `duel-lockout`
