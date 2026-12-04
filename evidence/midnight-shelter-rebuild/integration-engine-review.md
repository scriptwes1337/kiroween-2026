# Integration engine review: broken-ward duel rule

**Author:** Kiro CLI (engine-owner session). **Files I changed:** `midnight-shelter-kiro/src/shared/engine/battle.ts`, new `midnight-shelter-kiro/tests/engine-duel-broken.test.ts`, this file, raw logs under `evidence/midnight-shelter-rebuild/raw/engine-*`, a copy of failed QA results (`raw/qa-results-failed-snapshot-20261203T1105/`), corrections in `integration-checklist.md`, and `kiro-integration-review.txt` (copy of `/tmp/midnight-kiro-rebuild-integration-plan.log`, SHA-256 `ce158569…ca2c`, identical). I did not touch other source, `shared/protocol.ts`, the server, UI, audio, media or the legacy app, and I ran no build, no port 4182 server, no staging or commit.

## Diagnosis (from the code, before the change)

In a duel `breakWard(X)` only reacted for the **opponent**: it moved the opponent from `choose`/memory stages to `final`. The broken side X was left in whatever stage it had:

- `choose` → `apply('choose')` was accepted, so X could cast any card.
- `cast` → `typeInto` → `completeTask` launched the card's damage packet and then `duelAttack` could add curses and jinxes.
- `ultimate` was accepted whenever X had charge.

Any of those launches a packet of strength 6–48 (the ultimate 25). The opponent's final seal has strength 5, so the clash rule (`lane.ts`) destroys the seal and `finisherLost` sends the winner back to `final`. A zero-Spirit side could repeat this for as long as it kept casting. Story and Practice were not affected: the player loses at once at zero Spirit and a bot rival stops launching when its ward breaks (`botPressure`).

## New engine contract (duel only; `config.duel === true`)

A side with `wardBroken` (Spirit 0) is **locked out of ordinary casting**. Specifically:

| Situation | Behaviour |
|---|---|
| Ward breaks while the side is choosing | `stage` becomes `done`, `hand = []`, `task = null`. If the opponent's ward is already broken, the stage becomes `final` instead (a valid seal is required of both). |
| Ward breaks mid-cast of an ordinary card | The card **fizzles**: `task = null`, event `kind:'cast'` with text "…'s unfinished spell fizzles: a broken ward cannot cast." No packet, no damage, no heal, no ledger change from later keys. |
| Ward breaks while casting or flying the final seal | Left alone (valid seal recasts continue). |
| `choose`, `ultimate`, typing keys for an ordinary task (any stage) | No-ops that return the **same object** (like every other invalid intent). The broken side's charge is kept. |
| Defence | Unchanged: an active curse keeps its timer and its keys, breaks or times out normally (failure cost cannot go below 0, no end of match). A running jinx telegraph on the broken side is dropped with its task; a queued jinx stays queued. |
| Packets already in the lane | Unchanged: they keep flying, land with their surviving strength and can clash with the opponent's final seal. The winner then recasts (`final-countered`, stage `final`) and wins on arrival once the lane is clear and the accuracy gate is met. |
| Simultaneous or sequential breaks | The second break puts both sides in `final` (task kind `final`, seal text). The result is independent of packet order. Both seals in flight at once clash (equal strength 5) and both must recast; the first clean arrival wins. No new randomness. |
| Unbroken opponent | Full abilities, including the ultimate. |
| Story / Practice | Unchanged. `canLaunchOrdinary` is true for both sides; the player at zero Spirit still loses at once; a Story/Practice player may still cast the ultimate while casting the seal. |

New read-only selector: `canLaunchOrdinary(battle, side): boolean` (false for a broken duel side; it ignores stage and phase). The existing `sides[side].wardBroken` and `stage === 'done'` are the other UI signals.

**What UI and server need to adapt to:**
1. A broken duel side shows stage `done` with no hand and no task: render "Your ward is broken. Defend and wait" instead of an empty card panel. If both are broken, both are in `final`.
2. A refused intent produces no state change and no event. If a message is wanted, use the `canLaunchOrdinary` selector or the `ward-break` event; do not wait for a rejection event.
3. The `fizzles` event is `kind:'cast'` with `side` set to the broken side; it can be shown in the event strip.
4. The server should not rely on a changed state to detect a "rejected" intent (reference equality of the returned battle is the existing convention).
5. Specs `REQ-DUE-03`/design §13 are not mine to edit; suggested sentence for the spec owner: "In a duel a side whose ward is broken may not begin, finish or cast new ordinary spells, status spells or an ultimate; it may defend a curse, keep spells already in flight, and cast the final seal when the opponent's ward is also broken."

