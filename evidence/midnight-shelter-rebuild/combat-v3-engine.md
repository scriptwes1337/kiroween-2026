# Combat v3 engine: CORRECTION and exact readiness contract (read this first)

**Correction (root review):** my first v3 freeze made `canLaunchOrdinary` true for a duel side with a broken own ward and removed the duel lockout. That broadened the user's intent and is now reverted. The duel broken-own-ward lockout is restored; everything else in v3 (rival clock, moves, phases, stagger, metrics, packet and event metadata, living caster keeps a hand while its own seal flies) is unchanged. Story and Practice balance is unchanged; no sweep was re-run.

```ts
canLaunchOrdinary(b: Battle, side: Side): boolean
// = !terminal(b) && !(b.config.duel && b.sides[side].wardBroken)
// false after a result; false for a DUEL side whose OWN ward is broken; true otherwise (Story/Practice always
// until the result), including a LIVING caster whose own seal is in flight. Ignores stage.
```

Duel side with its own ward broken:
- `choose`, ordinary `key` input, `ultimate` return the same state (no change, no event). No healing. No new curse or jinx can be sent (nothing can be completed).
- At the moment of the break an unfinished ordinary card fizzles (`cast` event, "fizzles"); stage `done` with an empty hand when the opponent is not broken.
- It keeps defending a curse already on it (timer and keys run); its packets already in flight keep flying and can still counter.
- When the opponent's ward breaks too, both sides go to stage `final`; a broken side may type, launch and recast the seal; while its seal flies it waits in `done` (no ordinary hand); a countered or gate-failed seal reopens `final`.

Living caster (opponent not broken against it, or Story player): after typing the seal it gets a normal hand (`choose`) at once; `sealInFlight(b, side)` is advisory; a countered seal is queued after the current card, which is kept.

Server: `tests/server.test.ts` lockout assertions (stage `done`, refused intents) match this again; its old `seal-flight` assertion is for root to change to `sealInFlight` plus `choose`.

Tests after the correction: `node --experimental-strip-types --test tests/engine-*.test.ts tests/simulation.test.ts` **175 tests, 175 pass, 0 fail** (`raw/combat-v3-engine-tests-lockout-restored.txt`); `npx tsc --noEmit` exit 0 (`raw/combat-v3-typecheck-lockout-restored.txt`). `tests/engine-duel-broken.test.ts` was rewritten from the documented contract (the earlier file was not under version control and my backup was gone): 17 tests including both victims, mid-cast fizzle, FIXTURE last-letter refusal, no heal, opponent Soulfire, curse defence, timed-out curse, flying packet lands, curse-caused break, both broken (deterministic, ordinary and Soulfire refused, broken side waits in `done` while its seal flies, equal seals cancel and recast, first-broken joins `final`), Story and Practice unaffected. In `tests/engine-combat-v3.test.ts` the three tests that encoded the broadened rule were replaced by: the living winner keeps a hand while its seal flies (`canLaunchOrdinary` true for it, false for the broken side), and a packet launched before the break counters the winner's seal and the winner recasts and wins. Provenance: `kiro-combat-v3-finish.txt` is a byte copy of `/tmp/midnight-kiro-combat-v3-finish.log`.

Engine source is FROZEN again.

---

# Combat v3 engine: implemented API (FROZEN for UI integration)

Author: Kiro CLI. Engine files: `src/shared/engine/{types,balance,battle,lane,modes}.ts`. Everything new is optional or additive; existing exports keep their names. All exports are re-exported from `src/shared/engine/index.ts` (it already does `export *`).

## Exact exports (from `battle.ts` unless noted)

