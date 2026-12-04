# V4 finisher plan: original dark-fantasy "final seal" execution

> **Note (Kiro CLI, after implementation):** the screen planned below as `finisher` is implemented as the flow screen **`finale`** (`kind: 'finisher' | 'death'`). See [v4/actual-flow-contract.md](v4/actual-flow-contract.md) for the actual flow, selectors and audio contract.


**Author:** Kiro CLI, UI session. **Plan only.** I made no source, asset, test, build, browser or server changes. I read the current lifecycle in `src/shared/engine/battle.ts` (`arrive()` around lines 385–430), `src/screens/BattleScreen.tsx` (lines 36–43) and `src/app/flow.ts` (the `battle-won` / `result-continue` cases).

**Intent.** Mortal Kombat "fatality" intensity in an original Souls-like dark-fantasy form. It uses no copied characters, icons, logos, UI, typography or audio from Mortal Kombat or FromSoftware.

## 1. Current lifecycle and the safe hook

How a battle ends today:

1. The engine `arrive()` sets `phase = 'won'` and `result = { winner, reason: 'seal' }`, and emits a `won` event. This happens only when the seal packet (`sealPacketId`) really arrives **and** accuracy is at least `config.gate`. A countered or failed seal re-queues and never sets `won`. After this, `terminal(b)` makes `step()` and `apply()` no-ops, so the battle cannot change again.
2. `BattleScreen` sees `b.phase === 'won'` once (the `reported` ref), stores the summary, and sends `battle-won` with origin `system`.
3. `flow.ts` `battle-won` records the chapter as completed (story mode) and goes straight to `result`. `result-continue` then goes to the release cinematic, then the map; after the Devil it goes to victory, then credits.

**The hook: a new flow screen between the battle and the result.**

```
battle --(battle-won: progress recorded here, unchanged)--> finisher{chapter, mode, wpm, run} --(finisher-done | skip)--> result{won}
```

- **No premature win.** The finisher is reachable only from `battle-won`, which only fires on the engine's real `won`. It never reads lane or packet state, and it never touches the engine.
- **No double play.**
  - The `finisher` screen is entered once per `battle-won`, and `battle-won` is sent once per run (the existing `reported` ref).
  - Leaving or finishing goes to `result`. `result` has no path back to `finisher`.
  - Gallery replay uses a separate `replay: true` flag and records nothing (same pattern as cinematics).
- **Progress is safe.** It is still recorded at `battle-won`, so closing the tab mid-finisher keeps the win.
- **Freeze-frame hand-off (UI only, about 600 ms).** `BattleScreen` keeps showing the terminal battle and plays a local "SEAL STRIKES" hold: the seal mark lands on the boss, the boss shows its stress art, and a thin letterbox slides in. Then it sends `battle-won`. This runs on a UI timer *after* the engine is terminal, so it cannot affect the result. Pointer and Enter skip the hold at once (Enter only after the existing 400 ms guard).
- **Defeat and Practice.** `battle-lost` is unchanged. Practice wins go to `result` directly, so practice stays fast; the Gallery offers "Replay finisher" for each defeated boss.
- **Root-owned changes needed.**
  - `flow.ts`: a `Screen` variant `finisher`, events `finisher-done` and `finisher-skip` (both guarded like cinematics), and `battle-won` → `finisher` in story mode only.
  - `App.tsx`: render `<Finisher/>`, give `finisher` its own `screenKey` (voice-cancel on exit already applies), and handle `popstate` (Back) as Skip.
  - Flow unit tests for all of the above.

## 2. Finisher screen structure (UI-owned once granted)

`src/screens/Finisher.tsx` plus `src/battle/finisher/{storyboard.ts, Finisher.module.css, layers/*.tsx}`.

**Layers, from bottom to top:**
1. **Environment and boss clip:** a v4 MiniMax video when delivered, otherwise the still fallback (see §4). Muted, `object-fit: cover`, with a per-clip focus point.
2. **Occult circle:** code SVG. Concentric rune rings, tarnished gold and candle colours, drawn by `stroke-dashoffset`.
3. **The player, live:** `WizardSvg` with the profile's look, painted or custom, using the media agent's `pose` (`cast` during the beam), anchors (staff tip), and the `flip` rule for a left-handed staff. **There is never a baked player face in a video.** Video prompts ask for an empty foreground left third, so the HTML/SVG wizard stands there.
4. **Staff beam:** code SVG. A polyline from the wizard's staff-tip anchor to the boss chest anchor (`BOSS_ANCHORS`), with a slow-moving dash and a warm core. No full-screen colour.
5. **Ashes and motes:** at most 24 CSS particles, deterministic, local to the boss.
6. **Letterbox and caption:** black bars at 10% top and bottom. One line in IM Fell, 30–40 px, on a solid backing. Then a title card (§3).
7. **Controls dock**, always visible: **Skip (Enter/Esc)**, **Pause (Space)**, and "Line n of m" for screen readers. A `role=status` region carries the caption text, so meaning never depends on video or audio.

