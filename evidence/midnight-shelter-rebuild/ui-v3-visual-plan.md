# UI v3 visual plan: battle polish

**Author:** Kiro CLI, UI session. This is a plan only. I made no source edits, ran no browser, test, build or server, and used no sub-agents this turn.

**Read for this plan:** `src/battle/**`, `src/ui/{Stars,Meter,Button}.tsx`, the CSS modules, `content/spells.json` (30 cards) and the `battle.ts` exports. Root's coordination notes set the boundaries below.

## 0. Goals and limits

- **Theatre without noise.** Each of the 30 cards gets its own illustration, a rarity frame and plain numbers. Choosing a card lifts it and flips it into the casting panel. A launch and an impact look different. Health bars pulse when hit.
- **Effects stay local.** Every effect plays at the place where it happens: staff tip, lane, target or health bar. Nothing flashes the full screen, and nothing repeats faster than about 3 Hz. Each effect is 160–600 ms and is restarted by its event key.
- **Reduced motion.** The `data-motion='reduce'` setting (system or in-app) removes translation, rotation and particles. What remains is a static outline, a colour change and the same text.
- **Battle keeps running until impact.** Typing, choosing and casting stay live while a lethal packet is in flight. The UI ends the battle only on the engine's `won`/`lost` phase. A pending lethal spell is shown as a label on its packet and does not freeze anything.
- **Readability.**
  - Instructions, the event strip, the card name, damage and heal are at least 18 px; typing is 22–28 px.
  - Secondary labels are 14 px minimum.
  - Text contrast is at least 4.5:1 on solid backing. No text sits directly on an image or gradient.
- **Layout.**
  - No document or nested scroll at 1280×720 and 1366×768.
  - At 390 px the page may scroll vertically, never horizontally.
  - The grid budget in design §8 stays: HUD 72, stage flexible, primary panel 232, typing 84, footer 28.
- **Style.** No generic gradient boxes and no canvas particle noise. Everything is SVG or CSS on the existing palette tokens, framed like engraved plates.
- **QA selectors.** Existing selectors stay so the QA scripts keep working: `data-card`, `data-slot`, `data-effect`, `data-text`, `data-region`, `data-packet`, `data-from`, `data-pos`, `data-curse*`, `data-memory*`, `data-jinx*`, `data-typing-cue`, `data-action`, `data-event-strip`, `data-echo`.

## 1. Card graphics (deterministic SVG, new)

### 1.1 Motif families

A new `src/battle/cards/motifs.tsx` holds one SVG symbol per motif in a 64×64 viewBox, stroke-engraved in two inks. A `motifOf(cardId)` lookup maps each card to a motif and an accent colour. The same card always gets the same motif, accent and seeded ornament.

| Motif | Cards |
|---|---|
| Hex sigil | hex-bolt, omen-flash |
| Wraith wisp | wraith-spark, shade-sting, phantom-crypt, inexorable-revenant |
| Candle flame | crypt-flicker, ashen-candle, black-candle, candle-shroud |
| Lantern | hollow-lantern, lantern-ward, vigil-lamp |
| Bell / note | dirge-note |
| Fang | ghoul-nip |
| Gravestone | unquiet-grave, banish-unquiet, sepulchral-bolt, sepulchral-apparition |
| Bone | whispering-bone |
| Broken seal | shatter-seal |
| Halo | hallowed-ward, sanctum-light |
| Falling star | phantasmagorical-fall |
| Rising hand | necromantic-rise |
| Unravelled knot | chthonic-unravel, chthonic-sepulchre |
| Covenant scroll | spectral-covenant |
| Bell and book | excommunication |
| Chalice | transubstantiation |

A small seeded ornament (rune ticks, from the card id hash) makes cards that share a motif distinguishable.

### 1.2 Rarity frames

`src/battle/cards/CardFrame.module.css` draws the frames with CSS borders and corner SVGs, not gradients. Every frame also carries the star count as text, so rarity is never colour-only.

| Stars | Frame |
|---|---|
| 1 | Iron: plain 2 px rule |
| 2 | Bronze: double rule |
| 3 | Silver: double rule with corner studs |
| 4 | Gold: filigree corners |
| 5 | Ember gold: filigree corners plus a slow 6 s ember glint on the rule (off with reduced motion) |

**Ward cards** get a teal shield-shaped inner frame and a "WARD" ribbon. A ward at full Spirit gets a dashed frame and the ribbon reads "SPIRIT FULL".

### 1.3 Card layout

At 1280×720 a card is about 400 × 192 px.

```
┌───────────────────────────────────────────┐
│ [1] ┌──────┐ Phantasmagorical Fall        │  key badge, motif plate 56×56, name 20px
│     │motif │ ★★★★☆ 4/5                    │  stars glyph + number
│     └──────┘                              │
│ Phantasmagorical Excommunication Falls!   │  exact incantation, mono 18px, ≤3 lines
│ [⚔ 32] [✚ 8]  ▮▮▮▯▯ 39 letters · 3 words  │  damage/heal chips 18px bold; difficulty pips
│ Risk long · each typo −2 Spirit           │  14px label line
└───────────────────────────────────────────┘
```

