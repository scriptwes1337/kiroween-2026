# Diagnosis: UI targeted QA r1 (read-only)

**Author:** Kiro CLI, UI session, read-only. I wrote only this file. I ran no test, browser, build or server, and edited no source or QA file.

**Inputs read:**
- `v3/raw/v3-12-qa-targeted-r1.txt`
- `qa/feedback.mjs` (snap at lines 60–80, panic and launch checks)
- `qa/layout.mjs` (jinx worker at lines 311–327)
- `qa/lib/bot.mjs:25` and `qa/lib/practice.mjs` (`clipped`)
- `src/battle/cards/{Card.module.css, CardParts.tsx}`
- `src/ui/Meter.tsx` and `src/battle/hudText.ts`
- `src/ui/avatar/PaintedWizard.tsx`
- `src/shared/engine/balance.ts` `BOSS_PLANS`

Confidence levels are my own estimate from reading the code. Nothing below was confirmed by running anything.

## 1. Card contrast failures: name, stars, key badge (high confidence: transparency during the deal animation, not the steady-state colours)

**Causal chain:**
- `Card.module.css:11` gives each card `animation: deal 0.24s ease-out both; animation-delay: calc(var(--i)*60ms)`.
- `@keyframes deal` (line 60) starts at **`opacity: 0`**, and `both` holds that until the delay ends. Every card is therefore partly transparent for the first 240–360 ms after a hand is drawn.
- The checker composites opacity and measured during that window. The background values in the raw output fit a card at roughly 40–65% opacity over the stone backdrop:
  - The key badge on `--gold` #d4b06a measured as rgb(143,119,73), rgb(170,142,86) and rgb(116,97,60).
  - The card body `--panel-2` #262118 measured as rgb(28,24,18).

**Steady-state colours meet the target** (my calculation): gold-ink on gold is about 9:1, stars `--gold` and ☆ `--muted` on `--panel-2` are about 7–8:1, and name `--ink` on `--panel-2` is about 12:1.

**Minimal runtime fix:** remove `opacity` from `@keyframes deal` and keep the 14 px translate only. Cards are then never translucent, and reduced motion is unaffected.

**Harness alternative:** wait at least 400 ms after a new hand before sampling. The runtime fix is better, because a translucent card is briefly hard to read for real players too.

## 2. Phone HUD "OPENING · rival recovers…" cut (high confidence: a real runtime truncation)

- `span._text_` is the Meter text. It is `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` (`Meter.module.css`) inside a 245 px meter at 390 px.
- "OPENING · rival recovers 1.3s" plus 16 px padding needs about 259 px (raw: scroll 259 > client 245). WINDUP lines with long move names ("WINDUP · Twin Brand ×2 12/30") are at the same limit.

**Minimal runtime fix:**
- Shorter `moveLine` strings in `src/battle/hudText.ts`:
  - `OPENING ${s}` (instead of "OPENING · rival recovers …")
  - `STAGGERED ${s}`
  - `WINDUP ${name}${volley} ${typed}/${chars}`
- And/or a phone rule in `Meter.module.css` under `@media (max-width: 760px)`: `.meter { height: auto; min-height: 26px } .text { white-space: normal; }`.
- The unit test in `tests/ui-cards.test.ts` asserts the current strings and must be updated with them.

## 3. Layout "text cut" and `clipped` failures on `p.sr-only` / `span.undefined` (high confidence: harness false positives)

**What the failures are:**
- `p.sr-only` "Choose a spell: press 1, 2 or 3…" is the screen-reader heading in `Hand.tsx`.
- `span.undefined 24>1` is the `<span class="sr-only">Damage </span>` / `Heal ` inside the chips.
- `.sr-only` (base.css) is deliberately 1×1 px with `overflow: hidden; clip-path: inset(50%)`, so every such element "clips" by construction.
- "undefined" in the selector comes from `practice.mjs` `clipped()`, which builds the class with `className.split('_')[1]`. That is undefined for a global, non-module class.

**Harness fix** (in `layout.mjs` text-cut and in `qa/lib/practice.mjs clipped()`): skip elements that match `.sr-only` or sit inside one, or elements with `clip-path: inset(50%)` or a 1×1 box.

**No runtime change.**

## 4. Jinx "NOT REACHED" at all three viewports (medium–high confidence: harness scenario out of date after the v3 cadence)

