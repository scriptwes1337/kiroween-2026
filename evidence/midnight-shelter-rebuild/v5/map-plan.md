# V5 journey map: plan, ownership and API needs (Kiro, plan only)

Status: plan only. No source, QA, test or media edits were made. Nothing was run (no tests, build, server or Chrome). This file is the only write.

## 1. What exists today (read from source)

- `src/screens/MapScreen.tsx` (45 lines) and `MapScreen.module.css` (12 lines) render a 4-column card grid over `/video/town-night.webp`. Each chapter is an `li[data-chapter][data-state=won|open|locked]` with a `BossFace`, "Chapter n", the title, `[data-map-subtitle]`, a status line and one `Button` with `data-action=chapter-<id>`. The button reads "Continue chapter n" for the next chapter, "Play again" for a won one and "Play" otherwise, and the next one gets autofocus. The footer has `map-title`, `map-practice` and `map-gallery`.
- The map reads its data from `useApp()` (`src/app/context.ts`):
  - `progress: Progress` (`completed: ChapterId[]`, `trainingDone`, `wizardSaved`, `seenScenes`, `seenHints`)
  - `wizard: Wizard` (extends `Look`)
  - `reduced: boolean` (Settings `reducedMotion` combined with the system preference, `App.tsx:62`)
  - `summary: BattleSummary | null` (set only in `BattleScreen.tsx:53` and never cleared)
  - `send`
- Flow (`src/app/flow.ts`):
  - `isUnlocked` and `nextChapter` come from `CHAPTER_IDS = ['miso','rattle','moth','devil']`.
  - The map is reached from the title (`open map`), Briefing Back, story result Back, `quit-confirm` (story), training/prologue when every chapter is done, and `releaseScreen()` after a story win (chapters 1 to 3). After the Devil it goes to credits.
  - `select-chapter` is legal only from the map, for unlocked chapters.
  - `replay-scene` is allowed from the map.
- `App.tsx:138` mounts `<MapScreen />` with no key, so every map visit is a fresh mount. `main.tsx:8` wraps the app in `<StrictMode>`, and React is 19.3.1.
- Avatar: `WizardFace({ look })` (`src/ui/Portraits.tsx:69`) wraps `WizardSvg view="bust"`, which already draws either the painted portrait or the custom wizard from `look`. `BossFace` is already used on the map.
- Content (`content/chapters.json`):
  - miso: Grinwick, the Quill Clown (Elias Grinwick)
  - rattle: The Pallbearer (Tomas Vale)
  - moth: The Black Veil (Mara Wren)
  - devil: The Devil (The First Contract)
- QA and tests that depend on the map DOM, which must be preserved:
  - `[data-screen-name=map]`
  - `[data-action=chapter-<id>]` (used by first-use, loss-retry and v4-cinematics)
  - `[data-state=open] [data-action^=chapter-]` (story-wins), so the action button must stay inside the `li[data-state]`
  - `data-chapter`, `[data-map-subtitle]`, and `map-title`/`map-practice`/`map-gallery`
  - `layout.mjs:271-272` measures the map 500 ms after it appears, at 1280x720 and 1366x768
  - `tests/flow.test.ts` (flow only, unaffected)

## 2. Telling new progress from a revisit (no game-state change)

**StrictMode facts (React 19 dev):**
- Render and `useState` initialisers run twice, and the second result is discarded.
- Effects run, clean up, then run again, and the component's state is kept across that simulated remount.
- So anything that writes during render is unsafe. A decision made in a `useState` initialiser from a pure read is safe, and so is an idempotent write inside `useEffect`.

