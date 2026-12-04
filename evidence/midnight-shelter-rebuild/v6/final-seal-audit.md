# v6 live final-seal audit (read only; Kiro CLI)

No app source, QA, media or server was changed, built or restarted. No `AGENTS.md` exists in the workspace root or in `midnight-shelter-kiro/`. Chrome was used for two bounded runs (one Chrome process each, closed afterwards); the scratch harness lived outside the workspace and imported the QA helpers read-only (a copy is in `raw/live-proof-harness.mjs`).

## Verdict

- **The rule is gone in the served app on 4182.** A Story seal at 85.1 % accuracy (the old Grinwick gate was 90 %) and a Duel seal at 69.1 % (the old duel gate was 94 %) both won on their first arrival. "Cast it again" never appeared.
- **Exact typing and the penalties still apply.** A wrong key on the seal cost Spirit (Story 1, Duel 2). A correct letter pressed while the wrong key was pending was added as wrong text (`wrong: "#l"`), not as progress. The seal completed only after Backspace.
- **Stale UI copy (defect, served now):** while the seal is being typed, the cast panel says **"It must arrive and your accuracy must pass."** It comes from `src/battle/CastPanel.tsx:42` and is present in the served bundle; screenshot `shots/story-final-open.png`. This is very likely what the user saw.
- **A second stale line** sits in a branch that is hard to reach: "If it arrives with enough accuracy, the contract breaks." (`src/battle/BattleView.tsx:65`). It is rendered only in stages other than choose, cast, final or memory. In Story that happens only at stage `done` or `seal-flight`, which v5 never enters. It is still in the bundle.
- **The legacy app on 4181 still has the accuracy requirement** (title "The Midnight Shelter · A haunted typing adventure"). Its served bundle contains `accuracyRequired: 90 / 94 / 97`, "Passage finished, but accuracy was N% and M% is required." and a duel "94 % accuracy required to finish". A player who opens 4181 sees the old rule. I did not touch or restart that server.

## Gate 0 versus exact typing

`config.gate` is 0 in every mode (`balance.ts` table `gate: 0` for all four chapters, `modes.ts` duel `gate: 0`, practice 0), and `arrive()` no longer reads it (`battle.ts` line ~422 comment; the branch is deleted). Accuracy is shown only as an informative score (`TypingStrip` "Accuracy N%"). The seal still has to be typed character for character: each wrong key costs `typoDamage`, assists the rival (2 windup characters) or the duel opponent (4 Soulfire), and blocks progress until it is removed with Backspace. Those are typing rules, not an accuracy gate.

## What was served

- URL `http://127.0.0.1:4182/`, fetched 2026-12-03T17:13:42Z. Its `index.html` (SHA-256 `b1f60a6f…8d5c4c`) loads `/assets/index-BmiIFo_r.js` (`c2aa7871…b76c3`, the same bytes as `midnight-shelter-kiro/dist/assets/index-BmiIFo_r.js`, built 01:02 local) and `/assets/index-zT6_a0M0.css` (`d301de2f…d5af`). The hashes are in `raw/served-bundle.txt`.
- The 4182 server process (pid 44607) started at 01:03 local, after the v5 engine change (23:33), so the duel server runs the v5 engine.
- In that bundle: chapter table `gate:0` for all four chapters; no "The seal needs" string (the old `final-failed` text); "accuracy must pass" ×1 and "enough accuracy" ×1 (the stale lines above). `legacyDescription` "Anything under 97% accuracy breaks the covenant." is bundled with `content/chapters.json`, but no source file renders it.

## Live runs (real Chrome, real keys and clicks)

