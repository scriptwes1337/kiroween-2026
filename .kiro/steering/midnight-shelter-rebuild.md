---
inclusion: fileMatch
fileMatchPattern: "midnight-shelter-kiro/**"
---

# Midnight Shelter rebuild: instructions for work in `midnight-shelter-kiro/`

Applies to `midnight-shelter-kiro/`, `.kiro/specs/midnight-shelter-rebuild/` and `evidence/midnight-shelter-rebuild/`.

v3 polish work: [v3-addendum](../specs/midnight-shelter-rebuild/v3-addendum.md) (requirements V3-*, tasks V3-T*, owners). Story plan: `evidence/midnight-shelter-rebuild/v3/story-v3-options.md`.

v4 work (finisher cinematics, emotional voice regeneration, nonverbal battle audio, private duels and a Coolify-ready container): [v4-addendum](../specs/midnight-shelter-rebuild/v4-addendum.md) (requirements V4-*, tasks V4-T*, file owners). No public deployment without the owner's approval.

v5 (built): [v5-addendum](../specs/midnight-shelter-rebuild/v5-addendum.md). The final seal has **no accuracy gate** in any mode (exact typing and typo costs unchanged). Memory reveal is per rival (3.0/2.6/2.2/1.8 s).

v6: [v6-addendum](../specs/midnight-shelter-rebuild/v6-addendum.md). Casting states: one `prepare` per spell, release on launch, pose art only once delivered, no accuracy gate. v5 and v6 records stay historical.

v7 (current): [v7-addendum](../specs/midnight-shelter-rebuild/v7-addendum.md). One fixed hero (the painted Ember, The Wayfarer) with no customization; Play game is opening, story intro, a 14-lesson tutorial, then the map; empty battle arenas. The first Devil story loss plays the complete defeat scene; the first loss in another chapter plays the neutral Wayfarer defeat film. Release QA list: `qa/run-all.mjs` (retired suites and their replacements are listed there).

Source of truth: [requirements](../specs/midnight-shelter-rebuild/requirements.md), [design](../specs/midnight-shelter-rebuild/design.md), [tasks](../specs/midnight-shelter-rebuild/tasks.md). When code and spec disagree, update the spec in the same change and say so in the evidence log.

Development process: follow [AGENTS.md](../../AGENTS.md). Use focused checks for the current batch; the full command sequence below is for a frozen release candidate, not every edit.

## Rules

- **Fresh code only.** Do not import, re-export or paste legacy engine, UI, CSS, audio or network code. Authored data (story, spells, passages, character text) and media may be reused through `content/` and `public/`. `npm run verify:provenance` enforces it.
- **Media are immutable.** Copy bytes, never regenerate, recompress or delete. `npm run verify:media` must pass against `evidence/midnight-shelter-rebuild/media-manifest.sha256`. Credit MiniMax Design for music, voices, laughs, crowds and video; built-in imagegen for original stills; deterministic code art for SVG/CSS art.
- **v3 additive media (2026-12-03, see [v3-addendum](../specs/midnight-shelter-rebuild/v3-addendum.md) V3-MED-01).**
  - The original 101 files stay immutable and hash-verified.
  - New generated art, audio and voice files are allowed **only additively**, under new paths. The v3 additions (22 files: painted wizards under `public/assets/wizard/`, effects under `public/audio/sfx/`) are hash-checked by `evidence/midnight-shelter-rebuild/media-additions.sha256` with provenance in `media-additions-provenance.json` (both checked by `npm run verify:media`). v4 additions go under `public/v4/...` with their own new manifest and provenance; the 101 originals and the 22 v3 additions stay byte-identical.
  - Never replace, re-encode or delete an original.
  - Voiced text is never edited out of sync with its audio. Reuse a line verbatim, add a new voice key, or explain in a non-voiced narrator line.
