# Diagnosis: "NOT REACHED: a countered seal in this seeded run" (v4-cinematics A), read only

Author: Kiro CLI. Read: `v4/raw/v4-root-07-qa-visual-r1.txt` (line 320), `qa/v4-cinematics.mjs` (part A, lines 36-56), `src/shared/engine/battle.ts` (`botTick`, `fireMove`, `breakWard`, `beginFinal`, `completeTask`, `finisherLost`, `queueFinal`, `arrive`, `finishCutin`, `subStep`, `step`, `apply`), `lane.ts` (`advanceLane`), the four final seal texts. Nothing run or changed.

## Result (refined: geometric proof, replaces the earlier timing bound)

In Story and Practice the player's final seal **cannot be countered by a rival packet at any typing speed**. When the rival's ward breaks, the lane holds no rival packet, and the rival never launches again. Confidence high, from the code sections listed below. The earlier "fast typist in principle" caveat was wrong and is withdrawn. The timing bound (124 to 150 WPM) was true but not the real reason.

## Proof from the code

**A. The only way the rival's ward breaks is a player packet arriving at position 1.** Spirit falls only through `hurt()`. Its callers (battle.ts):
- line 167 `penalize`: the typist, never the bot.
- line 349 jinx resisted: needs a jinx on that side; only `duelAttack` (duel only) or the rival sends jinxes, so in Story never on side b.
- line 637 failed curse: same; curses on side b come only from `duelAttack`.
- line 778 peek cost: the human only.
- line 432 `arrive()`: a packet landing on its target. So in Story or Practice, side b's ward breaks only when a side-a packet P (card, memory word or Soulfire wave) arrives at position 1 with damage left.

**B. P met every rival packet that was in the lane while P flew.** Side-a packets start at 0 and move to 1, side-b packets start at 1 and move to 0, both at 1/2.8 per second (`lane.ts`).
- Take a rival packet R that was in the lane at some moment between P's launch and P's arrival. While both are in the lane, R is ahead of P (R.pos ≥ P.pos), because opposite packets can only cross through a clash.
- `advanceLane` computes the closed-form meeting time for every opposing pair with `gap ≥ 0` (line 37) and orders clashes (order 0) before arrivals (order 1) at equal times. So the pair is processed as a clash before P can arrive.
- A rival packet launched in the same sub-step cannot slip past either. In `subStep`, `advanceLane` runs before `botTick`, so a new R starts at position 1 and is met in a later sub-step, before P covers the remaining distance (the meeting time is half the arrival time).

**C. Every such clash destroyed R.** A clash removes the smaller strength from both (line 50 onward). Equal strengths destroy both. P arrived, so at each clash P was strictly stronger, and R's strength went to 0. Every rival packet has strength above 0 (moves have damage 6 to 22; status packets 6), so the `lost <= 0` "no-clash pass-through" (line 50) never applies to a Story or Practice rival packet. Curse and jinx packets clash exactly like damage packets: `advanceLane` does not look at the kind.

**D. So at the break there is no rival packet in the lane.** Any rival packet alive at the break was either alive when P was launched or launched later, and so met P (B) and was destroyed (C). A rival packet that landed before P launched is already gone.

**E. The rival launches nothing after the break.** `botTick` returns when `bot.wardBroken` (line 507), before the volley block and any windup, so a queued volley packet or a new phase never fires. `opening` launches only at `startGame`.

**F. The Soulfire path agrees.** `finishCutin` first removes every rival packet, then launches the wave. If the wave (or any later packet) breaks the ward, D and E still hold.

**G. Consequence.** Every seal and every recast in Story or Practice flies through a lane with no rival packet, so no counter can happen. A seal can only fail the accuracy gate ("Cast it again" in `arrive`). That failure is reachable in Story by real input: deliberate typos before the seal (chapter 1 gate 90 %).

**Why PvP differs.** In a duel a side can break **its own** ward by typing errors (`penalize` → `hurt`, line 167) while its own strong packet is still flying. No opposing packet crossed that packet, so it survives the break (the lockout keeps already-flying packets) and can counter the winner's seal. Path A does not exist for the Story rival (it never types), so this construction exists only between two humans.

## Where counter and recast really are covered

Real PvP, `qa/duel.mjs recast`. Player A types 49 wrong keys (typo damage 2: 100 → 2 Spirit, Backspace every 8) and completes a strong ordinary spell (packet in flight). As soon as the new hand shows, A chooses a card and presses one more wrong key. That breaks A's own ward; the duel lockout keeps A's flying packet, and B's seal opens. B types the seal inside the 2.8 s flight (measured about 1.3 s after A's launch). The seal is countered (CLASH), B recasts after the packet lands (B 100 → 100 − (power − 5)), and B wins. The last run's 4 failures were harness assumptions (stage `seal-flight`, strip text order, the damage parse), see `diagnosis-duel-targeted-r1.md`, not engine behaviour.

## Minimal honest test split (no seed hunt, no weaker assertion)

- **v4-cinematics A (Story):** remove the "countered seal" check from this part. Keep "the finisher followed the real winning seal arrival" (already passing). Add "the living caster kept playing while its seal flew": during the run, at least one sample with `[data-seal-flight]` visible **and** a usable hand (stage `choose`, 3 cards) before the arrival line. Optionally a deterministic gate-failure check: before typing the seal, press enough wrong keys (with Backspace) to drop accuracy below 90 %. Then assert that the first arrival shows "final-failed … Cast it again", that no finale opens, and that a later clean seal opens it.
- **duel recast (PvP):** carries the counter and recast assertions; fix its harness as in `diagnosis-duel-targeted-r1.md`.
- Record the Story counter as "not reachable by construction (geometric proof above, any typing speed)", not as NOT REACHED; the only Story way a seal can fail is the accuracy gate.
