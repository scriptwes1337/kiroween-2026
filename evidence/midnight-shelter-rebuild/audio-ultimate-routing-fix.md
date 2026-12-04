# Audio fix: Soulfire voice routed by side (Kiro CLI, QA/audio session)

**Bug (found by root):** `actionsFor` in `src/services/audio/director.ts` mapped every `ultimate` event whose text starts with "SOULFIRE" to the `ultimate` cue plus `player-<local voice>-ultimate`, ignoring `ev.side`. So in a duel the opponent's Soulfire spoke in the local player's voice.

**Context (read, not changed):**
- The engine emits `addEvent(b, 'ultimate', 'SOULFIRE CONVERGENCE…', { side })` at `battle.ts:697` (start), then a separate "Soulfire Convergence clears…" notice.
- `DuelSlot.tsx:382-391` flips events so side `a` is always this viewer, and calls the director with `foe: 'wizard'`.
- Story and Practice: the player is side `a`.

**Fix (only `director.ts`):** the SOULFIRE start event now routes as follows.

| Who fired it | Sound |
|---|---|
| Side `a` (the local player) | `ultimate` cue plus `player-<voice>-ultimate`, as before |
| Any other side (duel opponent, boss, or no side) | `ultimate` cue only |

The opponent's voice is unknown, so none is invented. The non-SOULFIRE ultimate notice is still silent. All SFX mappings, the zero-damage silence, barks and cooldowns are unchanged.

**Tests (`tests/audio-director.test.ts`):**
- New regression: in a boss context, a duel wizard context and a Devil context, side `a` gives cue plus `player-ash-ultimate`, and side `b` gives exactly `[ultimate cue]` with no voice or bark. An event with no side gives the cue only.
- The countered/blocked (amount 0) impacts stay silent in both contexts.
- The existing SOULFIRE test now sets `side: 'a'` and checks that the "clears…" notice is silent.
- The file-existence sweep now covers both sides.

**Commands and results:**
- `node --experimental-strip-types --test --test-reporter=spec tests/audio-director.test.ts tests/audio.test.ts`: **59 tests, 59 pass, 0 fail, 0 skipped**.
- `npx tsc --noEmit`: exit 0.
- No Chrome, build or full suite was run. No other file was edited. The `WizardSvg` and `Portraits` palette work from the last pass was not touched again.
- Raw output: `raw/audio-ultimate-fix-20261203T2205.txt`.
