# Diagnosis: duel QA failures on the production run (read only)

Author: Kiro CLI. Method: reading `raw/final-08-qa.txt`, `qa/results/duel-{lockout,recast,phone}.json` and logs, `qa/duel.mjs`, `server/duels.ts`, the engine and `DuelSlot.tsx`. Nothing was run, built or changed. No traces of server game state were saved by those runs (only check lines), so every cause below is inferred from code and from which paths passed or failed. Confidence is stated per item.

## Pattern that explains two of the three failures

Every passing duel path types **blind** from text read once (`typeText`): the core finish, the core counter, and the first recast seal (B launched it in 1306 ms). Every failing path types with **`typeLive`** (`qa/duel.mjs:147-157`, used at 424, 435-436, 466-467 and 621): lockout (L and W) and the recast's second seal.

### Cause 1 (harness): `typeLive` presses the same key twice because its snapshot is stale. Confidence: high that the defect exists, medium-high that it explains lockout and recast.

- `typeLive` reads the DOM, presses `text[typed.length]`, sleeps `gap` (34-40 ms), reads again. The DOM only changes when the next server snapshot arrives (`tick` at 50 ms, `server/duels.ts` `sendSnapshots`) and React renders it. One read-press-sleep cycle is about 40-55 ms, so roughly every second read still shows the old `typed` length and the loop presses the **same character again**.
- On the server the second press is a wrong key (the engine now expects the next letter, `typeInto` `battle.ts:361` then `penalize` `:150`): typo damage 2, a pending wrong character, Soulfire to the opponent, ledger mistake. The next read sees `wrong` and presses Backspace, and the cycle repeats. Double letters hide it, which is why some words work.
- **Recast:** the first seal was typed blind and the seal clash, counter, recast and landing (B 73 = 100 − (32 − 5), the clash rule) all passed. The second seal went through `typeLive` (line 621). Its typos fail the accuracy gate in `arrive()` (`battle.ts:386-394`: gate 94, event `final-failed`, "Cast it again", `beginFinal`), so B never wins and `waitScreen(... 'ended')` times out ("B screen ended"). The 94% gate allows about 4 mistakes in 70 attempts; stale double presses produce more than that on 35 characters.
- **Lockout:** L reached Soulfire 100 (cheap casts are 3-6 letters, so a few typos do not stop it) but its Spirit is 48, which a clean idle player could not have: L lost Spirit to its own typos. W is the one with `stage done`: W broke its **own** ward. W started phase 2 already weakened (see Cause 2), then typed 40-66 letter strong cards through `typeLive`, each stale double press costing 2.
- Not a hypothesis about the winner: the result is simply "the wrong player ran out of Spirit first", which is what the log shows (`W stage done`, L 48).

**Minimal fix (qa only):** make `typeLive` echo-confirmed. After each press, wait (max about 300 ms) until the DOM `data-typed`/`data-wrong` of `p[data-text]` differs from what it was before the press (or the stage changes), and only then decide the next key. Rate stays near 15-20 frames a second. Keep `typeText` (blind) for text that cannot change.

### Cause 2 (scenario design, not code): the lockout needs W to win a long fight with almost no Spirit margin. Confidence: medium-high.

