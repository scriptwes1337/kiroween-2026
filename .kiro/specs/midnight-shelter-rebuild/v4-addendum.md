# v4 addendum: finishers, emotional voices, quieter battles, private duels

> **Final status (2026-12-03):** the v4 work was completed and verified together with v5. 79 audio files, `v4-audio` 129/0, `v4-cinematics` 56/0, the duel suites green; the full 24-entry aggregate passed with 1179/0 on `index-BmiIFo_r.js`. See `evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md`. The unchecked boxes below are the plan as written then.

Written by the root Kiro CLI session on 2026-12-03, **before** the v4 code is integrated. It records the user's v4 requests, the acceptance checks, the ordered tasks and who owns which files. Nothing here is checked until its acceptance command has run and passed. v3 is not finished; its status is in §1 and its obligations stay open (§7).

## 1. Where v3 stands (true status when v4 started)

Proven on bundle `index-Bu85wc2l.js` / `index-CIvefnT3.css`, launchd job `local.midnight-shelter-kiro.preview`, PID 34071, port 4182:

- `npm run typecheck` exit 0; `npm test` **399/399**; `npm run build` exit 0 (raw `v3/raw/v3-13`, `v3-14`, `v3-15`).
- `verify:media`: original 101/101 and v3 additions 22/22, public and dist. Provenance OK (earlier raws `v3-05`, `v3-06`, taken before the last runtime fix; they must be re-run on the final build).
- Targeted Chrome QA r2 (`v3/raw/v3-17-qa-targeted-r2.txt`), 0 failures in each:
  - wizard 29/0
  - battle-cards 16/0
  - feedback 140/0
  - layout 102/0
  - v3-combat 37/0
  - v3-media 70/0
- **duel-lockout was cut off** by a user turn while it ran, and duel-recast never started. Neither counts as passing on this bundle (`v3-17-qa-targeted-r2.NOTE.md`).
- **The full 21-suite aggregate has not run on any v3 bundle.** Story-wins, loss-retry, keyboard-focus, privacy, duel core, duel recast and duel phone are unproven for v3.
- Failures found along the way and their fixes are recorded in the raws `v3-08` to `v3-17` and the diagnoses `v3/diagnosis-*.md`.
  - Runtime fixes: cards and the chosen spell no longer fade in (they only move), so they can be read while dealt. The phone meter text wraps, and the OPENING/STAGGERED lines are shorter. Card damage and heal chips now have one inline label with a separator, plus `data-damage`/`data-heal`.
  - The rest were harness updates for the v3 model.
- The earlier baseline (823 checks, 19/19, 341 tests) is historical and separate: `evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md`.

## 2. User requests (v4)

1. **Final seal finisher.** A cinematic finisher, in the spirit of a fighting-game finishing move, in the project's original Souls-like dark-fantasy look. For the three innocent people (Grinwick, Rattle, Black Veil) the finisher destroys the possessed form and releases the soul. For the Devil it is the true slaying. It plays **only after a winning seal actually arrives**.
2. **Human voices.** The player's and every character's voices sound robotic. Regenerate them with human emotion.
3. **Much less spoken dialogue in battle.** Replace battle speech with varied, brief nonverbal sounds for the player and all bosses: battle cries, exertion, pain and occasional different laughter. Use sparse cooldowns and anti-repeat, so no single clip is spammed. Story scenes keep spoken performances with emotion and the **exact** text. The 10 narrator bridges stay text-only.
4. **More state assets and animation** for the ultimate, the finisher and defeat. Planned: 6 real MiniMax clips:
   - 4 boss finishers of about 8 s;
   - 1 ultimate of about 4 s, retimed to the real cut-in of 2.4–3 s;
   - 1 defeat of about 6 s.
   Plus posters, and native VFX for frequent events. Nothing counts as generated until real job IDs and files exist. A CSS effect is not a video.
5. **Fallbacks.** Muted, reduced motion, skip and pause each keep the complete information.
6. **Media preservation.** The original 101 files and the 22 v3 additions stay byte-identical. v4 media are additive under `public/v4/` with a new manifest.
7. **Private friend duels**, locally and set up for a Coolify VPS. No real public deployment until the user approves.

## 3. Requirements (IDs stable; each needs its own acceptance check)