- **Difficulty pips** come from length: 1 pip at 1–6 letters, 2 at 7–14, 3 at 15–27, 4 at 28–44, 5 at 45 or more. They show next to the real counts.
- **Damage chip:** a crossed-blades glyph and the number, gold on black. The **heal chip** is a teal cross and the number.
- **Phone:** cards stack full width, the motif plate is 44 px, and height is automatic. This keeps the 1a fix from the production diagnosis: no flex-basis-0 and no `overflow: hidden` on cards.
- **Space check at 720 px:** header 56 + text 66 + chips 28 + risk line 18 + gaps 12 = 180 px. That fits the 192 px available (176 px after padding). If a 68-letter text needs 4 lines, the text drops to 17 px; the risk line keeps 14 px.

## 2. Choose, lift and flip into casting

- **Hover/focus:** the card lifts 4 px and its frame brightens. With reduced motion there is an outline only.
- **Choose** (key 1/2/3 or tap): the chosen card lifts 10 px and scales to 1.03 over 120 ms. The panel then flips into the cast view with a 90° `rotateY` hand-off over 220 ms.
- **Mechanism.** The cast panel reuses the same `CardPlate` header (motif, name, stars, damage chip), so the flip reads as the same card turning to show its incantation. It is done with CSS keyframes keyed on `task.cardId` and the hand round. It does **not** use the View Transitions API, to keep Chrome-only risk low.
- **Timing.** The engine state changes immediately and typing is accepted from the first frame. The animation is decoration only.
- **Reduced motion:** a plain swap with the "✔ SELECTED" ribbon.
- **Unchosen cards** fade to 40% during the 120 ms lift and are removed with the hand. They never block input.

## 3. Launch, flight and impact (distinct)

| Moment | Where | Look | Duration |
|---|---|---|---|
| **Launch (player)** | From the wizard's staff tip into the lane start | A thin gold streak, an SVG line drawn with `stroke-dashoffset`, plus a 6-spark burst at the staff tip in the card's motif accent | 260 ms |
| **Launch (rival)** | From the boss's hand anchor | The same streak in blood red, with "◀ <Boss>: N dmg" already on the packet | 260 ms |
| **Flight** | Lane | The packet is an engraved token in the motif accent with the motif glyph, "N dmg" and the source (rival packets also show arrival seconds). Lethal packets get a "LETHAL" tag. Curse and jinx packets get a violet seal. | Engine-driven |
| **Clash** | Exact meeting point on the lane | An 8-ray starburst SVG at the clash position, the label "CLASH −N", and the surviving packet briefly outlined | 500 ms |
| **Impact** | Target actor and its health bar | Up to 10 radial shards from the impact edge, a 120 ms brightness lift and recoil on the actor (no full-screen flash), the floating "−N" number, and an HP bar pulse (see §4) | 400–600 ms |
| **Heal** | Wizard health bar | A teal pulse with "+N" chip and a rising teal motes (CSS) above the wizard | 500 ms |
| **Ultimate wave** | Lane | The packet is a wide ember crescent token, "SOULFIRE 25". The cut-in stays a 1.2 s frozen card. | Engine-driven |

**Reduced motion:** no streak, sparks, shards or recoil. The packet appears in place. Impact gives a static red outline on the actor and the bar, plus the "−N" text, for 600 ms.

**Ownership.** All of these are UI components (`src/battle/fx/*`) that read only engine state and events. They never edit state.

## 4. Health bar hit pulse

- `src/ui/Meter.tsx` gets a `pulseKey` and a `delta` prop. Each new key restarts a 400 ms keyframe:
  - **Damage:** a red inner glow and a "−N" chip that rises 8 px.
  - **Heal:** the same in teal with "+N".
- Before the bar animates down, its previous value is held for 150 ms as a pale trailing segment, so the loss reads.
- **Reduced motion:** a static outline for 600 ms, the chip with no movement and no trailing animation.

## 5. Typing, instructions and hierarchy

- The primary-prompt hierarchy and the single event strip stay as they are.
- The footer hint goes from 14 px to 18 px (28 px row, 24 px line). The training instruction stays 22 px.
- **Typing field:** the current letter gets an underline caret in the motif accent instead of the gold block. A pending wrong letter shows red on solid black. Contrast is checked against solid colours only.
- **Cut-in (one sentence):** "Soulfire clears every incoming spell and curse, then sends a 25-damage wave that can still be countered." It adds an ember ring behind the full-figure wizard (SVG; it rotates once over 1.2 s, static with reduced motion).

## 6. Files and ownership (next phase)

**UI session (me), the only writer of:**
- `src/battle/BattleView.tsx`, `Hand.tsx`, `CastPanel.tsx`, `Stage.tsx`, `Lane.tsx`, `Hud.tsx`, `TypingStrip.tsx`, `Cutin.tsx`, `CursePanel.tsx`, `MemoryPanel.tsx`, `Incantation.tsx` and their CSS modules
- `stripEvent.ts`, `format.ts`
- new `src/battle/cards/{motifs.tsx, CardPlate.tsx, CardFrame.module.css}`
- new `src/battle/fx/{Streak.tsx, Burst.tsx, ImpactShards.tsx, ClashMark.tsx, fx.module.css, useFxEvents.ts}`
- `src/ui/Meter.tsx`, `Meter.module.css`, `Stars.tsx`
- `tests/ui-*.test.ts`

