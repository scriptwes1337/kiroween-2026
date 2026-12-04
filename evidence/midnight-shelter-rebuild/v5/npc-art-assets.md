# v5 NPC art: Warden Rowan, Elias, Tomas, Mara (asset ingestion record)

Author: Kiro CLI. Scope: convert four delivered PNGs to WebP for the app. No engine, UI, content, docs or QA change; the 101 original media files and the v4 media are unchanged (a SHA-256 roll-up of `public/assets/*.webp` was identical before and after). No git, account or deploy action.

## Files (frozen)

| URL for the UI | File | Size | Bytes | SHA-256 |
|---|---|---|---|---|
| `/v5/npc/warden-rowan.webp` | `midnight-shelter-kiro/public/v5/npc/warden-rowan.webp` | 684 x 1024 | 127,724 | `87f2887d…75ac0` |
| `/v5/npc/elias.webp` | `…/elias.webp` | 684 x 1024 | 158,166 | `ccb6c32d…8dbf` |
| `/v5/npc/tomas.webp` | `…/tomas.webp` | 683 x 1024 | 115,456 | `bbe8b959…7fe2` |
| `/v5/npc/mara.webp` | `…/mara.webp` | 683 x 1024 | 141,724 | `cf2caedd…58c5` |

Full hashes: `npc-art-assets.sha256` (paths relative to `midnight-shelter-kiro/public`, usable with `shasum -a 256 -c` from there). Details per file (source path and SHA-256, dimensions, command, alpha statistics): `npc-art-assets.json`.

## Sources and provenance

All four under `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/`: Warden Rowan `exec-e18d0c77-3aef-4c27-8bd1-b3ca8cf48e8f.png` (SHA-256 `c2e5175a…2a8d`, 1024 x 1535), Elias `exec-3b74c032-ff0c-44e7-a092-6c8af606a050.png` (`49635ad1…3c39`, 1024 x 1535), Tomas `exec-dadac094-c15a-4d64-9152-f0dab8484e0b.png` (`c04dc959…5d16`, 1024 x 1536), Mara `exec-dcd90f15-cf4b-46a5-bb1e-08b4753b9858.png` (`dd7f66d6…1191`, 1024 x 1536). All 8-bit RGBA PNG.

Made with built-in image generation (`image_gen__imagegen`, `transparent_background: true`) as original NPC art; the existing enemy art was a style reference only. **Not MiniMax.** The source file names (`exec-<id>.png`) are image file IDs, not task IDs.

**Prompts: received.** The exact verbatim prompt texts below were received from the parent session's actual tool history (provided by root); they were not regenerated or reconstructed by me. Style references are recorded by basename only (absolute paths not verified).

### Warden Rowan (style reference `undertaker.webp`)

```text
Use case: stylized-concept. Production game character illustration, one NEW character Warden Rowan for The Midnight Shelter. Reference image is STYLE ONLY: match its painstaking dark fantasy painted realism, weathered cloth, intricate tangible medieval materials, eerie chiaroscuro, restrained oxblood/aged gold/soot palette; do NOT reproduce the monster. Subject: a living elderly male town warden, grey swept-back hair, full silver beard, deeply lined tired humane face, dark forest-green wool keeper's coat and layered worn robes, tarnished brass keys and a small warm golden lantern in one hand. Dignified and burdened, protective and approachable amid horror, not undead, no exposed bones, not a wizard attacking. Full figure from head to boots, standing slight three-quarter toward the viewer, complete silhouette with margin, detailed readable face in upper third, sensible anatomy and hands. Same premium Gothic RPG illustration finish as the reference. This character is the story guide; lantern, green clothing and old silver beard preserve his established identity. Isolated genuinely TRANSPARENT background, no floor plate, no cast backdrop, no text, no UI, no logos, no border. Single character, no alternatives or collage. Output portrait composition.
```

### Elias (style reference `clown.webp`)

```text
Use case: stylized-concept. Asset type: single production Gothic RPG NPC character cutout for The Midnight Shelter. Reference image is STYLE and former-costume connection ONLY; create the humane UNCURSED person, not a copy of the monster. Match painstaking dark-fantasy painted realism, deeply textured worn medieval fabrics, tactile brass details, subdued soot/aged gold/oxblood palette, eerie candlelit rim light. Subject: Elias, the man freed from Grinwick's curse. A living slender adult male traveling performer, long tired kind face, dark tousled hair with one grey streak, faint remnants of stage paint but NO mask and NO clown monster face, worn burgundy and soot patterned performer's coat with tarnished buttons, a small handmade paper flower in one hand. Quiet relief and disbelief rather than a grin. Human proportions, no gore, not undead. Full body head-to-boots entirely visible with margin, three-quarter front stance, readable expressive face in upper third, premium illustrated game finish, calm silhouette for dialogue portrait and cutscene overlay. Genuinely transparent background, no environment or floor, no labels, no text, no logo, no frame, no collage, just one character. Keep character human and sympathetic while matching the visual sophistication and dramatic lighting of the enemy reference.
```

### Tomas (style reference `undertaker.webp`)

