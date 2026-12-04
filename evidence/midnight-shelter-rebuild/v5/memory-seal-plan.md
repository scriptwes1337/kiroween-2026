# v5 plan: memory ward and final seal (engine only). PLAN, nothing implemented

Author: Kiro CLI. Read: `src/shared/engine/{battle,balance,modes,types}.ts`, `src/content/index.ts` (fields), `content/chapters.json` (memory words), and a grep of `gate`, `memoryWord`, `firstRevealSeconds`, `final-failed` across `src`, `server`, `tests`, `qa`. There is no `AGENTS.md` in the workspace root or in `midnight-shelter-kiro/`. Nothing was written except this file.

## Current mechanics (facts)

- **Accuracy gates.** The engine has exactly **one** accuracy gate: the final seal. `arrive()` (`battle.ts` ~line 419) compares lifetime `accuracy(correct, attempts)` with `config.gate` when the seal lands; below the gate it emits `final-failed` ("…Cast it again") and reopens the seal. `config.gate` is 90/94/97/97 in Story (`CHAPTER_BALANCE.gate`), 0 in Practice and Training, 94 in Duel (`modes.ts`). **Ordinary spells have no accuracy gate at all:** they launch when the exact text is typed; every wrong key costs `typoDamage` Spirit, adds 2 rival windup characters (bot) or 4 Soulfire to the human opponent (duel), and must be repaired with Backspace (`typeKey`, `penalize`). "Ordinary spell gates unchanged" therefore means: keep exact typing and the penalties, nothing else to keep.
- **Memory ward.** Story script `['hand','hand','memory','hand','hand']` (`modes.ts`), not in duels. Every memory stage uses the same single word, `chapterById(chapter).memoryWord` (`lantern`, `roads`, `ledger`, `midnight` in `content/chapters.json`). Reveal 3 s (`BALANCE.memory.firstRevealSeconds`), Peek 2 s (`peekRevealSeconds`), Peek costs 4 Spirit in Story (free in Practice and Training); Enter during `memory-hidden` peeks (`confirm` → `peek`). The world stops in `memory-ready` and `memory-study` (Story). Damage 12, Soulfire +10.
- **Readers outside the engine** (root or UI owners, not mine): `TypingStrip.tsx:44`, `Stage.tsx:45` and `format.ts:22` (`config.gate`, seal gate note), `Result.tsx:34` and `BattleScreen.tsx:24` (`gate` in the summary), `Briefing.tsx:21` (`CHAPTER_BALANCE[c].gate` "you need N% accuracy for the seal"), `MemoryPanel.tsx:26` (`BALANCE.memory.firstRevealSeconds`), `stripEvent.ts:7` (`final-failed` urgent), `qa/counters.mjs` (memory word read from the screen, fine).

## Proposed changes

### A. Remove the final-seal accuracy requirement everywhere

- `battle.ts` `arrive()`: delete the gate branch. A seal that arrives with any accuracy wins. `final-failed` is no longer emitted (the kind stays in `EventKind` for old saved logs and UI maps).
- `modes.ts`: `gate: 0` for Story and Duel too (Practice and Training already 0). Keep `Config.gate` (always 0, documented "kept for compatibility") so `TypingStrip`, `Stage`, `format.ts` and `Result` keep compiling and hide their gate text by their existing `gate > 0` checks.
- `balance.ts`: set `CHAPTER_BALANCE[*].gate` to 0 (field kept, documented as removed rule) so `Briefing.tsx` compiles; **its sentence "you need 0% accuracy for the seal" must be changed by the UI owner**, and the spec/steering line "accuracy 90/94/97/97" by root.
- Kept unchanged: exact typing of the seal (wrong keys still cost Spirit, assist the rival or opponent, and need Backspace), jinx resistance of the seal (4 Spirit), counters and recasts, living caster keeps its hand while the seal flies, duel own-ward-broken lockout, no PvE timer, rival clock and phases.

### B. Memory ward: scaled words and shorter exposure

New pure module `src/shared/engine/memory.ts` (engine-owned data, so `content/chapters.json` and its tests are not touched):

- `MEMORY_BANKS: Record<ChapterId, readonly string[]>`: lowercase ASCII letters only, no spaces, chapter-themed, growing in length and letter difficulty. The chapter's authored `memoryWord` is always the **first** memory word of a battle (story beat kept); later memory stages draw from the bank.

