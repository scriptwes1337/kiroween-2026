# v4 root readiness and handoff (2026-12-03): source/visual ready, audio pending, NOT final

Root Kiro CLI session. This is an interim status, not the final verification. Final completion requires:
- the final 79 audio files (25 story voices + 54 reactions) and their manifest;
- `qa/v4-audio.mjs` handed over by the media owner;
- a final build, with all manifests checked in public/ and dist/, provenance, the full Node suite, and **all 23 Chrome suites on one stable bundle**;
- the final docs.

## Completed checks (raw files in `v4/raw/`; failures preserved)

| Check | Result | Bundle / note |
|---|---|---|
| `npm run typecheck` | exit 0 (`v4-root-01`, re-run before each later build) | — |
| `npm test` | **458/458** (`v4-root-02`) | before the later runtime fixes. Focused re-runs after them: content 11/11, audio-director 16/16, storage 16/16, server 59/59. The full suite must be re-run at the end. |
| build | exit 0 each time (`v4-root-03`, `-08`, `-12`, `-17`, `-23`) | latest `index-DAcjtnMp.js` / `index-C5AANhEj.css` |
| `verify-media` (public + dist) | original 101/101, v3 additions 22/22, **v4 video 12/12** (`v4-root-24`) | `scripts/verify-media.mjs` now also checks `v4/finisher-assets.sha256`, and checks that no manifest shares a path with another |
| provenance | ok (`v4-root-05`) | re-run at the end |
| launchd 4182 restart | PID 89534 serves `index-DAcjtnMp.js` (`v4-root-25`) | earlier smoke (`v4-root-06`): WebP, M4A and MP4 MIME; MP4 Range 206; CSP `media-src 'self'`; `/healthz`; WebSocket create gives a 6-character room |
| wizard 29/0, battle-cards 16/0, feedback 140/0, layout 102/0 | pass (`v4-root-20`) | bundle `index-Bgik60dt.js` (before the Finale soul-shape fix) |
| duel core 59/0, duel-lockout 24/0, duel-recast 30/0, duel-phone 17/0 | pass (`v4-root-20`) | `index-Bgik60dt.js`. The PvP finale is checked on both sides with `data-outcome`; opponent-left, disconnect and phone endings show no finale. |
| story-wins **22/0** | pass (`v4-root-22`) | `index-Bgik60dt.js`. All 4 chapters were won; each shows its own finisher through a real outcome, and the Devil death finale plays once. |
| loss-retry 51/1 | **fail, expected pending** (`v4-root-22`) | the only failure is "no page errors": HTTP 404 for `/audio/reactions-v4/*.m4a`, because the reaction files are not delivered or built yet. The check is **not** muted or weakened. |
| v4-cinematics **38/0** | pass (`v4-root-26`) | current bundle `index-DAcjtnMp.js`. It covers: real playback in the flow of clown.mp4, death.mp4 and ultimate.mp4 (no error, readyState ≥ 2, not paused, currentTime +0.3 s over 0.5 s of real time); the cut-in pause (native video paused, time held, clip time = 3.0 − `data-cutin-left` within 0.25 s); a native probe of all 6 clips (1344×768, 8/6/3 s, `play()` resolved, frames presented, normal Chrome with no autoplay flag); a real network-abort fallback (loaded still, honest label, caption, Skip works); reduced motion; a failed seal (accuracy gate) that does not open the finisher. |

Earlier failing or interrupted raws are kept as they were:
- `v4-root-07` (Training pause during the cut-in, a real app bug, fixed);
- `v4-root-11` (duel hand transient overflow, phone transient overlap);
- `v4-root-15` (duel Soulfire wave expected value below 0);
- `v4-root-16` (an interrupted duel run, incomplete);
- `v4-root-20` (v4-cinematics F poster expectation, a harness fix).

## Runtime fixes made by root in this phase (Kiro)

- `TrainingScreen.tsx`: the pause dialog now shows during the Soulfire cut-in, and `held` is passed so the clip pauses with the engine.
- `Card.module.css`: the deal animation is a 96 % to 100 % scale with no fade. It never overflows its panel and is readable from the first frame.
- `Finale.tsx`: the drawn "soul" shape appears only on the authored fallback still, not on a delivered poster, which already shows the release.
- `tests/storage.test.ts`: the `duelLook` test now passes a real non-default wizard and checks the exact payload (it had been vacuous: a TypeScript error, with a pass from fallback defaults). There is also a new 32-id bound test.
- Content:
  - the Devil taunt (`v4/story-taunt-change.md`);
  - the unvoiced story-intro narrator line (`v4/story-narrator-fix.md`; story digest `e1e3bbc7b934e1ed`).
  - **Both are text changes since the last build. The running preview still shows the old narrator line until the next build.**

## Remaining work (in order) once media hands over

1. Read the media owner's final 79-file manifest, provenance and `qa/v4-audio.mjs` contract. Do not edit their files.
2. Add the v4 audio manifest to `scripts/verify-media.mjs`, with no shared paths with the 101 + 22 + 12.
3. Add `v4-audio` to `qa/run-all.mjs`. The script's own `Checks` cap is 420 s (`new Checks('v4-audio', 420000)`), and the effective cap is the larger of that and `QA_MAX_MS`. Runner cap 425 s, hard kill 430 s, so the script's watchdog and result save come first. That makes **23 entries**.
4. Voice content snapshot (§6.3 of `v4-addendum.md`): confirm the story text digest is unchanged by the audio mapping; update the 39-voice assertion and the voice digest from the real mapping only.
5. Final typecheck, `npm test`, build (which copies the late audio into dist), `verify-media` on public and dist (101 + 22 + 12 + 79), provenance.
6. Restart only the 4182 launchd job and run the smoke checks (MIME, Range, CSP, WebSocket).
7. Run `MS_BASE=http://127.0.0.1:4182 npm run qa`: **all 23 on one stable bundle**. loss-retry's 404s must be gone, and v3-media's reaction cooldown must be reached, not NOT REACHED.
8. Final screenshots by eye; `v4/FINAL-VERIFICATION.md`; README, CREDITS (MiniMax video and audio jobs), specs and tasks with real counts only. The baseline 823 record stays historical.

## Still unverified (to state honestly in the final record)

- Hidden-tab `visibilitychange`.
- Safari, Firefox and physical devices.
- Human listening and voice approval. The ASR check is machine validation only.
- A physical second peer on a LAN.
- The Docker image and a real Coolify/TLS deployment (no Docker daemon). No deployment was made.
- A countered seal in Story: unreachable by the engine invariant (`v4/diagnosis-seal-cinematics-r1.md`). PvP counter and recast coverage is duel-recast 30/0.
