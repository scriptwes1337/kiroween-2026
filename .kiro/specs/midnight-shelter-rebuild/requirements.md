# Requirements: The Midnight Shelter, clean rebuild (`midnight-shelter-kiro/`)

> **Current state (2026-12-03):** this is the baseline spec. Later changes are in `v3-addendum.md`, `v4-addendum.md` and `v5-addendum.md`. Notably, v5 removed the final-seal accuracy gate: the "accuracy 90/94/97/97" lines here are historical. The final record is `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`.

**Status:** implemented and verified on 2026-12-03 (see `evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md`; unverified items are listed there). *Historical note:* this specification was written by Kiro CLI **before any rebuild implementation**, unlike the earlier retrospective audit in the original development checkout, which organised code that already existed; at that moment `midnight-shelter-kiro/` did not exist. Since then T00–T05 were built and verified, the broken-ward duel rule and the clash rule replaced earlier plan text (marked where they appear), and the UI, server, audio and QA were still being finished by other Kiro CLI sessions. A requirement is met only when the check named in [tasks.md](tasks.md) has run and passed; see `evidence/midnight-shelter-rebuild/integration-checklist.md` for the open findings.

**Legacy:** The archived baseline requirements describe the earlier app (`midnight-shelter/`, commit `0f3ffa3`, port 4181). It stays untouched and is labelled legacy. This rebuild replaces it by sitting beside it, not by editing it.

**Ownership:** every file in the rebuild is written by Kiro CLI. Codex only orchestrates sessions and reads results.

IDs are stable. Reference them from tests (`// REQ-BAT-05`). Priority: **M** must, **S** should.

## 0. Product (preserved)

An original Gothic typing **card battle adventure** for the Kiroween Costume Contest. A customizable human wizard saves **Kiro Town**. Elias (Grinwick, clown), Tomas (the Pallbearer) and Mara (the Black Veil) were kind neighbours and are cursed. The Devil is the final boss at 120 WPM. Endings: victorious dawn and soul-taken defeat. Modes: Story, Practice, Private Duel. Original authored text, spell cards, characters and the 101 media files are preserved; code is new.

## 1. Provenance and reuse

- **REQ-PRV-01 (M)** The new app does not import, re-export, copy-paste or symlink legacy engine, UI, CSS, audio-controller or network code from `midnight-shelter/`. Test: a script fails if any file under `midnight-shelter-kiro/src`, `server`, `tests` or `qa` contains a path reaching `midnight-shelter/` (outside `scripts/copy-media.mjs`, which only copies bytes).
- **REQ-PRV-02 (M)** Media under `midnight-shelter-kiro/public/{assets,audio,video,fonts}` are byte-identical copies of the baseline. Acceptance: `scripts/verify-media.mjs` checks all 101 SHA-256 hashes against [`evidence/midnight-shelter-rebuild/media-manifest.sha256`](../../../evidence/midnight-shelter-rebuild/media-manifest.sha256) and exits non-zero on any missing or changed file. The same check runs on `dist/` after the production build.
- **REQ-PRV-03 (M)** Authored content is preserved as data: 30 spell cards (names, text, stars, power, heal), story scenes and lines, character stories, voice keys, Gothic passages, text credits. A content test compares counts and key fields against a frozen snapshot extracted once from the baseline (task T02). The extraction tool lives in `tools/` and is never part of the app bundle.
- **REQ-PRV-04 (M)** Credits screen and `CREDITS.md` (written 2026-12-03, in `midnight-shelter-kiro/`) state accurately: **MiniMax Design** made the music, ambience, effects, 39 voice/laugh files, two ending crowds, Devil score and 10 silent videos. Original stills (bosses, panic variants, backgrounds) came from the **built-in image generation tool**. The wizard portraits, spell effects, lane and UI art are **deterministic code art** (SVG/CSS). Public-domain excerpts keep their source credit. Legacy files unused by the rebuild (animal-shelter cast, cat/dog familiars) are listed as preserved-but-unused. No claim of human listening approval, human playtests, or publication.
- **REQ-PRV-05 (M)** No accounts, analytics, external requests or runtime AI. A browser test fails on any request whose origin is not the app origin. Solo modes send nothing at all after the page loads.

## 2. First-use flow and navigation

State machine in [design.md](design.md) §3. Every transition is explicit: the player presses a labelled control, or Enter on the single primary control. Nothing advances on a timer except bounded in-battle clocks (curse windows, flight time, memory reveal).

