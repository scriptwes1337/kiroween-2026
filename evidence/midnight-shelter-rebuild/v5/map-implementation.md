# V5 journey map: implementation record (Kiro CLI)

Date: 2026-12-03. All edits by Kiro CLI. Plan: [map-plan.md](map-plan.md); this record also covers where the build differs from the plan. Source is **frozen** for root's serialized QA. **Art integration (r2) below supersedes the earlier layout, terrain and phone-breakpoint notes where they differ.**

## Files changed (only these)

- `midnight-shelter-kiro/src/screens/MapScreen.tsx`: rewritten. Header, route board, destination panel, footer and one polite status region.
- `midnight-shelter-kiro/src/screens/MapScreen.module.css`: rewritten. Laptop grid, board, cards, token, road states, panel and the phone vertical route.
- New: `midnight-shelter-kiro/src/screens/map/journey.ts` (pure model and the in-memory "last shown" value), `map/useJourney.ts` (StrictMode-safe decision and the walk animation), `map/RouteBoard.tsx` (SVG ink map, node controls, wizard token), `map/MapPanel.tsx` (destination panel).
- New: `midnight-shelter-kiro/tests/ui-map.test.ts`.
- New evidence: this file, plus `kiro-v5-map-plan.txt` and `kiro-v5-map-implementation.txt` (copies of the CLI logs).

Not touched: App, flow, context, storage, engine, audio, content and story text, Briefing, Result, Stage, MemoryPanel, cinematics, portraits/NPC art, media, `tokens.css`/`base.css`, QA scripts and helpers, run-all. **No App API change, no new prop, no storage or profile change.** The map shows no accuracy goal or gate.

## Selector contract (for root QA)

Kept from the old map:
- `[data-screen-name=map]`
- Each chapter is `li[data-chapter=<id>][data-state=won|open|locked]`, containing exactly one `Button[data-action=chapter-<id>]`.
  - Labels are unchanged: "Continue chapter n" (next, primary, autofocus), "Play again" (won), "Play" (open or locked; disabled when locked).
  - When everything is won, autofocus goes to chapter 1, as before. `[data-state=open] [data-action^=chapter-]` still matches.
- `[data-map-subtitle]`: now a single element in the destination panel showing the selected chapter's `mapSubtitle`. It used to be one per card.
- `[data-action=map-title]`, `[data-action=map-practice]`, `[data-action=map-gallery]` are unchanged.
- No `data-action` value appears twice. The panel has no buttons.

New, all derived from real state:
- **Section attributes:**
  - `data-map-current`: `town|miso|rattle|moth|devil`, the furthest won stop.
  - `data-map-next`: a chapter id or `none`, from `nextChapter`.
  - `data-map-travelling`: `true` only while the walk animation is actually running.
  - `data-reduced`: true or false.
- **Card attributes:** `li[data-node-role=completed|next|open|locked]` (from `nodeRole`, which uses `completed`, `isUnlocked` and `nextChapter`) and `data-selected`.
- `[data-map-node=town]`: the start marker.
- **Wizard token:** `[data-map-avatar]` with `data-map-at` set to `<from>-><to>` while walking, otherwise the current stop. It renders `WizardFace look={app.wizard}`, so it is the player's own painted or custom wizard. No NPC or preset portrait is used.
- `svg path[data-road=<chapter>][data-road-state=done|next|locked|walking]`.
- `[data-map-panel][data-map-selected=<id>]`, with `[data-map-dest-role]` on the details block.
- `[data-map-status]` (`role=status`, `aria-live=polite`): the only live region on the map.

## Travel and cache behaviour

- **In-memory value:** `shownKey` in `journey.ts` holds the completed set the map last displayed, in route order, comma-joined. It lives in memory only and is lost on reload. It is never stored, and nothing on the map writes progress.
- **Decision** (`planJourney`, made once per mount in a `useState` initialiser, a pure read):
  - **Unchanged or shrunk set** (revisit, replayed won chapter, reset): no trip.
  - **Grown set:** one trip from the previous stop into the newest won stop. If two or more stops are new, which no real path produces, only the final road is walked.
  - **First map mount of the page session** (value null): a trip only if `app.summary` is a Story **win** whose chapter is now in `completed` and is the newest won stop. Practice, a loss, an older chapter or a null summary (after a reload) give the still map.
  - This is safe because `select-chapter` is legal only from the map. Any replay therefore needs a map mount first, and that mount records the set.
- **Remember:** `useEffect(() => rememberShown(key), [key])`, idempotent. It runs on mount and not when the walk ends, so leaving mid-walk never replays it.
- **StrictMode (React 19 dev):**
  - The initialiser runs twice and gives the same answer, because it reads without writing.
  - The effect runs twice and writes the same value.
  - The walk animation is cancelled in the layout-effect cleanup and started again by the simulated remount.