| ID | Requirement | Acceptance |
|---|---|---|
| V4-FIN-01 | A finisher plays only when a winning final seal **lands** (Story, Practice, and the duel winner's and loser's views). It never plays on a loss, a countered seal, a leave or a disconnect. Each of the 4 bosses has its own finisher; the three innocents end released, not killed. | Focused flow tests (UI owner) plus Chrome `qa/v4-cinematics.mjs`, driven by real keys to a real win |
| V4-FIN-02 | The finisher is skippable with a guarded key and always skippable by click or tap. Pause holds it. The result screen follows with the same facts as v3. Muted, reduced motion and video failure show a still poster plus complete text. | Same; reduced-motion and muted variants |
| V4-ULT-01 | The ultimate clip matches the engine cut-in. `BALANCE.ultimate.cutinSeconds` may change **only** to match the visual (2.4–3 s), with its timing test updated in the same change. No other balance change. | Engine timing test, feedback cut-in checks, v4-cinematics |
| V4-AUD-01 | Battle voice is nonverbal: cries, exertion, pain and laughter pools per character (player voice aliases included). Plays are sparse, with cooldowns and no immediate repeat; at most one voice plays at a time. | Audio unit tests plus Chrome `qa/v4-audio.mjs` (BufferSource start trace, as in v3-media) |
| V4-AUD-02 | Story lines are regenerated with emotion, and their **text is exactly unchanged**. Voiced text never drifts from its audio. Narrator bridges have no voice. | Content tests: text digest unchanged, new voice manifest; listening is an owner review, not claimed by QA |
| V4-MED-01 | v4 media live under `public/v4/`, with a new SHA-256 manifest and provenance (vendor, job IDs, prompts, date, processing). The 101 + 22 manifests still verify. | `npm run verify:media` extended to the v4 manifest; provenance file present |
| V4-NET-01 | Server: loopback by default; `HOST=0.0.0.0` only by explicit override (containers). `MS_PUBLIC_ORIGIN` is an exact HTTPS origin, and the Host/Origin policy is checked against it. An explicit trusted proxy is used only if needed. Global caps always apply. `/healthz`. One process serves HTTP and the WebSocket on one port. No nginx and no second port. | Server tests (deploy owner); a local HTTP + 2-client WebSocket check on port 4193 only |
| V4-NET-02 | Dockerfile, `.dockerignore`, compose and `docs/DUELS.md` cover Coolify. One instance with in-memory rooms. The 6-character invite code is not authentication for the whole app. No real deployment, account access, commit or push. | Docker build/run if Docker Desktop is installed; otherwise reported honestly as unverified |
| V4-QA-01 | The 21 v3 suites still pass on the final v4 bundle, plus `v4-cinematics` and `v4-audio`: **23 suites**. Suites that win battles pass the finisher with real keys after the seal lands. | `MS_BASE=http://127.0.0.1:4182 npm run qa`, all 23 on one stable bundle |
| V4-DOC-01 | README, CREDITS, the v4 verification record and this addendum state only what ran. | Review against the raws |

## 4. Owners (no overlapping files)

| Owner (Kiro CLI session) | Files |
|---|---|
| UI, sess726 | `src/app/App.tsx`; `src/cinematics/**` including the new finisher; `src/battle/**` cut-in and state VFX; the flow hooks only in `BattleSlot`, `PracticeSlot` and `DuelSlot`; `public/v4/video/**` and posters; a new `content/finishers` module; focused flow tests; `qa/v4-cinematics.mjs` (prepared only); the narrow `BALANCE.ultimate.cutinSeconds` change and its timing test. |
| Media, 093 | `src/services/audio/**`; `content/voices.json` and the audio asset mapping (loader types if needed); `public/v4/audio/voices/**` pools and manifests; focused audio tests; `qa/v4-audio.mjs` (prepared only). Three preview jobs come first, then the batch. |
| Deploy, 038 | `server/**`, `Dockerfile`, `.dockerignore`, compose, `docs/DUELS.md`, and deployment tests. `package.json` LAN scripts only if needed, after coordinating with root. Port 4193 only; no 4182 restart. |
| Root (this session) | Specs (requirements, design, tasks, this addendum), steering, `.kiro/README.md`. All other `qa/**` and `qa/lib/**` files, `qa/run-all.mjs`, and `scripts/**` not named above. Content snapshot and digests. Global CSS only if needed. Final README, CREDITS and the verification record. The build, the 4182 restart and the full QA, once the other owners freeze. |

