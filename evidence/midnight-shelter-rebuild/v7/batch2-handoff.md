# v7 batch 2 handoff: media ingest and wiring (source only)

Author: Kiro CLI (this session wrote the media ingest, the code and the tests below). Not built, the 4182 preview was not restarted, and no Chrome suite ran. The preview still serves the frozen v5 bundle `index-BmiIFo_r.js`.

## What came in

- **External index (Codex documentation, not acceptance):** `ver_6164de4a10d2.json` lists 18 completed MiniMax jobs. It has 11 MiniMax H3 films and 7 Seed Audio 1.0 voices. The ASR record is `ver_5b7a9711a473.json`. The v6 film index is `ver_4554a184bf60.json`, from which only the 10 Ember films were taken.
- **Poses:** 10 PNG sources from `v6/pose-generation-record.md`, for Ember plus the four enemies, prepare and release each. The Rowan, Ash and Morrow poses stay external.
- **Replacement defeat film:** after I withheld the first defeat film, Codex ran one targeted generation (task `tsk_2c9735acb3c6`, version `ver_6b8b9591a48c`, record `ver_dc40ba8deb44.json`; see `independent-media-review.md`). I did the frame QC and the ingest below.
- **No regeneration by Kiro.** The sources stay in the MiniMax project store and the Codex image folder, read-only. The partial `/private/tmp/ms-v6b1` stage-out was not used: every file was encoded again from its source.

## Processing (script: `raw/ingest-b2.py`, per-file record: `raw/ingest-b2-record.json`)

- **Films (21 shipped):**
  - Method: lossless remux (`-c:v copy -an -map_metadata -1 -movflags +faststart`).
  - Video stream: H.264 High, 1344x768, 24 fps, one stream with no audio track.
  - Atom order is `ftyp moov free mdat`.
  - The video packet MD5 is identical to the source for 21/21 films, so no frame was re-encoded, cropped or retimed. Durations are native:
    - opening films and the replacement defeat film: 15.083 s (362 frames);
    - finishers, ultimates and intro films: 6.583 s (158 frames);
    - release films: 5.167 s (124 frames);
    - victory film: 8.0 s (192 frames).
  - A full decode reported 0 errors for each.
- **Posters (21):** one mid-action frame chosen after viewing the contact sheets, encoded with `cwebp -q 90`, 1344x768. The frame indexes are in the record.
- **Voices (7):**
  - Method: WAV PCM 16-bit 44.1 kHz stereo to AAC-LC m4a, 160 kb/s, 44.1 kHz, stereo, faststart. The channels really differ (L−R peak −3.4 to −39 dB), so stereo is kept.
  - No trim and no gain change. Durations equal the sources: 19.7, 21.2, 19.2, 5.0, 4.68, 5.68 and 5.3 s.
  - A full decode reported 0 errors.
- **Poses (10):**
  - Method: `cwebp -q 90 -alpha_q 100 -exact -resize 0 1024`, so the alpha is lossless.
  - The whole canvas is scaled to the idle sprites' 1024 px height (683–684 x 1024). Nothing is cropped.
  - Size: 128–245 KB each, matching the idle sprites (about 200 KB).
- **Manifests (new, disjoint, exact counts in `scripts/verify-media.mjs`):**
  - `v7/film-assets.sha256`: 22 files (11 films and their posters);
  - `v7/story-film-assets.sha256`: 20 files (10 films and their posters; the defeat film and poster were added last with the same commands, poster frame 212);
  - `v7/voice-assets.sha256`: 7 files;
  - `v7/pose-assets.sha256`: 10 files.

  `npm run verify:media` reports 11 manifests, 295 files, all matching; the 236 earlier files are unchanged (`raw/v7-b2-03-verify-media.txt`).

## Visual QC (contact sheets I viewed: `contact-sheets/`, canonical references on the top row)

These are my frame-sample checks of 12 to 18 evenly spaced frames per film. This is not a full-motion review.

