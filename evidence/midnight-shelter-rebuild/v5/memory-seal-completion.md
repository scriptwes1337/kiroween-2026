# v5 memory ward and final seal: implementation record (engine source FROZEN)

Author: Kiro CLI. Plan: `memory-seal-plan.md`, approved with changes (seeded first draw, at least 20 words per rival, fixed exposures, no per-letter floor). Provenance: `kiro-v5-memory-seal-plan.txt` is a byte copy of `/tmp/kiro-v5-memory-seal-plan.log` (`cmp` equal). No UI, content, flow, audio, QA, docs, package or server file was changed; no media touched; no git, account or deploy action.

## Files changed

- `src/shared/engine/memory.ts` (new): banks, exposures, seeded draw.
- `src/shared/engine/battle.ts`: memory stage draws from the bank and records history; reveal and Peek use `memoryExposure`; event texts state the real seconds; **the seal arrival accuracy branch is deleted** (`final-failed` is no longer emitted; `config.gate` is ignored, even if a caller sets it).
- `src/shared/engine/balance.ts`: `CHAPTER_BALANCE[*].gate` = 0 (field kept for compatibility, documented).
- `src/shared/engine/modes.ts`: Duel `gate: 0` (Story inherits 0 from the table; Practice and Training were 0).
- `src/shared/engine/types.ts`: `Config.gate` documented as always 0 and ignored; new optional `SideState.memoryHistory?: string[]`.
- `src/shared/engine/index.ts`: `export * from './memory.ts'`.
- Tests: `tests/engine-memory-banks.test.ts` (new, 17 tests); `tests/engine-memory.test.ts` (reads the drawn word from the battle instead of the fixed authored word; Grinwick reveal asserted as 3 s); `tests/engine-final.test.ts` (the two gate tests replaced by: low-accuracy seal wins in all four chapters with no `final-failed`; a custom nonzero `gate` is ignored; the seal still needs exact text, a wrong key costs Spirit, blocks completion until Backspace, and the seal launches only after the fix); `tests/engine-modes.test.ts` (chapter table gate line now `[0, 0, 0, 0]`); `tests/simulation.test.ts` (gate assertion replaced by a real-typing check; the "85 % cannot pass 97 %" test replaced by "85 % pays for its typos: more mistakes, worse cost than a 99 % run, and still reaches a result inside 300 s").

## Exact API (for the UI and root)

```ts
// src/shared/engine/memory.ts (also re-exported from src/shared/engine/index.ts)
export const MEMORY_BANKS: Readonly<Record<ChapterId, readonly string[]>>;
export interface MemoryExposure { reveal: number; peek: number }          // seconds
export const MEMORY_EXPOSURE: Readonly<Record<ChapterId, MemoryExposure>>;
export const memoryExposure: (chapter: ChapterId) => MemoryExposure;
export const MEMORY_HISTORY = 2;
export function drawMemoryWord(seed: number, chapter: ChapterId, round: number, history: readonly string[]): string;
// types.ts
SideState.memoryHistory?: string[]   // last words given to this side (at most MEMORY_HISTORY)
Config.gate: number                  // always 0, ignored
```

The current word stays where it was: `sides.a.memory.word` (and the memory task text). For the reveal text the UI should use `memoryExposure(b.config.chapter).reveal` (MemoryPanel still prints the fixed 3 s from `BALANCE.memory.firstRevealSeconds`, which is unchanged = Grinwick and Training). Briefing's "you need N% accuracy for the seal" now shows 0 % and must be reworded by the UI owner; the gate notes in `Stage`, `format.ts` and `Result` hide themselves because gate is 0.

## Values

| Rival | Bank size | Word lengths | Reveal | Peek |
|---|---|---|---|---|
| Grinwick | 22 | 5-7 | 3.0 s | 2.0 s |
| Pallbearer | 22 | 5-8 | 2.6 s | 1.7 s |
| Black Veil | 22 | 6-10 | 2.2 s | 1.5 s |
| Devil | 24 | 8-12 | 1.8 s | 1.2 s |

All words are real English, lowercase ASCII letters, chapter-themed (carnival, graveyard, library, clock tower and contract); each bank includes its chapter's authored word (`lantern`, `roads`, `ledger`, `midnight`); no word appears in two banks. The draw is seeded (seed, chapter, round, history; side b offset by 7919), excludes the previous two words, and cannot run out (pool of 20 or more). Peek: Enter during `memory-hidden` (or the `peek` intent), 4 Spirit in Story, free in Practice, unchanged. The lock, reveal and hide phases are unchanged; Practice uses the chosen rival's bank and exposure.

Unchanged: exact typing everywhere; every wrong key still costs `typoDamage`, assists the rival (2 windup characters) or the duel opponent (4 Soulfire) and needs Backspace; jinx cannot rewrite a memory word or the seal; living caster keeps its hand while its own seal flies; impact-only results; counters and recasts; duel own-ward-broken lockout; rival clock and phases; no PvE timer.

## Commands and actual results

| Command | Result | Raw |
|---|---|---|
| `node --experimental-strip-types --test tests/engine-memory.test.ts tests/engine-memory-banks.test.ts tests/engine-final.test.ts tests/engine-modes.test.ts tests/simulation.test.ts` | **76 tests, 76 pass, 0 fail** | `raw/v5-focused-tests.txt` |
| `npx tsc --noEmit` | exit 0 (whole tree at that moment). An earlier run in this session showed TS4114 errors only in `tests/audio-voice-fx.test.ts` (another owner's file, being edited at the time); the final run was clean | `raw/v5-typecheck.txt` |
| `node --experimental-strip-types --test tests/engine-purity.test.ts` (extra, 2 tests, run once to confirm `memory.ts` is pure) | 2 pass | not saved |

Not run (as instructed): the other engine tests, server tests, full suite, balance sweep, Chrome, build, restarts. Simulation results changed only through the removed gate: the existing simulation tests pass unchanged except the two rewritten assertions above. No new sweep was run.

## Effects for root

- Story and Duel no longer retry a seal for accuracy. `tests/server.test.ts` (root's) asserts `stats.a.accuracy >= 94` in one duel result; that is still true for its clean typist but no longer tests a rule.
- Spec and steering lines "accuracy 90/94/97/97" are now obsolete (root).
- `content/chapters.json` and its tests were not touched; the authored memory word is now one of the bank words, not always the first.

Engine source is **frozen**.
