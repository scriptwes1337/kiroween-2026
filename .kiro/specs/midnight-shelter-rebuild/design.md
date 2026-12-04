# Design: The Midnight Shelter rebuild

> **Current state (2026-12-03):** this is the baseline spec. Later changes are in `v3-addendum.md`, `v4-addendum.md` and `v5-addendum.md`. Notably, v5 removed the final-seal accuracy gate: the "accuracy 90/94/97/97" lines here are historical. The final record is `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`.

Requirements: [requirements.md](requirements.md). Tasks: [tasks.md](tasks.md). *Historical:* §§1–12 were written before implementation. They remain the plan, but where the code differs, §13 and §14 describe what was built and take precedence. This document is the single active description of the UI layout budget (§8), the flow machine (§5) and the duel (§9); the open UI defects are tracked in `evidence/midnight-shelter-rebuild/integration-checklist.md`, not as a second set of instructions.

## 1. Assessment of the baseline (why a rebuild)

Measured on the running legacy app (port 4181, Chrome 1280×720 and 390×844) and by reading its source. This is my own assessment, not a restatement of the old design.

| Finding | Evidence | Consequence in the rebuild |
|---|---|---|
| One 36 KB `Game.tsx` of dense one-line statements owns screens, battle timers, audio, tutorial and persistence. `globals.css` is 142 KB. | `wc -c` | Small modules with one state owner each; CSS split per component with design tokens. |
| Battle screen packs spellbook, lane, two HP bars, ultimate HUD, coach box, event box and actors into overlapping boxes. The actors are cropped behind the lane and the spellbook, the lane is a thin strip, and the HP bar and spellbook touch. | Screenshot of practice battle at 1280×720 | A grid layout budget with named, non-overlapping regions (§8). |
| Tutorial shows the same sentence twice (tip card and title card), uses a leftover cat-era name ("Miso's tip"), blurs the whole screen, and is twelve lessons. On a 390 px phone the tutorial page is 2560 px tall. | Screenshot of lesson 1; scroll metrics | Five-step Training Hall plus first-occurrence hints; one instruction at a time; no blur over the target. |
| Pressing Enter four times from the prologue passes the 3 lines straight into the tutorial, with no confirmation between the cinematic and the lesson. | Playwright probe | Input guard on every screen transition (REQ-FLW-03). |
| Story defeat/retry paths route back through scenes and the tutorial replay link sits next to the primary action. | Source and home buttons | Explicit result panel with Retry going to Briefing. |
| Legacy engine mixes UI-shaped fields (panic timers, event text) with rules; the duel was a separate passage-race reducer, not the card battle. | `battle.ts`, `rooms.ts` | One engine core used by Story, Practice and Duel; the server runs the same core. |

Things that worked and are kept as ideas (not code): original art direction, the cinematic layout with the bottom dialogue panel, a lane that carries projectiles, seeded hands, the five curse concepts.

## 2. Stack

| Choice | Reason | Rejected |
|---|---|---|
| **Vite 8 + React 19 + TypeScript (strict)**, plain CSS modules and tokens | Static client build (`dist/`), fast typecheck/build, no SSR complexity. A game does not need Next routing. | Next.js (baseline): server rendering adds hydration risk and a heavy build for no gain. Canvas/WebGL: harms text legibility and accessibility. |
| **Node 22 `http` + `ws`** single server (`server/index.ts`, run with `node --experimental-strip-types`) serving `dist/` and `/ws` | Same origin, one process, one port (**4182**, so 4181 legacy keeps running). | Socket.IO, separate API origin. |
| **`node:test`** for engine, content and server tests | Already available; no extra dependency. | Vitest (kept optional only if needed for component tests). |
| **Playwright** (`playwright` package, installed Chrome via `channel: 'chrome'`) for `qa/` | Existing Chrome; two browser contexts for duels; touch emulation. | Cypress. |
| No state library | A reducer per owner is enough (§3). | Redux, Zustand. |

