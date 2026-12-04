# Credits: The Midnight Shelter (rebuild)

This file says who or what made each part. The in-app Credits screen draws on `content/credits.json`; this document also records later additive media. Nothing here is a claim of legal clearance, human review or release approval. Licence: the owner chose **MIT** (2026, Midnight Shelter contributors) for the software and documentation (`package.json`; root `LICENSE`). Fonts stay under the SIL OFL, and the generated and retained media have their own scope, described in the repository root's `THIRD_PARTY_NOTICES.md`. Not every file is MIT.

## Code

All code in `midnight-shelter-kiro/` (engine, flow, screens, audio controller, server, tests, QA scripts, tooling) was written by **Kiro CLI** for this rebuild, in several coordinated sessions (engine and integration, UI, duel server, QA and audio); Codex orchestrated those sessions and independently reviewed evidence and screenshots. The primary Codex agent also authored documentation updates under the owner-approved workflow; it did not write game implementation code. It does not import or copy the legacy app's engine, UI, CSS, audio-controller or network code (`npm run verify:provenance` checks this).

## What was kept from the legacy app (`../midnight-shelter/`, commit `0f3ffa3`)

Kept **as data and media bytes only**:

- Authored text, extracted once into `content/*.json` by `tools/extract-legacy-content.mjs`: the 30 spell cards, the story scenes and dialogue, the character backstories, the Gothic passages and the voice and video key lists. The baseline project's own README attributes its screenplay, art direction and media integration mostly to Codex and its engine, spec and test work to Kiro CLI. The rebuild only reuses the resulting text.
- 101 media files copied byte for byte into `public/` (22 images, 54 audio files, 20 video and poster files, 5 font files). `npm run verify:media` checks every file against `../evidence/midnight-shelter-rebuild/media-manifest.sha256`. The rebuild never re-encodes, regenerates or edits them.

## Media: who generated what

**MiniMax Design** generated:

- **Music, ambience and sound effects** (12 recordings: `menu`, `clown`, `undertaker`, `revenant`, `ambience`, `cast`, `hit`, `counter`, `curse`, `ultimate`, `victory`, `defeat`) with its ElevenLabs Music v2 instrumental capability. The baseline then trimmed, loop-blended and loudness-normalized them.
- **The Devil's score** (`devil.m4a`), also ElevenLabs Music v2 through MiniMax Design.
- **35 spoken lines** (MiniMax Speech-2.8-HD stock catalog voices, no voice cloning) for Warden Rowan, Elias/Grinwick, Tomas/the Pallbearer, Mara/the Black Veil, the Devil and the player's two voices (Ember and Ash).
- **4 fictional villain laughs** and **2 ending crowd atmospheres** (`celebration`, `town-screams`) with Seed Audio 1.0.
- **10 silent videos** (MiniMax H3, 16:9) for the prologue, four entrances, three releases, the dawn and the soul-taken ending. The baseline encoded them to H.264 (1280 px wide) and cut the poster frames.

Provenance records in the baseline evidence: `../evidence/midnight-shelter/minimax-audio-manifest.json`, `minimax-audio-prompts.json`, `campaign-audio-manifest.json`, `campaign-video-manifest.json`. The generated source files remain in MiniMax Design; only the processed game files are bundled.

**Built-in image generation tool** (not MiniMax) made the original stills in `public/assets/`: the four boss portraits and their panic variants (Grinwick `clown`, the Pallbearer `undertaker`, the Black Veil `revenant`, the Devil `devil`), as the baseline's `ASSETS.md`, `CAMPAIGN-ASSETS.md` and `../evidence/midnight-shelter/horror-art-prompts.json` and `campaign-extra-media.json` describe. The same folder also holds earlier animal-shelter stills, cat/dog familiar art and accessory cutouts from previous iterations (`miso`, `rattle`, `moth`, `mailroom`, `archive`, `reception`, `hat`, `lantern`, `crown`, `familiar-cat-v2*`). Those are preserved byte for byte but are **not used** by the rebuild. The baseline documents their origin; the rebuild did not re-verify the generation method of each earlier file. The video poster images (`public/video/*.webp`) are frames taken from the MiniMax videos.

### Additive media after the baseline (v3–v7). The 101 originals above are unchanged.

All of these sit under new paths, each with its own SHA-256 manifest. `npm run verify:media` checks **13 disjoint manifests, 301 files** in `public/` and `dist/`.

- **v3 (22 files, `media-additions.sha256`):**
  - 12 painted player-wizard portraits (Ember, Rowan, Ash and Morrow, each with a stress image and a thumbnail), from the **built-in image generation tool**;
  - 10 attack/hit sound effects (`audio/sfx/`), from **MiniMax Design** music generation (ElevenLabs Music v2, instrumental).
  - Provenance: `media-additions-provenance.json`.