```ts
// readiness
export function canLaunchOrdinary(b: Battle, side: Side): boolean;            // CORRECTED: see the top of this file (false for a duel side with its own ward broken)

// pace (battle time; pause, hint, cut-in and telegraph time does not count)
export const PACE_WINDOW_SECONDS = 10;
export interface PaceView {
  wpm: number;          // correct keys in the last 10 s / 5 / minutes covered: standard 5-char words, idle time included
  accuracy: number;     // percent of correct keys in the same window (100 when nothing typed)
  nominalWpm: number;   // = wpmOf(b, side): lifetime, only time spent in typing stages
  spanSeconds: number;  // seconds the window covers (shorter at battle start)
  keys: number;         // keys in the window
}
export function effectivePace(b: Battle, side: Side): PaceView;

// rival move (Story / Practice / Training bot only)
export interface BotMoveView {
  moveId: string; name: string; kind: 'damage' | 'curse' | 'jinx';
  step: 'windup' | 'recovery' | 'stagger';
  typed: number; chars: number;          // windup characters typed / needed (typed is 0 outside windup)
  secondsLeft: number;                   // to launch (windup, at current rate incl. stagger) or to next windup (recovery)
  damage: number; volley: number;        // packet strength (status moves: 6), packets per move
  phaseId: string; phaseName: string; phaseIndex: number; phaseCount: number;
  charsPerSecond: number;                // current rate = rivalWpm*5/60 * phase tempo (* defenceTempo during an active player curse)
}
export function botMoveView(b: Battle): BotMoveView | null;   // null: duel, quiet rival (wpm 0), or rival ward broken

// advisory only, never locks input
export interface LethalView { packetId: number; secondsLeft: number; damage: number; finisher: boolean }
export function pendingLethal(b: Battle, side: Side): LethalView | null;  // first opponent seal in flight, or the damage packet whose landing takes the last Spirit (counters ignored); null in training
export function sealInFlight(b: Battle, side: Side): { packetId: number; secondsLeft: number; pos: number } | null;

export function planOf(cfg: Config): BossPlan;   // chapter plan or generic single move (training, duel)
// balance.ts
export const BOSS_PLANS: Record<ChapterId, BossPlan>;
export const charsPerSecond: (wpm: number) => number;           // wpm * 5 / 60
export function unopposedDps(plan: BossPlan, wpm: number, phaseIndex: number): number;
```

## Type additions (`types.ts`), all optional

```ts
Config.boss?: BossPlan
interface BossMove { id; name; kind: 'damage'|'curse'|'jinx'; chars; damage; recovery; volley?; volleyGap? }
interface BossPhase { id; name; fromSpiritPct; tempo; recoveryScale; pattern: readonly string[] }
interface BossPlan { moves; phases; staggerSeconds; staggerCap; defenceTempo; fallback }
interface BotState { phaseIndex; patternIndex; moveId; step: 'windup'|'recovery'; progress; left; stagger; volleyLeft; volleyGapLeft; chars; launches }
interface PaceLog { hits: number[]; misses: number[] }
SideState.bot?: BotState | null           // side b bot only
SideState.sealPacketId?: number | null    // own seal while it flies
SideState.pace?: PaceLog
Packet.cardId?: string; Packet.stars?: number; Packet.moveId?: string     // card packets: cardId+stars; seal: cardId 'final-seal'; rival: moveId
GameEvent.packetId?; cardId?; otherPacketId?; pos? (0..1, exact clash point); removed? (strength taken from each packet)
EventKind += 'stagger' | 'phase'
```
Event fields set by the engine: `launch` (packetId, cardId), `impact` (packetId, cardId), `counter` (packetId = side-a packet, otherPacketId = side-b packet, pos, removed, cardId of the side-a packet), `final-countered` / `final-failed` (packetId of the seal), `stagger` (amount = seconds added, packetId of the countered rival packet), `heal` (amount = Spirit actually healed, unchanged).

## Behaviour changes the UI and server must know

