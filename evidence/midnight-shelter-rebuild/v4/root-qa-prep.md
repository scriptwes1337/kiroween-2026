# v4 root QA, profile and timing prep (2026-12-03)

Root Kiro CLI session. The UI and media owners were still writing, and deploy was frozen. **No Chrome, no full suite, no app build, no restart.** The only things run were `node --check` on every edited QA file and the focused Node tests named below.

## Contracts these changes rely on

- **Finale flow.** `v4/actual-flow-contract.md`, the UI owner's published contract (read from source, not browser-verified), plus the root decision relayed by the orchestrator:
  - The first Story loss per chapter plays the death finale once; a repeat loss gives a fast Result.
  - A win plays the finisher only after the seal lands. Practice goes straight to the Result.
  - In a duel, only a real sealed result plays a clip; nothing plays on a disconnect or forfeit.
  - The old Devil soul-taken scene no longer auto-plays and stays an optional replay.
- **Audio** (media owner, source frozen): `src/services/audio/reactions.ts`, `controller.reaction()` and `director.ts`.
  - No spoken battle lines.
  - Reactions are `nv:<actor>:<kind>`, with files `/audio/reactions-v4/<actor>-<kind>-NN.m4a` and story voices `/audio/voices-v4/<key>.m4a`.
  - Cooldowns: cast 6 s, hurt 2.5 s, laugh 9 s.
  - Priority: death, ultimate and hurt above cast, cast above laugh. One voice at a time; anti-repeat.

## 1. Profile: `finale-death-<chapter>` seen keys

- **No source change was needed.** `validateProfile` already keeps `seenScenes` ids that match `/^[a-z0-9:_-]+$/i`, are at most 48 characters, deduplicated, and at most 32 in number. `finale-death-miso`, `-rattle`, `-moth` and `-devil` pass that rule.
- The existing rule is unchanged; I did not widen it to new fields.
- New focused tests in `tests/storage.test.ts`, block "v4 finale-death seen keys":
  - the four keys survive a save and a fresh load, next to the v3 scene keys;
  - a pre-v4 profile loads unchanged (no keys, no new progress field), so its next first loss still plays the death finale;
  - look-alike junk is dropped and duplicates collapse;
  - the duel payload (`duelLook`) carries no progress, pronouns or bio.
- Result: `node --experimental-strip-types --test tests/storage.test.ts` **15/15 pass**.

## 2. Server timing: assisted Soulfire with `cutinSeconds` 3.0

- `tests/server.test.ts`, "assisted Soulfire":
  - The fixed `pump(1300)` became `cutinSeconds*1000 - 100`, with the phase still `cutin`, the incoming packet still in the lane and B still at 50.
  - Then `+200` ms gives phase `playing` and the lane cleared.
- The server's `advance()` steps in `maxDtPerCall` (1 s) chunks within `maxCatchUp` (5 s), so one long pump is exact. The server stays authoritative, and the world freezes during the cut-in, as before.
- Result: `tests/server.test.ts` **59/59 pass**. The deploy owner's server files are frozen and were not edited.

## 3. QA helpers and suites (`node --check` only; nothing run in Chrome)

**`qa/lib/finisher.mjs`.** The pending stub is replaced by the real contract:
- `readFinale` (read only);
- `waitFinale` (bounded, page-clock aware);
- `passFinale`, which leaves the finale in one of three ways: a Skip click (pointer, immediate), Escape after the 400 ms guard, or watching to `data-ended` and then clicking Continue.

It always queries `section[data-screen-name="finale"]`, never the App root name, so it also works for a future inner duel finale. The outcome is `data-outcome` (being added by UI); until that exists it is derived from the kind, as the contract states. Each result says which source it used.

**`qa/lib/bot.mjs` `readState`** gains `finale` (kind, outcome, ended) and `outcome` (finale, else result panel). This is read only. `playBattle` already returns when the screen leaves `battle`, so it now ends with `ended: 'finale'` in Story.

**`qa/story-wins.mjs`:**
- On every chapter win it requires that boss's finisher (`finisher-clown`, `finisher-undertaker`, `finisher-revenant` or `finisher-devil`, outcome won), skips it by click, then requires a won Result.
- On the deliberate Devil loss it requires the death finale and no soul-taken scene; Escape leads to the Result. "Watch the town fall" is still required on the panel.
- No pre-v4 copy of this file was kept: the edit was made before the before-copy. The previous version is described here.

**`qa/loss-retry.mjs`** (before-copy in `v4/qa-before/loss-retry.mjs`):
- The first loss in each chapter must show the death finale. Chapter 1 watches it to the end and clicks Continue; the other chapters use Escape.
- The Result must not replay the death chain: no new voice-bus start in 2.5 s.
- New: a repeat loss in chapter 1 must go straight to the Result, with no second finale.
- A won retry must show the finisher before the Result.
- Removed: the old spoken `player-ember-death` → `<boss>-laugh` chain on the Result panel, which v4 deletes by design. The exact death → laugh order of the nonverbal reactions is for the media owner's `qa/v4-audio.mjs`.

**`qa/v3-media.mjs`** (before-copy in `v4/qa-before/v3-media.mjs`):
- The spoken boss bark assertions are replaced by "no spoken line (`/audio/voices/` or `/audio/voices-v4/`) starts in any battle". This is checked per launch, in the cooldown battle, and over the whole run.
- The bark cooldown becomes the boss `cast` reaction cooldown, with the 6 s value read from `REACTION_COOLDOWN_MS`. The 32 preset gives a 5.5 s gap (±0.3). The busy-voice causality reading is kept, now over spoken lines and reactions.
- If no reaction take starts (files not delivered), the check reports **NOT REACHED as a failure**, never a pass.
- Unchanged: the 22-file decode, all 10 SFX starts through real events, the 4 painted panic swaps, mute/unmute and Sound off/on cache drop.

**`qa/feedback.mjs`:** the cut-in timing reads `BALANCE.ultimate.cutinSeconds` instead of the hard-coded 1.2 s. The probes run at CUT − 0.3, CUT − 0.05 (shown and frozen) and CUT + 0.2 (gone).

**`qa/run-all.mjs`:**
- adds `v4-cinematics` (the UI owner's script, which exists): limit 240 s, runner cap 255 s, hard kill 260 s;
- `qa/v4-audio.mjs` does not exist yet, so it is **not** added; the full run is 22 entries until then, 23 after;
- the duel modes stay as they are.

**Not changed, after checking:**
- `keyboard-focus.mjs` and `layout.mjs`: their loss/result paths use Practice, which has no finale.
- `cinematic.mjs`: no battle end.
- `privacy.mjs`: a Practice battle.
- `duel.mjs`: DuelSlot has no inner finale in the current source, and the contract says not to assert one yet. Its Soulfire wave wait (9 s) already covers the 3 s cut-in plus the 2.8 s flight.

## Still pending (not claimed)

- Every Chrome run of the edited suites, on a final stable bundle.
- The duel finale contract, once DuelSlot renders a finale.
- `data-outcome` on the finale section.
- `qa/v4-audio.mjs` (media) and the delivered reaction and voice files.
- The voice content snapshot (§6.3 of the addendum) and the 39-voice test, after media freezes.
- The new `devil-taunt` voice clip. The old preview was used only as an actor anchor; no emotional or listening review is claimed.
- Layout and contrast re-checks of the new finale UI. The UI owner's `v4-cinematics` measures its bounds.