- **v4 video (12 files, `v4/finisher-assets.sha256`):** 4 boss finishers, the death clip and the Soulfire ultimate, with posters. Made with **MiniMax H3** (silent), then retimed. Prompts and task IDs are in `v4/finisher-assets.json`.
- **v4 audio (79 files, `media-voices-v4.sha256`):** 25 regenerated story lines (`audio/voices-v4/`) and 54 nonverbal battle reactions (`audio/reactions-v4/`), made with **MiniMax Design** speech generation using the **Seed Audio 1.0** model. Provenance is in `media-voices-v4-provenance.json`. Checks were machine decoding and ASR only; **no human listening approval**.
- **v5 NPC art (4 files, `v5/npc-art-assets.sha256`):** Warden Rowan, plus the freed Elias, Tomas and Mara. Made with the **built-in image generation tool**, not MiniMax; full prompts are in `v5/npc-art-assets.md`.
- **v5 scene art (2 files, `v5/scene-art-assets.sha256`):** the journey map and the dawn reunion painting. **Built-in image generation tool**; prompts are in `v5/scene-art-assets.md`.
- **v5 player-wizard films (16 files, `v5/wizard-video-assets.sha256`):** one ultimate and one seal-break film for each painted preset, with posters.
  - Made with **MiniMax H3** (reference-guided by the v3 portraits). The sources were 1344×768 and 4.46 s; they were retimed and scaled to 1280×720, 3.0 s, 72 frames, silent.
  - Caveats are recorded in `v5/wizard-video-assets.md`: the Morrow seal face reads younger, and the Rowan seal film shows a rune carving, not a ground strike.
  - Historically, a custom (drawn) wizard did not get a baked film. v7 removes customization and uses only the fixed Ember Wayfarer; other presets and their old files remain preserved.

### v7 additions (65 files; six additional manifests)

- **10 prepare/release poses**, Ember and the four enemies: built-in image generation, integrated additively under `public/v6/poses/`. [Pose manifest](../evidence/midnight-shelter-rebuild/v7/pose-assets.sha256); [generation record](../evidence/midnight-shelter-rebuild/v6/pose-generation-record.md).
- **22 opening/ultimate/finisher files** (11 MiniMax films and 11 posters): [film manifest](../evidence/midnight-shelter-rebuild/v7/film-assets.sha256).
- **7 voice files**, three opening narrations and four seal recitations: MiniMax Design stock speech voices; [voice manifest](../evidence/midnight-shelter-rebuild/v7/voice-assets.sha256).
- **Tutorial narration** by MiniMax Design using Seed Audio 1.0, with Warden Rowan’s opening voice as the reference. [Audio manifest](../evidence/midnight-shelter-rebuild/v7/tutorial-voice-assets.sha256) and [recording provenance](../evidence/midnight-shelter-rebuild/v7/tutorial-voice-provenance.json).
- **20 fixed-Wayfarer story files**, ten MiniMax films and posters, including the corrected town-fall ending: [story-film manifest](../evidence/midnight-shelter-rebuild/v7/story-film-assets.sha256). Superseded or rejected external generations are not shipped as these assets.
- **4 empty battle arenas:** built-in OpenAI image generation, not MiniMax. [Exact prompts and source handoff](../evidence/midnight-shelter-rebuild/v7/empty-arena-source-handoff.md), [arena provenance](../evidence/midnight-shelter-rebuild/v7/arena-assets.json).
- **2 neutral defeat files:** one MiniMax film and its poster, showing the physical Wayfarer without a boss, used by non-Devil chapter losses and sealed duel endings. [Provenance](../evidence/midnight-shelter-rebuild/v7/neutral-defeat-assets.json).

Kiro CLI selected and integrated these assets, wrote runtime integration and checks, and preserved the earlier 236 files unchanged. External generation and independent visual review were orchestrated by Codex. Source/prompt references and actual generation records accompany the [batch 2 handoff](../evidence/midnight-shelter-rebuild/v7/batch2-handoff.md). No human listening approval is claimed.

The voice-only reverb is generated at runtime by Web Audio; the effect does not rewrite shipped audio files.

**Deterministic code art** (SVG and CSS, new in this rebuild, written by Kiro CLI): the historical drawn human wizard and panic-face fallback (the current protagonist is painted and fixed), the original Warden Rowan SVG (kept as the fallback for the v5 painting), spell cards, stars, lane, packets, curse and impact effects, and the interface. These are not generated images and not MiniMax output.

## Text

- Edgar Allan Poe, *The Raven* (1845), Mary Shelley, *Frankenstein* (1818) and Bram Stoker, *Dracula* (1897): public-domain excerpts, normalized to ASCII. Sources and edition notes: the baseline's `TEXT-SOURCES.md`.
- The Devil's passage, all story dialogue, spell incantations and character backstories are original game writing from the baseline project.

## Fonts

**Courier Prime** (Copyright 2015 The Courier Prime Project Authors) and **IM Fell English** (Copyright 2010 Igino Marini), both under the **SIL Open Font License 1.1**. The licence texts ship next to the fonts in `public/fonts/*/OFL.txt`.

## Honest limits

Not done and not claimed: any human playtest or comprehension study, any listening or mix review of the audio, Safari, Firefox, screen-reader or physical-phone testing, Internet multiplayer testing, public release or legal review. Decoding and signal checks in Chrome are technical checks, not subjective approval. Publishing or submitting is the owner's decision.
