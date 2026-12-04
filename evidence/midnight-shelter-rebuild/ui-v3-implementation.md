# UI v3 implementation: battle visuals, independent part

**Author:** Kiro CLI, UI session. All files below were written by Kiro CLI.
- I ran no browser, build or server, did not restart port 4182, and ran only the focused UI Node tests.
- Nothing is staged, committed or published, and no media file was touched.
- I did not edit the avatar renderer (`WizardSvg`, `Portraits`), audio, content, `App.tsx`, specs, docs, shared engine, protocol, server, `DuelSlot` or package files.
- I read the specs and steering first. There is no v3 addendum in `.kiro/specs/midnight-shelter-rebuild/` or the steering file yet, so this work follows the root-approved plan `ui-v3-visual-plan.md`.

**Status: ready for contract integration. Not browser-verified.**

## Changed and new files (UI-owned)

| File | What |
|---|---|
| `src/battle/cards/motifs.ts` (new) | Pure data:<br>- `CARD_MOTIF` maps all 30 card ids to 16 motif families. `motifOf` has a stable fallback for unknown ids.<br>- `MOTIF_ACCENT` holds the accent inks.<br>- `ornamentAngles` makes seeded rune ticks, so cards that share a motif differ.<br>- `difficultyPips` maps letters to 1–5 pips; `tierOfDamage` maps damage to tiers. |
| `src/battle/cards/Motif.tsx` (new) | The 16 engraved SVG motifs (64×64; ink strokes plus one accent fill), drawn fresh as code art. The motifs are hex, wisp, candle, lantern, note, fang, grave, bone, seal, halo, star, hand, knot, scroll, book and chalice. |
| `src/battle/cards/CardParts.tsx` (new) | `MotifPlate`, `NameStars`, `RarityCorners` (studs for 3★, filigree corners for 4★ and 5★), and `FactChips` (damage blades, heal cross and difficulty pips). |
| `src/battle/cards/Card.module.css` (new) | Five rarity frames by `data-stars`: iron, bronze double rule, silver with studs, gold filigree, and ember gold with a slow 6 s glint.<br>- Ward cards get a teal inner rule and a WARD ribbon; at full Spirit the frame is dashed with a SPIRIT FULL ribbon.<br>- Cards deal in, staggered 60 ms; hover lifts them 4 px.<br>- Focus ring.<br>- Reduced-motion overrides.<br>Solid fills only, no gradients. |
| `src/battle/Hand.tsx`, `Hand.module.css` | Illustrated cards: motif plate, key badge, name (20 px), stars glyph and number, exact incantation (18 px mono), damage and heal chips (18 px), difficulty pips, and a facts line with real letter and word counts, risk and typo cost. Wards add a heal sentence.<br>- The visible "Choose a spell…" title moved into the stage route line (now 18 px); a hidden heading keeps it for screen readers.<br>- Three equal columns. Cards are sized by content: no `overflow: hidden` on cards, and no flex-basis-0 shrinking. |
| `src/battle/CastPanel.tsx`, `.module.css` | The chosen card's plate, name, stars and chips head the casting panel. A 260 ms "turn" hand-off is keyed by card id and hand round, and starts from the chosen slot's side. It is decoration only: the engine already accepts typing. The final seal uses the seal motif. The jinx note is now 18 px. |
| `src/battle/fx/events.ts` (new) | Pure selectors:<br>- `latest`, `launchOf`, `impactOn`, `healOn`.<br>- `spiritChange` gives the signed health delta from impact, typo, curse-failed, jinx-resisted, a paid peek or a heal; zero impacts are ignored.<br>- `clashPoint` gives the meeting point from the previous frame's packets. |
| `src/battle/fx/Fx.tsx`, `fx.module.css` (new) | `Burst` (sparks or shards, at most 12 nodes, deterministic angles), `Streak` (a staff streak line) and `ClashMark` (an 8-ray star with "CLASH"). All are one-shot, 0.26–0.5 s and local. Reduced motion hides Burst and Streak; the clash star stays static. |
| `src/battle/Lane.tsx`, `.module.css` | Launch flare at the YOU or FOE end cap. Player packets show a motif glyph (the card motif when the packet carries `cardId`, otherwise a tier glyph) and a tier ring. The final seal has its own style. A LETHAL tag shows when the packet carries `lethal: true`. The clash mark is placed at the computed meeting point. On phone the source-name prefix is hidden so damage and ETA stay visible. |
| `src/battle/Stage.tsx`, `.module.css` | Actors are wrapped in aspect-ratio figures with anchor custom properties: `--staff-x/y`, `--chest-x/y`, `--hand-x/y`, with measured defaults. Effects:<br>- Gold staff streak and sparks at the player's launch; red streak from the boss hand at the rival's.<br>- Shards and a recoil on impact (the wizard moves left, the boss right).<br>- Teal motes and a "+N" number on a heal.<br>The route line is 18 px, wraps instead of using an ellipsis, and has a solid backing. Under reduced motion a static red outline replaces the recoil. |
| `src/ui/Meter.tsx`, `Meter.module.css` | Optional `pulseKey` and `delta` props, backward compatible:<br>- A 400 ms inner pulse, red for a loss and teal for a gain.<br>- A "−N" / "+N" chip inside the bar (18 px).<br>- A pale trailing segment that shrinks 150 ms after a loss.<br>`role=meter` and `aria-valuenow` stay on the same element. |
| `src/battle/Hud.tsx` | Passes `spiritChange` to both Spirit meters. Has a documented integration point for the engine's effective pace metric. |
| `src/battle/Cutin.tsx`, `.module.css` | Solid background in place of the radial gradient. An SVG ember ring with 12 flame teeth turns into place once (1.2 s); the full-figure wizard sits in front. The effect sentence is unchanged. |
| `src/battle/BattleView.module.css` | Footer hint raised from 14 px to 18 px (`nowrap` on desktop, wraps on phone). |
| `tests/ui-cards.test.ts` (new, 5 tests) | Motif coverage for all 30 ids, stability and unknown-id fallback, difficulty band edges, a content check (all 5★ cards are 5 pips and all 1★ cards are 1 pip), health-pulse selection and window, and clash midpoint. |