```text
Use case: stylized-concept. Asset type: single production Gothic RPG NPC character cutout for The Midnight Shelter. Reference image is STYLE and former-costume connection ONLY; create the humane UNCURSED person, not a copy of the monster. Match painstaking dark-fantasy painted realism, deeply textured worn medieval fabrics, tactile brass details, subdued soot/aged gold/oxblood palette, eerie candlelit rim light. Subject: Tomas, the man freed from the Pallbearer's curse. A living middle-aged male gravedigger, lean drawn face, short greying dark hair, tired gentle eyes, a modest old black hat held respectfully against his chest rather than worn, weathered charcoal long coat with dark brown waistcoat, hands callused but anatomically normal. A small faded ribbon tied around one wrist recalls his missing daughter. Reserved grief turning to hope. Human face and proportions, NO long plague beak, NO bones or corpse skin, no gore, not undead. Full body head-to-boots entirely visible with margin, three-quarter front stance, readable expressive face in upper third, premium illustrated game finish, calm silhouette for dialogue portrait and cutscene overlay. Genuinely transparent background, no environment or floor, no labels, no text, no logo, no frame, no collage, just one character. Keep character human and sympathetic while matching the visual sophistication and dramatic lighting of the enemy reference.
```

### Mara (style reference `revenant.webp`)

```text
Use case: stylized-concept. Asset type: single production Gothic RPG NPC character cutout for The Midnight Shelter. Reference image is STYLE and former-costume connection ONLY; create the humane UNCURSED person, not a copy of the monster. Match painstaking dark-fantasy painted realism, deeply textured worn medieval fabrics, tactile brass details, subdued soot/aged gold/oxblood palette, eerie candlelit rim light. Subject: Mara, the woman freed from the Black Veil's curse. A living middle-aged female archivist, naturally lined compassionate face, dark hair streaked with silver visible under a soft black veil, dark olive and charcoal layered medieval dress and shawl, scuffed leather ledger held protectively against her chest, a brass key on a cord. Serious protective warmth, exhausted but newly hopeful. Human face with normal eyes and anatomy, no monster features, no gore, not undead. Full body head-to-boots entirely visible with margin, three-quarter front stance, readable expressive face in upper third, premium illustrated game finish, calm silhouette for dialogue portrait and cutscene overlay. Genuinely transparent background, no environment or floor, no labels, no text, no logo, no frame, no collage, just one character. Keep character human and sympathetic while matching the visual sophistication and dramatic lighting of the enemy reference.
```


## Transcoding

Per file (log with cwebp output: `raw/npc-transcode.txt`; cwebp 1.6.0):
```sh
cwebp -mt -m 6 -q 90 -alpha_q 100 -exact -resize 0 1024 -metadata none <source>.png -o midnight-shelter-kiro/public/v5/npc/<name>.webp
```
Scaled to 1024 px height (the same height as the existing enemy art, for example `public/assets/clown.webp` 683 x 1024), aspect kept, colour lossy at quality 90 (PSNR 46.1 to 46.9 dB as reported by cwebp), alpha lossless (`-alpha_q 100`, `ALPH` chunk present), RGB under transparent pixels kept (`-exact`). No crop, mask, background removal or pixel edit.

## Alpha checks (measured, source and result)

Decoded with my own PNG reader (`raw/npc-alpha-stats.mjs`; for Warden Rowan cross-checked against `cwebp -lossless` + `dwebp -pam`, identical histogram) and `dwebp -pam` for the results. Raw lines: `raw/npc-alpha-stats.jsonl`, `raw/npc-alpha-haze.txt`.

| | transparent (alpha 0) | alpha 224-254 (figure) | border pixels alpha > 16 | max border alpha | faint haze (alpha 1-16) | corners |
|---|---|---|---|---|---|---|
| Rowan source / result | 53.07 % / 52.98 % | 44.72 / 44.64 % | 0 % / 0 % | / 2 | / 1.41 % | 0,0,0,0 |
| Elias | 56.43 / 56.27 % | 39.51 / 39.36 % | 0 / 0 % | / 3 | / 2.74 % | 0,0,0,0 |
| Tomas | 57.59 / 57.50 % | 40.37 / 40.27 % | 0 / 0 % | / 12 | / 1.40 % | 0,0,0,0 |
| Mara | 55.57 / 55.47 % | 42.13 / 42.03 % | 0 / 0 % | / 7 | / 1.41 % | 0,0,0,0 |

Reading: there is **no opaque rectangular background** (all corners alpha 0, no border pixel above alpha 16, more than half of every image fully transparent). The alpha distribution of the result matches the source within 0.2 points, so the silhouette and edges are preserved through scaling.

## Limits (stated plainly)

- **The figures are not fully opaque in the source:** the body pixels sit at alpha 252-253 (about 99 % opacity; only a handful reach 255). This is how the generator delivered them, so the conversion keeps it. On a very bright or high-contrast background a faint see-through may be visible. Fixing it would be a pixel edit (alpha boost), which was out of scope.
- A faint haze (alpha 1-16) covers 1.4 to 2.7 % of each canvas and reaches the image edge (maximum border alpha 2 to 12); for Tomas and Mara this includes the warm amber glow, which looks intentional. It is not a rectangle and not opaque.
- Visual check: I looked at the Tomas source and the Mara result with my image reader (full figure, transparent surround). That is a tool check, not a human art review. Rowan and Elias were checked by the statistics only.