## 3. Storyboard: four variants, about 8 s each (6–10 s range)

Beat timings are the same for all four, so one tested timeline drives them. Only the clip, colours, caption and release differ. Times are in seconds.

| t | Beat | All bosses |
|---|---|---|
| 0.0–0.8 | **Seal hold** | Freeze; the seal sigil burns into the boss's chest; letterbox in; a single **camera punch**: `scale(1.015)` over 120 ms, once; heavy impact cue |
| 0.8–2.2 | **Occult circle** | The circle draws under the boss; the boss is held kneeling (clip); charge cue rises |
| 2.2–3.8 | **Staff beam** | The live wizard raises the staff (pose `cast`); the beam connects staff tip to chest; a beam cue loops for 1.6 s |
| 3.8–5.4 | **Destruction of the possessed form** | The clip shows the monstrous form cracking into a **silhouette**, then shattering; ash motes; one warm bloom on the boss only (not the screen); shatter cue |
| 5.4–7.2 | **Soul escape / release** | Bosses 1–3 (innocents): a pale human silhouette (Elias, Tomas, Mara) rises out of the ash, as light motes, freed. Devil: no release; a final slaying beat (below) |
| 7.2–8.2 | **Title card** | Caption line, then the title (below); the clip and circle hold; **Continue (Enter)** |

| Boss | Clip motif | Release or slaying | Caption (one line, original writing) | Title card |
|---|---|---|---|---|
| Grinwick (clown) | The carnival tent collapses inward; the painted grin cracks like plaster | Elias's silhouette, unpainted, lifts from the ruined big top | "The paint falls away. Elias breathes." | **CONTRACT BROKEN** |
| The Pallbearer (undertaker) | Graveyard mist; the coffin-chain snaps; the bell splits | Tomas's silhouette steps out of the grave line, turning toward town | "The bell is silent. Tomas walks home." | **CONTRACT BROKEN** |
| The Black Veil (revenant) | The library burns cold; the veil tears into moths that turn to ash | Mara's silhouette, unveiled; the ledger's names scatter as light | "The ledger burns. The names are free." | **CONTRACT BROKEN** |
| The Devil | The clock tower interior; the horned silhouette is pinned in the circle; the beam splits it to the bone and it burns out to embers, no soul | Final slaying: the embers drift up, then the first grey dawn light through the tower window | "The first contract burns with its maker." | **THE FIRST CONTRACT ENDS** |

**Flash and motion rules:**
- At most 3 brightness changes per second.
- No full-screen strobe or flash.
- The bloom and impact flashes are local to the boss area, 120–200 ms, with at most 2 in the whole finisher.
- The camera punch happens once.

## 4. Assets: new v4 paths only (the 101 originals and the v3 assets stay immutable)

| Path (new) | What | Source |
|---|---|---|
| `public/v4/finisher/{clown,undertaker,revenant,devil}-finisher.mp4` | 6–10 s silent clip, 16:9, 768p or more, H.264, foreground left third empty for the live wizard | MiniMax video jobs (orchestrator-coordinated). **Pending.** |
| `public/v4/finisher/{…}-finisher.webp` | Poster frame (the release or slaying frame), used for reduced motion and as fallback | Extracted from the delivered clip (ffmpeg frame grab); no generation |
| `public/v4/audio/finisher-{seal,charge,beam,shatter,release}.m4a`, `finisher-devil-burn.m4a` | Heavy cast, impact, shatter and release cues (original) | MiniMax audio jobs (media agent). **Pending.** |
| `content/v4-finisher.json` (root-owned content) | Per-boss clip, poster, focus, caption, title and cue keys | Written by root/UI after delivery |
| `evidence/midnight-shelter-rebuild/v4/finisher-jobs.md` | Job prompts, ids, status, delivery hashes, licence and provenance | Orchestrator/media agent |
| `evidence/midnight-shelter-rebuild/v4/finisher-manifest.sha256` | Hashes of the new files only | After delivery |