## Kept unchanged on purpose

- **QA selectors:** `data-card`, `data-slot`, `data-effect`, `data-text`, `data-region`, `data-packet`, `data-from`, `data-pos`, `data-curse*`, `data-memory*`, `data-jinx*`, `data-typing-cue`, `data-action`, `data-event-strip`, `data-echo`, and `role=meter` with `aria-valuenow`.
- **Card text for QA regexes:** "Damage N" (screen-reader text before the number), "Heal N", "Risk …", "Ward: heals N Spirit after you finish typing it." and "Spirit is full".
- **DuelSlot compatibility** (checked by a read-only sub-agent): the exports and props of `Hand`, `CastPanel`, `Lane`, `Cutin` and `TypingStrip` are unchanged, and every Hud and Stage class name DuelSlot uses still exists.
- **Input:** nothing disables input for a pending lethal packet or for old ward assumptions. The UI ends a battle only on the engine's `won`/`lost` phase, as before.

## Layout budget (calculated, not measured in a browser)

**1280×720, primary panel inner height 218 px.**

| Card case | Content height | Available |
|---|---|---|
| Worst ordinary card (3 incantation lines, which only `inexorable-revenant` needs at about 35 characters per line; 1–2 fact lines) | about 179–197 px | 198 px |
| Ward cards (incantations of at most 25 letters, so 1 line; facts plus heal sentence 2–3 lines) | about 171 px | 198 px |

**1366×768:** wider cards and the same panel height.

**Phone:** cards stack at content height (vertical scroll allowed); no horizontal overflow source was found by the audit.