- **Stage `seal-flight` is no longer entered.** After the seal is typed the caster gets an ordinary hand (`choose`) at once; use `sealInFlight()`. A countered or accuracy-failed seal reopens at once if choosing, otherwise right after the current card (`final` stage).
- **Duel (CORRECTED, see top):** the broken-own-ward lockout is kept; a broken side waits in `done`, defends curses, its flying packets continue; both broken: seals and recasts only. No anti-stall rule: packets the broken side launched before its break can counter the winner's seal, and the winner recasts.
- **Rival clock.** `sides.b.pressure` = rival characters typed / 5 (standard words). `sides.b.nextCastAt` is a legacy mirror so the old HUD meter shows windup progress in `castWords` units; prefer `botMoveView`. The rival no longer freezes during an active player curse; it slows to `defenceTempo` (0.5, Devil 0.6). Bounded world stops remain: telegraphs (1 s), memory study (3 s), hints, pause, cut-in.
- **Typos** add 2 rival windup characters (= 0.4 standard words).
- **Server `tests/server.test.ts`** (not mine) still asserts `seal-flight` and the duel `done` lockout (around lines 864, 979, 1000); those assertions encode the replaced rule and will fail until root updates them. `server/duels.ts` itself needs no change for the engine to work (it sends `stage`); snapshot field additions are root's choice.

## Status: engine source FROZEN

Implemented and frozen in `src/shared/engine/**`; engine tests updated in `tests/` (`engine-combat-v3.test.ts` new, `engine-duel-broken.test.ts` removed because it encoded the replaced lockout, small updates to `engine-final`, `engine-typing`, `engine-ultimate`, `engine-modes`, and the controller timing fix in `tests/controller.ts`). No content, chapter, UI, server, audio, spec or package file was changed; no browser, build, server or full suite was run.

## Focused tests (actual)

`node --experimental-strip-types --test tests/engine-*.test.ts tests/simulation.test.ts`: **160 tests, 160 pass, 0 fail** (`raw/combat-v3-engine-tests.txt`). The 21 new combat v3 tests cover: exact character clock per chapter (32/40/48/120 x 5 / 60), launch only after a full windup and recovery before the next move, typo assist of 2 characters, defence tempo (rival slows, never frozen) during an active curse, counter stagger with exact `pos`, `removed`, `packetId`, `otherPacketId`, phase changes at Spirit thresholds (Devil base 4.0, then 4.3, then 5.3 unopposed damage per second, Spirit unchanged), per-chapter move sets, seal in flight with an ordinary hand and typing, queued recast that keeps the current card, broken rival stops new moves while launched packets land, advisory `pendingLethal` with loss only at impact, duel broken side keeps casting and Soulfire but cannot heal, broken side can counter the winner's seal and the winner recasts, both broken (deterministic, equal seals cancel, recast wins), packet and event metadata, `effectivePace`.

Known failures outside my scope: `tests/server.test.ts` assertions for `seal-flight` and the duel `done` lockout (see above). Not run by me.

## Controller fix

`tests/controller.ts` now schedules each key exactly one interval after the previous one (fraction carried across frames, several keys per frame allowed) and defaults to 1/60 s frames. Before, `nextAct = clock + interval` rounded every key up to the frame, so 61 and 75 WPM controllers played identically at 0.05 s frames. A `pick` option was added (`strong`, `medium` = closest to 24 characters, `short`).

## Devil results after the change (controller behaviour, not human data)

Script `raw/combat-v3-sweep4.ts`; reaction 0.6 s, tactical counters on, Soulfire on, exact key timing, 1/60 s frames, 600 s cap. Outcome classes: **WON**, **DEAD** (player Spirit 0), **CENSORED** (600 s reached alive, for example repeated accuracy-gate failures). Strategies: `strong` (strongest attack card), `medium` (card closest to 24 characters), `counter` (shortest attack cards, ward below 60 Spirit). "Effective pace" is the median of `effectivePace().wpm` sampled every 10 s, which includes choosing, reacting, curses and idle time, so it is well below the controller's key speed.

**Key accuracy 0.98, 16 seeds per cell, 192 simulations** (`raw/combat-v3-sweep-devil-098-16seeds.txt`):

