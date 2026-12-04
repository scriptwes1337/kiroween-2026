# v6 story media plan: the player inside the 10 story cutscenes

Date: 2026-12-03. Author: Kiro CLI. Status: **plan only.** I ran no generation. Root approves this plan and the gaps below, then runs the 40 MiniMax H3 jobs. Full data: [story-media-plan.json](story-media-plan.json).

## Rules

- **Model:** MiniMax H3, reference mode, 16:9, `audio false`, 768p. Every job uses the player preset portrait as `@图片1`.
- **Audio:** the films are silent. I add no new spoken text, music or audio. The 25 existing v4 story voices are reused unchanged: the 21 fixed keys plus `player-{voice}-promise`, `-defy` and `-death` for Ember and Ash.
- **Lip-sync:** player lines follow the voice setting (`ember` or `ash`), not the portrait preset. The films therefore must not show the player mouthing words.
- **Output paths:** new files only, at `public/v6/story/{preset}-{scene}.mp4` and `.webp`.
- **Encoding:** H.264, yuv420p, 24 fps. The 1344x768 source is centre-cropped to 1344x756 and scaled to 1280x720. Faststart, no audio stream.
- **Duration:** keep the actual source duration. Do not retime unless root says so. Each film is finite; the runtime owner holds its last frame.

## Player presets (painted art only; this never describes or infers the user)

| Preset | Visual presentation | Costume and staff |
|---|---|---|
| ember | androgynous: short dark coily hair with small clips, strong jaw, small earrings, deep brown skin; not clearly masculine or feminine | oxblood layered robe with gold sun/moon embroidery, star pendant, twisted iron staff with an amber crown |
| rowan | feminine-presenting adult: dark hair in a low bun with loose strands | charcoal hooded layered robe, blue under-layer, leather satchel, twisted wood staff with a clear crystal |
| ash | masculine-presenting older adult: grey hair in a ponytail, short grey beard | black hooded robe with gold embroidery, book at the hip, crook staff with a hanging lantern |
| morrow | feminine-presenting older adult: dark wavy shoulder-length hair with a grey streak | purple layered robe with gold trim, chains with a star medallion, cloth-wrapped staff with an amethyst |

The "rowan" preset and Warden Rowan are two different people. Prompts must name them apart. Morrow drifted in face in v5, so check her resemblance closely. A custom SVG wizard cannot be matched by any film; root plans an honest neutral fallback.

## Scenes

| Scene | Voice keys (unchanged) | On screen with the player | References (+ wizard-{preset}) | Request | v1 film |
|---|---|---|---|---|---|
| `story-intro` | warden-warning, warden-curse, player-{voice}-promise | Night street outside the Shelter. Warden Rowan (elderly, silver beard, lantern) greets the arriving player wizard and holds up the copied First Contract notice; the clock tower looms behind. The player studies it and grips the staff in resolve (the promise line). | npc-warden-rowan; backdrop-story-intro-town-night | 6 s | town-night 8.0 s |
| `miso-intro` | clown-taunt, clown-memory | Cursed carnival. Grinwick looms and taunts the player; a flicker of paper flowers and children's memory crosses his face. The player stands their ground, staff raised. No fight yet. | boss-clown-grinwick; backdrop-miso-intro-clown-intro | 6 s | clown-intro 6.583333 s |
| `miso-release` | clown-release, warden-clown | The paint and curse fall away; Elias, human again, kneels; the player lowers the staff and helps him up; a lamp relights. Warden is voice-only here (heard, not required on screen). | npc-elias-freed; backdrop-miso-release-clown-release | 5 s | clown-release 5.166667 s |
| `rattle-intro` | undertaker-taunt, undertaker-memory, player-{voice}-defy | Graveyard under the funeral bell. The Pallbearer stands at an open grave; the player faces him and plants the staff in defiance. | boss-undertaker-pallbearer; backdrop-rattle-intro-undertaker-intro | 6 s | undertaker-intro 6.583333 s |
| `rattle-release` | undertaker-release, warden-undertaker | The bell stops. Tomas, human, sets down the shovel; the player rests a hand on his shoulder as he looks toward town for his daughter. Nell does not appear yet. | npc-tomas-freed; backdrop-rattle-release-undertaker-release | 5 s | undertaker-release 5.166667 s |
| `moth-intro` | revenant-taunt, revenant-memory | Forbidden library. The Black Veil opens her ledger toward the player; candles and shelves; the player steps forward with the staff alight. | boss-revenant-black-veil; backdrop-moth-intro-revenant-intro | 6 s | revenant-intro 6.583333 s |
| `moth-release` | revenant-release, warden-revenant | Mara, human, closes the ledger and points the player toward the clock tower; library doors unlock behind them. | npc-mara-freed; backdrop-moth-release-revenant-release | 5 s | revenant-release 5.166667 s |
| `devil-intro` | devil-taunt | Clock tower throne room. Three promise lanterns burn above the throne; the Devil rises with the First Contract; the player enters and readies the staff. | boss-devil; backdrop-devil-intro-devil-intro | 6 s | devil-intro 6.583333 s |
| `victory` | devil-break, warden-dawn | Dawn in the town square. The player stands among the freed: Tomas embraces Nell, Elias gives paper flowers, Mara reads the ledger, Warden Rowan lifts his lantern to the sun. Living humans only, no Devil on screen (devil-break is voice-only). | npc-warden-rowan, npc-elias-freed, npc-tomas-freed, npc-mara-freed, scene-dawn-reunion-group-nell; backdrop-victory-town-dawn | 8 s | town-dawn 8.0 s |
| `defeat` | player-{voice}-death, devil-soul, devil-march | The player collapses to their knees; a pale soul-light is drawn from the chest into the Devil's ledger (no blood, no wound, no gore); the three lanterns flare; the restored servants rise behind him. Tragic, not graphic. Tip: the player's body stays whole and is shown falling or slumped, never mutilated. | boss-devil (optional: boss-clown-grinwick, boss-undertaker-pallbearer, boss-revenant-black-veil); backdrop-defeat-soul-taken | 8 s | soul-taken 10.125 s |