| Chapter | Length | Bank (proposal; root may replace words, not the rules) |
|---|---|---|
| Grinwick (carnival) | 6-7 | `candle, ribbon, puppet, ticket, circus, juggler, sawdust` |
| Pallbearer (graveyard) | 6-8 | `coffin, shovel, shroud, hearse, casket, epitaph, mourner, tolling` |
| Black Veil (library) | 7-10 | `inkwell, archive, lectern, vellum, parchment, catalogue, whisperer, manuscript` |
| Devil (clock tower) | 8-12 | `covenant, brimstone, sacrament, perdition, signature, reckoning, hellfire, pendulum, sepulchre` |

  No word appears in two banks or equals another chapter's authored word.
- `memoryExposure(chapter): { reveal: number; peek: number }`, in seconds:

| Chapter | Reveal | Peek | Basis |
|---|---|---|---|
| Grinwick | 3.0 | 2.0 | unchanged (first boss, Training uses this) |
| Pallbearer | 2.6 | 1.7 | |
| Black Veil | 2.2 | 1.5 | |
| Devil | 1.8 | 1.2 | |

  Readability floor: at least 0.15 s per letter of the longest bank word at that chapter (Devil 12 letters → 1.8 s), and never below 1.2 s for a peek. Practice uses the chosen rival's values. Peek cost unchanged (Story 4 Spirit, Practice free), Enter still peeks.
- `drawMemoryWord(seed, chapter, round, previous: readonly string[]): string`: deterministic (seeded `rng.ts`), round 0 returns the authored word, otherwise a bank word not among the last two used. A side records the words used in `SideState.memoryHistory?: string[]` (optional field, max 3).
- `battle.ts`: `nextStage` uses `drawMemoryWord`; `confirm` and `peek` use `memoryExposure`; the event texts say the real seconds ("The word shows for 1.8 seconds").
- `BALANCE.memory.firstRevealSeconds` stays 3 (the Grinwick and Training value) so `MemoryPanel.tsx` compiles; the UI owner should switch it to `memoryExposure(b.config.chapter).reveal` (new export) for correct text.

## Exact file paths (my ownership for the implementation, if approved)

- `midnight-shelter-kiro/src/shared/engine/memory.ts` (new)
- `midnight-shelter-kiro/src/shared/engine/battle.ts` (arrive gate removal; memory draw and exposure)
- `midnight-shelter-kiro/src/shared/engine/balance.ts` (gates to 0, comment)
- `midnight-shelter-kiro/src/shared/engine/modes.ts` (gate 0 in Story and Duel)
- `midnight-shelter-kiro/src/shared/engine/types.ts` (`SideState.memoryHistory?`; doc of `Config.gate`)
- `midnight-shelter-kiro/src/shared/engine/index.ts` (export `memory.ts`)
- Tests: `tests/engine-memory.test.ts` (update), new `tests/engine-memory-banks.test.ts`, `tests/engine-final.test.ts` (replace the four gate tests), `tests/engine-modes.test.ts` (chapter table gate line), `tests/simulation.test.ts` (drop `accuracy >= gate` and the 85 %-cannot-pass-97 % test, replaced by a Spirit-cost check)
- Evidence: `evidence/midnight-shelter-rebuild/v5/`

Not touched: `content/**`, UI, audio, flow, server, `tests/server.test.ts` (it asserts `accuracy >= 94` in a duel result at about line 870; that assertion stays true but no longer tests a rule; root decides), QA, docs, spec.

## Tests to add or change

- Seal: a seal typed after many repaired typos (accuracy 50 %) wins on arrival in Story, Practice and Duel; no `final-failed` event; typos during the seal still cost Spirit and assist; the seal still requires the exact text.
- Ordinary spells: unchanged penalties (existing tests stay).
- Memory: the first word is the authored word; the next words are bank words, never one of the last two, deterministic per seed; every bank word is letters only and in its length band; reveal and peek durations per chapter; Practice uses the rival's chapter values; Peek by Enter still works and costs 4 in Story, 0 in Practice; the jinx still cannot rewrite a memory word.
- Simulations: rerun only the existing simulation test file; record Devil outcome changes caused by removing the gate (more wins at 95 to 97 % key accuracy; the earlier CENSORED gate loops disappear). No new sweep unless root asks.

## Effects root should expect

- Story is easier at low accuracy (no seal retries for accuracy). Typos still hurt through Spirit and rival assist.
- UI text that mentions a seal accuracy requirement (`Briefing.tsx`, `format.ts` gate note, `Result.tsx` "needed N%") becomes dead or wrong until the UI owner updates it; code keeps compiling because `gate` fields stay (value 0).
- Spec and steering lines about the 90/94/97/97 gate need root's update.