| strategy | key WPM | WON / DEAD / CENS | eff. pace | your dps dealt | rival dps landed | casts | rival launches | counters | rival packets cancelled | Soulfire | rival chars/s while typing | rival windup / recovery / stagger % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| strong | 60 | 0 / 16 / 0 | 44.4 | 0.70 | 1.41 | 23.9 | 48.1 | 33.4 | 21.1 | 2.4 | 8.56 | 69 / 21 / 11 |
| strong | 61 | 0 / 16 / 0 | 45.6 | 0.79 | 1.42 | 20.7 | 43.1 | 28.6 | 18.9 | 2.0 | 8.68 | 68 / 21 / 11 |
| strong | 90 | 13 / 3 / 0 | 63.6 | 1.46 | 1.00 | 26.7 | 45.9 | 36.8 | 26.5 | 2.8 | 8.87 | 67 / 17 / 17 |
| strong | 120 | 16 / 0 / 0 | 86.4 | 2.44 | 0.63 | 17.1 | 25.6 | 21.3 | 19.4 | 1.5 | 9.15 | 63 / 16 / 21 |
| medium | 60 | 0 / 16 / 0 | 39.6 | 0.80 | 0.95 | 35.5 | 53.7 | 44.9 | 27.6 | 3.8 | 8.24 | 68 / 18 / 14 |
| medium | 61 | 0 / 16 / 0 | 39.6 | 0.77 | 0.95 | 39.2 | 61.2 | 51.3 | 31.6 | 4.1 | 8.40 | 68 / 18 / 14 |
| medium | 90 | 16 / 0 / 0 | 51.6 | 1.61 | 0.29 | 37.3 | 36.1 | 41.1 | 29.5 | 3.8 | 8.51 | 61 / 16 / 23 |
| medium | 120 | 16 / 0 / 0 | 60.0 | 2.36 | 0.06 | 30.6 | 22.3 | 25.9 | 19.9 | 2.9 | 7.74 | 63 / 15 / 22 |
| counter | 60 | 5 / 11 / 0 | 31.2 | 0.87 | 0.50 | 65.3 | 66.5 | 79.7 | 43.3 | 6.9 | 7.88 | 67 / 16 / 17 |
| counter | 61 | 7 / 9 / 0 | 31.2 | 0.89 | 0.46 | 66.5 | 67.6 | 82.1 | 44.2 | 7.3 | 7.92 | 66 / 17 / 17 |
| counter | 90 | 16 / 0 / 0 | 37.2 | 1.72 | 0.01 | 48.9 | 29.3 | 43.2 | 26.5 | 5.1 | 7.38 | 61 / 15 / 24 |
| counter | 120 | 16 / 0 / 0 | 43.2 | 2.26 | 0.00 | 42.1 | 19.6 | 28.9 | 18.7 | 4.1 | 6.93 | 61 / 14 / 25 |

**Targeted key accuracy 0.97 (the Devil gate), 8 seeds, 72 simulations** (`raw/combat-v3-sweep-devil-097-8seeds.txt`): strong 61: 0/8/0, 90: 2/6/0, 120: 7/0/1; medium 61: 0/8/0, 90: 7/0/1, 120: 7/0/1; counter 61: 1/7/0, 90: 8/0/0, 120: 8/0/0. The CENSORED runs reached 600 s alive with accuracy hovering at the 97 % gate (seal arrivals fail the gate and are recast); they are not losses. No routine sweep below the gate was run.

Before the change (same controller timing, `raw/combat-v3-baseline-devil-before.txt`): at 0.98 the controller won 8/16 at 60 WPM and 15/16 at 72 WPM; the rival's landed damage was under 1 per second and it ran at about 72 % of nominal launch rate.

### Reading the numbers