Dependencies: `react`, `react-dom`, `ws`; dev: `typescript`, `vite`, `@vitejs/plugin-react`, `@types/*`, `playwright`. Versions are pinned by the lockfile on first install and recorded in the evidence log. Risk: if the registry is unreachable, I fall back to what is in the root `node_modules` and report it.

## 3. Module and state ownership

```
midnight-shelter-kiro/
  content/            frozen data JSON (spells, story, characters, voices, passages, credits)  [T02]
  public/             byte copies of assets, audio, video, fonts                                [T01]
  src/
    shared/           PURE, no DOM, no Node API. Used by client AND server.
      rng.ts          seeded RNG (mulberry-style)
      types.ts        ids, enums, profile, protocol types
      engine/         §4  battle core
      protocol.ts     §9  message validators
    content/          typed loaders over content/*.json (+ schema checks)
    app/              AppShell + flow machine (§5)
    screens/          Title, Wizard, Cinematic, Training, Briefing, Battle, Result, Map, Practice, DuelLobby, Credits, Gallery
    battle/           React view of the engine (HUD, Lane, Hand, TypingField, Curse*, Memory, EventStrip, Cutin)
    services/
      audio/          AudioController (§7)
      storage.ts      versioned validated localStorage
      input.ts        key normaliser + guard
      net.ts          WebSocket client
    ui/               tokens.css, Button, Dialog, Stars, Meter, WizardSvg
  server/             index.ts (static + ws), rooms.ts (uses shared/engine)
  tests/              node:test: engine, content, protocol, server, media, provenance
  qa/                 Playwright scripts + run-all.mjs + results/
  scripts/            copy-media.mjs, verify-media.mjs, check-provenance.mjs
```

State owners (single source each; no duplicates):

| State | Owner | Notes |
|---|---|---|
| Current screen and transition data | `app/flow.ts` reducer | Pure; unit tested; includes the 400 ms input guard timestamp |
| Profile (wizard, voice, settings, progress, seen hints) | `services/storage.ts` + `ProfileContext` | Only place that touches localStorage |
| Battle simulation | `shared/engine` instance held by `useBattle()` in `battle/` | The hook runs one `requestAnimationFrame` loop and calls `engine.step(dt)`; **UI never mutates engine state** |
| Audio graph | `AudioController` singleton | UI sends commands, never owns timers |
| Duel state | Server `Room` (authoritative); client holds the last snapshot | |
| Visual-only timers (shake, panic, flash keys) | Derived from engine `events` ids and engine time, not `setTimeout` | Makes reset, pause and reduced motion consistent |
| Reset cues | Ordered challenges (bones, storm) show START AGAIN because the engine really resets the order to the first key; an ordinary word typo keeps the typed word and shows "FIX THE WORD: Backspace" | Spec decision for REQ-FDB-06: a cue must describe what the engine did, and the engine never discards a typed word for a typo |

## 4. Engine (pure, fresh)

### 4.1 Shape

```ts
type Side = 'p1' | 'p2';                       // story: p1 = player, p2 = AI rival
interface Battle { mode: 'story'|'practice'|'training'|'duel'; time: number; rngState: number;
  phase: Phase; resume?: Phase; sides: Record<Side, SideState>; lane: Packet[]; events: GameEvent[];
  seq: number; config: BattleConfig }
step(b, dt): Battle                            // time advances only in phases that run clocks
apply(b, intent): Battle                       // key | choose | peek | ultimate | confirm | pause | resume
```
Pure functions returning new state; the same code runs in the browser (Story, Practice, Training) and on the server (Duel). A `RivalDriver` supplies `p2` intents in Story/Practice from the virtual-WPM model; in Duel `p2` intents arrive from the second client. No `Math.random`, no `Date`, no timers inside.

### 4.2 Phases

**As built** (see §13): a battle-wide `phase`: `briefing | playing | hint | cutin | paused | won | lost`. Only `playing` runs the clocks. Each side has a `stage`: `choose | cast | memory-ready | memory-study | memory-hidden | final | seal-flight | done`. A curse (`telegraph` then `active`) and a jinx telegraph are overlays held on the side, not phases. The planned names (`curse-active`, `final-cast`, `ultimate-cutin`, ...) map onto these.