**Risk:** the margin is small for `inexorable-revenant` at exactly 1280 px. This needs the serialized `qa/layout.mjs` measurement.

## Read-only sub-agent audit (one native Kiro sub-agent; it read files only, ran nothing and wrote nothing)

| Finding | Action |
|---|---|
| The plate's size class `card` collided with the card class (the plate inherited card padding, animation and hover) | Fixed: renamed to `plateCard`, `plateCast` and `platePhone`. |
| Focus ring lost because `.card` sets its own `box-shadow` | Fixed: explicit `.card:focus-visible` ring. |
| Effect `key` set inside the Fx components did nothing | Fixed: keyed at the call sites in `Lane` and `Stage`. |
| The figure span was keyed by the hit id, which remounted `WizardSvg` twice per hit | Fixed: key removed. A second hit inside the 0.7 s window does not restart the recoil, but its shards do restart. |
| The 5★ glint stayed as a static bar under reduced motion | Fixed: hidden under reduced motion. |
| Undefined module classes produced the literal class `undefined` | Fixed with `?? ''`. |
| The phone incoming packet text could be cut by the lane clip | Fixed: the source prefix is hidden on phone. |
| Possible clipping of ward cards with 3 text lines | Not applicable to the real content (every ward incantation is at most 25 letters, so 1 line). Left as is and flagged for the layout run. |
| The duel footer is 44 px, not 28 px | Noted; the cards still fit (the stage absorbs it). |

## Tests run (Node only)

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0. An earlier run showed a transient TS2352 in `tests/avatar.test.ts`, owned by the media agent and not edited by me. It was gone at the final run. | `raw/ui/ui-v3-typecheck.txt` |
| `node --experimental-strip-types --test tests/ui-cards.test.ts tests/ui-strip.test.ts` | 9 tests, 9 pass | `raw/ui/ui-v3-ui-tests.txt` |

I did not run the full `npm test` (parallel writers), any browser QA, or the build.

## Integration pending (engine and media contracts)

1. **`Packet.cardId?`.** The lane shows the real card motif once present; until then a tier glyph.
2. **`Packet.lethal?`, or a `pendingLethal` selector.** The LETHAL tag renders when present; absent shows nothing. I invented no lethal logic.
3. **Clash position.** `clashPoint` derives it from the previous frame's packets. If the engine adds `GameEvent.pos` on `counter`, `Lane.tsx` should prefer it (one-line change).
4. **`GameEvent.packetId`.** Not needed now: effects key on event ids.
5. **Effective rival pace.** `Hud.tsx` shows engine cast progress ("Rival casting n/N words"). No pace number is invented. When the engine exposes an effective-pace metric, it goes into this label. The Briefing's nominal WPM text belongs to a screen I did not change.
6. **Avatar anchors and pose.** The Stage figures read `--staff-x/y`, `--chest-x/y` and `--hand-x/y`. The current values are defaults measured from the SVG viewBox (staff tip at about 98,42 of 120×200) and the boss images. If the media agent exports anchors, the Stage sets these properties from them. A `pose` prop can be passed to `WizardSvg` when it exists; nothing depends on it now.

## Provenance

All art is deterministic code art (SVG and CSS) by Kiro CLI. No raster asset was created, regenerated or changed. The existing media are untouched.

## Still to verify (needs a serialized browser token)

- `qa/battle-cards.mjs`: its card regexes are kept compatible.
- `qa/layout.mjs` at 1280×720, 1366×768 and 390×844: card fit, especially `inexorable-revenant`.
- `qa/feedback.mjs`: contrast of the chips and pips, and the footer size.
- A reduced-motion run.
- Screenshots of the cards, launch, clash, impact, heal pulse and cut-in, inspected for theatrical quality and readability.

No human-readability or device claim is made.

## Integration round: dark-fantasy art direction, engine v3 and avatar API, wizard selector