- **The walk:**
  - One WAAPI animation of the token's `left`/`top` through 12 points sampled from the road curve into the new stop. Duration is `TRAVEL_MS = 1000` ms, `ease-in-out`.
  - It starts in a layout effect, so the token is never painted at the destination first.
  - The road into the new stop is drawn in over the same second (`stroke-dashoffset`, `pathLength=1`).
  - On finish: travelling becomes false and the status text changes from "On the road from X to Y." to the arrival sentence, for example "Elias is free. Next destination: The Pallbearer." For the Devil it says "The First Contract is burned. Every road stays open."
- **Input during the walk:** any keydown or pointerdown on the map (capture phase) calls `animation.finish()`. Nothing is prevented, so Enter, click or tap on a chapter button still works. Leaving the screen cancels the animation, and focus is never moved; the only focus change is the existing `autoFocus` at mount.
- **Reduced motion** (`app.reduced`: setting or system preference):
  - No animation at all: the walk, the road draw-in and the next-road dash drift are all off.
  - `data-map-travelling` stays false, and the token is drawn at the real current stop.
  - The same arrival sentence is set 60 ms after the first paint, so the polite region announces it.
- **Phone** (`max-width: 760px`): the board art and the token are hidden, and the wizard appears in the panel. There is no movement, and the same arrival sentence is announced.
- **Ambient motion:** the only continuous animation is the next road's dash drift (8 s linear, constant brightness). There are no flashes and no text opacity changes.

## Layout (calculated, not browser-measured)

- **1280x720:** the App content row is 672 px.
  - Vertical: padding 24 + header 48 (h1 44 px, subtitle 18 px across two lines) + body 532 + footer 48 + gaps 20 = 672.
  - Body: board 876 px wide plus a 340 px panel. The board keeps the 1000:600 viewBox ratio through container units, so the stage is 876 x 526 px. At 1366x768 the stage is 962 x 577 px.
- **Node cards:** 232 x 128 px.
  - Contents: a 44 px boss medallion with a state glyph, the resident or "Clock tower" label (14 px), the boss name (18 px), the status word (18 px), and the 44 px chapter button.
  - Solid `--panel` backing; text never fades.
- **States** use different borders, glyphs and words, not colour alone:
  - **Completed:** gold border, broken-chain glyph, "Lock broken" or "Contract burned".
  - **Next:** gold double ring, lantern glyph, "Next destination".
  - **Open:** plain border, ring glyph, "Open".
  - **Locked:** dashed border, padlock glyph, "Locked".
- **Positions:** centres, token rest points and road curves are in `journey.ts` (`NODE_AT`, `REST_AT`, `SEGMENTS`).
  - `tests/ui-map.test.ts` checks at both laptop board sizes that no card, the town marker or any resting token overlaps another, and that each lies inside the board.
  - The token sits on the road beside its stop, under the cards (z-index 1 against 2). A walk can pass behind a card but never covers a label or button.