- **Engine is pure and shared** (`src/shared`): no DOM, timers, `Date`, `Math.random`. UI never mutates engine state. Server runs the same engine for duels.
- **Word jinx is kept** (telegraph, big label, old → replacement, rewrites only unfinished input, keeps attempts; memory and final seal resist with bounded reported damage). A curse phase's timer runs; only hints freeze. Input guard applies to key events, never to clicks or taps.
- **Lane clash:** only a finished card launches a spell; opposing packets clash by strength (smaller strength subtracted from both). Curse/jinx/final seal are fixed-strength packets.
- **Duel broken ward:** in a duel a side at 0 Spirit may not begin, finish or cast new ordinary/status spells or an ultimate. It may defend a curse, keep packets already in flight and cast a valid final seal when the opponent's ward is broken too. Stage becomes `done`; refused intents are no-ops; `canLaunchOrdinary` exposes it. Story and Practice are unchanged.
- **No overall Story countdown.** Rival 32/40/48/120 WPM. No accuracy gate (v5): accuracy is a score only. Typos damage the player and add 0.4 rival words; correct before commit.
- **One blocking overlay at a time; guard every keyboard-origin transition** (400 ms, ignore `repeat`; battle-end `system` events also start it). Clicks and taps are never guarded. Nothing ever restarts by itself. **v4 finale rule (root decision, 2026-12-03, supersedes the v3 "no automatic death" rule):**
  - A Story win plays the 8 s boss finisher only after the winning seal really lands.
  - The **first** Story loss in each chapter plays its ending once (progress key `finale-death-<chapter>` in `seenScenes`). v7: for the Devil that is the complete defeat scene (the Ember townfall film); for the other chapters the neutral Wayfarer defeat film. A repeat loss goes straight to the Result, which offers a replay.
  - Practice goes straight to the Result.
  - In a duel, only a real sealed win or loss plays a short identity-neutral clip, from the correct side. A disconnect, forfeit or opponent leaving plays nothing.
  - Every finale is skippable: Enter or Esc after the 400 ms guard, and pointer at once. Space pauses. The old Devil soul-taken scene no longer plays by itself; "Watch the town fall" remains an optional replay.
  - The death grunt and laugh play once, in the finale. The Result does not replay them, and Skip cancels pending cues.
- **Privacy.** Local profile only. No accounts, analytics, external requests or runtime AI. Pronouns, bio and settings never leave the browser, and typed text is never persisted. Duel keystroke intents necessarily go to the same-origin server (it is authoritative) and live only for the match. Lobby payloads carry only name and appearance enums (v7: the seat name and the fixed hero look; an old stored identity is discarded on load and never sent).
- **Layout.** Laptop 1280×720 and 1366×768 have no document or nested scroll; phone 390 wide has no horizontal overflow. Typing remains a physical-keyboard feature; never claim mobile typing.
- **Sound defaults to on.** Playback starts after the first eligible player interaction. The game remembers an explicit Sound off choice. Text remains complete with sound and video off, and reduced motion preserves the same information.

## Evidence honesty

- Check a task box only after the command ran and passed; log failures too. Do not claim tests that were not run.
- Bot simulations and Chrome automation are not human playtests, listening reviews or device tests. Do not claim Safari, Firefox, screen reader or physical phone coverage.
- Never claim publication, deployment, submission or a recorded demo. Those are owner decisions. Licence: the owner chose MIT for software and docs (2026); fonts (OFL) and media follow the root `THIRD_PARTY_NOTICES.md`.
- Keep the old `evidence/` files. Add new records under `evidence/midnight-shelter-rebuild/`.
- Game implementation code is written by Kiro CLI in bounded batches. The primary agent may edit documentation, submission text and instructions directly. Keep attribution accurate; do not describe the Kiro rebuild as Codex-written or attribute direct code changes to Kiro.
- Credits: MiniMax Design made the music, ambience, effects, stock voices, laughs, crowds, reactions and every film (including the v7 opening and seal voices, story films, ultimates, finishers and the neutral defeat film); the built-in image generator made the stills, including the 10 casting poses and the 4 empty arenas; SVG/CSS art is new Kiro code; story, spells and media bytes are retained from the legacy app as data. In-game text: `midnight-shelter-kiro/content/credits.json`; see also `midnight-shelter-kiro/CREDITS.md`.
- Before any QA run overwrites `qa/results/*.json`, copy result files that contain failures to `evidence/midnight-shelter-rebuild/raw/`.

## Release commands (from `midnight-shelter-kiro/`, port 4182)

Install dependencies only when needed. During development, select tests and browser suites using [AGENTS.md](../../AGENTS.md); run this full sequence for a frozen release candidate.

```sh
npm ci && npm run typecheck && npm test && npm run build
npm run verify:media && npm run verify:provenance
npm start        # http://127.0.0.1:4182/
MS_BASE=http://127.0.0.1:4182 npm run qa   # all configured Chrome suites, sequentially, against the running production server
```