- **opening-1:** Ember (dark skin, short curls, red robe, ember staff) and Warden Rowan both match their references. The close shot shows the Devil's horned crown behind the page. The contract shows pseudo-lettering that cannot be read.
- **opening-2:** Grinwick, the Pallbearer, the Black Veil (crown and veil) and the Devil each appear in their own location. No figure merges with another.
- **opening-3:** Ember stays consistent on the bridge and in the face close-up with the rune. The Devil appears above the stair. The film ends on a held composition at the tower door.
- **Story films from the v6 index (9 shipped):**
  - story-intro: Ember and Rowan.
  - miso-intro: Ember and Grinwick.
  - miso-release: Ember and Elias, who matches his v5 portrait. In the first shot the top of Ember's head touches the frame edge; this is native framing.
  - rattle-intro: Ember and the Pallbearer.
  - rattle-release: Ember and Tomas, who matches his portrait.
  - moth-intro: Ember and the Black Veil.
  - moth-release: Ember and Mara, who matches her portrait. The last shot shows Ember from behind.
  - devil-intro: Ember and the Devil.
  - victory: Ember, Rowan, Elias, Tomas with Nell, and Mara. The closing group shot shows Ember.
- **Withheld: the first defeat film (`ver_df4980117eed`).** Its closing tableau (frames 150 and 191, `contact-sheets/defeat-withheld-frames-150-191.jpg`) shows **two identical Black Veils**, which is a cloned enemy. In its first shot the Devil's head is cut off at the top of the frame. That file was never copied into `public/`.
- **Shipped instead: the replacement defeat film (`ver_6b8b9591a48c`, `contact-sheets/defeat-replacement-ver_6b8b9591a48c.jpg`).** I viewed 18 frames. In the clock tower the Devil holds the contract while Ember kneels, and the staff falls. Grinwick, the Pallbearer and the Black Veil appear once each beside Ember and the Devil. The last third shows the town at night: Warden Rowan with his lantern, townsfolk in the street, and a distant procession.
  - **Limits:** the "cursed Wayfarer" change is subtle. Ember keeps the same face and robe with a dark aura, and I could not see clawed hands. The townsfolk walk rather than clearly flee. The distant procession is too small to check identities.
  - **Why it is acceptable:** the scene's narration does not depend on a visible bodily change. It is the soul claim, the three neighbours re-formed, the Devil leading them into town and the neighbours scattering. The identities shown are correct and none is duplicated. It plays once and holds its last frame, which is the town with Rowan.
- **Finishers (4):** each film shows Ember and the right boss. A seal rune ignites between them (0 to about 2.3 s), the staff drives the seal into the boss (about 2.4 s), the boss falls or its chains break (about 3.6 s), and the film closes on Ember lowering the staff (about 4.8 s). The captions say only this. Nothing shows a beheading, a body splitting to the bone, or a freed person.
- **Ultimates (4):** each shows the boss's attack hitting Ember:
  - Grinwick's ribbons bind Ember, who ends on one knee;
  - the Pallbearer's bell shockwave throws Ember onto the steps;
  - the Black Veil's ledger shadows batter Ember behind a ward;
  - the Devil's burning chains pull Ember to one knee, and Ember snaps them.

  The clown ultimate has a letterbox inside its frame.
- **Poses (10):** every pose is a full silhouette with hands, staff or prop tips, hem and feet inside the canvas. Identities match the idle references, the prepare and release poses clearly differ, and the release poses reach toward the opponent: Ember's is mirrored in battle, as the idle sprite is. The revenant poses show booted feet under the dress, which the idle image does not. This is minor design drift and was accepted.

## Opening-3 tail (ASR discrepancy)

- **What the ASR tools heard:**
  - MediaKit heard "are" for "were" and spelled Wayfarer phonetically.
  - Whisper heard the line correctly but added "you" at 18.6–18.8 s.
