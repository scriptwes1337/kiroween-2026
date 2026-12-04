# Integration checklist (reviewer session, read-only audit)

**Author:** Kiro CLI, integration/requirements reviewer session. **Scope:** reading source, specs, saved QA results and screenshots while three other Kiro sessions (UI, server, QA/audio) were still writing. I ran **no** tests, build, typecheck or server, did not touch port 4182, and edited no source file. The only writes are this file, the `.kiro/README.md` index and the two log copies listed below. Findings come from reading code and four read-only sub-agent audits (requirements-to-test coverage; flow/privacy/defeat/avatar; battle UI and layout; duel authority/engine/provenance). Files were changing under me, so line numbers may drift. **Nothing here is a completion claim.**

## State at the time of review

- Tasks T00–T05 checked. T06–T18 unchecked in `tasks.md`; the UI and server sessions had not checked any yet.
- Saved Chrome QA results (`qa/results/*.json`, run by the UI session against port 4182): first-use 13/13, battle-cards 16/16, story-wins 10/10, memory-curses **17 pass / 3 fail** (typing the memory word from memory completes the ward; bones wrong key shows START AGAIN; "all five curse kinds met" saw only four in 8 Practice battles). The failing file sits in the working tree as saved output (nothing in the rebuild is committed or staged), which conflicts with REQ-QUA-03's "sample only when passing". Failed result files were copied unchanged to `evidence/midnight-shelter-rebuild/raw/qa-results-failed-snapshot-20261203T1105/` so the final aggregate run cannot overwrite the evidence of the failures. These are the UI session's results, not re-run by me.
- Media: `node scripts/verify-media.mjs public` (read-only) reported 101/101 matching. `git diff --stat -- midnight-shelter` shows only the pre-existing `README.md` change. Legacy code is untouched.
- Server: `server/duels.ts` exists and runs the shared engine; `src/screens/DuelSlot.tsx` is still a placeholder; no `src/services/net.ts`, no real-`ws` server test, no `qa/duel.mjs`. `tests/server-protocol.test.ts` exists. Audio: `src/services/audio/{controller,director}.ts` and `tests/audio*.test.ts` exist.
- Logs: `/tmp/midnight-kiro-rebuild-ui.log` was already in `kiro-ui-partial.txt` (identical SHA-256 `4681bdf7…`). `/tmp/midnight-kiro-rebuild-server.log` was copied now to `evidence/midnight-shelter-rebuild/kiro-server-partial.txt` (SHA-256 `1f1c8e19…`, 1080 bytes, a partial raw log). `kiro-core.txt` and `kiro-plan.txt` untouched. The `*-resume.log`, `*-qa.log` and this session's integration log were still growing and were **not** copied.

## Defects found (fix owner in brackets; I fixed none)

**Major**
1. [UI] `src/screens/BattleScreen.tsx` ~l.80–81: the quit dialog's "Stay and fight" button and its Escape hardcode `origin: 'pointer'`. A held Enter on Pause → "Leave battle" opens the dialog; the next key-repeat click on the autofocused "Stay" closes it unguarded. Pass the activation (`a`) like the other buttons. Same for the Escape handler.
2. [UI] `src/battle/TypingStrip.module.css` l.4: the 200 px stats column wraps "Accuracy 100% (need 90%)" to three lines, so the 84 px typing strip overflows into the event strip (visible in `memory-3-locked.png`). Widen to ~240 px or `nowrap`.
3. [UI] The event strip shows raw ids ("New: curse:bones. Read it, then press Enter.", "New: memory…") with no dialog open. Violates REQ-FDB-03; the id strings come from the engine `hint` event text. Render a rider-facing sentence or hide the event once the hint dialog is closed.
4. [UI] No "START AGAIN" cue for a failed cast word (`CastPanel.tsx`); REQ-FDB-06 asks for it. The red `.err` state also fires when merely hit (`TypingStrip.tsx` ~l.29).
5. [UI] Primary panel is 232 px with `overflow:hidden`; memory+jinx and a 3-line incantation with jinx are estimated at 203–229 px of content, so clipping is possible. Needs a measured check at 1280×720 and 1366×768 (`qa/layout.mjs` does not exist yet).
6. [UI/QA] The three `memory-curses` failures above, including a real-looking one: bones wrong key shows no START AGAIN and "again=0 index=1 90->90" (Spirit unchanged) suggests the QA step or the UI did not register the wrong key. Needs diagnosis, not a looser assertion.
7. [Server/UI] REQ-DUE-05/06 unmet: no `src/services/net.ts`, DuelSlot is a placeholder, no real-`ws` server tests, no two-browser test.

