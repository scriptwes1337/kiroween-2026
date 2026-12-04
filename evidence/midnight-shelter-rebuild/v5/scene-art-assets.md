# v5 scene art: journey map and dawn reunion (asset ingestion record)

Author: Kiro CLI. Scope: convert two delivered opaque PNG scenes to WebP. No other file changed; NPC files and manifests, the original media and all v4 media were not touched. No git, account or deploy action.

## Files (frozen)

| URL for the UI | File | Size | Aspect | Bytes | SHA-256 |
|---|---|---|---|---|---|
| `/v5/scenes/journey-map.webp` | `midnight-shelter-kiro/public/v5/scenes/journey-map.webp` | 1600 x 960 | 5:3 (1.667) | 290,694 | `55b9673d32521e167308f54bd90879475c97b4ed932b3a9729fbffef0734068a` |
| `/v5/scenes/dawn-reunion.webp` | `midnight-shelter-kiro/public/v5/scenes/dawn-reunion.webp` | 1600 x 901 | 16:9 (1.776) | 389,332 | `19c16022d8f3430b5ed850f8f8b2f63c11b61684f34b28ad8c85acde6bb91c82` |

`scene-art-assets.sha256` (paths relative to `midnight-shelter-kiro/public`) and `scene-art-assets.json` (all fields) hold the same facts.

## Sources and provenance

Both are under `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/`:

| Scene | Source file | Size | SHA-256 |
|---|---|---|---|
| Journey map | `exec-6001f5db-d033-4ecb-a2e8-ee22db715560.png` | 1619 x 971, no alpha, 2,874,089 B | `35b02749fb9c480844bdf4968d1428e91493bc297ffd9f2637c472e9fc492c7a` |
| Dawn reunion | `exec-2465b695-21e5-4694-b1e5-bb752eed672a.png` | 1672 x 941, no alpha, 3,224,299 B | `d4f3d09df45478fc319a2dd3858ec1f66f3f14b36b9e7929247c826e63dc924b` |

- Both were made with built-in image generation (`image_gen__imagegen`) as opaque scenes. **Not MiniMax.**
- The source file names are image file IDs, not task IDs.
- Generator setting for both: `transparent_background: false`.
- **Prompts: received.** The exact verbatim texts below come from the parent session's actual tool history (provided by root); I did not regenerate or reconstruct them.
- **References:** the journey map used none. The dawn reunion used the four original NPC source PNGs, in this order (generation identity file IDs, not task IDs; the PNGs, not the converted WebPs), all in the same folder:
  1. Warden Rowan `exec-e18d0c77-3aef-4c27-8bd1-b3ca8cf48e8f.png`
  2. Elias `exec-3b74c032-ff0c-44e7-a092-6c8af606a050.png`
  3. Tomas `exec-dadac094-c15a-4d64-9152-f0dab8484e0b.png`
  4. Mara `exec-dcd90f15-cf4b-46a5-bb1e-08b4753b9858.png`
- **Map geometry:** the render is 5:3 and its landmark placement follows the prompt's coordinates only approximately. It is an illustration, not guaranteed geometry; the UI's own node buttons and paths remain authoritative.
- **Reunion framing (tool observation, approximate):** Elias, Tomas, Nell and Mara have their faces inside the central 70 % horizontally. Warden Rowan's face is at about x 0.88 of the width, outside the central 70 % the prompt asked for; a crop narrower than the full width can cut him.

### Journey map prompt (no references)

```text
Use case: stylized-concept. Asset type: premium original Gothic RPG world map BACKGROUND ONLY for The Midnight Shelter's journey UI. Wide 5:3 landscape composition, intended canvas1000x600. High oblique bird's-eye painted miniature of haunted medieval Kiro Town, weathered illuminated manuscript mixed with tactile realistic dark fantasy environment painting, mossy stone, black pines, tarnished gold candlelights, restrained oxblood touches, smoky night haze. Place small detailed landmarks at these normalized coordinates: old town/inn roofs at x.10 y.80; abandoned fairground tent at x.215 y.40; graveyard at x.72 y.925; arched stone archive at x.62 y.27; sinister clocktower at x.944 y.52. Keep each landmark entirely within canvas margins and readable in silhouette. Quieter darker negative-space areas for UI node cards around (.095,.925),(.24,.567),(.46,.85),(.66,.48),(.86,.167). Terrain connects as a believable compact town with forest and stone terraces. Important: NO roads or dotted paths, NO characters, NO labels, NO text, NO compass letters, NO typography, NO borders, NO UI, NO icon markers, NO fake map controls; those are added by the app. Atmospheric but clear functional background, no bright central moon or giant decorative skull, avoid clutter. Full opaque illustrated background.
```

### Dawn reunion prompt (references 1-4 above)

```text
Use case: illustration-story. Production landscape16:9 ending key art for The Midnight Shelter. Input images1–4 are EXACT NPC identity references:1 elderly Warden Rowan with silver beard and brass lantern,2 Elias the freed performer holding paper flower,3 Tomas the freed gravedigger with hat,4 Mara the freed archivist holding ledger. Preserve their faces, garments and distinctive props; all are living humans, not monsters. Scene: first dawn after seven nights in Kiro Town, a weathered Gothic stone town square and clocktower behind them. In the center Tomas embraces his daughter Nell, a fully clothed school-age girl in a simple medieval wool dress, both safe and visibly relieved. Elias nearby offers a paper flower to a small gathering of living townsfolk; Mara has opened her ledger to read the rescued names; Warden Rowan lowers his lantern and watches with quiet joy. Storytelling through natural gestures, tears of relief and exhaustion, no posed character lineup. No player wizard is baked into this scene: the game handles the player's chosen identity separately. Match the sophisticated dark fantasy painted realism and tangible worn materials of the reference art, now transformed by restrained warm dawn rays through fading night mist. Old stone and faces still realistically textured, not bright cartoon style. Keep all main faces within the central70% of frame for safe viewport crops. No monsters, no gore, no text, no UI, no speech bubbles, no logos. One cohesive cinematic illustration, full opaque environment.
```

## Transcoding (cwebp 1.6.0)

```sh
cwebp -mt -m 6 -q 90 -resize 1600 0 -metadata none <source>.png -o midnight-shelter-kiro/public/v5/scenes/<name>.webp
```
Each scene is scaled to 1600 px wide with its own aspect ratio kept (height computed by cwebp: 960 and 901). It is lossy at quality 90 (cwebp PSNR 44.9 dB for the map and 44.2 dB for the reunion), with no crop, distortion, redraw or pixel edit. The map is the **actual 5:3** render; it is not forced to 16:9.

## Visual check (tool, not human)

I opened both sources and the reunion result with my image reader:

- **Map:** the carnival, the library ruin, the town, the graveyard chapel and the clock tower are all readable inside the frame, with no labels or text in the art.
- **Reunion:** the main faces (Elias with a paper flower, Tomas hugging Nell, Mara with the ledger and key, Warden Rowan with lantern and keys) are complete and inside the frame. Some crowd figures at the left, right and bottom edges are cut by the source composition itself; the conversion did not crop anything.
- This is a tool check, not a human art review; the map result was checked by dimensions and hash only.