- **REQ-FLW-01 (M)** First launch shows a title screen with one primary button, **Begin the story**, plus secondary **Practice**, **Private duel**, **Your wizard**, **Gallery**, **Sound** and **Credits**. The 60-character premise and the control summary fit without scrolling.
- **REQ-FLW-02 (M)** **Begin the story** on a fresh profile runs: *Wizard creation (compact, 1 screen, defaults allowed; Continue)* → *Prologue cinematic* → *Training Hall (5 short steps, skippable)* → *Chapter 1 intro cinematic* → *Chapter 1 battle*. A returning profile goes to the *chapter map* with **Continue chapter N** focused.
- **REQ-FLW-03 (M)** A **keyboard** press that completes one screen never also triggers the next screen. After a transition that was caused by a keyboard event or by the end of a battle (a `system` event, because the last typed key may still be going), keyboard events are ignored while a key stays held (`event.repeat`) and for 400 ms. The guard applies to key-origin events only. Mouse clicks and touch taps on a primary control are never delayed, never dropped, and never subject to the guard. Test: holding Enter from the title screen visits at most one new screen; a click immediately after a transition still works.
- **REQ-FLW-04 (M)** Chapters unlock in order after a win (1 → 2 → 3 → 4). Locked chapters show why. A **Practice** and **Gallery** exist for everything. The gallery never records wins.
- **REQ-FLW-05 (M)** Chapter sequence: intro cinematic → **Briefing** (name, rival pace, accuracy gate, one line of what changes, **Begin** button) → battle → result panel → release cinematic (win) → chapter map. The Devil win continues to the dawn ending, then the credits/map. Each cinematic is shown automatically at most once per profile and per chapter attempt chain, and is available via **Replay scene**.
- **REQ-FLW-06 (M)** Defeat shows a result panel first (what happened, accuracy, rival progress) with **Retry chapter** (focused), **Chapter map**, **Title**. Defeat in the Devil chapter additionally offers **Watch the town fall** (the *soul-taken* cinematic) before the panel the first time. Retry goes straight to the Briefing, never back through the intro cinematic. There is no automatic restart and no loop that cannot be exited with Escape or a visible button.
- **REQ-FLW-07 (M)** Quitting a battle (Esc → pause → **Leave battle**) asks for one confirmation. Leaving never records a win or a loss.
- **REQ-FLW-08 (S)** Browser Back inside the app never leaves the origin mid-battle without the pause dialog (history entries per screen, `popstate` pauses).

## 3. Progressive instruction

- **REQ-INS-01 (M)** No screen shows a wall of mechanics. The title screen has no rules. The Briefing has at most three short lines.
- **REQ-INS-02 (M)** **Training Hall** teaches five things, one task at a time, on the real engine in nonfatal `training` mode: (1) choose a card and type it, (2) a typo hurts you and speeds the rival, (3) attack versus healing ward, (4) break one curse, (5) memory plus ultimate. Each step has one sentence, one highlighted target, **Skip step**, **Skip training** and explicit **Continue**. Lesson state persists as `seen` only (no typed text). The engine offers six training configurations (`cast, typo, heal, curse, memory, ultimate`); memory and the ultimate share lesson 5.
- **REQ-INS-03 (M)** Mechanics not covered in training (memory lock and peek, the other four curses, counters, final seal) are introduced by a **first-occurrence hint**: a one-time, blocking, one-sentence card with **Got it (Enter)**. The engine clock is frozen while it is open. Seen hints persist; **Settings → Show hints again** resets them.
- **REQ-INS-04 (M)** Instructions never sit under a blur or overlay that hides the thing they describe. At most one blocking overlay exists at a time (§9).

## 4. Battle: rules (engine)

All rules live in the pure engine ([design.md](design.md) §4) and are tested without a browser.