- **Panel estimate:** about 488 px of the 532 px row. It contains:
  - "You are here" with the wizard face, the name and the place.
  - "Next destination" (or the selected stop's state) with the boss face, title, "Chapter n of 4 · person", `mapSubtitle`, `objective` and a state line.
  - "Freed: … Still locked: …".
  - All of it is read from `content/chapters.json`, uses 18 px text, and needs no hover. Focus, hover or click on a card selects it; the default is the next destination.
- **Phone 390:**
  - Single column with vertical page scroll. The panel comes first.
  - The route is a vertical list with a 4 px rail. Cards are full width (about 340 px), and the text wraps.
  - Nothing is fixed-width beyond the screen.
- **Known limits, not covered:** browser widths between 761 and 1279 px, and laptop windows shorter than 720 px, give a smaller board. The fixed-size cards can then overlap, and the layout is not designed for that.

## Visual provenance

- All map art is new deterministic SVG and CSS written in Kiro code:
  - **Frame:** vellum, hatching, a double frame and gold corner flourishes.
  - **Terrain:** a crescent moon, mist bands and pine forests.
  - **Kiro Town:** lantern-lit roofs.
  - **Grinwick:** a striped fair tent with a torn pennant.
  - **The Pallbearer:** a graveyard with a bent cross.
  - **The Black Veil:** a gothic archive with ledgers.
  - **The Devil:** a clock tower. Its three padlocks open as Elias, Tomas and Mara are freed.
  - **Road:** a cobbled bed with a state stroke on top.
- Nothing was copied from Swords and Sandals 3 or any other game. Only the general idea of a journey map with stops and a travelling hero was used.
- Existing media were reused only by reference: `/video/town-night.webp` as the background, and boss stills through `BossFace`. No media file was created, changed or moved.

## Tests actually run (Kiro, this turn)

- `node --experimental-strip-types --test --test-reporter=spec tests/ui-map.test.ts`: **9/9 pass**. It covers:
  - Roles for all five prefix states.
  - Current stop and plain words.
  - No trip on revisit, a replayed win, a reset or a shrink.
  - One trip per new win, including the Devil after credits.
  - First-mount summary rules (story win only, newest chapter only).
  - StrictMode double initialiser and idempotent remember.
  - Frozen inputs unchanged (no progress writes).
  - Deterministic roads from the previous rest point to the new one, inside the board.
  - Card, marker and token overlap boxes at 876 and 962 px boards.
- `node --experimental-strip-types --test tests/ui-*.test.ts tests/flow.test.ts` (ui-cards, ui-map, ui-strip and flow): **54/54 pass**.
- `npx tsc --noEmit`: **exit 0**. The earlier `tests/storage.test.ts` error no longer appears.
- Not run: the full `npm test`, build, server, Chrome or any QA script. No browser, screen-reader or device claim is made.

## Browser checks root still needs to run (native QA)

1. **Layout:** at 1280x720 and 1366x768, no document or nested scroll on the map. Measure the panel's height against the body row; the estimate is 488 of 532 px. Confirm cards and the token don't overlap, that `[data-action=chapter-*]` targets are at least 44 px, and that focus is visible.
2. **Phone 390x844:** no horizontal overflow (vertical scroll is allowed), the panel comes first, and the cards are readable.
3. **New win:** after a Story win, the release scene leads to the map with `data-map-travelling=true` for about 1 s, then false. `data-map-at` goes from `<prev>-><new>` to `<new>`, and the status ends on the arrival sentence.
4. **No trip:** revisiting the map, replaying a won chapter and coming back, or reloading gives `data-map-travelling=false` from the start.
5. **Reduced motion** (setting on): `document.getAnimations()` on the map is empty, the token is at the current stop, and the status shows the arrival sentence.
6. **Interrupting the walk:** pressing Enter on the focused next-chapter button during the walk still starts the chapter.
7. **Existing scripts:** first-use, story-wins, loss-retry, v4-cinematics and layout still pass. `layout.mjs` samples 500 ms after the map appears, possibly mid-walk; the token is under the cards and inside the board.

## Source status

FROZEN. Ready for root's serialized QA. Root owns any follow-up outside the files listed above.


## Art integration (r2, same session)

Scope: `src/screens/MapScreen.module.css`, `src/screens/map/{journey.ts,useJourney.ts,RouteBoard.tsx}`, `tests/ui-map.test.ts`, this file. `MapScreen.tsx` and `MapPanel.tsx` were not changed in r2. No App, flow, context, storage, engine, audio, content, NPC, cinematics, global CSS, QA or media file was touched. No asset was copied, re-encoded or altered.

### The image

- **Asset:** `midnight-shelter-kiro/public/v5/scenes/journey-map.webp`, URL `/v5/scenes/journey-map.webp`.
  - `sips` reads it as 1600 x 960, 290,694 bytes.
  - `shasum -a 256` gives `55b9673d32521e167308f54bd90879475c97b4ed932b3a9729fbffef0734068a`, matching the worker's `scene-art-assets.sha256`.
  - The file was already present when I first checked (the bounded poll exited at once). I only read it.
- **Source:** the root-generated image `exec-6001f5db-d033-4ecb-a2e8-ee22db715560.png`, 1619 x 971, made with built-in image generation (not MiniMax). It was read with the image tool and not modified. Provenance and prompts belong to the asset worker (`scene-art-assets.md`); this file adds nothing to them.
- **Composition seen in the source:**
  - A gothic archive or library, top left.
  - A striped circus tent with a Ferris wheel, left.
  - Timber cottages, bottom left.
  - A spired town on terraces, centre.
  - A clock tower on a cliff with a bridge, right.
  - A graveyard with a chapel, bottom right.
  - Misty forest bands in between.
- **Fit:** 1600:960 is exactly the board's 1000:600, so the image fills the board with `object-fit: cover` and no crop or stretch.

### Background replacement and fallback

- **Image loads:** the board now draws `<img data-map-art-img src="/v5/scenes/journey-map.webp" alt="" aria-hidden>` as its background. The code-drawn vellum, hatching, moon, mist, forests and landmarks (fair, graves, archive, tower, town) are **not** drawn.
- **Image fails:** the original SVG landscape is drawn only on the image's `error` event, as `svg[data-map-fallback]`, and the `<img>` is removed. The two are never painted together.
- **Load state:** `[data-region=map-board][data-map-art=loading|loaded|fallback]`.
  - A layout effect also checks `img.complete` and `naturalWidth`, so a cached image cannot stay `loading`.
  - While loading, the board is a plain dark panel with the frame and route.
- **Always drawn:** `svg[data-map-route]` holds the code frame (double border and gold corners) and the authoritative route strokes from real progress (`path[data-road][data-road-state]`).
  - Over the painted map each road gets a 10-unit dark casing for contrast.
  - The locked road is now `--muted` dashes (it was dark bronze), so it stays visible on the dark art.
  - Node cards, the live wizard token, focus, text and the status region are unchanged.

### Coordinate change (minimal, justified by the art)

- The old Devil card position (860,100) would have covered the painted clock tower's spire and clock face, at about x 895-985, y 75-310 in board units.
  - The Devil card moves to **(745,95)**, over the misty slopes left of the tower.
  - Its token rest point moves to **(930,340)**, at the tower's base.
  - The road control point into the Devil moves to (900,250).
- All other card, rest and road coordinates are unchanged. The board stays 1000 x 600.
- `ART_LANDMARKS` in `journey.ts` lists four keep-out boxes: archive, fair, tower and graveyard. I read them by eye from the image, so they are approximate composition and not geography.
- The miso card still covers part of the bottom-left cottages, and the moth card covers part of the centre-right town and mist. Neither is one of the four keep-out landmarks.
- Card positions do not claim to match the painted places, and progress is never changed to suit the art.

### Breakpoint (fixes the 761-1279 px gap)

- **1280 px and wider:** the desktop journey board with a fixed board, no document or nested scroll, the walk, and the 340 px panel. This is unchanged at 1280x720 and 1366x768.
- **1279 px and narrower:** the compact vertical route.
  - The panel comes first.
  - The painted map is a decorative banner: 5:3, at most 260 px tall, cropped by `object-fit: cover`.
  - Cards are full width up to 760 px, on the 4 px rail.
  - The board art, route SVG and token are hidden.
  - `useJourney` uses the same `(max-width: 1279px)` media query, so there is never a walk there. The arrival sentence is still announced.
- **761-1279 px:** the App keeps a fixed `100dvh`, `overflow: hidden` frame there (`App.module.css`, not mine and unchanged). So the map itself becomes `height: 100%; overflow-y: auto; overflow-x: hidden`. This scroll applies only in compact mode in that width range.
- **760 px and narrower:** the App lets the document grow, so the map is `height: auto` and the page scrolls vertically.
- Throughout: text stays at 18 px or more, targets at 44 px or more, chapter selectors are unchanged and nothing overlaps.

### Tests (r2, actually run)

- `node --experimental-strip-types --test --test-reporter=spec tests/ui-map.test.ts`: **10/10 pass**. The new test checks that no card or the town marker covers the four painted landmarks at the 876 and 962 px desktop boards. The overlap test is retitled as the desktop board contract for 1280 px and wider.
- `node --experimental-strip-types --test tests/ui-*.test.ts tests/flow.test.ts`: **55/55 pass**.
- `npx tsc --noEmit`: **2 errors, both in `src/cinematics/wizardFilms.ts`** (lines 30 and 32, `avatarMode` and `portrait` against `Look`). That file belongs to root's concurrent cinematics work and is outside my files. My files raise no errors.
- Not run: the full `npm test`, build, server, Chrome or QA scripts. No browser, device or screen-reader claim is made.

### Remaining native QA for root

1. At 1280x720 and 1366x768: `[data-map-art=loaded]`, with `img[data-map-art-img]` visible and no `svg[data-map-fallback]`.
   - No document or nested scroll.
   - The panel fits (estimated 488 of 532 px).
   - The cards do not cover the tower, fair tent, graveyard or archive.
   - The route strokes and the 18 px text are readable over the art.
2. Block the image (for example a 404 for `/v5/scenes/journey-map.webp`): `[data-map-art=fallback]`, with `svg[data-map-fallback]` shown and no `<img>`.
3. At 1024x768 and 1279x720: compact route. `.map` scrolls vertically, nothing is clipped, there is no horizontal overflow, and `data-map-travelling` stays false after a new win while the status is still announced.
4. At 390x844: vertical document scroll, no horizontal overflow, banner then panel then route.
5. The checks listed under "Browser checks root still needs to run" above still apply at 1280 px and wider.

### Source status (r2)

FROZEN for root integration.
