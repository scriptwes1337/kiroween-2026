# v6 cinematic addendum: the player's own film in the story scenes

Branch `kiro/ux-v2`. Project: `midnight-shelter-kiro/`. This addendum sits beside `v6-addendum.md` (V6-FILM-01, V6-GAP-01) and does not edit it. The V5 accepted snapshot and its counts stay as recorded.

## Chronology

1. **Plan written** (this file), before any source change. Files named in the request as `src/screens/Cinematic.*` exist only under `midnight-shelter-kiro/`.
2. **Implementation** (below, see Status). Source only. No build, restart, Chrome or full QA was run by this worker.

## Scope (owned files only)

- `src/screens/Cinematic.tsx`, `src/screens/Cinematic.module.css`
- new pure module `src/cinematics/storyFilms.ts`
- new tests `tests/v6-story-films.test.ts`
- `evidence/midnight-shelter-rebuild/v6/cinematic-handoff.md`, this addendum

Not touched: engine, Stage, audio, avatar, strip, protocol, DuelSlot, TrainingScreen, public media, manifests, pose art, root docs, hooks.

## Requirements

| ID | Requirement |
|---|---|
| CIN-01 | 40 planned films: 4 painted presets (`ember rowan ash morrow`) x 10 scenes (`story-intro miso-intro miso-release rattle-intro rattle-release moth-intro moth-release devil-intro victory defeat`), at `/v6/story/{preset}-{scene}.mp4` and `.webp`. |
| CIN-02 | Each entry has an explicit status, `pending` or `delivered`. All start `pending`, because no `public/v6/story` file exists in this tree. Root flips an entry only after the file exists and the final manifest is verified. A test requires that every `delivered` entry has both files on disk. |
| CIN-03 | The preset comes only from the explicit `avatarMode === 'painted'` and `portrait` (same rule as `resolveAvatar`). No gender, pronoun, voice or name inference. |
| CIN-04 | Fallback: custom wizard, a pending entry, or an unknown scene uses the existing ten v4/v5 videos exactly as before (including the V5 staged dawn painting for `victory`). Production never requests a path whose status is not `delivered`. |
| CIN-05 | A delivered clip plays once, with no `loop`, and holds its last frame. Line steps do not restart or advance it. Pause, Back, Space, Enter guard, Esc skip and the dock focus are unchanged. Reduced motion shows the poster. A video error shows the same preset's poster; a poster error falls back to the legacy clip. |
| CIN-06 | A delivered `victory` film runs through all dialogue. The V5 staged painting is used only on the legacy path. |
| CIN-07 | A custom wizard sees a plain note: the film shows the neutral Wayfarer and the live custom portrait appears beside it. Nothing claims the custom look is inside the film. A pending preset claims nothing. |
| CIN-08 | Layout: scene title, chapter and note move to a header band above the art (all widths), so they never cover actors. Laptop 1280x720 keeps no scroll and the bottom dialogue dock. Phone 390 keeps normal document flow, no horizontal overflow and a 16:9 frame (no stretch). One semantic `h1`; the note is not a live region. |
| CIN-09 | The 25 story voices, line text and speakers are unchanged. |

## Needs a real browser (not run by this worker)

Laptop 1280x720 no scroll; phone 390 no horizontal overflow and header clear of the art; custom-wizard note fits; hold-last-frame on a real delivered clip; reduced-motion poster; the dawn ending on 390.

## Status

See `evidence/midnight-shelter-rebuild/v6/cinematic-handoff.md` for what was done and verified.
