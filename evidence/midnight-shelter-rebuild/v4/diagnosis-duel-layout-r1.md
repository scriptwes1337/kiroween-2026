# Diagnosis: duel 1280×720 hand-view layout failures (read-only)

**Author:** Kiro CLI. I wrote only this file. I ran no test, browser, build or server, and edited no source, QA or media.

**Inputs read:**
- `v4/raw/v4-root-11-qa-cine-duel-r1.txt` lines 43–51
- `qa/duel.mjs:318` (the check is only named there)
- `src/battle/cards/Card.module.css`, `src/battle/Hand.tsx`, `src/battle/Hand.module.css`
- `src/screens/DuelSlot.tsx`, `src/screens/DuelSlot.module.css`
- `src/battle/Hud.module.css`
- `src/ui/avatar/PaintedWizard.module.css`, `PaintedWizard.tsx`

## 1. "primary 238>230" (A and B hand view only; the B cast view passes)

### Arithmetic

- **Duel panel.** `.primary` in `DuelSlot.module.css:30` is `padding: 6px 16px`, with `border-bottom: 2px` and `overflow: hidden`. It sits in the grid row `232px` (`DuelSlot.module.css:28`).
- **Heights.** `clientHeight` = 232 − 2 (border) = **230**. Content box = 230 − 12 = **218**.
- **Cards.** `.hand` and `.cards` are `height: 100%` with `align-items: stretch` (`Hand.module.css:2–3`). Each card is therefore exactly 218 px tall at rest.
- **Real content fits** (my calculation). The worst ordinary card is 202 px: 20 px of border and padding, plate row 56, a 3-line incantation 68, the chip row 28 (24 line + 4 border), facts 18 and gaps 12. The worst ward card is 194 px. Nothing is clipped at rest.
- **Where 238 comes from.** `Card.module.css:11` sets `animation: deal 0.24s ease-out both; animation-delay: calc(var(--i)*60ms)`, and line 61 has `@keyframes deal { from { translate: 0 14px; } … }`. While a hand is dealt (up to 360 ms, and the third card holds +14 px through its 120 ms delay because of `both`), translated cards add to the panel's scrollable overflow: 6 (padding) + 218 + **14** = **238**. That is exactly the reported value, and the excess of 8 is 14 − 6 (bottom padding).
- **Why the cast view passes.** It has no deal animation.

### Verdict and fix

**Verdict:** a transient decoration overflow at measurement time, not real content clipping (confidence high). The checker sampled the hand view right after a hand was drawn.

**Minimal fix (runtime, recommended):** make the deal animation unable to extend the panel, by replacing line 61 with a shrink-in (scale below 1 never exceeds the box):

```css
@keyframes deal { from { scale: 0.96; } to { scale: 1; } }
```

- Keep no opacity change, which keeps the earlier contrast fix.
- Reduced motion is unaffected: the global `animation: none` already removes it.
- Hover and focus `translate: 0 -4px` (line 13) overflow upward only, which does not add to `scrollHeight`, so it can stay.

**Harness alternative:** wait at least 400 ms after a new hand before measuring. The runtime fix is preferable because overflow during the deal is real for about 360 ms.

**Not recommended:** shrinking text or allocating more height. The content already fits with about 16 px to spare.

## 2. B: `img._img_1v87p_5` at x 1156..1333, width 177, "beyond 1280"

- **Which element.** `._img_` is `PaintedWizard.module.css` `.img` (`position: absolute; max-width: none`). It is the **bust** crop image used by `WizardFace` (`PaintedWizard.tsx`, `view === 'bust'`: `width: ${face.zoom*100}%`, with left and top offsets from the face centre).
- **Where it is.** In B's HUD the foe face is A's painted portrait, at `DuelSlot.tsx:491` (`<WizardFace className={hud.face} look={foeLook} …/>`). The face circle is `Hud.module.css:7` `.face { width: 56px; height: 56px; border: 2px; border-radius: 50%; overflow: hidden }`, at the far right of the HUD.
- **Why the size fits.** The inner box is 52 px, and 52 × 3.4 (painted `face.zoom`) ≈ **177 px**, which matches the reported width.
- **It is clipped by design.** The oversize image is clipped by two ancestors: `.bust { overflow: hidden }` (`PaintedWizard.module.css:4`) and `.face { overflow: hidden; border-radius: 50% }`. The same run reports `docW 1280 = vw`, so there is no document overflow and nothing is visible outside the circle.
- **Verdict:** a helper false positive caused by a deliberate face crop, not art overflow (confidence high). The "wide" check uses `getBoundingClientRect` and does not account for ancestor clipping.
- **The drawn wizard is unaffected.** In custom mode `WizardFace` is an SVG with a bust `viewBox`; it crops inside its own box and has no oversized child. That is why only B (whose foe is painted) reports it.
- **Not the stage figure.** The stage foe (`DuelSlot.tsx:505`, `WizardSvg … flip`) uses `.full .figure { width: 100%; height: 100%; object-fit: contain }` with `scaleX(-1)`. It stays inside its box and is not the reported element.
- **Minimal fix: harness only.** In the duel layout helper's "wide" scan, skip elements that have an ancestor with computed `overflow: hidden|clip`, or ignore descendants of `[role=img]` crops, as `qa/lib/practice.mjs` `clipped()` already does. Optionally, measure the intersection with the nearest clipping ancestor's rect instead.
- **No runtime change is needed.** If root prefers a runtime belt-and-braces, add `contain: paint` to `.bust` in `PaintedWizard.module.css`. That file belongs to the media agent, so it is a request only.