**Chosen design: a small in-memory module cache, with no storage or profile changes.**
- New file `src/screens/map/journey.ts`. It holds `let shown: string | null` at module level, and that value is lost on page reload. It holds the last completion snapshot the map displayed, `completed` in `CHAPTER_IDS` order joined with commas.
- Pure function `planJourney(shown, completed, summary) -> { from: NodeId; to: NodeId } | null`:
  - **Cache set, snapshot grew:** travel from the newest node in `shown` (or `town`) to the newest node in `completed`. If two or more nodes are new, which no real path produces, travel only the final segment.
  - **Snapshot unchanged:** no travel. This covers revisits and replays of won chapters, which never add to `completed`. If the snapshot shrank (progress reset), also no travel; the cache is simply updated.
  - **Cache null** (first map mount this session): travel only if `summary` exists, `summary.mode === 'story'`, `summary.outcome === 'won'` and `completed.includes(summary.chapter)`. The travel goes from the node before `summary.chapter` to `summary.chapter`; otherwise there is no travel.
- Why the null-cache rule cannot fake progress: `select-chapter` is legal only from the map, so replaying a won chapter needs a map mount first, and that mount fills the cache. The only story win possible before the first map mount of a session is the Title Continue path into `nextChapter`, which is real new progress. After a reload the summary is null, so there is no travel.
- `MapScreen` usage:
  - Decide with `const [trip] = useState(() => planJourney(peek(), completed, app.summary))`, which is pure and safe under StrictMode.
  - Then run `useEffect(() => remember(snapshot), [snapshot])`, an idempotent write.
  - The write happens on mount and not when the travel ends. If the player leaves mid-travel, the next revisit therefore does not replay it.
- After the Devil, the flow goes to credits. The next map visit sees the snapshot grow from 3 to 4 and makes the short trip to the clock tower once. That is real progress shown late. It is acceptable and gets a test.
- Hot reload in dev resets the module, which causes no travel, never fake travel.

**No new App prop is needed for this plan.** If root prefers an explicit signal over the summary rule, the minimal fallback contract is:
- An optional `AppCtx.journey: { to: ChapterId; seq: number } | null`, which root sets in the same update that appends a chapter to `progress.completed`.
- The map shows the trip once per `seq`.
- I would ask before relying on it. It is not required.

## 3. Visual layout (original Gothic SVG and DOM, no new raster art, no copied IP)

- **Concept:** a hand-drawn ink map on dark parchment. It uses a mid-game world-map idea (a route with stops and a travelling hero) but has original art: inline SVG paths, hatching, a cobbled road, a gibbet-crow motif and the clock tower silhouette. Existing tokens (`--gold`, `--panel`, `--line`, `--violet`, `--blood`) and existing fonts are reused, and the background stays `town-night.webp` under a heavier dark veil. No new media; existing files are untouched.
- **1280x720 and 1366x768:** the map area is the 672 or 720 px `minmax(0,1fr)` App row. `.map` stays `height:100%` and becomes a grid with no document or internal scroll:
  - Header (h1 "Kiro Town" plus the existing sub line): about 80 px.
  - Body grid `minmax(0,1fr) 340px` with a 16 px gap:
    - **Route board** (left, `position:relative; overflow:clip`): an inline `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" aria-hidden="true">` with the road, terrain and landmarks. HTML node cards are positioned over it with percentage coordinates taken from the same viewBox, so they stay real focusable buttons.
    - **Destination panel** (right).
  - Footer (the existing three buttons): 44 px.
- **Route nodes** (viewBox coordinates, zig-zag from bottom left to top right):
  - `town` (110,470): Kiro Town, the start. Not a button, just a lantern-lit gate label.
  - `miso` (330,330): Elias, the Ink Fair tent.
  - `rattle` (520,450): Tomas, the graveyard gate.
  - `moth` (700,250): Mara, the archive.
  - `devil` (890,110): the clock tower, drawn larger, with three lock glyphs that break as chapters 1 to 3 complete.
- **Road segments:** five fixed quadratic curves (`town→miso→rattle→moth→devil`), defined once in `journey.ts` (`SEGMENTS`) and used by both the SVG drawing and the travel keyframes.
  - Completed segment: solid gold.
  - Next segment: dashed gold.
  - Locked segment: faint `--line`.
