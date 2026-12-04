# UI completion record (Kiro CLI, UI session)

**Author:** Kiro CLI, UI session. Every file listed here was written or changed by this session. Nothing is staged, committed, pushed, published or deployed. No media file was touched. The engine (`src/shared/**`), server, protocol, audio service (`src/services/audio/**`), `qa/lib/chrome.mjs`, `qa/run-all.mjs`, the other QA scripts, `src/screens/DuelSlot.*`, package files and the common docs (specs, tasks, activity, READMEs) were not edited in the fix turns.

**Status: source frozen after the consolidation pass (below), browser acceptance incomplete.** The fixes below are in the source. Typecheck and the full `npm test` pass after the last change. The Chrome runs listed under "Browser results" ran **before** the last batch of source changes (history/Back, Hand card text and grid, typing-strip overflow, Space key-up). Those changes still need one serialized Chrome pass, which the orchestrator will schedule. This record does not claim that the requirements pass end to end in production.

## Owned files

- `src/app/`: `App.tsx`, `AppBar.tsx`, `SettingsDialog.tsx`, `context.ts`, `sceneMusic.ts`, `events.ts` (new) and their CSS modules. `flow.ts` is unchanged since phase 2.
- `src/screens/`: every screen except `DuelSlot.*`.
- `src/battle/`: all files.
- `src/ui/`: all files.
- `src/main.tsx`.
- QA: `qa/first-use.mjs`, `qa/battle-cards.mjs`, `qa/memory-curses.mjs`, `qa/story-wins.mjs`, `qa/lib/{journey,practice,bot}.mjs`.
- Test: `tests/ui-strip.test.ts` (new, 3 tests).

## Changes in the fix turns

### Integration checklist findings

| # | Finding | Change |
|---|---|---|
| 1 | The quit dialog's Stay and Escape bypassed the key guard | `ui/Dialog.tsx` now has an open-time guard (400 ms), tracks key repeat for Escape, and exports `DialogButton`. All buttons in the pause, quit, hint, settings and training-pause dialogs use it. Stay and Escape pass the real activation (`origin: 'key'`) to the flow. |
| 2 | The stats text wrapped to 3 lines and overflowed the typing strip | `TypingStrip.module.css`: stats column is 250 px with `nowrap`; the strip has `overflow: hidden`; the event line is `flex: none`. |
| 3 | Raw hint ids in the event strip | `stripEvent.ts` `riderText()` maps hint events to the hint title ("New: Bone curse."). Unit-tested. |
| 4 | No cue after a failed word; the red edge also fired when merely hit | The typing field shows a cue: `START AGAIN` after an order reset, `FIX THE WORD: Backspace` while wrong characters are pending, `WRONG KEY` right after a typo. The red edge now fires only for the player's own wrong input, not for hits. **Deliberate deviation:** a typo in a cast word does not restart the word in the engine (REQ-BAT-03: repair with Backspace). Showing "START AGAIN" there would be false, so that text is used only where the order really restarts (bones, storm). |
| 5 | Possible clipping in the 232 px primary panel | Jinx banner and incantation made more compact. QA `clipped()` checks every battle region for vertical clipping. It passed for the locked memory panel, all five curse panels and the jinx telegraph at 1280×720 (run 8). 1366×768 was **not** measured by my scripts. |
| 6 | memory-curses failures | Diagnosed and fixed; details below. |
| 11 | Two fast Enters in a cinematic skipped a line | `Cinematic.tsx`: a key that advances a line starts a 400 ms per-line guard (`GUARD_MS`). Pointer clicks are never delayed. |
| 12 | The bust crop hid the staff in the cut-in | The cut-in uses the full-figure wizard SVG. Not done: the wizard is front-facing and not mirrored. |
| 13 | Packets lacked a source and damage label; one covered the FOE label; jinx wording | Packets read "◀ The Black Veil: 12 dmg · 0.9s" or "▶ 20 dmg". YOU and FOE now sit in fixed end columns outside the tracks, and packets are kept inside. The jinx shows a large WORD JINX label, "old → new" and a timer chip, and the banner stays large for 2 s after the rewrite. |