**Not mine:**
- `src/ui/WizardSvg.tsx` and `Portraits.tsx` (avatar renderer): media agent.
- `src/services/audio/**`: QA/audio.
- `content/**`, specs, docs and `App.tsx`: root.
- `src/shared/**`, protocol and server: engine agent.
- `src/screens/DuelSlot.*`: server agent. It imports `Hand`, `CastPanel`, `CursePanel`, `Cutin`, `Lane`, `TypingStrip` and the `Hud`/`Stage` CSS. I will keep those export names and props backward compatible; new props will be optional.
- `BattleScreen.tsx` and `TrainingScreen.tsx`: I will touch these only if a prop is needed, and the change will be minimal.

## 7. Engine API requests (engine agent)

All of these are additive and read-only for the UI.

1. **Card identity on packets:** `Packet.cardId?: string` and `Packet.stars?: number`, so the lane token shows the right motif and frame. The engine already knows the task card in `completeTask`.
2. **Packet ids on events:** `GameEvent.packetId?: number` on `launch`, `impact`, `counter` (both ids: `packetId`, `otherPacketId?`) and `final-countered`. This ties each effect to its packet, so effects restart exactly once per event.
3. **Clash position:** `GameEvent.pos?: number` (0–1 lane position) on `counter`, so the starburst sits where the packets met. `advanceLane` computes the meeting point already.
4. **Surviving strength:** `GameEvent.amount` on `counter` should be the strength removed. The text already says what carries on; a number lets the UI show "CLASH −N" without parsing.
5. **Lethal in flight:** a selector `pendingLethal(b, side): Packet | null`, or `Packet.lethal?: boolean`. It is true when a packet's surviving damage would reduce its target to 0 with no blocking packet ahead. It is used only for the "LETHAL" tag. The UI keeps all inputs live while the phase is `playing`, so engine continuation needs no other UI change. I need a statement of the new rule so the UI does not assume the old one:
   - Does the player keep the final seal?
   - Does `ward-break` still happen at 0 Spirit?
   - What do `won` and `lost` mean while packets are still flying?
6. **Heal amount on the event:** `heal.amount` already exists. Please keep it.
7. **Launch origin:** `GameEvent.kind:'launch'` with `side` and `amount` already exists. Please also add `cardId` on the launch event, or rely on `packetId` → `Packet.cardId`.

None of these change rules, numbers, determinism or the protocol shape, except optional fields. The duel snapshot would carry the new optional `Packet` fields if the server passes packets through.

## 8. Avatar API requests (media agent)

1. **Anchor points.** Export `WIZARD_ANCHORS = { staffTip: {x, y}, chest: {x, y} }` in viewBox units for `view="full"`. Export the same for each boss image (`BOSS_ANCHORS[boss] = { hand, chest }` as fractions of the 683×1024 image). The staff streak and impact shards start and land there.
2. **Pose prop.** `pose?: 'idle' | 'cast' | 'hit' | 'panic'` on `WizardSvg`. `cast` raises the staff for about 260 ms. `panic` is the existing panic face. The UI drives it from events with keyed restarts. Static with reduced motion.
3. **Facing.** `flip` already exists. The UI will keep the wizard facing right, toward the rival.
4. **Optional images:** none required. If the media agent offers boss hand or sigil overlays, I would take them as new files only; existing media stays immutable.

## 9. Proposed deterministic assets (all code)

- 16 motif symbols and their seeded ornaments (SVG).
- 5 rarity frame corners: iron, bronze, silver, gold, ember (SVG and CSS).
- Ward shield inner frame and ribbons (SVG).
- Glyphs: damage blades, heal cross, difficulty pip and lethal tag (inline SVG).
- Staff streak, spark burst, impact shards, clash starburst and heal motes (SVG with CSS keyframes, at most 10 nodes per effect).
- Soulfire ember ring for the cut-in (SVG).

No raster images are generated or changed.

## 10. Verification plan (after implementation, when a browser token is granted)

- **My QA scripts:**
  - `battle-cards`: card facts, typo, repair, ward, packet flight and impact on arrival.
  - `memory-curses`: panels and clipping.
  - `first-use` and `story-wins`: flow.
  - Each is extended with checks on card art presence (`data-motif`, `data-stars`), the "LETHAL" tag, input staying live while a lethal packet is in flight, and a one-shot impact effect per event (`data-fx-id` changes once per event id).
- **Reduced-motion run:** computed `animation-name: none` on fx nodes; the outline and text are still present.
- **Layout:** the QA session's `qa/layout.mjs` at 1280×720, 1366×768 and 390×844. Screenshots inspected by me.
- **Node:** unit tests for `motifOf` (stable, covers all 30 ids), the difficulty pip bands, and the fx event-to-effect mapping (each event id handled once).
- **Not claimed:** human readability, device or listening checks.