- **What I measured:** RMS in 50 ms windows shows three energy bursts after 17.4 s: about 17.40–17.80, 17.90–18.45 and 18.50–18.90 s. These fit "bring", "dawn" and "home". After that the level falls to −64 dB by 19.0 s and stays down to the end at 19.2 s. There is no separate burst after "home", so the "you" lies inside the "home" region.
- **What I did:** the file is kept untrimmed.
- **Limits:** these are machine checks, not a human listening review.

## Code (all source; files before this batch are in `v7/source-before-b2/`)

### New files

- **`src/cinematics/v7Media.ts`** registers the delivered v7 media:
  - the story films: all 10 delivered, with the replacement defeat film (`storyFilmFor`). A `withheld` status remains, so a future film that fails QC keeps its scene's old clip;
  - the opening films;
  - `v7AudioUrl`;
  - `SEAL_VOICES`, whose text equals each chapter's `finalSeal`.
- **`src/cinematics/storyFilms.ts` was deleted.** It held the cancelled, unused 4-variant resolver with the stale "unit-tested" comment.

### Opening

- **`src/content/opening.ts`, `src/screens/Opening.tsx` and `.module.css`:** the opening is now three passages.
- **Script:** the subtitle text is word-for-word equal to `jobs[].line` (`raw/v7-b2-05-script-equality.txt`).
- **Film:** plays once, holds its last frame and is shown whole (contain).
- **Narration:**
  - one Warden line per passage, `v:v7:opening-N`, with the Warden room profile;
  - it starts when Sound is switched on during a passage;
  - pause stops it, and it does not resume mid-line.
- **Controls:** Next, Back, Skip, Space pause and the 400 ms key guard. There is no auto-advance.
- **Sound note:** a plain note says Sound must be on for narration. There is no modal.

### Story scenes

- **`src/screens/Cinematic.tsx` and `.module.css`:**
  - The Ember film plays whole (contain), once, and holds its last frame.
  - The v5 dawn painting is used only when a scene keeps an old clip, so the victory film plays from line 1.
  - The title, chapter and note moved into a header row above the art.
  - On phones the film frame uses its native 1344:768 aspect ratio.

### Final-seal recitation

- **`src/services/audio/controller.ts`:**
  - a separate seal slot: `playSeal`, `cancelSeal`, `preloadVoice` and `SEAL_LATE_MS`;
  - `status().seal`;
  - `/v7/audio/` URLs.
- **When the seal stops:**
  - It plays once; a repeat request while it loads or plays is ignored.
  - `cancelVoice()` (screen changes) does not stop it.
  - `pause()`, mute and `disable()` stop it.
  - A load that a cancel overtook never speaks.
  - While it loads or plays, reactions and barks are refused.
- **`src/services/audio/director.ts`:**
  - Your own `launch` of the final seal gives `seal` and replaces the cast bark.
  - Your own `prepare` of the final seal gives `preload`.
  - The seal is identified by its card id, or by its spell name in duel views.
  - The opponent's seal stays effects-only.
- **Wiring:**
  - `src/battle/useBattleScreen.ts` and `src/screens/DuelSlot.tsx` pass the chapter and run the new actions. Duels use the Devil seal.
  - `src/app/App.tsx` cancels the seal on any screen other than battle, finale, result, training or duel.
  - `FinaleScreen.tsx` and `DuelFinaleView.tsx` cancel it on Skip and Continue. It is not cancelled in the unmount cleanup, because StrictMode runs that cleanup at mount.
- **Caption:** `src/battle/BattleView.tsx` shows the recited words under the flying seal, so they are there with Sound off too.

### Finishers

- **`src/cinematics/manifest.ts`:**
  - `FINISHERS` now use the v7 films at their native length, marked `selfContained`, with new captions.
  - `ENEMY_ULTIMATES` holds the four registered films (`wired: false`).
- **`FinaleScreen.tsx`:** no longer adds the seal-break prefix.
- **`Finale.tsx`:** draws no circle, beam, bloom or ash over a self-contained film.
- **`Finale.module.css`:** `contain`.
- **`wizardFilms.ts`:** the `withSealPrefix` comment is updated; the function is kept but unused by the story.