### Own read-only audit (sub-agent, no browser)

- **Hint and pause stacking.** The pause dialog waits while a hint or the Soulfire cut-in is open, so only one overlay shows at a time.
- **Training lesson-done guard.** A key pressed while finishing a lesson cannot also skip the lesson's closing line. The guard is 400 ms after done, and the Continue button is no longer autofocused.
- **Memory peek.** An Enter within 400 ms of the word hiding no longer buys a peek. The footer states the peek cost. During a jinx, the Peek button is replaced by a "memory resists" note.
- **Focused buttons.** A focused button (Sound, a card) keeps only its activation keys. Letters still reach the battle and focus returns to the typing field. Unit-tested.
- **Cinematic focus.** The cinematic refocuses the dialogue dock after Settings closes, so Enter means Next.
- **Battle seed.** The seed now comes from a per-attempt `run` number, not a counter inside `useMemo`, so `?seed=S` gives exactly seed S to the first battle even in React StrictMode.
- **Duplicate React keys.** Two cases caused key collisions: the lane clash span next to packet ids, and the typing cue next to the echo span. Fixed.
- **Event strip.** `curse-broken` counts as urgent, so "breaks the curse" is not immediately replaced by a minor notice.
- **Curse panels.** Bones and storm label the order row ("Order") and the pad ("Or tap"). The swarm curse highlights the matched prefix. While a curse is active, the route line reads "🛡 DEFEND: … from <boss>" instead of "Choose a spell".
- **Space key-up.** A long-held Space on a button is still accepted as one press; only Enter repeats are dropped.

### Source-only turn

- **REQ-FLW-08 browser Back** (`App.tsx`, `events.ts`, `Cinematic.tsx`). Outside the title the app keeps one extra history entry. Back then does the following:
  - Battle or training: pauses (pause dialog).
  - Quit dialog: stays.
  - Cinematic: previous line.
  - Briefing: map.
  - Result: map (story) or practice setup.
  - Any other screen: title.
  - Title: the entry is not re-armed, so Back leaves the app.
  - No path advances the story or records a result. Back events are system-origin, so they start the key guard.
- **Shared battle layout in the duel screen** (`duel-4-battle-A.png`, event strip partly behind the Hand). `Hand.module.css` now has `overflow: hidden`, `grid-template-rows: minmax(0, 1fr)`, `flex: 1 1 0`, a one-line title and smaller padding. The card effect line is shorter ("Ward: heals N Spirit after you finish typing it. Risk short: typo −1."). `TypingStrip` clips its own content. `DuelSlot.*` was not edited.

## Memory-curses diagnosis

- **"Memory word did not complete."**
  - **Harness bug.** The script typed the word blind. A first-occurrence "Spells clash" hint opened mid-word (a memory packet met a rival packet). The modal froze the clock and the letters went nowhere (no typo, no charge), which is the intended safe behaviour.
  - **Fix.** `typeTask()` and `dismissHint()` dismiss only a hint that is actually open, then resume from the field's real typed state.
  - **UX check.** The hint text now says that time is frozen and typing is paused, and its Enter is guarded for 400 ms after opening.
- **"Bones wrong key showed no START AGAIN."**
  - **Harness bug.** The script pressed `q`, which is not a bones key, so the engine ignored it.
  - **Fix.** It now presses a valid pad key that is not the next one.
- **"Only four curse kinds in 8 battles."** The script relied on random coverage. It now uses known Practice seeds against the Black Veil at 150 WPM with an idle player. The first curse at 6.0 s of engine time is swarm (seed 1), ink (2), bones (3), storm (4) and mirror (5). The seeds were computed once with the pure engine (`createBattle`/`step`; a /tmp script, not in the repo).
- **Wall-time flakiness.** With four Chrome pages in parallel, frames slowed enough that a curse expired during the screenshot. The parts now run two browsers at a time, and time-critical key checks run before screenshots.