- `layout.mjs:311–327` relies on "the word jinx is the Devil's second attack (practice seed 3)". That was the legacy `attackPlan` (`balance.ts:83`).
- Practice now uses `BOSS_PLANS` (`modes.ts:14 boss: BOSS_PLANS[chapter]`).
  - The **Devil's** first phase is `['brand','brand','hex','brand','hellfire','brand','jinx']` (`balance.ts:143`), so the jinx is the **7th** move. It is behind a curse (hex) that the worker answers with Shift+Enter.
  - The **Black Veil (moth)** phase 1 is `['veil','swarm','whisper',…]` (`balance.ts:129`), so its jinx ("Whisper") is the **3rd** move, right after the swarm curse.

**Harness fix:** use moth, break the swarm curse through the keyboard as the curse worker already does, keep a long card in `cast` with few letters typed, and widen the loop bound. Or use the Devil and expect the 7th move.

**Not verified:** whether a jinx move is skipped or turned into damage while the player is busy (curse, grace) under v3. That is engine semantics; please ask the engine owner.

## 5. feedback: panic `null/null` and rival meter `NaN` (high confidence: harness selectors written for the old DOM)

**Panic portraits:**
- `feedback.mjs:74–75` queries `[data-role=you] svg[data-panic]` and `[data-region=hud] svg[data-panic]`.
- A fresh profile now uses the **painted** wizard, which renders `<span role="img" data-avatar="painted" data-panic data-pose data-stress …><img></span>` (`PaintedWizard.tsx:31`, `:37`, `:44`). There is no `svg`, hence `null`. The attribute values themselves are correct.
- Harness fix: `[data-role=you] [data-panic]` and `[data-region=hud] [data-panic]`. Alternatively, `data-pose`/`data-stress` give the richer state.

**Boss image in the HUD:**
- `feedback.mjs:77` uses `q('[data-region=hud] img')`. That now returns the **wizard's** painted face image first (raw: `/assets/wizard/ember.webp`), which is why "bot panic … HUD" fails.
- Harness fix: select the boss face. For example, the last `[data-region=hud] [role=img] img`, or `img[src^="/assets/"]:not([src*="/wizard/"])`.

**Rival casting meter:**
- `feedback.mjs:66–69` parses `/(\d+) words/` from the meter text and reads the fill width from `castEl.firstElementChild`.
- Both changed:
  - With the engine move view the text is `WINDUP · <move> typed/chars`, with no "words".
  - In the v3 Meter the first child is `.bar`, and the fill is `.bar > .fill` after `.trail` (`Meter.tsx`).
- `castWords` is therefore 0, `pct` is NaN, and every "Rival casting" check reads NaN.
- `role=meter`, `aria-label="Rival casting"`, `aria-valuenow` (typed characters) and `aria-valuemax` (move characters) are present and correct.
- Harness fix: read `aria-valuenow` and `aria-valuemax`.

**Unknown assist size:** the "+0.4 words per typo" expectation is the legacy pressure model. How much a typo adds to the v3 bot windup, and in what unit, is engine semantics that I did not verify. Please ask the engine owner before asserting a number.

## 6. Launch damage "strip 6 vs card 64", and battle-cards "Damage / 12" (high confidence: a runtime text-structure issue plus the harness parse)

**"strip 6 vs card 64":**
- `qa/lib/bot.mjs:25` reads card damage with `/Damage (\d+)/` on `button.textContent`.
- In `CardParts.tsx:51` the damage chip is `<span sr-only>Damage </span>{damage}`, followed with no separator by the pips (no text) and the facts line, which starts with the letter count ("4 letters, 1 word…").
- `textContent` is therefore "…Damage 64 letters…", the regex takes **64**, and the real 6 is lost. The strip value 6 was correct.

**"Damage / 12" in battle-cards:**
- The `.dmg` chip is `display: inline-flex`. Its children (svg, the sr-only span, the number text) are flex items, so `innerText` puts line breaks between "Damage" and "12". `/Damage \d+/` then fails.

**Minimal runtime fix:**
- In `CardParts.tsx`, wrap the label and number in one inline span, `<span><span className="sr-only">Damage </span>{damage}</span>`, so `innerText` is "Damage 12". Do the same for Heal.
- Add a trailing separator, for example `<span className="sr-only">. </span>`, so `textContent` cannot run into the next number.
- Optionally expose `data-damage={c.power}` and `data-heal={c.heal}` on the card button for harnesses.

**Harness fix:** prefer `data-damage` over regex on `textContent`.

## Not diagnosed (outside this request)

- battle-cards "rival loses Spirit on arrival (60 -> 60)" and "Spirit rises once on completion (93 -> 93)". These are possibly the v3 cadence (counters, timing), but I did not check them.
- feedback "Backspace does not recover accuracy" (the pace text changed between reads, accuracy unchanged).
- feedback "incoming label" format (leading space before "Grinwick").
- duel seal timing.