- **Node card** (an `li[data-chapter][data-state]` with `data-node-role=completed|current|next|locked`):
  - About 190 px wide.
  - 56 px `BossFace` medallion.
  - "Chapter n" label (14 px, the existing `label` class).
  - Title (18 px, up to 2 lines).
  - Status at 18 px, using the existing strings ("✔ Lock broken", "✔ Contract burned", "Next", "Open", "🔒 Locked: win … first").
  - The same single `Button` (`data-action=chapter-<id>`, same labels, autofocus on next, disabled when locked), at least 44 px tall.
  - `[data-map-subtitle]` stays in each card at 18 px. If 1280x720 can't fit it, it moves to the panel as the panel's text for that chapter, and the card keeps an `aria-describedby` link to it. It is never visually hidden.
  - State is shown by more than colour:
    - **Completed:** gold solid frame, broken-chain glyph and the "✔" text.
    - **Next:** gold double frame with a "NEXT DESTINATION" ribbon.
    - **Open, not next:** plain frame.
    - **Locked:** dashed `--line` frame, padlock glyph and the locked text. Opacity stays at or above the existing 0.8 contrast floor.
- **Wizard token:** a 64 px medallion holding `WizardFace look={app.wizard}`, the player's actual painted or custom wizard. It has a name plate (`app.wizard.name`, 14 px) and `data-map-avatar`. It sits on the road just below the **current** node, which is the newest completed chapter or `town`. It is decorative, with `aria-hidden` on the art; the panel states the position in text.
- **Destination panel** (`aside[data-map-panel]`, `--panel` background):
  - "You are at: <current place>"
  - "Next destination: Chapter n, <title>" with a 96 px `BossFace` and the subtitle
  - Freed residents so far, as plain names ("Elias freed", and so on)
  - After the Devil: "The First Contract is burned. Every road is open." and no next.
  - The panel shows the next chapter by default and follows the focused or hovered node card. It holds no second chapter button, so `data-action` values stay unique for Playwright strict locators.
  - The existing next-chapter button stays the one clear CTA, with autofocus and primary style.
- **Phone (≤760 px, checked at 390):**
  - `.map { height:auto }`, single column, vertical page scroll allowed.
  - The SVG board is replaced by a vertical route: an ordered list with a 4 px gold or `--line` rail on the left, and each node card is full width.
  - The token sits on the rail beside the current node.
  - The panel moves above the list, compact, with the next destination.
  - No fixed widths over 390, `overflow-wrap:anywhere` on titles, text at 18 px or more, controls at least 44 px.

## 4. Travel (only on new real progress)

- Triggered only when `planJourney` returns a trip and `app.reduced` is false.
- The token starts at `from`. One `element.animate()` moves its `translate` through about 12 points sampled from the segment curve. This is a pure `segmentKeyframes(seg, n)` in `journey.ts`, so it is deterministic and testable. Duration is 1200 ms, `ease-in-out`, `fill: forwards`.
- On the phone, the token moves down the rail between the two node rows instead.
- On finish:
  - The destination card plays one 300 ms lock-break flash, a frame change only, with no opacity fade on text.
  - The single polite status region (`[data-map-status] role=status aria-live=polite`, always mounted) says "Elias is free. Next destination: The Pallbearer."
  - Without travel, the region holds the static "You are at …" sentence and is not re-announced.
- **Input during travel:**
  - Nothing is blocked. The CTA has focus from the start, and Enter, click or tap act at once.
  - Leaving the screen cancels the animation in the effect cleanup.
  - Any keydown or pointerdown on the board calls `animation.finish()`, which skips to the end.
  - Travel does not steal or move focus.
- **Reduced motion** (`app.reduced`): no animation and no flash. The token is drawn at the destination, the new segment is drawn completed, and the same status sentence is announced. Revisits are static either way.
- **Layout QA timing:** `layout.mjs` samples at 500 ms. The token stays inside the board and `overflow:clip` contains it, so a mid-travel sample cannot create document overflow or covered text. The token is never placed over node buttons; it sits on the road with an offset below the node.