- The rival now types at a real 10 characters a second; measured 6.9 to 9.3 while typing, lower when the player defends curses (defence tempo 0.6) and with more counters. It spends 58 to 69 % of the fight winding up, 14 to 22 % recovering and 11 to 28 % staggered.
- With the strongest-card strategy, 60 and 61 WPM controllers now die in all 32 runs (before: about half won); 90 WPM wins 13/16; 120 always wins in about 92 s. This is the requested "61 is not routine".
- **Strategy matters, honestly:** the `counter` strategy wins 7/16 at 61 WPM by cancelling most Devil packets with 1-star cards (rival landed damage 0.46/s, 44 packets cancelled). At 90 WPM and above `counter` and `medium` reduce the Devil to almost no landed damage. If root finds that counter chaining is too strong at high speed, the lever is the stagger (Devil `staggerSeconds` 0.8, cap 1.5) or giving rival packets a minimum strength above the 1-star card; I did not change balance to force a result.
- Chapters 1 to 3 (`raw/combat-v3-sweep-chapters1-3.txt`, 8 seeds, strong): Grinwick is won 8/8 from 20 WPM, the Pallbearer 8/8 from 30 WPM (6/8 at 20 and 0.98), the Black Veil 8/8 from 45 WPM. These are close to the old thresholds. The existing simulation tests still pass unchanged.
- An interrupted broader sweep (`raw/combat-v3-sweep-devil-partial-interrupted.txt`, stopped by root, 28 of 60 cells) shows the same picture for `strong` and `medium` at 60 to 120 WPM and 0.95 to 0.99.

## Limits

- Controller only: fixed reaction, tactical reading of the lane, no fatigue. No human threshold is claimed or guaranteed.
- The "61 WPM, 98 %, 25 words" human case could not be traced to a source; the 61 WPM rows above are controller rows at 61 WPM and 0.98 key accuracy, and `medium` (24-character cards) is my reading of "25 words".
- No anti-stall seal rule (as instructed); in duels a broken side may delay the winner's seal by countering it.
- The server snapshot does not yet carry `bot`, `sealPacketId`, `pace` or the new event fields beyond what it copies; root decides.

## Provenance

`kiro-combat-v3-plan.txt`, `kiro-combat-v3-plan-fast.txt` and `kiro-combat-v3-implement-partial.txt` are byte copies of `/tmp/midnight-kiro-combat-v3-plan.log`, `...-plan-fast.log` and `...-implement.log` (`cmp` equal). Sweep scripts are copied under `raw/combat-v3-sweep3.ts` and `raw/combat-v3-sweep4.ts`.

---

# Earlier analysis (before implementation, kept as written)

Author: Kiro CLI. Scope of this file: engine findings from code already read plus calculations I ran, and a proposal for root to review. No source, test, UI, server or spec file was changed. No browser, build or server was started. One scripted sweep (below) was run on the existing engine with the existing test controller; a second, larger sweep is deferred until after implementation, as asked.

## 1. How the Devil's "120 WPM" actually works today (facts from `battle.ts`, `balance.ts`, `lane.ts`)

- The bot does not type characters. `botPressure()` adds `rivalWpm / 60` **per second** to `bot.pressure`, so at 120 it adds 2.0 "words" a second. One launch needs `castWords` = 5 of those words, so **one launch every 2.5 s of unpaused time**.
- The unit is "words" in the `wpmOf()` sense (five characters), so the nominal bot speed is 10 characters a second. The HUD label "Rival casting x/5 words" and `cardSize().words` (a **whitespace** word count) are a different unit. Card data (`SPELLS`):

| Stars | Avg chars | Whitespace words | 5-char words | Power | Damage per 5-char word |
|---|---|---|---|---|---|
| 1 | 4.7 | 1.0 | 0.9 | 6 | 6.4 |
| 2 | 12.7 | 1.9 | 2.5 | 10.7 | 4.2 |
| 3 | 24.1 | 3.9 | 4.8 | 17.0 | 3.5 |
| 4 | 39.8 | 4.0 | 8.0 | 32 | 4.0 |
| 5 | 65.5 | 6.5 | 13.1 | 48 | 3.7 |

  The 5-star cards have 6.5 whitespace words but 13.1 standard words, so anyone who counts whitespace words reads a 5-star card as half its real typing cost. The final seal is 35 characters, 7 words either way. **I could not find the source of the "61 WPM, 98%, 25 words" figure in the evidence folder** (searched `61 WPM`, `25 words`), so I cannot say which unit it used. Unknown.