## Tests added (`tests/engine-duel-broken.test.ts`, 22 tests, real reducers `apply`/`step`)

- Both sides, break while choosing: stage `done`, no hand, `choose` 1–3, keys and ultimate refused (same reference), no packet, no phantom damage over a 5 s run, charge preserved.
- Break mid-cast: fizzle event, later letters do nothing, no heal, ledger unchanged.
- FIXTURE tests (labelled, direct state): a broken side that somehow holds an ordinary task cannot type or complete it, and a pending curse/jinx on completion cannot be sent.
- Opponent keeps the ultimate.
- Existing packet keeps flying, counters the winner's seal (`final-countered`), winner recasts and wins only on arrival (not at 2.6 s, yes by 3.0 s). The old packet's surviving strength (8 − 5 = 3) lands on the winner; the test asserts exactly that.
- Winner's low-accuracy arrival fails and can recast.
- Curse on the broken side: timer runs, defence keys work, timeout leaves Spirit 0 and the match going; a ward broken by a **failed curse** follows the same rule.
- Simultaneous breaks in both packet orders: both `final`, seal text, deterministic JSON; neither can launch ordinary spells or ultimate; both seals clash and both recast; a later clean seal wins; sequential breaks; second break during an ordinary cast fizzles the card.
- Story and Practice unchanged (selector, ultimate during seal, zero-Spirit loss), and a 40 s bounded-lane run.

**Mutation check** (`raw/engine-duel-broken-mutation.txt`): with the lock deliberately disabled (then restored byte-for-byte, no `false &&` left in `battle.ts`) 12 of the 22 tests fail, so the tests exercise the rule. The 10 that still pass are the unaffected-behaviour tests (Story/Practice, opponent abilities, accuracy retry, curse timers).

## Checks run and actual counts

| Command | Result | Raw file |
|---|---|---|
| `node --experimental-strip-types --test tests/engine-*.test.ts tests/simulation.test.ts` | **161 tests, 161 pass, 0 fail, exit 0** | `raw/engine-focused-tests.txt` |
| same runner on `flow`, `storage`, `input`, `content`, `media`, `provenance` | **57 tests, 57 pass, 0 fail, exit 0** | `raw/engine-adjacent-tests.txt` |
| `npx tsc --noEmit` (whole tree, including other sessions' files at that moment) | exit 0, no output | `raw/engine-typecheck.txt` |
| mutation run (lock disabled) | 22 tests, 10 pass, 12 fail (expected) | `raw/engine-duel-broken-mutation.txt` |

The full `npm test` was not run (server tests were being written in parallel), nor the build or Chrome QA. Simulations are the existing controller simulations; none of them is a duel, so they only show Story/Practice balance is unchanged.

## Failures and fixes during this work

- First version asserted the winner's Spirit stayed 100 after the old packet countered the seal. Wrong: a clash subtracts strength, so the surviving 3 of the packet landed. I corrected the expectation to the exact value 97 instead of loosening it, and documented it.
- A test for "jinx telegraph dropped on break" could not be reached: a telegraph freezes the lane, so no packet can break the ward during it. I replaced it with a realistic path (ward broken by a failed curse) and kept the cancellation of a running jinx in code as defensive.
- A leftover unused helper failed `tsc` (TS6133); removed.

## Residual risks and notes

- Both seals launched within 2.8 s of each other clash and both recast. That is deterministic and repeatable by players, but it can loop if both keep retyping at the same moment; the engine does not add a tiebreak. Decide at the product level whether to add one (e.g. the side broken first casts first).
- Existing packets (strength ≥ 5) of the broken side can still counter the winner's seal once or more; that is intended ("preserve already-launched threats") but can delay the win by several seconds.
- `step()` was not changed; `engine-focused` includes the unchanged simulations.

## Status

**Engine: ready and frozen for integration** at this change, subject to the full `npm test` and the final verification commands in `integration-checklist.md` once all sessions are idle. I will not touch `src/shared/engine/**` again unless a real failure appears from the server or UI integration.