**Medium**
8. [Docs/UI] `CREDITS.md` required by REQ-PRV-04 does not exist in `midnight-shelter-kiro/` (the in-app credits do).
9. [Engine, decision needed] Duel: a side whose ward is broken keeps casting; a spell of strength ≥ 6 beats the 5-strength final seal, so a broken-ward player can keep countering the winner's finisher. Could stall a match. Decide: block damage/status casts for a broken side, or raise the seal's strength in duels.
10. [UI] `ui/Button.tsx` ~l.24 treats `click.detail === 0` as a key event, so screen-reader/voice/programmatic clicks get the 400 ms guard. Acceptable but contradicts "mouse/touch never delayed" for assistive input; document or narrow.
11. [UI] `Cinematic.tsx` ~l.72: key-advancing a non-final line does not restart the guard (rapid double Enter skips a line). Minor but it is the "accidentally skipped story" class.
12. [UI] `WizardSvg` bust viewBox crops out the staff in the cinematic portrait and cut-in; the wizard is never flipped to face the boss in battle.
13. [UI] Incoming packets read "◀ 8 · 1.2s": no source or the word "damage" (REQ-FDB-02), and the packet covers the "FOE" label. Jinx telegraph says "becomes", not "old → new" (REQ-CHL-05) until applied.

**Minor / wording**
14. Disabled Soulfire button (96 px column, `opacity .55`) likely under 4.5:1 and cramped; the cut-in has no live-region text and no 1.2 s screenshot exists.
15. `base.css` handles `[data-motion='reduce']` only; confirm the attribute is set from `prefers-reduced-motion` (settings `reducedMotion: 'system'`).
16. Server: rate limit is 40 frames/s burst 80 (design §9 says ≤ 30 intents/s); `cleanName` keeps bidi/zero-width characters; wrong-code lockout is per connection.
17. `qa/lib/chrome.mjs` ~l.18 flags only `http*` requests; a cross-origin `ws://` would not be caught by REQ-PRV-05's check.
18. Persistence wording: the profile (name, pronouns, bio) is saved in localStorage by design. Docs and UI must say "stays on this device", never "nothing is stored".
19. Stale spec text: requirements header still says `midnight-shelter-kiro/` does not exist; REQ-FLW-03 should say the guard covers every key-origin transition (including `system` events from battle end), not only Enter/Space/Escape; design §8 vs actual layout once the UI session finishes.

## Requirement coverage as of this review