Codex only orchestrates; every edit and test is by Kiro CLI.

## 5. Tasks (ordered; unchecked until acceptance exists)

- [x] **V4-T00 Plan.** This addendum, the index row and the steering pointer.
- [ ] **V4-T01 Media: voice previews then batch** (V4-AUD-01/02, V4-MED-01). 3 preview jobs, then the batch: story voice keys for both player aliases, and the nonverbal pools. New manifest and provenance. *Owner: media.*
- [ ] **V4-T02 Media: audio director** with nonverbal pools, cooldowns, anti-repeat and one voice at a time. Unit tests. *Owner: media.*
- [ ] **V4-T03 UI: finisher flow** (V4-FIN-01/02). Only after a real landed winning seal. Skip, pause, muted and reduced-motion fallbacks. Flow tests. **Publishes the flow contract** (see §6). *Owner: UI.*
- [ ] **V4-T04 UI: clips and posters** from real MiniMax jobs (IDs and files recorded), plus native VFX. The ultimate is aligned to `cutinSeconds` (V4-ULT-01). *Owner: UI.*
- [ ] **V4-T05 Deploy: server and container** (V4-NET-01/02). *Owner: deploy.*
- [ ] **V4-T06 Root: content snapshot for voices** (procedure in §6.3), only after the media owner reports done.
- [x] **V4-T06a Root: Devil taunt text** (authorised story refinement).
  - New `devil-taunt` line: "You call them curses. I call them agreements. You freed three names from my ledger. Now I will write yours."
  - The story digest was re-baselined explicitly (`previousDigests.v3` kept). `tests/content.test.ts` 11/11.
  - **The voice is PENDING** until the media owner regenerates it. See `evidence/midnight-shelter-rebuild/v4/story-taunt-change.md`.
- [ ] **V4-T07 Root: QA maintenance.**
  - Done so far (`node --check` only, not run in Chrome):
    - duel recast driver updated to v3 (own SEAL packet instead of the old `seal-flight` stage; a new check that the living caster keeps a hand; recast proven by SEAL → CLASH → gone → empty final task; card power read from `data-damage`);
    - `qa/lib/finisher.mjs` prepared, contract-driven with no guessed selectors.
  - Still to do: wire the finisher into the winning suites once the contract exists, and add the `v4-cinematics` and `v4-audio` entries to `qa/run-all.mjs` when those scripts are real.
- [ ] **V4-T08 Root: integration.**
  - After all owners freeze: typecheck, test and build; verify:media (101 + 22 + v4); provenance.
  - Restart the 4182 launchd job.
  - Targeted suites first, then all 23 on one stable bundle.
  - Screenshots, inspected visually: finisher, ultimate, defeat, muted, reduced motion, phone.
- [ ] **V4-T09 Root: docs.** README, CREDITS (MiniMax jobs), `evidence/midnight-shelter-rebuild/v4/FINAL-VERIFICATION.md`, and the v3 record if v3 closes on the same bundle.

## 6. Root preparation notes

### 6.1 QA assumptions the v4 change will affect (reviewed with `rg`, not run)

- **Win to result.** These suites wait for `result` or `ended` right after a win: `story-wins.mjs` (47, 62), `practice.mjs` (83, 103), `layout.mjs` (365–368), `duel.mjs` (380, 420, 428, 506, 678) and `qa/lib/bot.mjs` `playBattle` (it returns when the screen leaves `battle`). With a finisher in between, each needs `passFinisher()` with the published contract before it expects the result.
- **Loss paths** must still show **no** finisher: `loss-retry.mjs` (75, 94, 101, 126) and `keyboard-focus.mjs` (601–624, including "no automatic cinematic" after a loss). These become explicit negative checks.
- **Cut-in timing.** `feedback.mjs` (412–445, cut-in shown at once, lane frozen during it), `duel.mjs` (355), `tutorial.mjs` (47) and `layout.mjs` (146) exclude the cut-in region. If `cutinSeconds` moves to 2.4–3 s, the feedback freeze windows must read the new value from `BALANCE`, not 1.2.
- **Battle voices.** `v3-media.mjs` asserts the spoken boss bark `/audio/voices/<boss>-attack.m4a`. The bark-cooldown section (lines ~205–231) and `media.mjs` (voice decode list) will change once barks become nonverbal pools. These suites must follow the media owner's new keys and paths, without weakening the cooldown and busy-voice causality checks. `loss-retry.mjs` (63) orders a bark against the loss.
- **Content counts.** `tests/content.test.ts` asserts 39 voice keys and files. A new voice manifest changes that (see §6.3).

