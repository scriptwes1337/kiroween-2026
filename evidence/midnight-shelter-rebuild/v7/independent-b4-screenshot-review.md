# Independent batch 4 screenshot review

Reviewer: primary Codex, read-only inspection of Kiro browser captures. This is not a human playtest.

- `../screenshots/v7b4-15-powerup-clown.png`: title, actual phase changes and manual Continue are legible at 1280×720; information remains on screen.
- `../screenshots/v7b4-17-release-devil.png` and `../screenshots/v7b4-18-prepare-devil.png`: **blocking visual defect**: the Preparing/Released label lies over the Wayfarer face and wraps Excommunication across three lines in a narrow actor column. Both actors need state labels in reserved space, clear of face/art, with no viewport scroll. The actual `public/v6/poses/ember-release.webp` was inspected and depicts the correct Wayfarer; this is label placement, not swapped art. Fix via Kiro and recapture affected laptop/phone stages before source freeze.
- New neutral defeat contact sheet `/private/tmp/ms-b4/neutral-defeat.jpg` independently inspected: action frames show one physical Wayfarer, soul extraction and collapse, no boss. The top row includes reference images; these are not movie frames.

Remaining review: current candidate opening/tutorial/map/films/phone screenshots after focused handoff. No full release accepted yet.

Additional captures inspected:

- Title `v7b4-01-title.png`, opening `v7b4-02-opening-passage1.png`, map `v7b4-04-map-first-level.png`, and ending `v7b4-07-phone-ending.png`: title/actions, opening captions, map destination and phone film/dialogue separation readable. No claim of human comprehension.
- **Blocking instruction defect:** `v7b4-10-tutorial-memory.png` and `v7b4-13-ult-hit-tutorial.png` have long lesson instructions clipped at the right edge and overlapping Skip step / Skip training controls at 1280×720. Lesson 11 hides the actual type instruction; boss lesson also overlaps. Reserve a separate controls column, wrap within the instruction column, allocate sufficient height without introducing laptop scroll or obscuring the typing area. Verify all 14 steps at 1280×720 and 1366×768, with explicit text containment/overlap assertions rather than only document scroll.

## Updated captures reviewed after Kiro fixes

- `v7b4-25-cast-labels-1280x720.png`: both Preparing/Released labels now occupy a separate row above the full characters. Faces are visible; no labels cover art.
- `v7b4-25-cast-labels-390x844.png`: both labels stay above their characters, with no horizontal overlap. Physical keyboard typing remains the supported input; this image is only responsive layout evidence.
- `v7b4-23-tutorial-memory-1366.png`: complete lesson instruction now stays in the left column, Skip controls in the right; readable and no overlap. The 1280px full interactive tutorial check remains to be rerun against this source.

The two observed visual defects are corrected in these captures. This does not substitute for current focused checks or the frozen release pass.

## Combat packet copy review

`src/battle/Lane.tsx` currently labels every `kind === 'ultimate'` packet SOULFIRE, including enemy ultimate packets (engine sets `enemyUltimate: true` and `spell` to the actual name). This misidentifies Curtain Call / Last Bell / Mourning Choir / Contract Eclipse as the player ability. Before freeze, have Kiro display the enemy packet's actual `spell` name with its damage, reserving SOULFIRE for the player ultimate. Verify the visible incoming ultimate label in the already required landing/counter flow. This is a communication correction, not a balance change.

## Final preflight visual inspection

Primary Codex viewed the current captures:

- `v7b4-34-credits-1280x720.png`: all credit sections are visible without scrolling, including v7 MiniMax media, built-in image generation, Kiro implementation and Codex documentation/orchestration attribution.
- `v7b4-34-credits-390x844.png`: readable single-column credits; vertical scrolling is expected on phone, with no horizontal clipping.
- `v7b4-35-stage-font14-1280x720.png`: readable spell cards and enemy preparation label, with faces unobscured.
- `v7b4-31-duel-battle-host.png` and `v7b4-32-duel-won-neutral.png`: both seats and paces are legible, character art is visible, and the correct physical Wayfarer appears in the neutral finale with the defeated seat named.

The legacy layout runner was found to launch nine browsers concurrently. Kiro replaced this with sequential viewport/worker loops. The corrected sweep reached 168 passing checks, zero failures (`qa/results/layout.json` dated 2026-12-03T21:42:30.451Z); preserve its stable copy with the batch handoff. No optional UI polish is requested before release. Full frozen release verification remains pending.

## Release closure

The final [verification record](FINAL-VERIFICATION.md) identifies candidate 2: production source `7ec3a5eb…`, JS `index-B2dZBKql.js` (`dd074798…`), with unchanged CSS `index-Cl7Lgv7I.css` (`bc364e31…`). After the accepted screenshots, the only game change was the counter-message ordering fix; no layout or media changed. Primary Codex independently read the archived aggregate (32/33, 1,368 passing checks, one practice failure), all three practice reruns (19/0 each), and matched the final on-disk JS/CSS/index SHA-256 values to the report. Combined acceptance is 33 suites, 1,369 checks; the original failure remains preserved. No human review is implied.
