# Third-party notices and terms boundaries

The [MIT License](LICENSE) (Copyright (c) 2026 Midnight Shelter contributors) covers the **software** written for this project: the game code, tests, QA scripts, server, launcher and hook scripts, and the project's own documentation. It does **not** grant rights in third-party material listed below, and it does not by itself license the generated media or the authored story text. Those are described here as facts about origin and terms; **no legal review has been done**, and nothing here is legal advice. Anyone who wants to reuse the media or text beyond running and judging this project should check the terms themselves and ask the owner.

Details of who or what made each asset: [CREDITS.md](midnight-shelter-kiro/CREDITS.md) and `midnight-shelter-kiro/content/credits.json` (the in-game credits).

## Fonts (SIL Open Font License 1.1)

| Font | Copyright | Files |
|---|---|---|
| Courier Prime | 2015 The Courier Prime Project Authors | `midnight-shelter-kiro/public/fonts/courier-prime/` |
| IM Fell English | 2010 Igino Marini | `midnight-shelter-kiro/public/fonts/im-fell-english/` |

Each folder keeps its own unmodified `OFL.txt`; that text is the licence for those fonts. The project's MIT licence does not replace or relax it.

## Public-domain text sources

The typing passages are short excerpts of nineteenth-century works, normalised to printable ASCII. Source editions and dates are in [source notes](docs/TEXT-SOURCES.md) (the baseline game's source notes, kept as reference).

- Edgar Allan Poe, *The Raven* (1845). Transcription: Poe Society, Harrison edition.
- Mary Shelley, *Frankenstein* (1818 first edition). Transcription: Wikisource.
- Bram Stoker, *Dracula* (1897). Transcription: Wikisource.

The originals are old enough to be out of copyright in the usual terms; the web transcriptions are only references and no transcription text, notice or annotation was copied beyond the excerpts. The Devil's passage, story dialogue, spell incantations and character backstories are original game writing.

## npm dependencies (installed by `npm ci`, not redistributed in this repository)

Versions are pinned in `midnight-shelter-kiro/package-lock.json`. Licences below are the `license` fields read from the installed `package.json` files on 2026-12-04. Transitive dependencies (Vite's bundler and others) carry their own licences and are not listed one by one.

| Package | Version | Licence | Use |
|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | runtime, bundled into `dist/` |
| ws | 8.23.1 | MIT | runtime, duel WebSocket server |
| vite, @vitejs/plugin-react | 8.4.1, 6.3.1 | MIT | build only |
| typescript | 7.0.2 | Apache-2.0 | build and typecheck only |
| playwright | 1.65.2 | Apache-2.0 | Chrome QA scripts only (uses a locally installed Chrome) |
| @types/node, @types/react, @types/react-dom, @types/ws | see lockfile | MIT | types only |

## Generated media and terms boundary

The images, audio and video in `midnight-shelter-kiro/public/` were produced with AI generation tools and then processed (trimmed, normalised, encoded). Summary; the full list with counts and prompts' locations is in CREDITS.md and the provenance files under `evidence/midnight-shelter-rebuild/`.

- **MiniMax Design** (music, ambience, effects, spoken lines, laughs, crowd sounds, silent video clips; some through the Seed Audio and ElevenLabs Music v2 models it exposes).
- **The built-in image generation tool of the coding environment** (boss stills, painted wizard portraits, NPC and scene art).
- **Deterministic SVG and CSS code art** (customizable wizard, cards, lane, effects, interface): ours, covered by the MIT licence.

Boundaries stated plainly:

- The project owner has **not** reviewed or confirmed the commercial or redistribution terms of those generation services for this output, and does not claim to grant rights beyond what the services' terms allow. The generated source files stay in the owner's tool accounts and are not published.
- The processed media files are included so the game runs. Treat them as "all rights reserved by their respective owners and tool terms, included for running and judging the project", not as MIT-licensed content, until the owner states otherwise.
- CREDITS.md describes the spoken lines as stock catalogue voices, without voice cloning. It records no use of a real person's voice or likeness.
- Music and voice quality was checked by decoding and automatic speech recognition only; no human listening review has happened.
- Story characters and names are original to this project.