The 8 s endings:

- **`victory`:** the narration has three beats in sequence (the lanterns fly free, Tomas finds Nell, then Elias's flowers and Mara's ledger), followed by the Warden greeting the sun. The v1 film is 8 s.
- **`defeat`:** two beats, the soul claim and then the rebinding and march. The v1 film is 10.1 s. It shows a tragic soul-light and a collapse, with no blood, wound or gore.

The other scenes request 5–6 s, close to the v1 lengths (releases 5.17 s, intros 6.58 s). On v5 evidence, H3 may return longer than requested.

## Films (40)

Each of the 4 presets (ember, rowan, ash, morrow) gets all 10 scenes, named `{preset}-{scene}`. For example: `ember-story-intro`, `rowan-victory`, `morrow-defeat`.

## External references (copied byte-identically into the MiniMax project input)

| Reference ID | External path | Source | SHA256 |
|---|---|---|---|
| wizard-ember | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-wizard-ember.webp` | `midnight-shelter-kiro/public/assets/wizard/ember.webp` | `5f8a796c062faaaceb328bc6b4ce9df6367f852f61c2528920c7bfe94d88e2d4` |
| wizard-rowan | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-wizard-rowan.webp` | `midnight-shelter-kiro/public/assets/wizard/rowan.webp` | `10e41ec268f926181f832ed24db252517930f75e734277b6a53066aa8a7ebb00` |
| wizard-ash | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-wizard-ash.webp` | `midnight-shelter-kiro/public/assets/wizard/ash.webp` | `32c1c1c00b14897cdcadd5d57c3970c82846ab8c7f0659ff84c32796a5ec3616` |
| wizard-morrow | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-wizard-morrow.webp` | `midnight-shelter-kiro/public/assets/wizard/morrow.webp` | `d407189e0bb8745c77d1b085cf9ff3ba0470e93dc4b6b1759c99804cecc55e2b` |
| npc-warden-rowan | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-npc-warden-rowan.webp` | `midnight-shelter-kiro/public/v5/npc/warden-rowan.webp` | `87f2887d037f4f4159cfdf5d2ff1f7e1317e58bf65e2ac50186a15535bf75ac0` |
| npc-elias-freed | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-npc-elias-freed.webp` | `midnight-shelter-kiro/public/v5/npc/elias.webp` | `ccb6c32ddd4928aae02faeab10b5270441d94495df95ec440517e3ae84b38dbf` |
| npc-tomas-freed | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-npc-tomas-freed.webp` | `midnight-shelter-kiro/public/v5/npc/tomas.webp` | `bbe8b959c6c057696cf50cc66a5a378754822d2ae2ca4f779693a2964eb97fe2` |
| npc-mara-freed | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-npc-mara-freed.webp` | `midnight-shelter-kiro/public/v5/npc/mara.webp` | `cf2caedd8928ae202a077e410bc43b34152d0989db27c681ae639ce8936058c5` |
| boss-clown-grinwick | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-boss-clown-grinwick.webp` | `midnight-shelter-kiro/public/assets/clown.webp` | `9c683225a51ec548ed072b7678e5f68e49a0a46779e9415629a5124121039dbc` |
| boss-undertaker-pallbearer | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-boss-undertaker-pallbearer.webp` | `midnight-shelter-kiro/public/assets/undertaker.webp` | `2079767bc4dbf2384badc060d4c2145a3809e6c4e6dd81301103f967d6081642` |
| boss-revenant-black-veil | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-boss-revenant-black-veil.webp` | `midnight-shelter-kiro/public/assets/revenant.webp` | `e95d2bea027dc66161ed8038deed745b97893d0fec932e9a8619f702b8cb6bf8` |
| boss-devil | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-boss-devil.webp` | `midnight-shelter-kiro/public/assets/devil.webp` | `a862865bf968697d5e327d0122253bafd4f370bb92cb24b13ca69ffb6db47f75` |
| scene-dawn-reunion-group-nell | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-scene-dawn-reunion-group-nell.webp` | `midnight-shelter-kiro/public/v5/scenes/dawn-reunion.webp` | `19c16022d8f3430b5ed850f8f8b2f63c11b61684f34b28ad8c85acde6bb91c82` |
| backdrop-story-intro-town-night | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-story-intro-town-night.webp` | `midnight-shelter-kiro/public/video/town-night.webp` | `0f75fcbbae77fd77305dd00ee0b84ab667ad99b8a68cb789754d44ae651ff9c1` |
| backdrop-miso-intro-clown-intro | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-miso-intro-clown-intro.webp` | `midnight-shelter-kiro/public/video/clown-intro.webp` | `90e522addee88d926b67c93f430948128b33f8b7c775b65a79759ca08577cef0` |
| backdrop-miso-release-clown-release | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-miso-release-clown-release.webp` | `midnight-shelter-kiro/public/video/clown-release.webp` | `ce61d899853d00a6759cc15f12e4b728b3697ddae469d9bbc238e5878c790760` |
| backdrop-rattle-intro-undertaker-intro | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-rattle-intro-undertaker-intro.webp` | `midnight-shelter-kiro/public/video/undertaker-intro.webp` | `902ef6badb32fffa3fbe92e8a7f1df91d839d00b8d9b77f4c8c59d353bc332ed` |
| backdrop-rattle-release-undertaker-release | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-rattle-release-undertaker-release.webp` | `midnight-shelter-kiro/public/video/undertaker-release.webp` | `c19f0f9aec219e4d78660546639c3dfd2d9a0e3979d3e8107cdf2329253a6a7a` |
| backdrop-moth-intro-revenant-intro | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-moth-intro-revenant-intro.webp` | `midnight-shelter-kiro/public/video/revenant-intro.webp` | `bdfc9978a02a8bc858ef5fde2d299e4f9fef46846b925921edb3639ad4411c0b` |
| backdrop-moth-release-revenant-release | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-moth-release-revenant-release.webp` | `midnight-shelter-kiro/public/video/revenant-release.webp` | `8b81013a0d0e3e0351485ac2de92c86541de4ec2c20fefab1db99d552901968d` |
| backdrop-devil-intro-devil-intro | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-devil-intro-devil-intro.webp` | `midnight-shelter-kiro/public/video/devil-intro.webp` | `376f34b063b540d345f7b789d7978a9d61711fa16e373fa1e0b3527d1ed8eaf4` |
| backdrop-victory-town-dawn | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-victory-town-dawn.webp` | `midnight-shelter-kiro/public/video/town-dawn.webp` | `8b87019622370d85f0b22550318b58ffd171cba15251c73a031ad73959bcfebf` |
| backdrop-defeat-soul-taken | `/Users/wellesley/Movies/Hub/Projects/Untitled Project/input/midnight-v6-backdrop-defeat-soul-taken.webp` | `midnight-shelter-kiro/public/video/soul-taken.webp` | `64f28744e4f2c9aeda9e76913a659b173ff354ca7dfb842d6757a160657b8c11` |