**Author:** Kiro CLI, UI session. I ran no browser, build or server. Only focused UI Node tests and typecheck were run. I did not edit global `tokens.css` or `base.css` (root), avatar files (media agent), the engine, protocol, server or `DuelSlot` (engine/server agents), storage (root), or content and docs.

### Art direction: original dark fantasy (no copied characters, UI, icons or fonts)

- **Palette.** Every battle colour now uses root's tokens: soot stone, worn slate, tarnished bronze lines, bone ink, tarnished gold, `--candle`, verdigris teal, ashen lilac, dried oxblood. Component-local solids are used only where a token does not exist: parchment `#e2d4b1` and iron-gall ink. The saturated v1 accents are gone: neon cyan, violet, pink, `#ffd36b`/`#ff6a55` and the radial gradients in the cut-in and wizard screen. Muted motif inks are in `motifs.ts` `MOTIF_ACCENT`.
- **Cards.** The body is worn stone (`--panel-2`) with a drop edge. The incantation is set on a **parchment strip**: dark ink on vellum, about 13:1. The frame metals are iron, bronze, worn silver, tarnished gold and ember-gilt. The 5★ glint is now a slow 7 s candle-coloured line, hidden under reduced motion.
- **Casting panel.** The incantation sits on parchment. The Incantation colours were redone for parchment: moss-dark typed text, the next letter reversed out on soot, wrong letters on dried blood.
- **Emoji replaced by original SVG sigils** (`src/battle/cards/Sigils.tsx`): shield (DEFEND), reticle (TARGET), wisp (ghost names), seal tick (SELECTED), lethal mark, and lane chevrons.
  - Kept: the swarm ghost "✔" suffix, because the root-owned QA bot (`qa/lib/bot.mjs`) reads it. It is rendered with `font-variant-emoji: text`.
- **Effects.**
  - Sparks are now small warm embers (6 instead of 8–10).
  - Recoil brightness is lowered from 1.8 to 1.45.
  - Clash star in tarnished gold with "CLASH −N".
  - Health pulses use oxblood or verdigris; meter fills are dark moss, oxblood, bronze and ash violet, so bone text on them is at least 6:1 (my calculation).
  - The cut-in has a solid background and a tarnished-gold ember ring.
  - Still: no full-screen layers, nothing faster than a one-shot, and reduced motion leaves static text and outlines only.

### Engine v3 wiring (actual exports read from `src/shared/engine/battle.ts` and `types.ts`)

| API | Used in | How |
|---|---|---|
| `botMoveView(b)` | `Hud.tsx` centre meter (pure text in `hudText.ts`) | Shows "WINDUP · Grave Toll ×3 12/30", "OPENING · rival recovers 1.3s" or "STAGGERED …". The aria-label stays "Rival casting", so QA selectors keep working. The rival's real typing rate is shown as "N WPM" (`charsPerSecond × 60 / 5`), only during a windup. The phase ("Phase 2/3") is shown next to the boss name, with the phase name in the tooltip. If the view is null (training, quiet rival), it falls back to the legacy pressure meter. |
| `effectivePace(b,'a')` | `Hud.tsx` (player name row "N WPM now"), `TypingStrip.tsx` ("Pace N WPM (last Ns)") | This is the engine's recent-window standard WPM. The accuracy shown is still the lifetime `accuracyOf`, which is what the seal gate uses. No nominal or fixed pace is printed. |
| `pendingLethal(b,'a')` / `(b,'b')` | `Lane.tsx` | The incoming packet that would end you gets a blood "LETHAL" tag. Your packet that would finish the rival gets a gold "FINISHING" tag. Both are advisory; nothing gates input on them. |
| `sealInFlight(b,'a')` | `Stage.tsx` line "Your final seal is in flight: lands in N s. Keep casting.", `Hud.tsx` and `TypingStrip.tsx` idle text | Ordinary actions stay live. The UI still ends a battle only on the engine's `won`/`lost` phase. |
| `Packet.cardId` / `stars` | `Lane.tsx` | The lane token shows the card's own motif; without one it shows a tier glyph. |
| `GameEvent.pos` / `removed` on `counter` | `Lane.tsx`, `Fx.tsx` | The clash mark sits at the exact `pos` and reads "CLASH −removed". The previous-frame estimate is kept only as a fallback. |