- **REQ-BAT-01 (M) Story pace.** No overall match countdown in Story. Rival virtual WPM (five-character words): Elias 32, Tomas 40, Mara 48, Devil 120. Finish accuracy 90/94/97/97 %. Typo damage 1/2/2/2 Spirit; failed curse 6/8/10/12 Spirit.
- **REQ-BAT-02 (M) Typo rule.** Every wrong playable input (a wrong character, a nonempty invalid word commit, a wrong curse input) costs the player Spirit and advances the rival's attack pressure by 0.4 words. Backspace, modifiers, navigation, empty boundary spaces and paste/drop/IME events do not count and do not type. Attempt history is never erased by Backspace.
- **REQ-BAT-03 (M) Correct before commit.** A word cannot be committed (Space or final character) while the current word has a wrong character. Wrong characters are shown, charged once, and must be removed with Backspace.
- **REQ-BAT-04 (M) Hand.** Each casting round draws three distinct cards from the 30-card catalog with a seeded RNG: one fast damage, one healing ward, one stronger damage, shuffled into slots. The next round excludes the previous hand. Selection with 1/2/3 or tap/click.
- **REQ-BAT-05 (M) Card display.** Each card shows name, star rating (visible stars plus a number, not colour alone), full text to type, character and word count, damage, and a plain effect sentence ("Heals 8 Spirit after you finish typing it"). Star values: damage base 6/12/20/32/48 for 1–5 stars; ward cards trade damage 7/8/12 for up to 8 Spirit healed once after full completion, capped at 100. Tests compare the content snapshot against the baseline.
- **REQ-BAT-06 (M) Tactical healing.** A ward heals only on completion, never on selection or partial typing, never revives a defeated wizard, and is blocked at 100 Spirit (the card shows "Spirit is full" and is marked low-value but still choosable). The UI shows the current Spirit so the choice is tactical.
- **REQ-BAT-07 (M) No arbitrary paragraph race.** A cast is one card's text. There is no forced full-paragraph typing.
- **REQ-BAT-08 (M) Lanes, clash and arrival.** Finishing a card launches one packet that travels along the lane at a fixed speed (full crossing 2.8 s). Only a finished card launches a spell; earlier words do not. When two opposing packets meet in mid-air they **clash** at the exact meeting point: each loses the smaller of the two strengths, a packet with nothing left is countered and removed, equal packets both vanish, and a stronger packet carries on weakened (this is how a cheap spell counters a small attack while a big spell survives it). Curses, jinxes and the final seal carry a fixed strength (6, 6 and 5), so a spell of equal or greater strength counters them. Damage, a curse or a jinx takes effect only when its packet arrives, using its surviving strength. Packets that already crossed cannot clash. *(Changed during implementation: the plan said one-for-one cancel and 2-damage linked-word packets. Linked packets flooded the lane and, with one-for-one cancel, rival and player packets annihilated each other, so nothing ever landed. See design §13.)*
- **REQ-BAT-09 (M) Rival pressure.** The rival's attack progress is virtual and deterministic: pressure grows by the rival's WPM divided by 60 words per second (the real 32/40/48/120), plus 0.4 words per player typo. Each time pressure crosses the next cast threshold (`castWords` words, a per-boss cadence choice) the rival launches the next attack of its plan (damage, curse or jinx). Pressure freezes during briefing, hints, pause, the ultimate cut-in, curse telegraphs, an active curse and the memory ready/study stages. It runs during choosing, casting and memory recall. A visible "Rival casting n/N" meter makes the pressure readable. After the ward breaks the rival never launches again.
- **REQ-BAT-10 (M) Zero Spirit.** Zero rival Spirit breaks the ward and opens the final seal. New rival launches stop. Packets already in flight and the active curse remain. Victory needs the final packet to arrive and the accuracy gate to be met. A countered final packet requires a recast. Zero player Spirit loses at once (not in training).
- **REQ-BAT-11 (M) Ultimate.** Charge gains from completed casts and broken curses. At 100 the **Soulfire Convergence** is available via Shift+Enter or an on-screen button. Cut-in: the readable title card for at least 1.2 s of frozen gameplay, then it clears incoming packets, the current curse, and launches a counterable 25-damage wave.
- **REQ-BAT-12 (M) Practice.** Practice is untimed with real damage and defeat, selectable rival and pace 10–150 WPM including 120, and no final accuracy gate.
- **REQ-BAT-13 (M) Fair action windows.** Every blocking overlay (hint, ultimate cut-in, pause) freezes all gameplay clocks, so nothing lands, launches or expires while the player reads. A curse or jinx starts only after a 1.0 s telegraph during which the lane and rival are frozen (a safe stop); the curse countdown then runs and is shown. A curse never freezes its own clock. After a curse or jinx resolves the rival cannot launch another for 3 s. A curse or jinx cannot start while the player is locked in a memory study. No more than one defence challenge is active; a jinx that arrives during a curse waits until the curse ends.

