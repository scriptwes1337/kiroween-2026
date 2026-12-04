# Empty battle-arena source handoff

Authorship: Codex external image-generation orchestration and documentation. Repository media conversion, copying and code wiring remain Kiro's responsibility.

Problem verified by direct image inspection: the old `public/video/{clown,undertaker,revenant,devil}-intro.webp` backdrops contain baked-in old enemies. `BattleView.tsx` uses them beneath the live canonical sprites, causing duplicate and inconsistent characters. The new images remove those actors while preserving each environment. These are **built-in OpenAI image_gen edits**, not MiniMax video frames. All four generated outputs were inspected: no people or enemies are visible. They remain outside the repository until Kiro ingests them.

Intended new paths: `public/v7/arenas/{clown,undertaker,revenant,devil}.webp`. Preserve the old files byte-identically, use new manifest/provenance records, and route Story/Practice/tutorial/private Duel arena backgrounds appropriately. Inspect reduced-size output and keep aspect ratio; no need to crop or regenerate. Do not ship the old named enemy as a background in a private wizard duel.

## clown

- Generated source: `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/exec-2ccfbd61-255d-4644-97ff-11c8ae03c8ff.png`
- Edit target: `/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public/video/clown-intro.webp`
- `transparent_background: false`; full opaque environment.
- Inspection: empty environment; original room/stage/graveyard architecture retained.

Exact prompt:

```text
Use case: precise-object-edit. Asset type: EMPTY Gothic game battle arena background, landscape. Input image: the exact EDIT TARGET, preserve the environment, camera position, architecture, perspective, furniture, lighting and material texture. Primary request: REMOVE EVERY character, human, monster, figure, body, face and character silhouette from this scene, especially the old clown on the stage. Seamlessly reconstruct the floor, stage, lectern, throne or wall that was behind each figure. This must be an entirely unoccupied place, not a new monster design. Keep the same rich, cinematic Gothic atmosphere and spatial composition. Preserve environmental props such as candles, bells, books, gears, curtains and stonework. No readable text, logos, UI, watermark, people, creatures, faces in shadows, statues shaped like people, replacements, magic attacks or new objects. Keep the intended scene intact; only remove the figures and fill their former areas naturally. Full opaque background, no transparency.
```

## undertaker

- Generated source: `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/exec-b9713457-2831-470b-90e3-bc34a4630efa.png`
- Edit target: `/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public/video/undertaker-intro.webp`
- `transparent_background: false`; full opaque environment.
- Inspection: empty environment; original room/stage/graveyard architecture retained.

Exact prompt:

```text
Use case: precise-object-edit. Asset type: EMPTY Gothic game battle arena background, landscape. Input image: the exact EDIT TARGET, preserve the environment, camera position, architecture, perspective, furniture, lighting and material texture. Primary request: REMOVE EVERY character, human, monster, figure, body, face and character silhouette from this scene, especially the old grave-digging person in the middle. Seamlessly reconstruct the floor, stage, lectern, throne or wall that was behind each figure. This must be an entirely unoccupied place, not a new monster design. Keep the same rich, cinematic Gothic atmosphere and spatial composition. Preserve environmental props such as candles, bells, books, gears, curtains and stonework. No readable text, logos, UI, watermark, people, creatures, faces in shadows, statues shaped like people, replacements, magic attacks or new objects. Keep the intended scene intact; only remove the figures and fill their former areas naturally. Full opaque background, no transparency.
```

## revenant

- Generated source: `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/exec-a2152b22-e1e3-4b20-9f34-79c39c93797f.png`
- Edit target: `/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public/video/revenant-intro.webp`
- `transparent_background: false`; full opaque environment.
- Inspection: empty environment; original room/stage/graveyard architecture retained.

Exact prompt:

```text
Use case: precise-object-edit. Asset type: EMPTY Gothic game battle arena background, landscape. Input image: the exact EDIT TARGET, preserve the environment, camera position, architecture, perspective, furniture, lighting and material texture. Primary request: REMOVE EVERY character, human, monster, figure, body, face and character silhouette from this scene, especially the old hooded woman behind the lectern. Seamlessly reconstruct the floor, stage, lectern, throne or wall that was behind each figure. This must be an entirely unoccupied place, not a new monster design. Keep the same rich, cinematic Gothic atmosphere and spatial composition. Preserve environmental props such as candles, bells, books, gears, curtains and stonework. No readable text, logos, UI, watermark, people, creatures, faces in shadows, statues shaped like people, replacements, magic attacks or new objects. Keep the intended scene intact; only remove the figures and fill their former areas naturally. Full opaque background, no transparency.
```

## devil

- Generated source: `/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62/exec-284939e9-a72d-487f-b99b-eca8f603cf23.png`
- Edit target: `/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/public/video/devil-intro.webp`
- `transparent_background: false`; full opaque environment.
- Inspection: empty environment; original room/stage/graveyard architecture retained.

Exact prompt:

```text
Use case: precise-object-edit. Asset type: EMPTY Gothic game battle arena background, landscape. Input image: the exact EDIT TARGET, preserve the environment, camera position, architecture, perspective, furniture, lighting and material texture. Primary request: REMOVE EVERY character, human, monster, figure, body, face and character silhouette from this scene, especially the old horned figure and creature shapes on the throne. Seamlessly reconstruct the floor, stage, lectern, throne or wall that was behind each figure. This must be an entirely unoccupied place, not a new monster design. Keep the same rich, cinematic Gothic atmosphere and spatial composition. Preserve environmental props such as candles, bells, books, gears, curtains and stonework. No readable text, logos, UI, watermark, people, creatures, faces in shadows, statues shaped like people, replacements, magic attacks or new objects. Keep the intended scene intact; only remove the figures and fill their former areas naturally. Full opaque background, no transparency.
```