### Pose registry

- **`src/ui/poseArt.ts`:** 10 entries are `delivered` and 6 are `unused`. Nothing requests an unused file.

### Voice profiles

- **`src/services/audio/voiceEffects.ts`:** the opening narration gets the Warden profile and the seal lines get the player profile.

### Checks

- `scripts/verify-media.mjs` now has 4 more required manifests with exact counts.

### Tests

- **New:** `tests/v7-batch2.test.ts`. It covers:
  - the story-film registry, including the 362-frame replacement defeat film;
  - seal text equality and seal duration;
  - the finishers: v7 path, native duration, no prefix, and captions that claim nothing the film doesn't show;
  - the ultimate registry;
  - every registered path appearing in a v7 manifest;
  - the director's seal and preload actions;
  - opponent and duel handling.
- **Added to `tests/audio.test.ts`:** 7 seal and narration controller tests.
- **Adapted:**
  - `v6-casting`: "16 pending" became "10 delivered, files exist; 6 unused, files absent".
  - `v7-batch1`: the opening is now passages.
  - `cinematics`: the v4 clips in use are death and ultimate; the 4 old boss films are still kept and recorded.
  - `v5-npc-films`: the prefix duration is relative to the v7 finisher.
- **Assertions:** none was weakened to pass. The old expectations described behaviour the owner replaced.

## Checks run (raw files in `v7/raw/`)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 (`v7-b2-01-typecheck.txt`) |
| Focused tests: audio-director, audio-voice-fx, audio, cinematics, v5-npc-films, v6-casting, v7-batch1, v7-batch2, media, content, flow | 195 tests, 195 pass, 0 fail (`v7-b2-02-focused-tests.txt`, rerun after the defeat film was added). The first run had 2 failures, the old v4-finisher and 8 s prefix expectations, which were updated as described above. |
| `npm run verify:media` | 11 manifests, 295/295 files match (`v7-b2-03-verify-media.txt`) |
| `npm run verify:provenance` | ok (`v7-b2-04-provenance.txt`) |
| Caption and script equality against the index | 7/7 equal (`v7-b2-05-script-equality.txt`) |

Not run, by instruction: the full test suite, the build, a server restart, and all Chrome suites. There was no playback check in a browser and no listening review. I have not seen a Stop hook record for this session, so no hook pass is claimed.

## Known limits and work left

- **Chrome suites that will need updating before a release pass:**
  - `qa/v4-cinematics.mjs` expects the v5 seal-film prefix (`data-segment=seal-film`) and `/v4/video/clown.mp4`;
  - opening checks may expect the old storyboard attributes (`data-shot`, `data-opening-media=storyboard`);
  - suites that walk the removed wizard screen still need the batch-1 updates.
- **Layout is unverified in a browser:**
  - 1280x720 with no scroll, and 390 wide with no horizontal overflow, for the new opening dock, the cinematic header row and the extra seal caption line;
  - letterboxing of the 1.75:1 films inside the cinematic frame.
- **Release poses use the idle anchors.** The projectile starts from the idle staff-tip anchor, not the release pose's tip. Per-pose anchors are not added.
- **Narration after pause:** a paused opening or story line does not resume mid-line (the existing rule). Its words stay on screen.
- **The seal recitation blocks reactions while it plays.** That includes the boss's death sound on the winning `won` event.
- **Batch 3:** the phase-2 power-up scene and the per-enemy ultimate engine. Wire `ENEMY_ULTIMATES` only to a real uncountered enemy-ultimate impact.
- **v6 gaps still open:** the duel HUD pace showing 0, seeded bot mistakes with a 1 s bot panic, a low-priority spoken announcement of `prepare`, and the phone dawn-ending overlay.
- **CLI stdout:** this session cannot capture its own stdout. Whoever launched it should archive the sanitized transcript next to this file.