- **REQ-BAT-14 (M) Boss Spirit and cadence (rebuild balance choice).** The requirement values are the pace, accuracy gate, typo damage and failed-curse cost in REQ-BAT-01. The numbers the requirements leave open are chosen here and verified only with a software controller: boss Spirit 60/90/130/220, rival packet damage 8/10/12/12, cast threshold 5/5/4/5 words, curse windows 10/9/8/7 s. The simulation tests record what a controller of a given speed achieves. They are not human difficulty claims.

## 5. Battle: challenges

- **REQ-CHL-01 (M) Five defensive curses**, each introduced once with a title, instruction, and example: **Ink** (type the shown cleansing word), **Bones** (press J, K, L in the shown order; touch buttons available), **Swarm** (type any remaining ghost name; the last character registers at once), **Mirror** (type the displayed word backwards), **Storm** (press the arrows in the shown order; touch buttons available). A wrong input costs Spirit and resets order challenges to step 1 with a "START AGAIN" cue. A broken curse adds ultimate charge; an expired one costs Spirit and removes the curse.
- **REQ-CHL-02 (M) Memory.** Three explicit sub-phases with unmistakable states: **Study** (word visible, input locked with padlock icon and text "LOCKED. Memorise it."), **Hidden** (input unlocked, text "UNLOCKED. Type it from memory."), and **Result**. First reveal is free, 3 s. **Peek** (Enter key or button) re-shows for 2 s and costs 4 Spirit in Story, free in Practice. A curse temporarily takes priority and the memory state resumes after.
- **REQ-CHL-03 (M) Final-character registration.** Swarm ghosts, word commits and card casts register on the final correct character without needing Space. Tests cover the final-character boundary (ghost, card, mirror, ink).
- **REQ-CHL-05 (M) Word jinx.** A later-boss attack (Black Veil and the Devil in Story; any boss in Practice when enabled; in Duel when the server schedules it) that changes the word you are typing. It follows the same telegraph rule (≥ 1.0 s, with safe stop) and shows a large **WORD JINX** label, the old word and the replacement ("grave → rave g"), and then rewrites only the **unfinished** current word. Already-committed words and the finished characters of earlier words are untouched. Attempts, mistakes and accuracy history are preserved. The first jinx a player meets shows a frozen first-occurrence hint. A jinx never changes **memory** text or the **final seal**; these resist it, and the jinx instead costs a bounded, honestly reported amount of Spirit (≤ 4), with the event text saying "Memory resists the jinx. −N Spirit". Jinx does not run during an active curse.
- **REQ-CHL-04 (S) Typo assist.** A typo assist toggle (Settings, default on in Practice) highlights the first wrong character and shows "Backspace" nearby. It never types for the player and never removes a penalty.

## 6. Battle: feedback and readability

- **REQ-FDB-01 (M) Priority hierarchy.** At any moment the UI shows exactly one **primary prompt** in the centre column. Priority, highest first: blocking overlay (hint, ultimate cut-in, pause, result) > active curse > memory state > casting text > card choice > idle. Lower items stay visible but are visually subordinate (smaller, desaturated).
- **REQ-FDB-02 (M) Four distinct visual roles**, each with an icon plus a label, never colour alone: **selected card** (gold frame, "SELECTED"), **target** (rival reticle, "TARGET: Grinwick"), **defence** (teal shield frame, "DEFEND"), **incoming projectile** (red, labelled with source, damage and an arrival countdown).
- **REQ-FDB-03 (M) Event strip.** One event strip names sender, target, what happened and the next action ("Grinwick's Hex lands: −2 Spirit"). Urgent events are never replaced by minor progress notices within 1.5 s. Zero or safe impacts never claim Spirit loss. A single polite live region mirrors it.
- **REQ-FDB-04 (M) Impact on arrival.** Hit flash, number and sound occur only when a packet arrives. Launch shows a cast flourish only.
- **REQ-FDB-05 (M) Actor panic.** The actor who made a typo or took a hit shows the panic portrait for exactly 1.0 s of active (unpaused) time. The wizard has a deterministic SVG panic face.
- **REQ-FDB-06 (M) Red shake reset.** *(Narrowed by a spec-owner decision on 2026-12-03, based on the original brief and the actual engine.)* A wrong input shows a brief red edge flash and shake of the typing area (≤ 400 ms) and restarts that animation every time (key-restart). The big **"START AGAIN"** title applies only to **ordered challenges that truly restart** (Bones and Storm: the order returns to the first key). An **ordinary word typo does not restart anything**: the word typed so far is kept as typed text, the wrong key sits as pending red text, and the player repairs it with Backspace; its cue is **"FIX THE WORD: Backspace"**, and it must not say START AGAIN. The cue is visible within 100 ms. An earlier QA check that expected START AGAIN for a word typo is historical; its failed record is preserved in `evidence/midnight-shelter-rebuild/raw/`. With reduced motion, shake and flashes become a static red outline plus text; panic art still swaps.
- **REQ-FDB-07 (M) Ultimate cut-in.** Large wizard portrait, title **SOULFIRE CONVERGENCE** and one sentence of effect, readable for ≥ 1.2 s, input and clocks frozen, then released. Reduced motion shows the same card without movement.
- **REQ-FDB-08 (M) Legibility.** Typing text ≥ 22 px, labels ≥ 14 px, contrast ≥ 4.5:1 (checked with computed colours in tests: opacity composited into the colours, gradients judged by worst case over their stops, image backgrounds reported as unverified, never as a pass). Active instructional and typing text always needs 4.5:1. A control that is truly disabled is exempt as an inactive component (WCAG 1.4.3) and is only reported as information; the UI nevertheless no longer dims its text, for readability. Effects never overlap the typing field or the primary prompt.