## 5. Keyboard and touch

- Tab order: header, node buttons in route order (unlocked ones only, since disabled buttons are skipped), the panel (no controls), then the footer.
- Arrow Left/Right/Up/Down between node buttons (roving within the list) is optional and **not** planned unless the owner asks. Tab already covers every stop.
- Visible focus uses the existing `--focus-ring`. Focus or hover on a node updates the panel text. The panel is not a live region, so it is not announced.
- Touch: the same buttons, at least 44 px, no hover-only information. The panel default (next destination) is always visible.

## 6. Exact owned files (subsequent implementation turn)

- `src/screens/MapScreen.tsx`: rewrite. It keeps every selector listed in section 1.
- `src/screens/MapScreen.module.css`: rewrite.
- `src/screens/map/journey.ts`: new. Contains `NODES`, `SEGMENTS`, `currentNode`, `planJourney`, `segmentKeyframes`, and the module cache `peek`/`remember` plus `__resetForTests`.
- `src/screens/map/RouteBoard.tsx`: new. The SVG road, landmarks, node layer and token.
- `src/screens/map/MapPanel.tsx`: new. The destination panel.
- `src/screens/map/useJourney.ts`: new. The StrictMode-safe decision, the effect and the animation.
- `tests/ui-map.test.ts`: new. Uses `node:test` with pure functions, no DOM, matching `tests/ui-*.test.ts`.

**Not touched:** App, flow, context, engine, audio, content/story text, media, tokens/base CSS, specs, and every existing QA script and helper (including run-all and `qa/lib`).

## 7. Requests to root (flow owner)

1. No new data or prop is required. I will use `progress.completed`, `isUnlocked`, `nextChapter`, `CHAPTERS`, `app.wizard`, `app.reduced` and `app.summary` as they exist.
2. Please confirm that the null-cache rule may read `app.summary` (section 2). If not, add the optional `journey` contract from section 2 and I will switch to it.
3. Optional and owner-run: a new map-specific browser check (for example `qa/v5-map.mjs`) belongs to root or Codex, because I am not to edit QA helpers. Suggested assertions are in section 8.

## 8. Focused verification (later)

- **`tests/ui-map.test.ts`** (Kiro runs it with `node --test`, scoped):
  - Revisit: the same snapshot gives no trip.
  - Replaying a won chapter: `completed` is unchanged, so there is no trip, even when the summary is a story win.
  - The snapshot grows from 1 to 2 chapters: one trip from miso to rattle.
  - Null cache with a story-win summary: a trip from the previous node. With a practice, lost or absent summary: no trip.
  - The snapshot shrinks: no trip.
  - Devil seen after credits: a trip from moth to devil, exactly once.
  - Simulated StrictMode (initialiser run twice before `remember`): both runs give the same trip.
  - `segmentKeyframes` is deterministic, with endpoints equal to the node coordinates.
  - `currentNode` and node roles: completed/current/next/locked match `isUnlocked` and `nextChapter` for all five progress states.
- **Scoped typecheck** of the owned files. The known `tests/storage.test.ts:151` error is not mine.
- **Browser checks for root to run** (1280x720, 1366x768, 390x844):
  - No document or internal scroll on laptop sizes, no horizontal overflow at 390.
  - Every `[data-action=chapter-*]` is at least 44 px with focus visible.
  - `[data-map-avatar]` is present.
  - Travel happens only after a new win, not on revisit or after a replayed win.
  - With reduced motion: no running animations and the token is at the destination.
  - Existing first-use, story-wins, loss-retry, v4-cinematics and layout scripts still pass unchanged.

## 9. Assumptions and limits

- "Kiro Town" is the start node and not a chapter. The three bound residents are Elias, Tomas and Mara. The clock tower is the Devil's chapter.
- The cache is per tab and in memory only. A reload or a new tab shows the current position statically. That is intended: it never claims progress the player didn't just make.
- No human playtest or device test is claimed, and none has been run.