- **What a bot launch costs against what it earns.** A Devil launch costs 5 standard words whatever it is. A damage launch hits for 12, a curse or jinx has strength 6 and no direct damage. The `attackPlan` has 8 slots (3 damage, 3 curse, 2 jinx), so over a cycle the bot does 36 damage for 40 words: **0.9 damage per standard word**. A human playing the cards earns 3.5 to 6.4 per word. At equal typed words the human is about 4 times more efficient. At 120 against 61 WPM: bot 2.0 words/s x 0.9 = **1.8 damage/s nominal**; human 1.02 words/s x 3.7 = **3.8 damage/s nominal**. So the nominal 120 WPM is only a 30-WPM damage dealer. This is the main answer to why a 61 WPM player can win.
- **The bot's clock is not always running.** `botPressure` is skipped while the player's curse is `active`. `subStep` returns before it during any **telegraph** (curse or jinx, 1 s each, the whole battle freezes), during a player's memory study (3 s), in a hint, and in a Soulfire cut-in (1.2 s). After the Devil's ward breaks it never launches again. A player typo adds only 0.4 words (0.2 s of bot time).
- **Counters are cheap for the human.** `lane.ts` subtracts the smaller strength from both. Any player packet of 12 or more destroys a 12-damage packet and survives with the rest; one 48 packet can eat four 12-damage packets. A 6-strength curse or jinx is cancelled by any packet of 6 or more.
- **Finish locks (current).** After the bot's ward breaks the player finishes the current card, then types the 35-character seal; while it flies (2.8 s) stage `seal-flight` accepts **nothing**. A countered or accuracy-failed seal returns to `final` and cannot be interleaved with attacks. In a duel a side whose ward breaks goes to stage `done` and cannot cast (`ordinaryLocked`). Both are exactly what the new rule must remove.

## 2. Measured with the existing controller (not humans)

Script: `tests/controller.ts` through `play()` at a finer step than the existing tests (`dt` = 1/60 s, because the existing `dt` = 0.05 rounds a 61 or 75 WPM controller to the same 60 WPM; see "Unknowns"). Devil, `storyConfig`, 16 seeds, reaction 0.6 s, ultimate on, heal below 45, tactical counters on. Effective speeds 45, 60, 72, 90, 120. Script is in `/tmp/cv3/sweep.ts` (temporary, not kept in the repository).

| WPM | key accuracy | wins | mean time (wins) | bot launches (damage / curse / jinx) | bot damage landed | clashes | final failed (accuracy) |
|---|---|---|---|---|---|---|---|
| 45 | 0.95-0.99 | 0/16 each | none | 14-24 / 6-11 / 3-7 | 109-164 | 9-24 | 0 |
| 60 | 0.97 | 2/16 | 343 s | 27 / 12 / 7 | 155 | 28 | 0 |
| 60 | 0.98 | 8/16 | 276 s | 36 / 17 / 10 | 182 | 41 | 0 |
| 60 | 0.99 | 9/16 | 259 s | 33 / 15 / 9 | 175 | 38 | 0 |
| 72 | 0.97 | 9/16 | 203 s | 31 / 15 / 9 | 145 | 41 | 1.9 |
| 72 | 0.98 | 15/16 | 197 s | 32 / 16 / 9 | 153 | 40 | 0.3 |
| 72 | 0.99 | 16/16 | 187 s | 31 / 14 / 9 | 145 | 39 | 0 |
| 90 | 0.97 | 12/16 | 160 s | 24 / 13 / 8 | 99 | 32 | 4.1 |
| 90 | 0.98 | 16/16 | 143 s | 23 / 11 / 8 | 89 | 29 | 0.3 |
| 120 | 0.97 | 14/16 | 115 s | 16 / 8 / 5 | 45 | 21 | 4.3 |
| 120 | 0.98 | 16/16 | 94 s | 15 / 7 / 5 | 37 | 20 | 0 |
| 120 | 0.95 | 0/16 | none | 17 / 9 / 6 | 51 | 26 | 10.6 |