## 7. Cinematics

- **REQ-CIN-01 (M)** Layout: 16:9 video frame on top, dialogue panel at the exact bottom of the viewport (docked, 168 px at laptop), customised wizard portrait (SVG) beside the speaker line for the player's lines, speaker portrait for others. One line at a time, plain text.
- **REQ-CIN-02 (M)** Videos are always muted (the files have no audio). Voices are separate audio files. Controls: **Next (Enter)**, **Back**, **Skip scene (Esc)**, **Pause (Space)**. Next on the last line proceeds. Skip leaves the scene at once, cancels dialogue audio and releases media.
- **REQ-CIN-03 (M)** Video load failure shows the poster WebP; subtitles never depend on video or audio.
- **REQ-CIN-04 (M)** Reduced motion: poster still only, no autoplay video. Pause stops video and dialogue audio together and resumes from the same offset.
- **REQ-CIN-05 (M)** Ten cinematics map to scenes: prologue (`town-night`), four entrances, three releases, victory (`town-dawn`), defeat (`soul-taken`). Cropping is deliberate: `object-fit: cover` with `object-position` per clip, never stretched.

## 8. Wizard and privacy

- **REQ-WIZ-01 (M)** Compact customization on one screen at 1280×720: name, optional pronouns and fictional bio, skin (6), hair style (5) and colour (6), height (3), build (3), robe (4), staff (3), gear (4). Live preview. Appearance never affects stats.
- **REQ-WIZ-02 (M)** Voice (Ember/Ash) is an independent selection with a preview button.
- **REQ-WIZ-03 (M)** Saved locally only (versioned key, validated on load, bad data resets to defaults). Two different things are kept apart:
  - **Never leaves the browser:** pronouns, biography, saved settings and progress. Never in any network payload.
  - **Gameplay input:** in a Private Duel the keystrokes of the duel (intents such as `key`, `choose`, `peek`) necessarily go to the same-origin duel server, because the server is authoritative. They are used for that match only, are not written to disk or logs, and are discarded when the room ends. Solo Story, Practice and Training send no keystrokes anywhere.
  - **Never persisted anywhere:** typed text. localStorage holds no typed text, and the server keeps none after the match.
  - **Never sent:** to any non-app origin, to analytics, or any unrelated personal data. A duel `create`/`join` payload holds a display name (≤ 20 chars) and appearance enums only.
  Test: localStorage inspection after solo play; network capture in solo mode (zero requests after load); network capture in duel (only same-origin `/ws` frames, only whitelisted fields, no pronouns or bio).
- **REQ-WIZ-04 (M)** Bio and name are rendered as text, never as HTML. Names are trimmed and limited to 20 characters.

## 9. Overlays, focus, input