### Avatar API wiring (actual exports in `src/ui/avatar/{painted,anchors}.ts`, `WizardSvg` pose prop)

- **Pose.** `wizardPose(b)`, pure, in `fx/events.ts`, unit-tested:
  - Panic wins: while the engine's `panicLeft` is above 0, the pose is `hit` if an impact landed in the last second, otherwise `panic`.
  - A launch in the last 0.5 s gives `cast`; anything else is `idle`.
  - The `panic` prop is still passed as before.
- **Anchors.** `wizardAnchors(look)` gives the painted portrait's own points, or the drawn wizard's points with its height. `BOSS_ANCHORS[boss]` gives the boss hand and chest. Both set the Stage's `--staff-*`, `--chest-*` and `--hand-*` properties. The figure box uses the painted portrait's real aspect ratio (`width/height`), or 120/200 for the drawn wizard.
- **Facing.** A painted portrait with `staffSide: 'left'` (Ember) is drawn with `flip` and its anchors are mirrored, so the staff and the streak face the rival.
- No avatar file was edited.

### Wizard screen (ownership extended to me): painted portrait or custom drawn wizard

- **Mode selector.** A "Wizard style" radiogroup in the left column under the preview: **Painted portrait** ("A finished illustrated wizard with a fixed face and outfit.") or **Custom drawn wizard** ("Build your own: skin, hair, height, build, robe, staff and gear."). It uses `role=radio` with `aria-checked`, roving `tabIndex`, arrow keys, tap or click, and a gold inset frame for the selected item.
- **Painted mode.**
  - A 2×2 grid of `PAINTED_PORTRAITS` from `src/ui/avatar/painted.ts`. Each entry has its `thumbSrc` thumbnail, `name` and `description`; no paths are hard-coded. It is a radiogroup with arrow keys and writes `portrait`.
  - The eight appearance groups are **hidden**, with an honest note: "A painted portrait is a fixed illustration: hair, skin, height, build, robe, staff and gear do not change it. Choose Custom drawn wizard to shape your own."
  - Name, pronouns, bio and voice stay; voice is labelled as independent of the portrait.
- **Custom mode.** Keeps every original drawn-wizard control.
- **Preview.** Rendered by `WizardSvg` for the chosen look, with a "Show the hurt face" checkbox (pose `panic`).
- **Fit.** My estimate and the sub-agent's are about 610 px (painted) and 555 px (custom) of the 672 px available at 1280×720. On phone the preview is a fixed 280 px.
- **QA note.** A fresh profile now starts in painted mode, so a QA script that clicks custom appearance options must first click `[data-mode=custom]`. `qa/wizard.mjs` belongs to the QA session.

### Read-only sub-agent audit (second one; it read files only and ran nothing)

| Finding | Action |
|---|---|
| Mode and portrait buttons lacked `font-family` | Fixed: `inherit`. |
| Phone preview could collapse | Fixed: a fixed 280 px preview on phone. |
| Ember's staff on the left sent the streak across the body | Fixed: flip plus mirrored anchors. |
| Typing-strip fallback text claimed a seal in flight | Fixed: uses `sealInFlight`. |
| Ward-broken meter said "cast the seal" while it flies | Fixed. |
| Phase name only in a tooltip | Fixed: "Phase n/m" is visible, the name is in the tooltip. |
| Own seal marked LETHAL | Fixed: it is marked FINISHING instead. |
| A dead `#fff` colour | Removed. |
| The figure's aspect ratio can drift if the column clamps its width | Not changed. Desktop actor columns are at least 150 px and the widest figure needs about 148 px; it needs the layout run. |
| The fallback aspect ratio is wrong if a painted image fails to load and the drawn wizard is shown | Documented. This is a rare path, and the painted renderer is the media agent's. |
| Swarm "✔" | Kept, because the QA bot depends on it. |