(0.95 rows at 60 to 90 WPM also lose 0/16; the 0.95 accuracy fails the 97% Devil gate, shown as repeated `final-failed`.)

Derived from those rows (72 WPM, 0.98): 57 bot launches in 197 s is 0.29 per second against a nominal 0.4, so **the bot was paused about 28%** (about 55 s). That matches the counted freezes (curse active about 15 s, about 24 curse and jinx telegraphs at 1 s each, about 5 cut-ins at 1.2 s, memory study); I did not log each freeze separately, so the breakdown is estimated, the total is measured. The bot launched about 385 damage and only **153 landed (40%)**; the rest was cancelled by clashes.

What this does and does not say: the controller wins a 60 WPM Devil about half the time at 98% key accuracy and almost always at 72 WPM; a slower rival tempo does not exist. It is not human data and no human threshold is claimed or guaranteed. The long run times (140 to 340 s) come from the 220-Spirit pool and the memory and curse stages, not from the bot hitting hard: the bot's landed damage is under 1 per second.

## 3. Unknowns, stated

- Which unit "25 words" used; whether a real person's 61 WPM includes pauses; no human trace exists.
- Per-source split of the 28% bot pause (total measured, parts estimated).
- Controller reaction (0.6 s) and tactical counters are assumptions; a person may counter less, so landed bot damage for a human is likely higher than the 40% shown.
- The existing `dt = 0.05` simulations quantise key speed (a 61 and a 75 WPM controller are identical there). This affects every WPM claim in `tests/simulation.test.ts` and `evidence/.../phase2-balance-sweep.txt`; they remain valid for the values they list (40, 50, 60, 120) but not for in-between values.

## 4. Proposal: enemy-specific, telegraphed combat in the engine (no new stamina, no dodge)

Goal from the user: Soulslike in spirit (not copied IP): each enemy attack has windup, flight, impact, recovery; there is a react and counter window; the Devil gets oppressive phases rather than a bigger HP pool. Typing and casting never lock while a lethal or final spell is pending.

### 4.1 Make the bot clock honest (fixes the 120 WPM label)

- Give each boss move a **cost in characters**, typed at `rivalWpm x 5 / 60` characters a second, so "120 WPM" is the same unit as the player's `wpmOf`. The windup is the typing and is visible ("Rival is casting X, n/len"), like the human foe in a duel.
- Do **not** freeze the windup for the player's defence; freeze only for explicit pauses (hint, cut-in, hard phase change). The recovery after a move is the player's opening.
- A move whose windup is proportional to its power makes the bot's damage per word comparable to the cards (about 3.5 to 4), instead of 0.9. **That is a balance change**: at 120 WPM and 4 damage a word a bot would deal about 8 damage/s unopposed. The numbers for each move (`chars`, `strength`, `recovery`) must therefore be tuned by sweep, not guessed; I propose starting the Devil at an unopposed pressure near 4 to 5 damage/s and reducing it by counters (see 4.3), and root should confirm the target.

### 4.2 Moves and phases

```ts
interface BossMove { id: string; kind: 'damage' | 'curse' | 'jinx'; chars: number; strength: number; recovery: number; counterWindow: number }
interface BossPhase { id: string; fromSpiritPct: number; tempo: number; pattern: readonly string[]; recoveryScale: number; volley?: number }
```
- Phases switch on boss Spirit thresholds (for example 100 / 66 / 33 percent) and never add HP. The Devil's escalation is **tempo, shorter recovery, paired volleys (two packets 0.6 s apart) and a jinx joining every volley**, not more Spirit. Earlier bosses keep one or two phases.
- `counterWindow`: if the player's packet clashes with a move's packet during its flight, that move's recovery is extended (the "interrupt"), which makes counters rewarding rather than random.

