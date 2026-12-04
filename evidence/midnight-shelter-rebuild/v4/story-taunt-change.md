# v4 story change: the Devil's taunt (one line)

Root Kiro CLI session, 2026-12-03. The orchestrator relayed the user's authorisation as a Souls-tone coherence fix within the user's story refinement.

## What changed

The only changed file is `content/story.json`, scene `devil-intro`, the first line (speaker `devil`, voice key **`devil-taunt`**, unchanged). No other scene, line, voice key, chapter or UI text changed.

| | Text |
|---|---|
| Old (v3) | "You call them curses. I call them agreements. At one hundred and twenty words a minute, let us see what your soul is worth." |
| **New (v4)** | **"You call them curses. I call them agreements. You freed three names from my ledger. Now I will write yours."** |

The new line is 20 words. It is original writing.

## Why

- The old second half was a spoken game metric ("one hundred and twenty words a minute"). It broke the mournful dark-fantasy tone and sounded like a menu.
- The new half ties the threat to the story:
  - the player freed Elias, Tomas and Mara, whose names were in Mara's ledger;
  - the loss ending already says "The Devil adds your name to the ledger".
- The opening contrast ("You call them curses. I call them agreements.") is kept.
- The pace stays honest where the player needs it, and is unchanged: the scene header "Final chapter · The clock tower · Rival 120 WPM", the briefing, the Practice tile, and the HUD's base and per-phase pace.

## Voice status: PENDING

- The existing file `public/audio/voices/devil-taunt.m4a` is one of the 101 immutable originals and still speaks the **old** line. It is not replaced or edited.
- **Text and speech are out of sync until the media owner delivers the regenerated v4 `devil-taunt` clip** with the new text and maps it. No sync is claimed until then.
- The completed v4 Devil preview job used the old line. It is an actor and tone anchor only, outside production. The new clip replaces it.
- In v3, `devil-taunt` was also the Devil's memory-ward bark in battle (`src/services/audio/director.ts`). The media owner's current, in-progress v4 audio source no longer references it (checked with `rg` at the time of writing), in line with v4's nonverbal battle voice.

## Snapshot (explicit, versioned; the legacy extractor was not run)

- `content/snapshot.json`:
  - `digests.story` `b1e8dd45e4ad9551` → `a8387f6cc5d2fb4b`;
  - the v3 digests are kept under `previousDigests.v3`, and the note is extended;
  - spells (`095f02386dc7086f`) and chapters (`09decc83c379d30f`) are unchanged.
- The new digest was computed with the same function as `tests/content.test.ts`: the first 16 hex characters of the SHA-256 of `JSON.stringify(STORY_SCENES)`.
- Before-copies of both files: `v4/content-before/story.json` and `v4/content-before/snapshot.json`.
- Checks run (focused only; no full suite, build or browser while other owners are writing):
  - `node --experimental-strip-types --test tests/content.test.ts`: 11/11 pass.
  - `tests/audio-director.test.ts`: 16/16 pass at this moment. That file is media-owned and in progress.
- The 39-voice assertion in `tests/content.test.ts` and any voice manifest digest stay **PENDING** until the media owner freezes (`v4-addendum.md` §6.3).