**Video prompt rules (draft, for the orchestrator):**
- Original characters only: "an original gaunt clown spirit in a ruined carnival", and so on. No named IP or styles.
- No text or logos in frame.
- No player character in frame; the left third stays empty.
- Muted.
- Each prompt names the beat order above so the cuts line up.

**Fallback if MiniMax video fails or is not delivered:**
- The finisher runs the same storyboard over **existing stills**:
  - the boss and stress art (`/assets/<boss>.webp`, `-stress.webp`);
  - the existing release posters (`/video/<boss>-release.webp`, and `town-dawn.webp` for the Devil);
  - all layered with SVG/CSS.
- It is labelled in code and evidence as "still-image finisher (no video)". **CSS animation is never described as video.**

## 5. Cues, skip, pause, reduced motion, keyboard, panic portrait

- **Audio** (via the media agent's `AudioController` only):
  - Each beat calls `playCue(key)` at its start, with keys from the manifest.
  - Music ducks during the finisher, and the boss laugh or voice is not reused.
  - Skip, Pause, leaving and mute cancel the cues, as in the existing cinematic rules.
  - Missing audio fails silently, and the captions carry the meaning.
- **Skip and Continue.**
  - Enter or Esc (`repeat` ignored, 400 ms guard after entry) and a visible **Skip** button go straight to `result`.
  - Pointer is never delayed.
  - Space pauses video, timeline and cues together; resume continues from the same offset.
  - Browser Back acts as Skip.
- **Reduced motion** (`data-motion='reduce'`):
  - No video autoplay; the v4 poster or fallback still is shown.
  - Circle and beam are drawn complete and static, with no particles and no camera punch.
  - The **same captions and title** are stepped with **Next (Enter)**.
  - Same information, no motion.
- **Panic portrait consistency.**
  - The boss shows its stress art from the seal hold until destruction, then the clip or silhouette takes over.
  - The live wizard is `pose: 'cast'` during the beam and `'idle'` otherwise, never `'panic'`: the player has won.
  - The painted or custom choice and the profile look are always respected.
- **Layout.**
  - Laptop 1280×720 and 1366×768: no scroll; the controls dock stays at the exact bottom like the cinematic.
  - Phone 390: the 16:9 frame plus the dock may scroll vertically, never horizontally.
  - Text at least 18 px; the caption 30 px or more on solid backing.

## 6. Tests (later, when authorized)

- **Flow (Node), root-owned `flow.ts`:**
  - `battle-won` (story) goes to `finisher`; `finisher-done` and `finisher-skip` go to `result{won}`.
  - Key repeats and events inside 400 ms are dropped; pointer is never delayed.
  - There is no path from `result` back to `finisher`.
  - Practice `battle-won` goes straight to `result`.
  - Progress is recorded once, at `battle-won`.
- **UI pure (Node):**
  - The storyboard timeline is monotonic and 6–10 s long.
  - Brightness-change events are at most 3 per second and at most 2 blooms in total.
  - Per-boss manifest entries are complete; the fallback is chosen when a clip is missing.
  - The reduced-motion step sequence matches the caption set.
- **Chrome QA** (`qa/finisher.mjs`, when a token is granted):
  - A real seal arrival in a seeded Practice or Story run reaches the finisher only after the engine `won` (assert there is no `[data-screen=finisher]` before the `won` event text).
  - Enter skips to the result; held Enter does not also skip the result.
  - Space pauses (video `currentTime` and the timeline freeze).
  - Reduced motion shows the poster, no `<video>` and the same captions.
  - The live wizard element is present with `data-avatar` and `data-pose="cast"` during the beam.
  - Measured bounds at 1280×720, 1366×768 and 390×844.
  - A flash-rate check from computed animation timings.
- **Claims.** Nothing is claimed as video until a real clip is delivered and hashed. No human-perception or listening claims.

## 7. Ownership and sequencing

| Who | What |
|---|---|
| **Root** | Grants the finisher UI and flow ownership; changes `flow.ts` and `App.tsx` (or delegates them); writes the content manifest |
| **Orchestrator / media agent** | MiniMax video and audio jobs, posters, provenance and hashes in new v4 paths |
| **UI (me, after the grant)** | The `Finisher` screen and layers, the freeze-frame hold in `BattleScreen`, the storyboard timeline, reduced motion and controls, Gallery replay entry if granted, and tests |

**Order:**
1. Flow hook and still-image fallback (testable without video).
2. Wire the cues.
3. Swap in clips on delivery.
4. Run QA.