### 6.2 Finisher flow contract (to be published by the UI owner; root does not guess)

Root needs these from the UI owner:
- a selector that exists only while the finisher plays;
- the skip key and its guard time;
- the longest duration without a skip;
- what pause does;
- the reduced-motion and muted behaviour;
- where the result facts appear afterwards.

`qa/lib/finisher.mjs` throws without these values.

### 6.2a What the in-progress UI source shows (read only, 2026-12-03; NOT the published contract)

- `flow.ts` has a `finale` screen with kinds `finisher | death`.
  - A story **win** goes battle → finale(finisher) → result.
  - A story **loss** goes battle → finale(death) → result.
  - Practice goes straight to result.
  - The finale can be replayed from the result.
  - The manifest also lists the kinds `duel-won` and `duel-lost`.
- `Finale.tsx` exposes `data-finale-kind`, `data-finale-id`, `data-beat`, `data-paused`, `data-ended`, `data-media-status`, `data-caption` and `data-action`. The app root carries `data-screen=finale` while it plays.
- `keys.ts`:
  - `FINALE_GUARD_MS = 400`, and key repeats are ignored.
  - Escape finishes; Enter finishes, or steps the captions under reduced motion.
  - Space pauses. Browser Back acts as Skip.
- **Root does not wire `qa/lib/finisher.mjs` into any suite yet.** The UI owner has not published the stable contract (selector, skip key, guard, maximum duration). The helper stays pending.
- **Spec conflict to resolve before the full run.**
  - The steering and the baseline requirement say a defeat never forces a cinematic, and that only the first Devil defeat plays the soul-taken scene.
  - The in-progress v4 flow plays a death finale after **every** story loss.
  - If the user's "defeat 6 s" request means that, the steering rule and these expectations must change in the same change:
    - `loss-retry.mjs` lines 69–98: the Devil soul-taken scene, and "nothing restarts by itself";
    - `keyboard-focus.mjs` lines 601–624: the result stays at least 3 s with no automatic cinematic;
    - `story-wins.mjs` lines 37–50.
  - If it does not, the flow must keep the v3 loss behaviour. Root waits for the UI owner's contract and the orchestrator's decision. Nothing is edited yet.

### 6.2b Spoken battle audio that QA still expects (adapt only after the media owner publishes the pool manifest and API)

- `v3-media.mjs`:
  - section 2 (lines ~155–175): a rival launch plays `/audio/voices/<boss>-attack.m4a`, the bark;
  - the bark-cooldown section (~205–231): the `clown-attack` bark, its 9 s cooldown, and no voice busy at the second launch.
  - In v4 the bark becomes a nonverbal pool clip. The checks keep their meaning (one play per cooldown, the busy-voice causality, no immediate repeat) but must read the new paths.
- `loss-retry.mjs` lines 83–91: the result panel plays `player-<voice>-death` and then the boss laugh, in that order. In v4 that chain may come from pools, or move into the death finale.
- `media.mjs` line 39: the decode list of `audio/voices/` (the 101 originals stay, and must still decode).
- `feedback.mjs` and `duel.mjs`: no spoken-line assertions; cut-in timing only (see §6.1).

### 6.3 Voice content snapshot procedure (only after the media owner reports done)

1. Read the media owner's final `content/voices.json` and the new v4 voice manifest. Do not re-snapshot a stale source, and never run `tools/extract-legacy-content.mjs`.
2. Confirm that the story text digest (`digests.story`) is **unchanged**, since the regenerated lines keep the exact text. If it changed, stop and report.
3. Update `content/snapshot.json`:
   - add the voice counts and a voice digest;
   - keep the current digests under `previousDigests.v3`.