`seal-flight` is the wait while the final packet travels. Packets fly while the player already can choose the next card.

The two curse phases (`curse-telegraph`, `curse-active`) are **gameplay phases whose timers run**; they are not hints or dialogs. A curse never freezes its own clock. Only the first-occurrence *hint* is a blocking overlay: it opens **before** the telegraph starts (the telegraph begins when the hint is dismissed), so the player is never penalised while reading.

Clock rule: `step` advances `time`, lane, rival pressure, curse timers and memory timers only if no battle-wide freeze is active. Briefing and `choose`-after-the-first-hand start the rival pressure; briefing never does.

### 4.3 Invariants (each has a test)

1. `spirit ∈ [0,100]`, never revived once 0 (not in training).
2. A wrong playable character charges once, advances `rival.pressure` by 0.4 words and is not repaired by Backspace in the ledger (`attempts`, `mistakes` only grow).
3. A word cannot commit while the buffer has a wrong character (REQ-BAT-03). The final character commits without Space.
4. Heals happen once, on completion of a ward cast, capped at 100.
5. Damage applies only when a packet reaches the far end, using its surviving strength. Two opposing packets that meet clash in closed form at their meeting point, in time order (so a big `dt` cannot tunnel through): each loses the smaller strength, empty packets vanish, the stronger one continues weakened.
6. A final packet that is countered returns to `final-cast`; a final packet that arrives with accuracy below the gate loses nothing but shows "Accuracy 88 %. Need 94 %. Recast" and returns to `final-cast` (retry stays available).
7. Rival Spirit 0 stops new rival packets and curses; existing ones keep running.
8. At most one defence challenge exists. A telegraph (1.0 s) precedes every activation. Expired curse costs Spirit and clears.
9. The memory input is locked in `memory-study`, unlocked in `memory-hidden`, and `peek` costs 4 Spirit in story only.
10. `step(b, dt)` splits `dt` into ≤ 50 ms sub-steps so frame hitches cannot change outcomes. Replaying the same intents and `dt` list gives the same result (determinism test).
11. Invalid or malformed intents (unknown key, wrong phase) are no-ops and return the same reference.
12a. A jinx rewrites only the unfinished tail of the current word; `attempts`, `mistakes` and `correct` are unchanged by the rewrite; memory and final-seal targets are never rewritten (they take bounded damage ≤ 4 instead); jinx is never applied during `curse-active`.
12. `typed` buffers contain only characters that matched the target; wrong characters live in `pendingWrong` (shown in red) until Backspace. Memory and curse inputs obey the same rule.

### 4.4 Balance data

`src/shared/engine/balance.ts` copies the numbers from [requirements §4](requirements.md) with a test that fails if they drift: rival WPM 32/40/48/120, accuracy 90/94/97/97, typo damage 1/2/2/2, failed curse 6/8/10/12, star power 6/12/20/32/48, ward damage 7/8/12 and heal 8, assist 0.4, lane time 2.8 s, ultimate 25 damage and 1.2 s cut-in. Rival cast cadence: one packet per `castWords` of virtual progress (set per boss, recorded in balance.ts and verified by a full-battle simulation: a perfect-typing bot at 60/80/100/130 WPM must win chapters 1–3 and the Devil only with ≥ about 100 WPM effective; a 20 WPM bot must lose to the Devil). Those simulations are balance sanity checks, not human difficulty claims.

Kept from the product brief: **word jinx** (REQ-CHL-05), as an engine-level attack with its own telegraph and rewriting rules (§4.6). Simplified from legacy: the 12-lesson tutorial becomes the 5-step Training Hall and the legacy duel passage race becomes the card duel.

### 4.6 Word jinx

`jinx` is an engine attack kind alongside `damage` and `curse`. Lifecycle: `scheduled → telegraph (1.0 s, label WORD JINX, shows the word it will hit) → applied`. At `applied`, if the target task is a normal cast word, `rewriteUnfinished(task, newWord)` replaces the not-yet-committed word (clearing only the characters typed for it) and records `{original, replacement, wordIndex}`; ledger counters never move. If the task is memory or the final seal, no rewrite happens and `jinxResisted` damage `min(4, spirit)` is dealt with an event. The replacement is deterministic from the battle RNG (shuffled letters, never equal to the original, never empty).