## Browser results (real Chrome, Playwright, keyboard and clicks; Vite dev server on 127.0.0.1:4192, not the production build)

| Run | Result | Raw |
|---|---|---|
| memory-curses runs 1–2 (phase 3, random coverage, against 4182) | 17 pass / 3 fail; then interrupted (over 10 min) | `raw/ui/ms-mc.txt` |
| memory-curses run 2 (4192, new script) | 43 pass / 13 fail (clip check counted portrait crops, duplicate keys, timing) | `raw/ui/ms-mc2.txt` |
| run 3 | 52 / 4 | `raw/ui/ms-mc3.txt` |
| run 4 | 56 / 0, 34 s | `raw/ui/ms-mc4.txt` |
| run 5 (after visual fixes) | 55 / 1 (peek Enter swallowed by a clash hint; harness) | `raw/ui/ms-mc5.txt` |
| run 6 | 5 fails, crash: 4 parallel browsers too slow, a curse expired mid-check | `raw/ui/ms-mc6.txt` |
| run 7 (two browsers at a time) | 54 / 2 (locked-input check raced the 3 s study window) | `raw/ui/ms-mc7.txt` |
| **run 8** | **56 pass / 0 fail, 62 s wall** | `raw/ui/ms-mc8.txt`, `raw/ui/memory-curses-run8.json` |
| battle-cards (4192, after visual fixes, before Hand text change) | 16 / 0 | `raw/ui/ms-bc.txt` |
| first-use (4192, same build state) | 13 / 0 | `raw/ui/ms-fu.txt` |
| story-wins, earlier phase-3 run against 4182 (slower bots, no defeat step) | 10 / 0 | `qa/results/story-wins.json` (10:33Z) |
| story-wins with the Devil defeat → soul-taken → Retry → Briefing step and faster bots | **interrupted before any result**; no result written | `raw/ui/ms-sw.txt` (empty) |

Screenshots are in `evidence/midnight-shelter-rebuild/screenshots/`: `first-use-*`, `battle-*`, `memory-*`, `curses-*`, `story-ch*-won`.

## Node checks after the last source change

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `raw/ui/phase3-ui-typecheck.txt` |
| `npm test` | 337 tests, 337 pass, 0 fail, exit 0 (includes the 3 new UI tests) | `raw/ui/phase3-ui-npm-test.txt` |
| `node scripts/check-provenance.mjs` | "provenance ok" | (console) |

No production build was run by this session in the fix turns. Port 4182 was not restarted.

## Acceptance still needed (one serialized Chrome pass, when root grants the token)

1. `qa/battle-cards.mjs`: its ward regex was updated for the new card text, and the Hand grid changed.
2. `qa/first-use.mjs`: history/Back changes and Training guard changes.
3. `qa/memory-curses.mjs`: re-run after the Hand and strip CSS changes. Target is about 60 s.
4. `qa/story-wins.mjs`: the new Devil defeat and Retry → Briefing step has never completed. Hard timeout 360 s. It is longer than 90 s because it plays four chapters.
5. A 1366×768 bounds and clip measurement of the battle, and the shared layout in the duel (`qa/layout.mjs` and `qa/duel.mjs`, owned by other sessions).
6. A browser check of Back (popstate) on each screen. No script covers it yet; it fits `qa/keyboard-focus.mjs` (QA session) or a short addition to `first-use.mjs`.

## Known limits and open items

- The wizard is not mirrored to face the rival.
- 390 px phone layout of the battle was not measured by my scripts.
- "START AGAIN" is not shown for a cast-word typo, by design (see item 4).
- Bot typing in QA is a software controller at set speeds, not a human result. Chrome only. No Safari, Firefox, screen reader, physical phone or listening check is claimed.
- The UI session made no task-checkbox, README, spec or activity edits. Root owns those.


## Consolidation pass (source only, no browser launched)

Input: candidate failures in `qa/results/layout.json` (81 pass / 21 fail, 11:19Z), `keyboard-focus.json` (66 / 15, 11:25Z) and `feedback.json` (131 / 10, 11:26Z). The QA session ran these against port 4192. There is no `integration-ui-qa.md`. I did not edit those scripts or their results, and I re-ran nothing.