For all 23, the source hash was the same before and after the copy, and the destination hash matches. None of the destinations existed beforehand, so nothing was overwritten. I touched no `.hilo`, config or account file.

## Gaps for root to decide

- **Nell has no standalone identity reference.** She exists only inside the composite v5/scenes/dawn-reunion.webp (hugging Tomas). Use that composite for the victory scene only; do not present it as an isolated Nell reference. If root wants a consistent Nell, an approved standalone reference is needed first.
- **Townsfolk, children and the town crowd have no references.** Generic background figures are allowed. They must not be presented as named characters.
- **No reference shows the cursed-to-human transition.** Release scenes reference the freed NPC art plus the v1 release poster as environment. If root wants the monster visibly turning human on screen, the boss still must be added as a fourth reference; whether H3 can do that change from two identity references is untested.
- **The H3 reference-image limit and the effect of 5-7 references are unverified here.** The victory scene uses 7 references (wizard, 4 NPCs, reunion composite, backdrop). If H3 caps references, drop the separate NPC refs and keep wizard + reunion composite + backdrop.
- **Presentation coverage.** Clearly masculine-presenting: ash. Clearly feminine-presenting: rowan, morrow. Androgynous: ember. This describes the painted art only and never the user. A custom SVG wizard cannot be matched by any film; root plans an honest neutral fallback.
- **Backdrop posters were not re-inspected in this pass.** They are the poster frames of the 10 existing v1 films (1280x732) and may contain bosses or figures; they serve as environment and style continuity only.
- **Voice and preset are independent.** Player lines use player-{voice} (ember|ash) over any preset, so films must not show the player lip-syncing words. Use closed-mouth or reaction framing.

## Existing media

I checked all 236 files read-only after the copies, and all are OK: 101 original, 22 v3, 12 v4 video, 79 v4 voices, 4 v5 NPC, 2 v5 scenes and 16 v5 wizard videos. The only repo writes were this file and the JSON.