| Run | Steps | Result | Raw |
|---|---|---|---|
| Story, fresh profile, `?seed=100` | Title, Begin, Wizard continue, cinematic, skip training, cinematic, briefing, Grinwick battle with the QA bot at 110 WPM and 16 % wrong keys (228 keys, 31 wrong) until the seal opened | Seal open at **83.7 %**, Spirit 61. One correct letter, then `#`: Spirit 61 to 60, wrong `#`; the next correct letter became wrong text `#l`; Backspace, then the exact seal; accuracy **85.1 %**; seal flight shown; first arrival opened the **finisher, outcome won**. No page errors, no external requests. 46 s | `raw/live-story.jsonl`, `shots/story-final-open.png`, `story-seal-flight.png`, `story-after-arrival.png` |
| Duel, two contexts on the served `/ws` | A: room created (code BAYBF5); B joined; both Ready. A chose a card and pressed 20 wrong keys with Backspace. B broke its own ward with 50 wrong keys | B stage `done`, Spirit 0 (lockout intact); A's seal opened at **37.5 %**. One correct letter, then `#`: A Spirit 60 to 58, wrong pending; Backspace, exact seal; accuracy **69.1 %**; A kept a hand (`choose`) while the seal flew; both screens moved to `ended`, and A shows the duel-won finale ("Your seal breaks Wayfarer's ward."). No page errors, no external requests. 20 s | `raw/live-duel.jsonl`, `shots/duel-A-final-open.png`, `duel-A-result.png`, `duel-B-result.png` |

Limits:
- The duel result attributes (`data-duel-result`, `data-duel-reason`) were not yet in the DOM when I read the `ended` screen, because the finale shows first. The win is shown by A's finale screenshot, not by the attribute.
- One seed and one run per case. QA bot typing, not a human.
- Practice was not run in Chrome: it has had no gate since v4, so it would not prove the change.
- Both runs used a fresh local profile configured through the UI only.

**Focused engine tests:** `node --experimental-strip-types --test tests/engine-final.test.ts tests/engine-memory-banks.test.ts` gave **30 tests, 30 pass, 0 fail** (`raw/focused-engine-tests.txt`). They include low-accuracy seal wins in Story (all four chapters), Practice and Duel from both sides, an ignored custom nonzero gate, and wrong key plus Spirit plus Backspace on the seal.

## Defects to fix (root or UI owner; not edited here)

1. `src/battle/CastPanel.tsx:42`: replace "It must arrive and your accuracy must pass." with, for example, "Type it exactly; it wins when it arrives."
2. `src/battle/BattleView.tsx:65`: replace "If it arrives with enough accuracy, the contract breaks." with "If it arrives, the contract breaks." (DuelSlot already uses that wording.)
3. Optional: `content/chapters.json` Devil `legacyDescription` still says "Anything under 97% accuracy…". It is not rendered, but it ships in the bundle (content is root-owned).
4. Make sure players use 4182, not the legacy 4181, which still enforces accuracy.
5. Side observation: the duel HUD showed "Pace 0 WPM" for both players throughout. DuelSlot builds its battle from snapshots without the pace log, so `effectivePace` has no keys to count. This is a display gap, not a rule.

## Engine events for an actor-state windup to launch (advice only)

- **Rival (Story and Practice bot).** There is no "windup started" event; read `botMoveView(b)` every frame. Its `step` goes `windup` (`typed/chars`, `secondsLeft`), then `recovery`, with `stagger` after a counter; `moveId`, `name`, `kind`, `phaseId` and `phaseName` say what and when. The moment of release is the `launch` event (`side: 'b'`, `packetId`; the packet carries `moveId`). Then come `counter` (`packetId`, `otherPacketId`, `pos`, `removed`), `stagger` (`amount` seconds), `phase` (new phase), and `impact` (`packetId`, `amount`) when it lands. So the actor goes windup (botMoveView `windup`), release (on `launch`), recover (botMoveView `recovery`), hit or countered (on `impact` or `counter`).
- **Player.** `choose` means start casting; `typo` means a stumble; `launch` with `side: 'a'` (`cardId`, `packetId`) or `cast` means release; `final` means the seal opened; `launch` with `cardId: 'final-seal'` means the seal released (`sealInFlight(b, 'a')` while it flies); `final-countered` means recast; `won` means the seal arrived. `ward-break`, `ultimate`, `curse` and `jinx` mark the other beats.
- **Duel.** The same events arrive in the snapshot `events` array (side mirrored for the viewer); there is no `botMoveView`. The opponent's windup is `snap.foe.task` with `typedCount/length`.

Chrome is closed (the remaining Chrome processes on the machine started on 2 December and are not from this audit). Nothing is running from this audit. Handoff.