### 4.5 Rival model

`RivalDriver.pressure += (wpm / 60) * dt` (five-character words) plus 0.4 per player typo. At every `castWords` crossing it casts a card-like packet whose damage depends on the boss. Curses are scheduled by encounter script (chapter definition lists the sequence: choose, choose, memory, curse(kind), choose, final), so a Story battle has a known shape; the Devil adds all five curses in rotation.

## 5. App flow machine

`app/flow.ts` is a reducer `(state, event) -> state` with a pure table of legal transitions. Screens: `title → wizard → cinematic(id) → training → briefing(ch) → battle(ch) → result(ch) → cinematic(release) → map → …`. Events carry a timestamp and an `origin` (`key`, `pointer`, `system`). A transition caused by a key sets `guardUntil = now + 400`; a `key` event (`confirm`, `skip`, `escape`) before `guardUntil`, or with `repeat`, is dropped. `pointer` events (click, tap) are never guarded or delayed. Cinematics carry `then` (next flow event) so skipping goes to the same place as finishing. Unit tests enumerate every transition and assert there is no cycle without a user event (REQ-FLW-03, 06).

History: each screen pushes a `history` entry; `popstate` in battle sends `pause`.

## 6. Input and focus

- `services/input.ts` normalises `KeyboardEvent` into intents (`char`, `backspace`, `space`, `choose(n)`, `peek`, `ultimate`, `confirm`, `escape`). It ignores `repeat` for confirm/escape/choose, `isComposing`, ctrl/meta combos and non-printable keys.
- The typing field is a single `<input>` (`autocomplete=off autocorrect=off autocapitalize=off spellcheck=false`) kept controlled by the engine: `onBeforeInput` and `onPaste`/`onDrop` are prevented; the visible text is rendered from engine state, not from the DOM value. Touch buttons dispatch the same intents.
- Focus: on entering battle, focus goes to the typing field; overlays are `<dialog>` with `showModal()`, focus trapped, `autofocus` on the primary button, and focus returns to the typing field after close. Pause on blur/hidden. Tab order: HUD actions → overlay buttons → hand → typing field.
- One live region (`role=status`, polite) mirrors the event strip. Dialogs use `aria-labelledby`.

## 7. Audio lifecycle

`AudioController` (one `AudioContext`, created in the "Sound on" gesture):
`master → [music, effects, voice] buses` with `GainNode`s; limiter via `DynamicsCompressor`.
- Manifest of keys → URL from `content/`; load queue with 3 concurrent fetches, de-duplicated promise cache; decode errors cache a "failed" mark and play silently.
- `playVoice(key, token)`: stops the current voice, ducks music to 35 % over 120 ms, restores on end; if `token` is no longer current when decoding completes, discard (no late play).
- `setScene(id)` crossfades music 600 ms; boss music per chapter; ending crowds on the effects bus; defeat plays the death voice, then the boss laugh unless cancelled by leaving the screen.
- `pauseAll()` suspends the context after fading; `resume()` resumes. Skip, mute and leaving a scene call `cancelVoice()`.
- Cinematic `<video muted playsInline preload="metadata">`; the controller never routes the video element. Reduced motion shows the poster `<img>`.
- A `FakeAudioContext` test double records calls so ducking, cancel and the late-start guard have unit tests; the Chrome QA verifies decode and playback progress. No subjective listening claim.

## 8. Layout budget

CSS grid, `100dvh`, `overflow: hidden` on the app root and no inner scrollers. Tokens in `ui/tokens.css`. Region heights are minimums with `minmax`; the stage flexes.

**Laptop 1280×720** (also checked 1366×768, 1440×900)