4. Update `tests/content.test.ts` (the 39-key assertion becomes the manifest's count, with the story keys unchanged), in the same change.
5. Run `npm test`, then record the counts in the v4 verification record.

## 6.4 Status update (root, 2026-12-03, later the same day)

**Root decision on finales.** This supersedes §6.2a's open conflict and the old steering rule; the steering file is updated.
- A Story win plays the 8 s boss finisher, and only after the winning seal lands.
- The **first** Story loss per chapter plays the 6 s death finale once (key `finale-death-<chapter>`). A repeat loss goes to a fast Result with a replay option.
- Practice goes straight to the Result.
- In a duel, only a real sealed win or loss plays an identity-neutral clip from the correct side; a disconnect, forfeit or opponent leaving plays nothing.
- The old Devil soul-taken scene no longer auto-plays and remains an optional replay.
- The death grunt and laugh play once, in the finale. The Result does not replay them, and Skip cancels pending cues.

**Owners now.**
- UI (active) also owns `App.tsx`, `flow.ts`, the cinematics, and the Result audio hook.
- Media: source frozen, 88 focused tests passing (media owner's report). The assets are still generating.
- Deploy: **frozen** (`v4/deploy-completion.md`, `docs/DUELS.md`), as reported by the deploy owner:
  - LAN 18/18, proxy 4/4, runtime files 13/13;
  - Docker daemon unavailable (Docker Desktop not installed), so the container and a real Coolify/TLS setup are **unverified**;
  - no deployment was made.

**UI assets.** The UI owner reports 6 real clips and 6 posters under `public/v4/video`, with hashes and provenance in `v4/finisher-assets*`. Root has not verified them yet; that happens at integration.

**Root work done** (details and results in `evidence/midnight-shelter-rebuild/v4/root-qa-prep.md`):
- [x] Profile: the `finale-death-<chapter>` keys already pass the existing `seenScenes` rule, so validation is unchanged. Focused regression tests were added; `tests/storage.test.ts` 15/15.
- [x] Server timing: the assisted Soulfire test follows `cutinSeconds` (3.0 s) and keeps its freeze checks; `tests/server.test.ts` 59/59.
- [x] QA helpers and suites adapted to the published contracts (`node --check` only, **not run in Chrome**):
  - `qa/lib/finisher.mjs` and `qa/lib/bot.mjs`;
  - `story-wins`, `loss-retry`, `v3-media`, `feedback`;
  - `run-all` gains `v4-cinematics` (22 entries now, 23 once `qa/v4-audio.mjs` exists).
- [ ] Still pending:
  - the duel finale contract;
  - `data-outcome` on the finale;
  - `qa/v4-audio.mjs`;
  - the reaction and voice files;
  - the voice snapshot (§6.3);
  - the new `devil-taunt` clip;
  - every Chrome run.

## 6.5 Readiness (root, 2026-12-03): source and visual ready, audio pending

The current state is in `evidence/midnight-shelter-rebuild/v4/root-readiness.md`.

Passed on the interim bundles (latest run on `index-DAcjtnMp.js`):
- v4-cinematics 38/0: real playback in the flow, a native probe of all 6 clips, cut-in pause and sync, a real network-abort fallback;
- story-wins 22/0;
- duel core 59/0, lockout 24/0, recast 30/0, phone 17/0;
- wizard, battle-cards, feedback, layout;
- media 101 + 22 + 12;
- `npm test` 458/458, before the last runtime fixes.

Still open:
- loss-retry fails on 404s for reaction files that are not delivered yet. This is an expected pending audio gate, not muted.
- The story-intro narrator line (unvoiced) was corrected after the last build.
- The final 79 audio files, `v4-audio`, the voice snapshot and the full 23-suite run remain.

## 7. v3 obligations still open

- duel-lockout, duel-recast, duel core and duel phone, plus story-wins, loss-retry, keyboard-focus and privacy, on a stable final bundle. All 21 (then 23) in one run.
- Contrast and layout passed in targeted r2. Any v4 UI (finisher, VFX) must be re-checked by layout and feedback.
- Screenshots of title, painted wizard, hand, casting, impact, Devil phase, phone and reduced motion, inspected by eye, not by `grep`.
- The v3 docs: tasks V3-T05 to T14 are checked only with evidence, plus README, CREDITS and `v3/FINAL-VERIFICATION.md`.
- Hidden-tab `visibilitychange` remains unverified.
- Codex review of the battle hand screenshot: the art matches, but bold mono and accent borders dominate. Optional restrained styling (bold mono only for typing and actions) is allowed only if small. Not done yet.

## 8. Out of scope (owner decisions)

Public deployment, a real Coolify server or account, commit, push, a recording, submission, and human listening or playtests.
