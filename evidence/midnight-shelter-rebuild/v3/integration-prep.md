# v3 root integration preparation (no browser, build, full suite or server)

**Author:** Kiro CLI (v3 root), 2026-12-03. The engine, battle-UI and art/audio owners were still writing. Every file listed was edited by this session, except `qa/v3-combat.mjs`, which a narrow Kiro writer sub-agent created as its only file without running anything. Before-copies are in `v3/qa-before/` and `v3/content-before/`.

## Done

1. **Duel audio** (`src/screens/DuelSlot.tsx`, the audio context only).
   - Before this change the duel screen played no sound.
   - Each new duel event now goes once through the media owner's `actionsFor` with `foe: 'wizard'`. Both sides use the player attack/hit family, and no boss voice plays.
   - Events are already flipped so `a` is the viewer. `boss: 'devil'` only satisfies the type and is unused when `foe` is `'wizard'`.
   - `tsc --noEmit` is clean.
2. **QA appearance contract 8 → 10:**
   - `qa/wizard.mjs`, `qa/privacy.mjs` and `qa/duel.mjs` now expect exactly the 10 whitelisted enum keys. Every value must be a plain lowercase-word string; no URLs.
   - Pronouns and bio are still asserted absent.
   - `qa/wizard.mjs` no longer writes pronouns or bio into localStorage. It types them into the real wizard fields. The deliberate corrupt-profile scenario stays, labelled as such.
   - `qa/wizard.mjs` asserts that a fresh wizard is in painted mode, then chooses Custom explicitly before testing appearance options.
   - `qa/duel.mjs` core makes Ada painted/morrow, while Bo has a pre-v3 save. It asserts that the sent looks and the server's `start` echo carry painted and custom correctly.
3. **`qa/v3-combat.mjs`** (written, **not run**; syntax checked).
   - **Parts:**
     - A: seal in flight, keep choosing and casting, then win on arrival; lethal-incoming typing.
     - B: pause holds the lane, rival meter and seal timer.
     - C: reduced motion runs no animations but keeps the information.
     - D: rival windup, flight and recovery are visible through the HUD's `botMoveView` text.
     - E: honest pace, comparing typed characters per second with `CHAPTER_BALANCE.devil.wpm * 5 / 60` (120 WPM = 10/s) within 10%.
     - F: no raw ids, `undefined` or `NaN` in visible text.
   - Missing elements fail as `PENDING UI CONTRACT`, and unreached scenarios fail as `NOT REACHED`; neither ever passes.
   - Bounded harness: `QA_MAX_MS` defaults to 150 s.
4. **`qa/run-all.mjs`:**
   - Adds `v3-combat` (cap 180 s) and `v3-media` (240 s, the media owner's own Checks cap), so there are 21 entries.
   - Before any run it copies every existing `qa/results/*.json` to `qa/results/previous/<timestamp>/`.
   - `.gitignore` ignores `qa/results/previous/`.
5. **Story review against the media.** No rewrite was needed. The release videos show "a soul-binding chain of smoke breaks away", the night "remains dark because the town is not yet saved", Tomas holding "a daughter's small ribbon", Elias a paper flower and Mara a family photograph. All of this matches the narration (signature broken, promises still lit, Nell missing).
6. **Focused checks:**
   - content, profile-v3, storage and server-protocol: 42/42;
   - `node --check` on `qa/{wizard,privacy,duel,v3-combat,run-all}.mjs`;
   - `tsc --noEmit` clean.

## Blockers and items for owners before the aggregate run

| # | Item | Owner |
|---|---|---|
| B1 | **Duel rule conflict.** The engine's v3 contract (`tests/engine-combat-v3.test.ts` header) says "a broken ward no longer stops a side from typing and casting". That reverses REQ-DUE-03's broken-ward lockout and the `qa/duel.mjs lockout` mode, which still asserts the old rule. The root must decide: keep the lockout, or update REQ-DUE-03 and the design §14 contract and rewrite `qa/duel.mjs lockout` (QA, mine) after the engine freezes. | engine plus root |
| B2 | **WizardScreen mode chooser selector.** Proposed contract: a `Group` with `fieldset[data-group=avatarMode]` and options `painted`/`custom` (and similarly `data-group=portrait`). `qa/wizard.mjs` fails explicitly until it exists. | battle UI (WizardScreen) |
| B3 | **`director.ts` `ultimate` case ignores `ev.side`.** In a duel the opponent's Soulfire plays my wizard's ultimate voice. Suggested fix: voice only when `ev.side === 'a'`. | media |
| B4 | **Old plum colours hard-coded** in `src/battle/Stage.module.css`, `src/ui/Meter.module.css`, `src/ui/WizardSvg.tsx` and `src/ui/Portraits.tsx`. They should use the v3 tokens. | UI and media |
| B5 | The Hud windup text may print unrounded floats (`typed/chars`). `v3-combat` part F checks for long decimals and may fail. | battle UI |
| B6 | **The final run still needs**, once every owner freezes: full `npm test`, typecheck and build; `verify:media` (original 101) plus the additive manifest `evidence/midnight-shelter-rebuild/media-additions.sha256`; provenance; a restart of the 4182 preview job; and `npm run qa` (21 entries). | root |

**Ready for integration on the root's side**, subject to B1 and B2. Nothing was run in a browser, built, or restarted. Nothing was staged or committed.
