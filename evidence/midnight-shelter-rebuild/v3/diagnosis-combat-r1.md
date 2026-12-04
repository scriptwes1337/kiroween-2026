# Diagnosis: v3-combat r1 failures D (order), D (lethal), E (8.58 chars/s)

Author: Kiro CLI. Read only: `v3/raw/v3-08-qa-new-r1.txt`, `qa/v3-combat.mjs` (`partDE`, lines 220-318), `src/shared/engine/{battle,balance,types}.ts`. Nothing was run or changed. All three failures are harness model problems; the engine clock is behaving as its frozen contract says. No balance change and no loosening of the 10 chars/s assertion is proposed.

## E: measured 8.58 chars/s instead of 10. Cause: the measurement includes time when the contract rate is not 10. Confidence high.

The harness divides displayed windup characters by **page (virtual clock) time** between WINDUP samples, over a ~30 s window in which the player is idle. The engine's windup rate is `rivalWpm x 5 / 60 x phase tempo`, times `defenceTempo` while the player has an **active** curse (`botRate()` in `battle.ts`), and the whole battle (including the windup) is stopped during curse and jinx **telegraphs** (`subStep` returns early for 1 s; battle time does not advance, page time does).

- An idle player never answers curses. The Devil's pattern holds a Hex every 7 moves (about every 15 s), and Practice Devil `curseSeconds` is 7, so the player carries an active curse for 7 s of every ~15 s: rival rate 10 x 0.6 = **6 chars/s** then.
- Each curse arrival adds a 1 s telegraph in which page time runs and windup does not (the WINDUP text stays on screen, so those samples pair with 0 characters).
- Rough check: over ~20 s of windup, about 5-6 s at 6 chars/s plus about 1 s at 0 and the rest at 10 gives about 8.4-8.8. The run measured 8.58.
- Not the cause: phase tempo (an idle player does no damage, so the Devil stays in phase 1, tempo 1); stagger (no player packets, so nothing is countered); hints (the loop resets `prev` on any dialog); floor rounding of the displayed `typed` (unbiased across pairs; at worst about 1 character per move).

**Minimal honest fix (qa only):** keep the 10 chars/s ± 10 % assertion but count a pair only when **both** samples show no curse region on the player (`[data-region=curse]` absent) and no jinx telegraph (`[data-jinx]` absent). Optionally add a second assertion for pairs with an *active* curse: 10 x `BOSS_PLANS.devil.defenceTempo` (6) ± 10 %. Both read the frozen engine numbers, so neither weakens the real-clock check. Pairs across a launch are already dropped.

## D order: "windup > recovery > flight". Cause: flight and recovery start at the same instant, and the harness pushes them in a fixed order. Confidence high.

In the engine, the launch and the start of recovery happen in the same sub-step (`botTick`: `fireMove` then `st.step = 'recovery'`). The packet then flies 2.8 s while the 0.5-0.9 s recovery and the next windup run. So the first sample after a launch shows both the OPENING meter and a rival packet. The loop does `push(step)` before `push('flight')` (lines 253-254), so it records `recovery` before `flight`. A strict sequence windup, then flight, then recovery is not what the contract defines; flight overlaps recovery and the next windup.

**Minimal honest fix:** assert what the contract defines: the first rival packet appears only after a WINDUP was seen, and the first OPENING is seen at the same sample as, or after, the first rival packet (check `firstIndex(flight or recovery) > firstIndex(windup)`, plus "a sample had both OPENING and a rival packet, or OPENING came after the packet"). Or push `flight` before `step` within one sample. Do not require recovery strictly after flight in separate samples.

## D lethal not reached. Cause: an idle player at full Spirit never has a lethal incoming packet in the window. Confidence high.

`pendingLethal` marks a packet only when the incoming damage, in arrival order, reaches the player's **current** Spirit. The Devil's damage packets are 12 (Brand), 22 (Hellfire) or 10 x 2 (volley, phase 2+ only). The idle player starts at 100 Spirit and loses roughly 3-4 per second (impacts plus failed curses, 12 each), so in the ~30 s window it rarely gets low enough for one packet in flight to be lethal before the loop exits. The UI marks `[data-lethal]` from that selector, so "no `[data-lethal]`" here is the expected result, not a UI fault.

**Minimal honest fix (real input, no state injection):** after the E measurement is finished (typos would add 2 characters to the rival windup each and corrupt E), choose a card and type wrong keys (typo damage 2, Backspace after every 8) until Spirit is 12 or less, read from the HUD meter. Wait (bounded, for example 15 s) for a rival damage packet with `data-lethal=true`, then press the next correct letter of the current card and assert `data-typed` grows. The probe should accept stage `cast` (the card is already chosen), not only `choose`. Report NOT REACHED honestly if no lethal packet comes within the bound.

## Effective pace and active pace (for the E labels)

`effectivePace(b, side).wpm` counts **correct keys in the last 10 s of battle time**, idle and choosing time included, in 5-character words. `nominalWpm` (= `wpmOf`) divides correct keys by time spent in typing stages only. Neither measures the rival. The rival's rate is `botMoveView(b).charsPerSecond`, which already includes phase tempo and defence tempo. The `[data-pace=b]` label ("120 WPM") is the configured nominal pace, so E correctly checks the measured windup against `wpm x 5 / 60` only in the samples where the contract says that rate applies.

## Not covered here

The `bark cooldown` failure (line 108 of the raw log) is in a different script and was not analysed.