- Phase 1 has L cast about 9 cheap attack cards at 6 damage each: W takes about 54, plus failed or mistyped curses (`curseFail` 8, `curseTypoDamage` 1) from the 3rd, 6th and 9th casts (`duelAttack`, `battle.ts:250`). W enters phase 2 with at most about 46 Spirit and has to land three 48-power packets without losing more than about 45. One mistyped curse answer or jinx rewrite is enough to flip the roles.
- **Jinx guard:** L's 4th and 8th casts queue a jinx on W (`arrive` sets `jinxQueued`, `tryStartJinx` `battle.ts:296`). It telegraphs the moment W chooses a card (or opens the final seal, where it is resisted for 4 Spirit). During the 1 s telegraph keys are ignored, and the unfinished word is then rewritten. Blind typing would lose its first keys; stale `typeLive` presses the old word. `read()` already exposes `jinx`, but `typeLive` and the lockout loops never wait for it.
- **Proposed deterministic lockout (no winner assumed):** reuse the recast technique, which passed. L casts cheap cards with **blind** typing (L is never jinxed or cursed because W stays idle), reaching Soulfire 100. W only answers curses. Then **L takes itself to 0 Spirit** with about 50 wrong keys in cycles of 8 (L is the loser by construction, 2 Spirit per key, no dependence on W's typing). Then run the existing lockout assertions on L (panel text, disabled Soulfire, keys change nothing) and have W type its seal with a **jinx and curse guard**: wait until `!read(W).jinx && !read(W).curse`, then type blind and re-check; W's seal is resisted by the jinx at a cost of 4 Spirit, so W must still have more than 4 Spirit. Assert W's Spirit is above 4 before the seal, not any particular winner beforehand.

### Rate limit: not a cause. Confidence: high.

The per-connection limit is 30 frames a second with burst 40 (`server/duels.ts` rate defaults); `typeLive` does about 15-20 frames a second, `answerCurse` 12-16, and both players share a per-address bucket of 100 a second. Core, which has the same typing speed, passed. No `rate-limit` error was recorded, but the run does not save error frames, so this rests on the arithmetic.

### Stale snapshot on the client path: not a cause of these failures. Confidence: medium.

`DuelSlot.tsx:402` builds the key action from the latest snapshot's stage. A `1` pressed in the 50 ms after a cast completes would be sent as a plain key, not a choice. The QA waits for the DOM to show `choose` before pressing `1`, and the recast passed through exactly that point, so it did not hurt here. Real players could hit it; it is a small UX risk, not a fix needed for acceptance.

## Phone failure (`duel-phone`): two separate things

### Cause 3 (harness): the overflow check can never fail. Confidence: high.

`layout()` (`qa/duel.mjs:178-180`) compares `docW` with `window.innerWidth`. On a mobile-emulated page, Chrome grows the layout viewport to the content width, so `vw` equals `docW` by construction. The recorded numbers show it: hand view `docW 906, vw 906`, casting view `docW 730, vw 730`, both reported as "no horizontal overflow". `layoutOk` (line 200) then passes. This hides a **real horizontal overflow of the duel battle on a 390 px phone**: 906 px wide in the hand state and 730 px wide while casting. The solo battle states in `final-08-qa.txt` measure 390 wide, so the cause is something specific to the duel screen or to the choose and cast states; the media rule `max-width: 760px` in several battle modules also stops matching once the viewport has grown, so the overflow can feed itself.

**Minimal fix (qa):** compare against the device width (`screen.width`, or the constant 390) instead of `innerWidth`, and on failure list the elements whose `getBoundingClientRect().right > 390` (selector, class, right edge) so the overflow can be found. **Source:** I could not isolate the overflowing element from code alone (confidence low). Candidates in order: `DuelSlot.module.css` `.footText` (nowrap) inside `.footer` with the 44 px button; HUD meter labels fed by `foeStatus` strings in `DuelSlot.tsx` (longer than the solo labels); the shared `Hand`/`Incantation` at the 906 px state. This needs one measured run to settle.

### Cause 4: `tap` on Leave duel timed out. Confidence: low.

The harness truncates the error at 400 characters, so the reason after "waiting for element to be visible, enabled and stable" is lost. The most likely reading is that the element was never stable or never actionable because the page is 906 px wide and re-flows with every snapshot at 20 Hz (the event strip and hand change height). It is probably the same root as Cause 3. **Next step:** raise the stored error length (the cut is `String(e?.stack ?? e).slice(0, 400)` in the `catch` at the end of `qa/duel.mjs`), and after the overflow is fixed re-run; if it persists, log `boundingBox()` of the button over three frames.

## Order of fixes (minimal, none changes balance)

1. `qa/duel.mjs`: echo-confirmed `typeLive`; jinx and curse guard before typing a seal or spell. Fixes the recast second seal with high likelihood.
2. `qa/duel.mjs`: restructure lockout so L self-breaks (about 50 wrong keys) after a blind-typed Soulfire build-up; assert on L; W's seal under the guard.
3. `qa/duel.mjs`: phone measurement against 390, list offending elements, longer error detail. Then fix the identified overflow in `DuelSlot.module.css` or report the shared component.
4. Re-run only `recast`, `lockout`, `phone` (about 70 s, 90 s, 60 s budgets).

## Not determined

- Exact Spirit trace of the lockout run (not saved).
- The element that makes the duel battle 906/730 px wide.
- Whether Cause 4 disappears with Cause 3.

Stopping here as asked: no further work, no code or test changes.