### Disposition of each candidate failure

| Candidate (script: check) | Diagnosis | Disposition |
|---|---|---|
| layout 390: settings select past the edge, dialog scrolls sideways | Real. `.row` was a fixed 210 px + 1fr grid in a 358 px dialog | Fixed (`SettingsDialog.module.css`): on phone, rows stack and the select is `width: 100%`, `min-width: 0`. |
| layout 390: stage chips, route line and lane cut (all lessons, curses, hand, cast, memory, hint, pause, quit) | Real. The phone stage squeezed both actors into 70 px columns and the lane into about 218 px, and the chips and route were `nowrap` | Fixed (`Stage.module.css`, `Lane.module.css`): on phone, the actors share the top row and the route and lane span the full width below. Chips and route wrap (`white-space: normal`, `overflow-wrap: anywhere`). The lane has narrower end columns. The page may scroll vertically on the phone (REQ-LAY-03), never horizontally. |
| layout 390: typing field content 473 > 354 | Real. The idle prompt "Press 1, 2 or 3…" in 22 px mono with `white-space: pre` | Fixed (`TypingStrip.module.css`): on phone the echo wraps, the cue is inline and the stats wrap. |
| layout 390: Soulfire button clipped at 390 (curse-bones) | Real. It was a knock-on of the over-wide stage (body 404 px) | Fixed by the stage change. The HUD centre also has `minmax(0, 1fr) auto` columns on phone. |
| keyboard-focus: Tab and Shift+Tab leave the pause, settings, quit and hint dialogs to `body`; settings "9 of 10 controls" | Real. Chrome's native modal lets Tab go to the browser UI, which also blurs the window. That blur is the likely source of the "stray pause behind the hint" and "could not type" candidates | Fixed (`ui/Dialog.tsx`): an explicit Tab and Shift+Tab cycle over the dialog's focusable controls. |
| keyboard-focus: held Escape closes the pause dialog and leaves an invisible pause; quit dialog gone with the screen still `quit` | Real. Chrome closes a modal on a second Escape without firing `cancel` once the first `cancel` was refused (close-watcher rule). React still thought it was open | Fixed (`ui/Dialog.tsx`): Escape is handled on keydown with `preventDefault` and the dialog's repeat-plus-400 ms guard. A dialog closed by any other route reopens while it is still mounted. Quit's Escape goes through the same guard and the flow guard. |
| feedback: disabled Soulfire "Shift+Enter" 4.23:1 | Real. Opacity 0.55 on the disabled button and 0.85 on the hint | Fixed (`Button.module.css`, `Hud.module.css`): no opacity. Disabled buttons use solid `--muted` text on a solid background with a dashed border. |
| feedback: the next letter shown at 2.95:1 | Real. While a wrong character is pending, the next letter was dimmed with `opacity: 0.5` on gold | Fixed (`Incantation.module.css`): the pending next letter is full-contrast ink with a dashed gold outline, with no transparency. |
| feedback: text over `background-image` could not be measured | Real readability risk: the chips and route line sat on a semi-transparent layer over the backdrop image | Fixed: chips, the route line, the lane and its end labels have solid backgrounds (`#0a0709`, `#0d090c`, `#050305`). Text over the stage image now has a solid backing. |
| feedback: failed word should say START AGAIN | **Kept as is, deliberately.** REQ-FDB-06 names "START AGAIN" for ordered challenges and a failed word. In this engine, a typo in a cast word never restarts the word: REQ-BAT-03 and the user's brief require repairing with Backspace before committing, and the typed part stays. A START AGAIN title there would tell the player to do something the game does not do. The cue is therefore "FIX THE WORD: Backspace", with the same red edge and shake. "START AGAIN" appears only where the order really restarts (bones, storm; panel and typing strip). | Not changed. **Spec owner decision needed:** reword REQ-FDB-06 to "START AGAIN for ordered challenges; a repair cue for a failed word". I did not edit the spec. |
| feedback: launch text only says "finishes" | Real. Three engine events fire at the same instant (launch, finish, heal) and the last one won the strip | Fixed (`stripEvent.ts` `combineCast`): one line, e.g. "Wayfarer casts Omen Flash: 6 damage at Grinwick. It lands in 2.8 seconds. Heals 8 Spirit." It uses the real player and boss names. Rival launches keep "Grinwick casts 8 damage at Wayfarer. It lands in 2.8 seconds." Unit-tested. |
| feedback: second wrong key: the shake showed currentTime 233 ms | **Probably a timing artefact under CPU load, not verified.** Each wrong key gets a new React key (`echo-<eventId>`; the badge uses `restarts`, which the engine increments on every reset), so the element remounts and its animation restarts at 0. 233 ms is about one slow evaluate round-trip after the key. | No change. Needs the serialized run. |
| feedback: cut-in text is two sentences | Real | Fixed (`Cutin.tsx`): one sentence, "Soulfire clears every incoming spell and curse, then sends a 25-damage wave that can still be countered." |
| Duel: shared Hand and event strip | The Hand could grow past its 232 px panel | From the previous turn: the Hand has a fixed `minmax(0, 1fr)` row and a one-line title; the card effect line is shorter. Worst-case card content (68-character text on 3 lines plus 2 effect lines) measures about 167 px of the 176 px available at 1280×720, so nothing needs clipping. `overflow: hidden` remains only as a last guard. Not browser-verified. |