### Tests (Node only)

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `raw/ui/ui-v3-integration-typecheck.txt` |
| `node --experimental-strip-types --test tests/ui-cards.test.ts tests/ui-strip.test.ts` | **11 tests, 11 pass.** The new tests cover the wizard pose rules, the rival HUD line (windup, volley, opening, stagger) and the 5-character WPM conversion. | `raw/ui/ui-v3-integration-ui-tests.txt` |

The full `npm test`, the build and all browser QA were not run.

### Files changed this round

- `src/battle/{Hand.tsx, CastPanel.tsx/.css, CursePanel.tsx/.css, Lane.tsx/.css, Stage.tsx/.css, Hud.tsx/.css, TypingStrip.tsx/.css, Incantation.module.css, MemoryPanel.module.css, Cutin.tsx/.css}`
- `src/battle/cards/{motifs.ts, Motif.tsx, Card.module.css, Sigils.tsx (new)}`
- `src/battle/fx/{events.ts, Fx.tsx, fx.module.css}`
- `src/battle/hudText.ts` (new)
- `src/ui/{Meter.tsx, Meter.module.css}`
- `src/screens/{WizardScreen.tsx, WizardScreen.module.css}`
- `tests/ui-cards.test.ts`

### Source freeze and what acceptance still needs

**The UI-owned source is frozen for contract integration.** Pending:

1. **Serialized browser QA** on the current build:
   - `battle-cards`, `memory-curses`, `first-use` and `story-wins`. Their text selectors are kept, except that the wizard screen now defaults to painted mode.
   - `wizard`: needs `[data-mode=custom]` before the custom options.
   - `layout` at 1280×720, 1366×768 and 390×844 (card fit, especially `inexorable-revenant`; the wizard screen in both modes).
   - `feedback`: contrast of the parchment strip, chips, meter fills and pips; footer 18 px.
   - `keyboard-focus`: radiogroups and focus.
   - A reduced-motion run.
2. **Screenshot review** of the cards, the casting panel, launch, clash with removed strength, impact, the heal pulse, LETHAL and FINISHING tags, the cut-in, and the painted and custom wizard screens.
3. **Engine follow-ups that may affect the UI:** whether stage `seal-flight` still occurs. If the engine no longer uses it, the primary-panel "flight" view is simply unused. The duel snapshot also needs the new `Packet`/`GameEvent` fields if the duel screen is to show motifs and clash positions (server/engine agents).
4. **Media:** if a painted portrait image fails, the drawn fallback uses the portrait's aspect ratio. Minor, and owned by the media agent's renderer.

All art is deterministic code art by Kiro CLI, plus the media agent's existing painted portraits read through its API. No media was created, regenerated or changed by me.

## Final finish before the root QA (source only; no browser, no full suite, no build)

**Engine semantics read first** (`src/shared/engine/battle.ts`): `arrive()` checks `accuracy(correct, attempts)` against `config.gate` **when the seal lands**. Below the gate it emits `final-failed` and calls `queueFinal()`, which clears the seal and re-opens the final task when the side next chooses. The seal therefore does **not** auto-resolve later: it has to be typed again. Correct keys raise accuracy at any time, and ordinary casting continues while the ward is broken and while the seal flies.