- **REQ-INP-01 (M)** Physical keyboard is the main typing input. The typing field is a single focused element that ignores `paste`, `drop`, `beforeinput` of composition types and software-keyboard autocorrect (`autocomplete/autocorrect/autocapitalize` off). The app does not claim mobile typing.
- **REQ-INP-02 (M)** Touch controls exist only for choices (cards), curse buttons (J/K/L, arrows), Peek, Ultimate, Pause and dialogue Next. They call the same engine actions as keys.
- **REQ-INP-03 (M)** Keys: 1/2/3 choose, Space links words, Backspace repairs, Enter confirms the single primary control, Shift+Enter ultimate, Esc pause or skip, Tab order is logical. Every control shows a visible focus ring (≥ 3:1) and targets are ≥ 44 px.
- **REQ-INP-04 (M)** Exactly one blocking overlay at once. It uses `<dialog>` modal semantics with focus trap, focus restore to the typing field, and a labelled primary button. Opening an overlay freezes the engine; closing returns focus within one frame.
- **REQ-INP-05 (M)** Window blur or `visibilitychange` hidden pauses Story/Practice with the pause dialog. Duels do not pause; they show a "you are away" banner.

## 10. Audio

- **REQ-AUD-01 (M)** Sound is off until the player chooses **Sound on** (a user gesture). Four independent sliders: voice, music, effects (includes ambience) and master; plus a mute toggle. Settings persist.
- **REQ-AUD-02 (M)** Dialogue is exclusive, ducks music, and is cancelled by skip, pause, mute, leaving a scene and a new line. Cues never play late after the event that caused them is gone.
- **REQ-AUD-03 (M)** Missing or undecodable files fail silent while the text stays complete. Loads are deduplicated and bounded (≤ 3 concurrent).
- **REQ-AUD-04 (M)** Meaning through sound: cast, hit, counter, curse, ultimate, victory, defeat, per-boss music, ending crowds, boss laughs on defeat. Audio is never the only carrier of information.
- **REQ-AUD-05 (S)** A test double of the audio graph proves the lifecycle (ducking, cancel, resume). Real playback in Chrome is checked by media tests (decode, `currentTime` advance, cancel). Subjective listening is not claimed.

## 11. Layout, motion, accessibility

- **REQ-LAY-01 (M)** At 1280×720 and 1366×768, every screen, including battle, cinematic, wizard, duel lobby and result, has `scrollHeight ≤ clientHeight` and `scrollWidth ≤ clientWidth` for the document and no nested scrollable element. Verified by `qa/` scripts that measure all screens.
- **REQ-LAY-02 (M)** Component budget in [design.md](design.md) §8 holds: no battle component's box overlaps another except the intended lane-over-stage layer.
- **REQ-LAY-03 (M)** Phone emulation at 390×844 with touch: no horizontal overflow on any screen; battle uses touch controls for choices and curses; text states a physical keyboard is needed for typing.
- **REQ-LAY-04 (M)** `prefers-reduced-motion` and an in-app toggle disable translations, shakes, flashes, video autoplay and particle motion. State and event text still appear.
- **REQ-LAY-05 (S)** Layout at 1440×900 and at 125 % zoom (1024×576 effective) remains usable (scroll allowed only at zoom).

## 12. Private duel (real multiplayer)

- **REQ-DUE-01 (M)** The same-origin Node server hosts `/ws` (WebSocket) alongside the static app. A host creates a private room with a 6-character code from an unambiguous alphabet (no I, L, O, 0 or 1; the plan said 4, the server uses 6); a guest joins with the code; both press **Ready**. Maximum 2 players per room. Rooms expire.
- **REQ-DUE-02 (M)** The server owns all state: typed buffers, hands, Spirit, lanes, curses, ultimates, results. Clients send intents only (`key`, `choose`, `peek`, `ultimate`, `ready`, `leave`). The server validates every field, rate-limits, and never trusts client-reported damage.
- **REQ-DUE-03 (M)** Duel format: both players play the same card-battle rules against each other (no virtual rival). Each player's own rival is the other human. Accuracy gate 94 %. First player to reduce the other to 0 Spirit and land the finishing packet wins. No 120-second timeout; a 10-minute inactivity limit ends the room.
  - **Broken-ward rule (engine contract).** A side whose own ward is broken (Spirit 0) may not begin, finish or cast new ordinary spells, status spells (curses, jinxes) or an ultimate. It may defend an active curse (timer and keys unchanged), its packets already in flight keep flying and can clash with the opponent's final seal, and it casts a valid final seal if the opponent's ward is also broken. On breaking, the side's stage becomes `done` (no hand, no task) and an unfinished ordinary card fizzles with an event (no packet, no damage, no heal); if the opponent's ward is already broken both sides go to the final stage. Refused intents are no-ops (the same state object comes back). The unbroken side keeps every ability, including the ultimate. Simultaneous breaks give the same result in either order; both seals in flight at once clash (strength 5 each), both vanish and both must recast. `canLaunchOrdinary(battle, side)` exposes the rule. Story and Practice are unchanged. Reason: without it a zero-Spirit side could keep casting strength-6+ spells to counter the winner's strength-5 seal indefinitely.