| Group | Status | Evidence / gap |
|---|---|---|
| PRV | Mostly covered | `provenance`, `media`, `content` tests; PRV-05 only checked in first-use and battle-cards QA, not duel traffic or a `qa/privacy.mjs`; CREDITS.md missing |
| FLW | Reducer covered, browser partly | `flow.test.ts` (guard, retry, quit, no traps); `qa/first-use` (held Enter, click after key). No browser test for defeat/retry/quit, no popstate (FLW-08) |
| INS | Partial | hints freeze tested in engine; lessons 3–5 and `qa/tutorial` missing |
| BAT | Engine strong | 196+ engine tests and simulations; UI proof for mid-air counters and recast final (`qa/counters`) missing |
| CHL | Engine strong, UI partial | 3 failing memory-curses items; typo assist (CHL-04) untested |
| FDB | Weak | only impact-on-arrival checked; panic duration, shake restart, cut-in 1.2 s, contrast/font checks missing (`qa/feedback`) |
| CIN | Not covered | `qa/cinematic.mjs` missing; media load/play/cancel unverified |
| WIZ | Storage covered | no `qa/wizard.mjs` (persist across reload, payload privacy, name as text) |
| INP | Mapping covered | focus trap/restore and blur-pause untested (`qa/keyboard-focus`) |
| AUD | Unit tests exist (audio session) | real-Chrome decode/playback (`qa/media`) not yet; no listening claim possible |
| LAY | Not covered | only the training screen was measured; no all-screen laptop and 390 px touch run |
| DUE | Not covered | see defect 7 |
| QUA | Partial | `npm run qa` was still a failing stub; QUA-03 conflicts with leaving a failing result in `qa/results/` (nothing is committed; the files are working-tree outputs) |

Weak tests I would not count as behaviour proof: `engine-purity.test.ts` (token grep, a lint), `content`/`provenance` snapshot tests (regression guards, same-source snapshot), and anything asserting only that a screen name changed.

## Integration risks

1. Three sessions share `src/shared/engine/battle.ts` and `types.ts` (the engine file shows as newer than my phase-2 run). Any engine change after the 196-test baseline needs the full suite and simulations re-run before it is trusted.
2. Port 4182 is shared by dev server, QA and `npm start`; two runners at once corrupt each other's results. Run final verification with nothing else running, on a freshly built `dist/`.
3. QA scripts assume a live server on 4182; `qa/run-all.mjs` must start/stop its own production server (or require one explicitly) to be reproducible.
4. The saved working-tree `qa/results/*.json` files (not committed) reflect different times and builds; the final run must overwrite all of them in one pass.
5. Conflicting hint behaviour: engine hints open before curse telegraph; UI event strip leaks hint ids (defect 3).
6. The duel engine rules (defect 9) were designed for solo-first; a real two-browser run may expose stalls.
7. Chrome-only, keyboard-driven automation. Safari/Firefox, screen readers, real phones, human playtests and listening review remain unverified and must stay "not claimed".

## Final verification (run only after the owner/orchestrator says all sessions are idle)

From `midnight-shelter-kiro/`, nothing else listening on 4182/4183:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run verify:media && node scripts/verify-media.mjs public dist
npm run verify:provenance
npm start &            # production server on 4182
npm run qa             # must start/stop its own server or be given the base URL; exit 0 only if every QA script passes
kill %1
git -C .. diff --stat -- midnight-shelter    # expect only the pre-existing README.md change
git -C .. status --short
```

Record each command's raw output under `evidence/midnight-shelter-rebuild/raw/` (failed runs included) and update `tasks.md` boxes only for tasks whose listed acceptance command actually passed. Minimum browser coverage still to exist before T17: first-use/tutorial, four story wins, loss and retry, practice, two-browser duel, cards/healing/typo assist, counters and final arrival, memory and five curses, wizard persistence and payload privacy, media load/play/cancel, keyboard focus/pause/reduced motion, laptop bounds (1280×720, 1366×768) and touch-emulated 390 px phone.

## Correction note (engine-owner session)

- Earlier wording said QA results were "committed". No rebuild file is committed or staged (`git ls-files midnight-shelter-kiro` lists nothing); `qa/results/*.json` are saved working-tree files. Corrected above.
- Defect 9 (duel stall by a broken-ward side) is resolved in the engine: see [integration-engine-review.md](integration-engine-review.md). UI and server owners still need to adapt to the new `done`-stage contract described there.
- At the time of the correction `qa/results/` also held `cinematic.json` (71 pass / 2 fail) and `tutorial.json` (36 pass / 2 fail) from the QA session in addition to the failing `memory-curses.json`. Those three were preserved unchanged in the snapshot folder named above (not re-run by me).