| # | Change | Files |
|---|---|---|
| 1 | **Accuracy-gate status** (display only). `sealGateStatus()` is shown in the Stage under the route line, 18 px, on oxblood with a solid backing; it does not touch the curse panel. It shows only when the gate is above 0 (so never in Practice or Training), the rival's ward is broken, and `accuracyOf(b,'a')` is below `b.config.gate`. Current accuracy is printed with one decimal, rounded **down** (96.96% shows as 96.9%, never as "97%"). Three cases (examples):<br>- Seal flying: "Seal will fail on arrival (1.3s): accuracy 96.4%, need 97%. Type accurately to raise it before it lands."<br>- Typing the seal: "Seal held: accuracy 96.4%, need 97%. Type accurately; it is checked when the seal lands."<br>- Still on a card: "Final seal locked by accuracy: accuracy 96.4%, need 97%. Keep casting accurately, then cast the seal."<br>No input is disabled and no result is changed. | `format.ts`, `Stage.tsx`, `Stage.module.css` |
| 1b | The typing-strip accuracy used `toFixed(0)` (96.6% displayed as "97%" next to "need 97%"). It now uses the same round-down one-decimal value. | `TypingStrip.tsx` |
| 2 | **HUD rival fallback.** The rival is "quiet" only when it is configured not to type (`rivalWpm <= 0`). If `botMoveView` is null otherwise, the meter reads neutrally "Rival: awaiting next move". Nothing is inferred from `wardBroken`. The legacy pressure meter is removed. The aria-label "Rival casting" is kept. | `Hud.tsx` |
| 3 | **Friendly numbers.**<br>- `seconds()` rounds up to a tenth, clamps at 0 and shows "—" for a non-finite value. A windup at rate 0 used to print "Infinity".<br>- `moveLine` prints whole characters: engine `typed` is fractional, which produced strings like "12.3333/30".<br>- `wpmFromCps` and the player pace are guarded against non-finite values.<br>- The jinx timer and the seal timer use `seconds()`. | `format.ts`, `hudText.ts`, `Hud.tsx`, `CastPanel.tsx`, `Stage.tsx` |
| 4 | **Palette check.** One leftover plum value (`#1b1219` in the card focus ring) is now `var(--panel-2)`. A grep of `src/battle`, `Meter` and `WizardScreen` finds none of the old plum or neon values. | `cards/Card.module.css` |
| 5 | **Wizard selectors unchanged:** `data-mode=painted|custom`, `data-portrait=<id>`, `data-action=wizard-continue`. | none |

### Tests (Node only)

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `raw/ui/ui-v3-finish-typecheck.txt` |
| `node --experimental-strip-types --test tests/ui-cards.test.ts tests/ui-strip.test.ts` | **13 tests, 13 pass.** The new ones cover friendly seconds and percentages, whole-character windup, non-finite guards, and the three gate messages plus the cases where none is shown (no gate, gate met, ward intact). | `raw/ui/ui-v3-finish-ui-tests.txt` |

The engine, server and duel tests belong to other agents and were not run or touched by me.

### Readiness

**UI-owned source is FROZEN** for the root's serialized QA. What still needs a browser (root runs it):

- **Layout** at 1280×720, 1366×768 and 390×844. Known risk: the longest ordinary card (`inexorable-revenant`, 3 incantation lines) needs about 197–199 px of the 198 px inside the card, by my calculation. The margin is about 1 px or less, so it may clip at exactly 1280×720.
- **Stage.** The gate message wraps to two lines at laptop width. By my estimate the mid-column stack (route line, gate message, lane) needs about 182 px of the roughly 244 px available. Not measured.
- **Wizard QA.** A fresh profile starts in painted mode, so `qa/wizard.mjs` must click `[data-mode=custom]` before the custom options.
- **Contrast.** The parchment strip, chips, meter fills and gate line need the computed contrast check (`feedback.mjs`).
- **Screenshots** of the cards, casting panel, gate status, clash, LETHAL and FINISHING tags, cut-in, and both wizard modes. A reduced-motion run.
- **The swarm "✔"** is kept for the root-owned QA bot.

No App, content, Briefing, Map, Result, spec, protocol, engine, server, DuelSlot, avatar, audio, global CSS or media file was edited.