### Browser Back (REQ-FLW-08) source audit

From reading `App.tsx`, `useBattleScreen.ts` and `Cinematic.tsx`; not tested in a browser:
- Battle and training: Back pauses. The app re-arms its history entry and the battle's own `popstate` listener opens Pause.
- Quit dialog: Back stays.
- Cinematic: Back goes to the previous line.
- Briefing: Back goes to the map. A result goes to the map (story) or the practice setup.
- Wizard, map, practice, gallery, credits and duel: Back goes to the title.
- Title: the entry is not re-armed, so Back leaves the app.
- Back events are `system`-origin, so they start the 400 ms key guard and cannot combine with a held Enter.
- No path records a result or advances the story.

### Node checks after this pass

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `raw/ui/phase3-ui-consolidate-typecheck.txt` |
| `npm test` | 338 tests, 338 pass, 0 fail | `raw/ui/phase3-ui-consolidate-npm-test.txt` |
| `node scripts/check-provenance.mjs` | ok | (console) |

### Serialized acceptance still needed (root runs, one at a time)

1. `qa/layout.mjs` (QA session), especially 390×844 touch and 1366×768.
2. `qa/keyboard-focus.mjs` (QA session): Tab trap, held Escape, hint and blur.
3. `qa/feedback.mjs` (QA session): contrast, launch text, cut-in sentence, shake restart. "FIX THE WORD" will keep failing its START AGAIN assertion until the spec owner decides.
4. `qa/first-use.mjs`, `qa/battle-cards.mjs`, `qa/memory-curses.mjs`, `qa/story-wins.mjs` (now root-run).
5. `qa/duel.mjs`: shared Hand and strip layout.
6. A browser check of Back per screen (no script yet).

Source in my ownership is frozen as of this pass.

## Final owned Chrome acceptance (exclusive token from root, one script at a time)

Target: Vite dev server `http://127.0.0.1:4192`, serving the frozen source. This is **not** the production build on 4182. The browser is the real installed Chrome via Playwright (`channel: 'chrome'`, headless). Inputs were real keyboard, mouse and browser Back. Scripts ran sequentially. `memory-curses` uses at most two browser contexts at once, and nothing else ran. I made no source changes in this step: no real app bug was found. I changed only my QA scripts:
- `first-use.mjs`: Back checks added, a hard timeout and cleanup in `finally`.
- `story-wins.mjs`: try/finally cleanup and a 360 s ceiling.

The results that existed before this run were kept in `raw/ui/pre-final-results/`.