| Region | Height | Content |
|---|---:|---|
| Top bar | 48 | title, mode crumb, Sound, Pause |
| Duel HUD | 72 | player Spirit bar and name, centre pace/phase badge, rival Spirit bar and name |
| Stage | 256 | left actor, **lane 100 px high in the centre**, right actor; actors 220 px tall, uncropped; lane passes in front of nothing |
| Primary panel | 232 | hand (3 cards, each 300×~180) **or** curse **or** memory; exactly one at a time |
| Typing and event strip | 84 | typing field (full width), accuracy and WPM at the right, event strip above it (single line, 28 px) |
| Footer hint | 28 | one-line keys, replaced by first-occurrence hint cue |

Sum 720. Side column does not exist; ultimate meter lives in the HUD centre, the rival cast meter under the rival bar. The Coach/hint appears as a blocking dialog, never as a side panel.

**Phone 390×844** touch: top bar 44, HUD 64, stage 168 (lane 72), primary panel flexes (cards stacked as 3 compact rows, 64 px each, tap to choose), touch curse pad when needed, typing strip 72 with the note "Typing needs a physical keyboard". If the content exceeds 844 the app root may scroll vertically but never horizontally; the target is no scroll.

**Cinematic**: 16:9 frame fills width (at 1280×720: frame 1280×(720−168)=552 tall → `object-fit: cover`, `object-position` per clip), dialogue dock 168 px at the exact bottom with portrait 120×120, speaker, one line (28 px), buttons Back / Next / Pause / Skip in a row.

QA measures bounding boxes of named regions (`data-region`) and asserts non-overlap and bounds.

## 9. Multiplayer authority and protocol

Same-origin WebSocket at `/ws`. JSON messages, max 2 KB, validated by `shared/protocol.ts`; unknown types or extra fields are dropped and counted.

Client → server: `create{name,look}`, `join{code,name,look}`, `ready{on}`, `intent{seq, kind, ...}` (`key{k}`, `choose{n}`, `peek`, `ultimate`, `confirm`), `leave`.
Server → client: `room{code, players:[{id,name,look,ready}]}`, `start{seed, config}`, `snap{t, seq, you, foe, lane, events, phases}` at 20 Hz, `end{winner, reason, stats}`, `error{code, text}`.

Authority: the server runs the shared engine with `mode:'duel'`, applies intents in arrival order, and sends snapshots. The client renders from the latest snapshot and interpolates only lane positions. No client prediction: typed text echoes at the next snapshot (≤ 50 ms plus RTT; acceptable on localhost/LAN). Risk is noted in §10.

Hardening: ≤ 30 intents/second/player, 2 KB frames, `look` validated against enums, name ≤ 20 chars sanitised, codes from an unambiguous alphabet, a room ends on disconnect or after 10 min idle, room count capped at 50. No bio, pronouns or saved settings are ever in a payload (`look` has no free text). Keystroke intents in `intent` frames necessarily reach the server because it is authoritative; they feed the match and are dropped with the room (never written to disk or logs).

Duel mechanics: both players have a seeded 3-card hand per round (the same seed gives both the same cards, shuffled differently), choose and type. Packets travel across the one shared lane in opposite directions; counters, curses (sent when you complete a card marked as curse source every third cast), ultimate and final seal follow the same engine. Accuracy gate 94 %.

Broken-ward rule: see §14. The numbers above (30 intents/s, 20 Hz) are targets; the as-built limits are in `server/duels.ts` and `src/shared/protocol.ts`.

Test layers: protocol validator unit tests; engine duel tests with two scripted sides; server tests with real `ws` clients on an ephemeral port; two-browser Chrome e2e.

## 10. Risks and trade-offs

| Risk | Handling |
|---|---|
| A clean rebuild is large; the quality bar (e2e for everything) could outrun the work | Tasks are ordered so the engine and QA harness land first; the UI is built screen by screen against QA scripts. Failures are logged, not hidden. |
| Server-authoritative duels without prediction add latency to typing echo | OK on localhost/LAN; documented. If the e2e shows lag, add local echo of buffers reconciled by `seq` (design change recorded). |
| Fonts and 31 MB media increase `dist/` size | Static; `preload=metadata`; posters used first. No mitigation beyond lazy loading. |
| Layout budget is tight (256 px stage) | Actors use portrait crops; the budget is verified in QA at three sizes. If it fails, I reduce the hand to 168 px with a compact card variant rather than letting elements overlap. |
| Rival pressure tuning for 120 WPM cannot be validated by humans here | Bot simulations only; the docs say so. |
| Balance and text drift from the baseline | Content snapshot test. |
| Chrome-only e2e | Stated: Safari, Firefox, screen readers and real devices are not tested. |
| Only the 12→5 tutorial simplification removes a legacy feature | Deliberate; recorded in the evidence log. Word jinx is retained (REQ-CHL-05). |
| Reuse of 101 media files includes 22 + some unused legacy art | Kept byte-identical for provenance; unused files are listed; the bundle may include them (31 MB). |

