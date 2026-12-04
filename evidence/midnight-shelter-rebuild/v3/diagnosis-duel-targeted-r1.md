# Diagnosis: duel-recast r1, 21 pass / 4 fail (read only)

Author: Kiro CLI. Read: `v3/raw/v3-12-qa-targeted-r1.txt` (duel-recast section), `qa/duel.mjs` (recast mode), `src/shared/engine/battle.ts`, `src/battle/Hand.tsx`, `src/battle/stripEvent.ts`, `src/screens/DuelSlot.tsx`. Nothing run or changed. The duel lockout (duel-lockout 20/0) is correct and is not touched here. The gameplay itself worked: the clash happened, B recast and won at 100 % and 0 mistakes. All 4 failures are harness assumptions from before combat v3, plus one card-text parse.

## 1 and 2. "B launched its seal inside A packet flight" (null ms) and "B own seal is visibly in flight (stage seal-flight)". Confidence high.

`sealFlight = samplesB.find(x => x.stage === 'seal-flight' && x.own.some(... /SEAL/))`. Combat v3 never enters stage `seal-flight`: after typing the seal the living caster gets a hand at once (`completeTask` then `nextStage` then `beginHand`), so B's stage is `choose` while its seal flies. The find is never true, so `sealLaunchedMs` is null and both checks fail. (The `x.own` list also filters packets `from === 'a'`, which is B's own side in B's mirrored view, so that part is right.)

**Fix:** detect the flight by B's own SEAL packet (or `[data-seal-flight]` if DuelSlot renders it, as the solo battle does) without requiring a stage, and additionally assert the new contract: B's stage is `choose` during the flight. Keep "launched under 2.8 s after A's launch" as is.

## 3. "B sees the counter and a clear recast" (no recast seen). Confidence high.

The loop needs `stage === 'final' && typed === '' && /countered/i.test(strip)`. B did reach `final` with nothing typed (it recast and won). The strip never showed "countered": in v3 `finisherLost()` adds the `final-countered` event and then `queueFinal()` calls `beginFinal()`, which adds a `final` event ("the final seal is open...") in the same step. Both are urgent in `stripEvent.ts`, so `nextStrip` shows the later one and "countered" is never painted. (Before v3, `beginFinal` ran first and `final-countered` was the last event, which is why the old run passed.)

**Fix (harness, no engine change):** accept the recast on a visible sequence that is really there: B's own SEAL packet seen, then CLASH, then that SEAL packet gone, then stage `final` with `data-typed` empty, all within the 6 s window. If root wants the word "countered" on screen, that is a UI or event-order decision; the engine is frozen and I do not propose changing it here.

## 4. "the countered packet carried on with power minus 5 and landed on B" (B 85, A card 2027). Confidence high.

The engine result is right: A's card was 20 power, 20 − 5 = 15 landed, B 100 → 85. The harness read the card's power as 2027: `dmg: Number(/Damage (\d+)/.exec(b.textContent)...)` on the new card markup, where the damage chip ("20") and the letters chip ("27 letters") follow each other with no separator in `textContent`. The same wrong number feeds `strongest` (card choice) and the expected value.

**Fix:** read power from the card's `aria-label` (`Hand.tsx` writes "`N damage`"): `/(\d+) damage/.exec(button.getAttribute('aria-label'))`, in `READ`'s `cards` mapping. Then the existing assertion (`100 − (power − 5)`) holds unchanged.

## Order

Fix 4 first (it also makes the card choice correct), then 1/2 and 3. No assertion is weakened: each fix checks the same fact through what the v3 UI actually shows.
