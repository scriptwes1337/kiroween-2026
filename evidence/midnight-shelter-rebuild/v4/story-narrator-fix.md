# v4 story fix: one unvoiced narrator line (story-intro)

Root Kiro CLI session, 2026-12-03. The defect was found by an independent read-only Kiro story audit, relayed by the orchestrator. I applied it as the authorised fix.

## The defect

`content/story.json`, scene `story-intro`, line 20. Speaker `narrator`, **no `voice` field** (unvoiced), so it is not one of the 25 v4 story voice keys.

- It said Rowan carries **the** First Contract.
- The voiced `revenant-release` line and the ending both require burning the **original** in the Devil's clock tower.
- The two statements contradicted each other.

## The change (text only; nothing voiced)

| | Text |
|---|---|
| Old | "The notice Rowan carries is the First Contract. Every signature on it locks the clock tower, and every promise burns in a lantern above the Devil's throne." |
| New | "The notice Rowan carries is a copy of the First Contract. The Devil keeps the original in the clock tower. Every signature on it locks the tower, and every promise burns in a lantern above his throne." |

- Unchanged:
  - the adjacent voiced lines `warden-curse` and `player-{voice}-promise`;
  - every other line and voice key;
  - all 25 generated v4 recordings.
- No voiced text changed, so no speech and text sync is affected.
- I made no other story change; the optional ledger wording was left as it is.

## Content integrity (explicit, versioned; the legacy extractor was not run)

- `content/snapshot.json`:
  - `digests.story` changed from `a8387f6cc5d2fb4b` (the v4 taunt baseline) to `e1e3bbc7b934e1ed`;
  - the taunt baseline is kept under `previousDigests.v4-taunt`, and the note is extended;
  - the spells (`095f02386dc7086f`) and chapters (`09decc83c379d30f`) digests are unchanged.
- The digest was computed with the same function as `tests/content.test.ts`: the first 16 hex characters of the SHA-256 of `JSON.stringify(STORY_SCENES)`.
- Before-copies: `v4/content-before/story.before-narrator-fix.json` and `snapshot.before-narrator-fix.json`.
- Checks run (focused Node only; no build, browser or restart this turn):
  - `tests/content.test.ts`: 11/11 pass;
  - `tests/audio-director.test.ts`: 16/16 pass.
- **The running preview (bundle `index-DAcjtnMp.js`) still shows the old line** until the next root build and restart.