## 13. As built in phase 2 (T01–T05) and deviations from the plan above

Facts about the code that exists now, in `midnight-shelter-kiro/`:

- **Stack as installed:** react/react-dom 19.3.1, ws 8.23.1, typescript **7.0.2** (the registry's latest; `tsc` is the native compiler and works with this config), vite 8.4.1, @vitejs/plugin-react 6.3.1, playwright 1.65.2 (not used yet). Exact versions are in `package.json` and `package-lock.json`.
- **Engine files:** `src/shared/{rng.ts, engine/{balance,types,typing,spells,lane,curses,jinx,battle,modes}.ts}`. `battle.ts` exposes `createBattle`, `step(dt)`, `apply(intent)` plus read-only selectors. State is plain data; each call clones with `structuredClone` and returns the same object for no-ops.
- **Intents** carry a `side`, so the same core serves Story/Practice/Training (side `b` is the bot, driven inside `step` by virtual pacing and taking no intents) and Duel (both sides take intents). Rival pacing is separate from player input.
- **Clash instead of cancel; no linked-word packets.** The plan said one-for-one cancel and a 2-damage packet per earlier word. With frequent rival launches the lane filled with packets, every player cast met a rival packet, and both vanished, so nothing landed and the rival's damage did not matter. Now only a finished card launches a spell, and packets clash by strength (REQ-BAT-08). A cheap spell can be used as a shield against a curse; a big spell beats a small attack.
- **Boss Spirit** is a per-boss config (REQ-BAT-14); the player always has 100.
- **Duel rules in the engine:** Spirit 0 breaks that side's ward and lets the opponent cast the final seal; it is not an instant loss. A broken side cannot heal. Typos give the opponent ultimate charge. Every third completed cast sends a curse, every fourth a jinx (not while the target is busy). No memory ward in duels.
- **Hints** are engine-level: `hintsSeen` goes in, the first occurrence of `memory`, `curse:<kind>`, `jinx` or `final` opens phase `hint` (clocks frozen) before the telegraph starts, `confirm` closes it, and the UI persists the new ids.
- **Training** has six step configs (`cast, typo, heal, curse, memory, ultimate`) that the five Training Hall lessons use (memory and ultimate share lesson 5). They are the only nonfatal battles.
- **Flow and storage:** `app/flow.ts` is a pure reducer with an `origin` on every event (key, pointer, system). Only keyboard transitions start the 400 ms guard. `services/storage.ts` validates everything it loads.
- **Verification so far:** pure `node:test` suites (194 tests, run by `npm test`), a software controller for full-battle simulations, production `vite build`, media and provenance verification. No browser, UI, server duel or audio code exists yet.

## 14. Integration changes after phase 2 (duel rule and documentation sync)

- **Broken-ward duel rule** (engine, `battle.ts`): `ordinaryLocked(b, side)` is true when `config.duel` and the side's ward is broken. `breakWard` calls `lockBrokenSide`: unless the side is already in `final` or `seal-flight`, it clears the hand and task (an unfinished ordinary card emits a `kind:'cast'` "fizzles" event), drops a running jinx telegraph, and sets stage `done` or, if the opponent's ward is already broken, begins the final seal. `choose`, `ultimate` and typing an ordinary task are refused while locked, and `completeTask` has a defensive guard. A broken side keeps its curse, its in-flight packets and its right to cast a valid seal. Selector `canLaunchOrdinary`. The opponent in `done` is moved to `final` when the other side breaks, so simultaneous breaks are order-independent. Evidence: `evidence/midnight-shelter-rebuild/integration-engine-review.md` (22 tests, a mutation run where 12 of them fail with the lock disabled).
- **Known residual:** two seals launched within 2.8 s clash and both recast. There is no tiebreak.
- **Hints, jinx telegraph, curse timers** are unchanged by the rule.
- **UI/server contract:** a broken duel side renders as stage `done` ("ward broken, defend and wait"); no rejection event is emitted for refused intents.

## 15. Final integration fixes (2026-12-03)

Found by the production acceptance run and fixed before the final aggregate (first failing results kept in `raw/final-acceptance-run1/`):
- **Phone hand** (`Hand.module.css`): cards take their content height on 390 px instead of sharing a fixed 60 px row; the hand title line-height is 24 px (IM Fell glyphs are 23 px tall).
- **Phone bones keys** (`CursePanel.module.css`): six 44 px keys with 6 px gaps (294 px) fit the 324 px panel, and the row wraps as a fallback.
- **Duel footer on the phone** (`DuelSlot.module.css`): the nowrap hint has a zero base width, so its text no longer sets the page's min-content width (it made a 390 px phone lay out 906 px wide).
- **Start script**: `npm start` no longer forces `PORT=4182`; the server defaults to 4182 and honours `PORT`.
- Harness-only corrections (no assertion weakened): feedback launch wording, counters pressing Enter at the memory ward, unique control identity in the Tab trap count, bounded typing probe, 6-character wrong code, voice baseline before the defeat, echo-confirmed duel typing with a jinx guard, a deterministic lockout (the loser breaks its own ward with real wrong keys), phone overflow measured against the device width, and Escape opening the duel leave dialog.

## 11. Media reuse map

| Use | Files |
|---|---|
| Bosses (normal, panic) | `assets/clown`, `undertaker`, `revenant`, `devil` (+`-stress`) `.webp` |
| Battle backdrops | video poster WebPs graded with CSS (`clown-intro.webp`, `undertaker-intro.webp`, `revenant-intro.webp`, `devil-intro.webp`), cropped per chapter; `town-night.webp` for map/title |
| Cinematics | 10 `video/*.mp4` with `.webp` posters; mapping in `content/story.json` |
| Music | `audio/menu`, `clown`, `undertaker`, `revenant`, `devil`, `ambience`, plus cues `cast`, `hit`, `counter`, `curse`, `ultimate`, `victory`, `defeat`, `celebration`, `town-screams` |
| Voices | 39 files in `audio/voices` (35 spoken, 4 laughs) |
| Fonts | Courier Prime (typing) and IM Fell English (display) with OFL texts |
| Unused legacy (kept) | `assets/miso`, `rattle`, `moth`, `mailroom`, `archive`, `reception`, `hat`, `lantern`, `crown`, `familiar-cat-v2*` |
| New code art | `ui/WizardSvg` (portrait, panic face), card frames, lane, curse and impact effects in SVG/CSS |

## 12. Verification map

| Requirement group | Check |
|---|---|
| PRV | `tests/provenance.test.ts`, `scripts/verify-media.mjs` (src and dist) |
| FLW | `tests/flow.test.ts` plus `qa/first-use.mjs`, `qa/story-wins.mjs`, `qa/loss-retry.mjs` |
| INS | `qa/tutorial.mjs` |
| BAT, CHL | `tests/engine-*.test.ts` and `qa/battle-cards.mjs`, `qa/counters.mjs`, `qa/memory-curses.mjs` |
| FDB | `qa/feedback.mjs` (panic duration via engine time, shake reset, cut-in duration) |
| CIN | `qa/cinematic.mjs` (media load, play, cancel, skip, reduced motion) |
| WIZ | `qa/wizard.mjs` (persist and privacy payload) |
| INP | `qa/keyboard-focus.mjs` |
| AUD | `tests/audio.test.ts` (fake context) and `qa/media.mjs` |
| LAY | `qa/layout.mjs` (laptop sizes, phone touch) |
| DUE | `tests/server.test.ts` and `qa/duel.mjs` (two contexts) |