- **REQ-DUE-04 (M)** Disconnect ends the match with a clear result for the other player. No reconnect, no matchmaking, no claim about Internet play.
- **REQ-DUE-05 (M)** Payload privacy as REQ-WIZ-03: duel intents are sent to the same-origin server because the server is authoritative, are used only for the match and are not persisted; the lobby payload contains name and appearance enums only. A server test rejects extra fields and checks that no per-match typed text remains reachable after the room closes.
- **REQ-DUE-06 (M)** The e2e suite drives two separate browser contexts through lobby → ready → counter → final arrival → result → rematch/leave.

## 13. Quality gates

- **REQ-QUA-01 (M)** `npm run typecheck` (strict TS, no `any` in engine), `npm test` (pure engine and server), `npm run build` (production), `npm run qa` (Chrome e2e) all exit 0 before any claim of completion. Failures and fixes are logged in `evidence/midnight-shelter-rebuild/`.
- **REQ-QUA-02 (M)** Engine tests are meaningful: invariants, boundary and seeded property-style sampling (fixed seed), replay of full battles to a win and a loss for all four bosses. Bounded sampling is not proof.
- **REQ-QUA-03 (M)** Chrome e2e scripts live in `midnight-shelter-kiro/qa/`, are reproducible by one command, and write results to `qa/results/*.json`. Those are saved working-tree files (nothing in the rebuild is committed or staged). A result file with failures is preserved unchanged under `evidence/midnight-shelter-rebuild/raw/` before a later run overwrites it, and the final verification run replaces all of them in one pass.
- **REQ-QUA-04 (M)** Honest reporting. No fabricated human study, listening result, device test, or publication step. Anything not run is listed as not run.

## 14. User journey (detailed)

1. **Title.** Sees the title, one sentence, **Begin the story** focused. Presses Enter. (Held Enter does not skip further.)
2. **Wizard creation (first time).** One screen, defaults selected. Edits name or look, picks voice, presses **Continue**.
3. **Prologue.** Cinematic 1/3 lines, Enter to advance, Esc to skip. Last line's Next leads to **Training Hall**.
4. **Training Hall.** Five steps with one task each. A final **Finish training** leads to Chapter 1 intro. Skipping is possible at any time.
5. **Chapter 1 intro** cinematic, then **Briefing**: "Grinwick types 32 WPM. You need 90 % accuracy. Typos hurt you and speed him up. [Begin]".
6. **Battle** (§ phases below). Win: result panel **Continue** → release cinematic → map with Chapter 2 focused. Loss: result panel with **Retry chapter**.
7. Chapters 2–3 repeat. Memory and curses arrive with first-occurrence hints.
8. **Chapter 4** briefing flags the 120 WPM pace. Win → victory cinematic → credits. Loss → optional soul-taken cinematic → result panel.

**Battle phase transitions** (formal states in design §4):

`briefing → round-choose → round-cast → [flight] → (round-choose | memory | curse-telegraph → curse-active) → … → final-seal → final-cast → final-flight → won`

- Any phase → `paused` (Esc, blur) → back to the exact phase.
- Any phase → `lost` when player Spirit reaches 0 (or a story curse expires fatally). `lost` is terminal.
- `ultimate-cutin` (frozen 1.2 s) → resumes the previous phase.
- Blocking overlays (hint, ultimate, pause, result) pre-empt all phases and freeze clocks.
- Rival Spirit 0 → `final-seal`: choice of the final seal card, then cast, then flight; a counter returns to `final-cast`.

## 15. Out of scope

Accounts, persistence of battle state, reconnect, matchmaking, Internet guarantees, mobile typing, localisation, human playtesting, listening reviews, deployment, publishing, submission and video recording. These remain owner decisions. (The licence was decided by the owner: MIT for software and docs, 2026.)