### 4.3 No idle locks (current user override)

- Remove stage `seal-flight` as a blocker: the seal in flight is data (`sealInFlight: packetId | null`), the player keeps their ordinary hand and keeps casting and countering. If the seal is countered, `final` becomes a queued prompt (after the current card completes, as `nextStage` already does).
- Duel: a broken ward no longer sets stage `done` or fizzles the card; `canLaunchOrdinary(b, side)` stays exported and returns `true`. **Anti-stall rule to replace the old lockout:** a seal cannot be countered by packets with a higher `id` (launched after it); packets already in flight still counter it. This keeps "launched packets resolve, counters happen, finals are recast" and stops a zero-Spirit side from chasing seals forever. I have not simulated it; it needs a duel sweep and a Node test before acceptance.
- Server authority stays: all of this is engine state; the server only forwards intents.

### 4.4 API contracts for the UI (additive; existing fields kept)

```ts
interface Packet { /* existing */ cardId?: string; stars?: number; moveId?: string }
interface GameEvent { /* existing */ packetId?: number; cardId?: string; otherPacketId?: number; pos?: number /* 0..1 */; removed?: number }
// counter events: packetId, otherPacketId, exact pos where they met, removed = strength taken from each
function effectivePace(b: Battle, side: Side): { wpm: number; accuracy: number }  // standard 5-char words over a recent window, not a lifetime average
function pendingLethal(b: Battle, side: Side): { packetId: number; secondsLeft: number; damage: number; finisher: boolean } | null  // advisory, never a lock
function botMoveView(b: Battle): { moveId: string; typed: number; chars: number; phaseId: string; recoveryLeft: number } | null
```
`effectivePace` needs a short ring of correct-key timestamps per side (new `SideState.paceWindow`); `wpmOf` keeps its lifetime meaning. Server snapshots would need the same fields later (not mine).

### 4.5 Story spine

"Lantern Ledger: three bound neighbours unlock the Devil" is story and flow (`flow.ts`, content), outside this engine scope; the engine only needs the Devil to stay `chapter: 'devil'`. No engine change proposed for it.

## 5. Exact changes needed and pending effects

| Item | Where | Effect if approved |
|---|---|---|
| Replace word pressure by character-cost moves and phases | `balance.ts`, `battle.ts` `botPressure`, new tables | Changes every Story and Practice balance number; all rival sweeps and `tests/simulation.test.ts` must be re-derived |
| Remove `seal-flight` and `done` locks, id-ordered seal rule | `battle.ts`, `lane.ts`, types | `tests/engine-duel-broken.test.ts` (22 tests) and `tests/engine-final.test.ts` expectations change; server lockout tests and `qa/duel.mjs` lockout and recast scenarios become obsolete |
| Packet/event fields, `effectivePace`, `pendingLethal`, `botMoveView` | `types.ts`, `battle.ts` | Additive; UI and `server/duels.ts` snapshot builder need follow-up |
| Fix `tests/controller.ts` time quantisation | tests only | Needed before any WPM claim; I can do it in the same pass |

Commands I would run after approval (engine and engine tests only): `node --experimental-strip-types --test tests/engine-*.test.ts tests/simulation.test.ts`, then a sweep of 60/90/120 WPM by accuracy 0.95 to 0.995 with 16 seeds per cell at `dt` = 1/60, recorded in `raw/`. No human threshold will be promised; results will be reported as controller behaviour only.

## 6. Cleanup and provenance

The sweep script and its two output files are in `/tmp/cv3/` (outside the repository, temporary). Nothing in the repository was touched except this report.