## Confidence and scope

- **Finding 1:** high. The 238 arithmetic matches exactly; the cast-view pass is consistent with it.
- **Finding 2:** high. It follows from the 52 px × 3.4 width match, the two `overflow: hidden` ancestors, and `docW = 1280`.
- **Not covered:** the phone `[data-event-strip] under div._text_1r8de_14` covered-text failure (line 167). It is outside this request.
  (Superseded: see the phone addendum below.)

## Addendum: phone 390x844 casting, `[data-event-strip] under div._text_1r8de_14`

Read-only. No source, QA, test, browser or server action. Root's Training `held` fix is not revisited.

**Runtime snapshot (raw `raw/v4-root-11-qa-cine-duel-r1.txt`, duel-phone):** `FAIL phone 390x844, battle (casting)` with `docW 390 = vw 390`, `wide []`, `overlaps []`, `clipped []`, `docH 1088 > vh 844`, `covered ["[data-event-strip] under div._text_1r8de_14"]`. The hand view on the same phone passed (docH 1396). So there is no horizontal overflow, and docH 1088 is the intended vertical phone scroll. No element rects were captured for the casting state, so everything below is code inference.

**Code inference: which element covers it.** Vite dev names are `_<local>_<hash>_<line>`. Of the `.text` classes in `src`, only `src/battle/CastPanel.module.css:14` sits on line 14. That is the gold incantation box (`<div className={styles.text}>` at `CastPanel.tsx:62`, which wraps `<Incantation>`). The Card `.text` is on line 40, and the Incantation `.text` is on line 3.

**Code inference: cause (transient handoff animation, not a static overlap).**
- `qa/duel.mjs:588-589` taps card slot 1, waits only for `stageIs(P,'cast')`, then runs `check` straight away. The CastPanel `.handoff` wrapper (`CastPanel.tsx:30`, keyed per cast) is still running `animation: turn 0.26s` (`CastPanel.module.css:2`, keyframe at line 22). That keyframe starts at `translateY(22px) rotateX(70deg) scale(0.92)` with `transform-origin: 50% 100%`, so for most of the 0.26 s the incantation box is drawn below where it sits at rest.
- `BattleView.tsx:72-74` places `[data-region=primary]` directly before `TypingStrip` (`[data-region=typing]`), and the event strip is the strip's first child. That leaves 2 px of top padding (`TypingStrip.module.css:1`, `.strip`) and no gap.
- On the phone, `BattleView.module.css:10` sets `.primary { min-height: 260px; overflow: visible; }`, and `TypingStrip.module.css` (phone `.strip { overflow: visible; }`) adds no stacking context. A box shifted down 22 px therefore paints over the top of the event strip. The harness hit-tests exactly that spot: `qa/duel.mjs:242` uses `r.top + min(r.height/2, 8)`, about 8 px into the strip, after `scrollIntoView({block:'center'})`.
- At 1280x720 the same cast view passes because desktop `.primary` has `overflow: hidden` (`BattleView.module.css:2`), which clips the shifted box.
- At rest (`transform: none`), the phone column is a normal flex flow (`.battle { display:flex; flex-direction:column; height:auto }`, line 9). Primary grows to fit its content, and nothing is absolutely positioned, so the strip and the incantation box should not overlap.

**Verdict:** a check-timing artifact of the harness (it samples mid-animation). This is not real clipping, and the vertical scroll is not the cause. Confidence: medium-high. The selector and line match is exact, and the geometry fits the 22 px shift. A settled-state snapshot has not been taken to confirm it.

**Exact minimal harness correction (preferred):** in `qa/duel.mjs`, between line 588 `await stageIs(P, 'cast');` and line 589 `await check(P, 'battle (casting)');`, wait for the handoff animation only. Other screens run infinite animations (marching frame, timers), so waiting on every animation would never finish.
```js
await P.page.evaluate(() => Promise.all([...document.querySelectorAll('[data-handoff]')].flatMap(e => e.getAnimations({ subtree: true })).map(a => a.finished)));
```
**Optional runtime hardening (only if root wants the transient overlap gone for riders too):** add to the phone block in `CastPanel.module.css` (line 23, `@media (max-width: 760px) { .meta { flex-wrap: wrap; } }`) `.handoff { animation-name: none; }`, or swap the keyframe's `translateY(22px)` for a shift of 0. This changes only the entrance motion, keeps the 18 px and larger text and the vertical scroll, and does not hide any overflow. Rejected: `overflow: hidden`/`clip` on phone `.primary` (would hide real content overflow), smaller event or incantation text, and z-index changes.