| Script | Result | Wall time | Raw output / result |
|---|---|---|---|
| `qa/first-use.mjs` run 1 | 25 pass / 0 fail | ~24 s | `raw/ui/final-first-use-run1.txt` |
| `qa/first-use.mjs` run 2 | **25 pass / 0 fail** | 24 s | `raw/ui/final-first-use-run2.txt`, `raw/ui/final-first-use.json` |
| `qa/battle-cards.mjs` | **16 pass / 0 fail** | 18 s | `raw/ui/final-battle-cards.txt`, `raw/ui/final-battle-cards.json` |
| `qa/memory-curses.mjs` | **56 pass / 0 fail** | 62 s | `raw/ui/final-memory-curses.txt`, `raw/ui/final-memory-curses.json` |
| `qa/story-wins.mjs` run 1 | 4 pass / 1 fail: "finished within 90 s wall clock" | 91 s | `raw/ui/final-story-wins-run1-qa-lib-90s-cap.txt`, `raw/ui/final-story-wins-run1.json` |
| `qa/story-wins.mjs` run 2 | **13 pass / 0 fail** | 247 s | `raw/ui/final-story-wins-run2.txt`, `raw/ui/final-story-wins.json` |

Notes on the runs:
- **first-use run 1 → run 2.** Run 1 passed, but its "clocks stopped while paused" check compared two zero readings, which proves nothing. Run 2 first waits until the rival meter has moved (≥ 1 word), then compares. I changed only the test; the run-1 log is kept.
- **story-wins run 1** was not an app failure. The shared `qa/lib/chrome.mjs` `Checks` (owned by the QA session) now has a 90 s default watchdog, and it stopped the four-chapter run after chapter 2. Both chapters it played were won. Run 2 passes the root-approved ceiling explicitly (`new Checks('story-wins', 375000)` with the script's own 360 s close-and-fail timer). I did not edit `chrome.mjs`.

### Exact Back (REQ-FLW-08) cases tested in `first-use.mjs`

`page.goBack()` is the browser's own history traversal. These cases passed:
1. Wizard → title, still on the app origin.
2. Cinematic: line 1 → line 0, still in the scene.
3. Training Hall: the pause dialog opens and the lesson stays; Resume returns to the same lesson.
4. Briefing → chapter map; the map reopens the chapter 1 briefing without replaying the intro.
5. Battle: the pause dialog opens and the rival meter stays at "1/5 words" for 0.8 s.
6. Leave battle → the quit confirmation opens; Back leaves the confirmation open.
7. Stay and fight → the same battle at the card choice, nothing recorded.

**Not tested by my scripts:** Back on the title (leaves the app), result, map, practice, gallery, credits and duel screens. Root's broader keyboard/Back pass covers those.

### Story-wins cases

- Fresh profile, `?seed=100`. Begin → wizard → prologue (Enter through every line) → skip training.
- Chapters 1–3 each go: intro → briefing → battle won by the bot → result → release scene → map.
- Chapter 4:
  - It is lost on purpose (no typing).
  - The soul-taken scene plays once, then the result panel shows "Retry chapter" focused and "Watch the town fall".
  - Enter on Retry goes **straight to the Briefing**; the intro does not replay.
  - The Devil is then won, and the victory scene leads to credits.
- Zero external requests and zero page errors.

Bot results by chapter (software keyboard controller, fixed seeds 40–43, not a human result):

| Chapter | Bot pace | Error rate | Battle time | Keys | Wrong keys | Soulfire uses |
|---|---|---|---|---|---|---|
| 1 | 110 WPM | 2% | 31 s | 177 | 2 | 0 |
| 2 | 120 WPM | 1.5% | 37 s | 250 | 2 | 0 |
| 3 | 140 WPM | 1% | 48 s | 329 | 1 | 0 |
| 4 (Devil) | 170 WPM | 1% | 77 s | 590 | 3 | 1 |

These wins come from the real UI flow; no wins were stored or injected. The memory-curses cases are unchanged from run 8 (see above). The jinx was seen with seed 3 against the Devil, and the curses came from moth seeds 1–5.

### Screenshots inspected

All in `screenshots/`:
- `first-use-1-title` … `first-use-8-battle-back-paused`: the pause dialog over a dimmed battle; one modal; the cards are readable.
- `battle-1-hand`, `battle-2-typos`, `battle-3-packet-flight`.
- `memory-1-hint` … `memory-4-unlocked`.
- `curses-{swarm,ink,bones,storm,mirror}`, `curses-{bones,storm}-start-again`, `curses-jinx-telegraph`, `curses-jinx-applied`.
- `story-ch1-won` … `story-ch4-won`, `story-devil-lost-result`: the Devil full-body, uncropped; the result stats; Retry focused.

### Limitations

- All four scripts ran on the dev server (4192), not the production `dist` on 4182.
- Desktop 1280×720 only. 1366×768 and 390×844 belong to `qa/layout.mjs` (QA session) and were not run by me in this step.
- Headless Chrome only. No Safari, Firefox, screen reader, physical phone, human player or listening check is claimed.
- Bot speeds are controller settings.

**Token released.** My owned sources and my four QA scripts are frozen as of this record.

## Voice ordering fix (source only, after the final owned Chrome run; no browser launched)

**Bug.** The QA session reproduced this in `qa/loss-retry.mjs`; see `qa-completion.md` UI bug 1. On every defeat, the result panel's death cry and boss laugh were cancelled straight away. `Result.tsx` starts `playVoiceSequence([player-<voice>-death, <boss>-laugh])` in its mount effect. `App.tsx` also ran `useEffect(() => { if (screen !== 'cinematic') audio.cancelVoice(); }, [screenKey])` on the new screen. Parent effects run after child effects in a commit, so that cancel always ran last and killed the chain.

**Fix** (`src/app/App.tsx` only): the cancel now runs on **exit**, as the cleanup of the screen being left: `useEffect(() => () => audio.cancelVoice(), [audio, screenKey])`. React runs every passive cleanup in a commit before any new mount effect. So the previous screen's voice is cancelled before the next screen's own audio starts, and nothing cancels the new screen's audio afterwards.
- Pause, settings and skip paths are unchanged.
- The cinematic still cancels on a line change, skip, pause and its own unmount.
- The result panel still cancels its chain in its own cleanup when the player leaves it.
- In dev StrictMode the simulated unmount and remount cancels and then restarts the same chain. This is dev only and leaves no stale voice, because the audio service's token discards the earlier load.
- The audio service was not changed.

**Regression test: not added.** Proving effect ordering needs a DOM renderer (jsdom or react-test-renderer). Neither is a dependency, and package files are not mine to change. A grep-style test of the source would only mirror the implementation. The real check is the serialized `qa/loss-retry.mjs` playback that root will run.

**`qa/story-wins.mjs` timeout contract:** `LIMIT_MS = Number(process.env.QA_MAX_MS ?? process.env.MS_QA_TIMEOUT_MS ?? 360000)`. The shared `Checks` watchdog is `LIMIT_MS + 15000` (cleanup grace), and the script keeps its own close-and-fail timer plus `finally` cleanup. Syntax was checked with `node --check`; the script was not run again.

| Command | Result | Raw |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | `raw/ui/phase3-ui-voicefix-typecheck.txt` |
| `npm test` | 341 tests, 341 pass, 0 fail | `raw/ui/phase3-ui-voicefix-npm-test.txt` |

**Browser proof.** The 110 owned Chrome assertions above passed **before** this change. This change is not yet browser-verified. Pending acceptance: root's serialized `qa/loss-retry.mjs` (death cry, then laugh, on all four defeats; cancelled on leaving), then the production run.

**Dev server for root to stop.** Vite dev server: PID **56583** (parent `npm exec vite` PID 56510; stop both). Command `node …/midnight-shelter-kiro/node_modules/.bin/vite --port 4192 --strictPort --host 127.0.0.1`, CWD `/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro`, listening on 127.0.0.1:4192.

**Freeze.** No further UI, media or source edits are planned by the UI session.
