# v3 root implementation: story, content baseline, avatar schema, global theme

**Author:** Kiro CLI (v3 root owner), 2026-12-03. All edits and checks below were made by this Kiro session. Codex only orchestrated.

**Not run:** the full test suite, any browser, the build, or any server restart. Other owners (engine, battle UI, art/audio) were working in parallel; this report claims nothing about their work.

## Files changed

| Area | Files |
|---|---|
| Story | `content/story.json`, `content/chapters.json`, `content/snapshot.json` (re-baseline), `src/content/index.ts` (types) |
| Screens | `src/screens/MapScreen.tsx`, `src/screens/Briefing.tsx`, `src/screens/Result.tsx` |
| Avatar schema | `src/shared/protocol.ts`, `src/services/storage.ts` |
| Tests (owned) | `tests/storage.test.ts`, `tests/server-protocol.test.ts`, new `tests/profile-v3.test.ts`; one assertion in `tests/server.test.ts` (the normalised look echoed by the room) |
| Theme | `src/ui/tokens.css`, `src/ui/base.css` |
| Docs | `.kiro/specs/midnight-shelter-rebuild/v3-addendum.md`, `evidence/midnight-shelter-rebuild/v3/story-v3-options.md` §9 |

Before-copies of `story.json`, `chapters.json`, `snapshot.json`, `tokens.css` and `base.css` are in `v3/content-before/`.

## Story (Pitch A, "The Shelter Ledger")

**The rule:**
- Each neighbour's signature locks the clock tower, and each promise burns in a lantern above the throne.
- Typing the person's true name back (the final seal) erases their signature and breaks one lock.
- With three locks broken the tower opens, and burning the First Contract frees the lanterns and brings dawn.
- In defeat the Devil adds your name to the ledger and uses your soul to relight their promises, which is why the three are re-bound.
- At dawn the story resolves:
  - Tomas finds Nell, who was hidden in Mara's ledger;
  - Elias hands out paper flowers;
  - Mara reads every name aloud.

**Script check** (every scene vs. the before-copy):
- All voiced lines kept verbatim and in order. The only removals are the repeated player lines in `miso-intro`, `moth-intro` and `devil-intro`.
- Every scene's first line is still voiced (`qa/cinematic.mjs` needs this).
- Narrator lines are 16–30 words, at most one per pre-battle scene; the endings have up to two.
- No new voice key exists. Scenes 10, voices 39, every voice file still used.

## Content baseline

The `snapshot.json` digests were recomputed with the same function as `tests/content.test.ts`. That is the first 16 hex characters of SHA-256 over `JSON.stringify`.

| Content | Digest change |
|---|---|
| spells | unchanged (`095f02386dc7086f`, asserted before writing) |
| story | `31345e8d…` → `b1e8dd45e4ad9551` |
| chapters | `a911f77d…` → `09decc83c379d30f` |

The old digests are kept under `previousDigests.baseline`. The legacy extractor was not run, and `tests/content.test.ts` was not edited.

**For the engine/tests owner:** the content test passes with the new snapshot. The memory words are now `lantern`, `roads`, `ledger` and `midnight`. Engine and simulation tests read them from content and pass at 161/161.

## Avatar schema contract (for the UI and media owners)

**Profile** (`storage.ts`):
- `Wizard` has `avatarMode: 'painted' | 'custom'` and `portrait: 'ember' | 'rowan' | 'ash' | 'morrow'` (`AVATAR_MODES`, `PORTRAITS`).
- A new profile is `painted` / `ember`.
- A saved wizard without `avatarMode` migrates to **`custom`**, so a player's existing drawn wizard does not change. A missing or unknown portrait becomes `ember`.
- The base `Look` type is unchanged (eight enums). The avatar fields live on `AvatarChoice` and `DuelLook`, so renderers keep using `AvatarLook` from `src/ui/avatar/painted.ts`.

**Duel wire** (`protocol.ts`):
- `LOOK_KEYS` is now 10 keys (`LOOK_BASE_KEYS` holds the 8).
- `parseLook` requires the 8 base enums and accepts `avatarMode` and `portrait` as optional enums. When they are missing it fills in `custom` / `ember`, so an older client stays valid.
- It rejects:
  - unknown values;
  - URLs, `data:` URIs and path strings;
  - arrays and other non-string types;
  - any extra key (`bio`, `src`, …).
- `duelLook()` sends exactly the 10 enum keys. Pronouns, bio, voice and progress never appear.
- `server/duels.ts` needed no change, because it already uses `parseLook`.

**Checks (focused `node --test`):**

| Test files | Result |
|---|---|
| storage, server-protocol, profile-v3 | 31/31 |
| server | 59/59 |
| avatar (media owner's, not edited) | 9 pass, 1 skip (stress art not delivered) |
| content, audio-director, engine-memory, flow, storage, server-protocol, profile-v3 | 92 pass, 1 skip (sound effects not delivered) |
| engine and simulation | 161/161 |
| `tsc --noEmit` | clean |
| `verify-media public` | 101/101 |
| `verify:provenance` | OK |

## Global theme

`tokens.css` uses a dark-fantasy palette with the same variable names:
- **Backgrounds:** soot stone `#0b0a08` and `#13110d`; panels `#1b1813` and `#262118`.
- **Lines and text:** tarnished-bronze line `#7a684d`; bone ink `#ece2cc`; muted `#bfb39a`.
- **Accents:** tarnished gold `#d4b06a`; oxblood `#a83a2c` / `#f0937f`; verdigris `#8cc7b0`; ashen lilac `#c2b0e0`; moss `#a9d99a`.
- **New tokens:** `--candle` and `--vignette`.

Computed contrast:
- every text colour is at least **6.35:1** on all four backgrounds (the old minimum was 5.19);
- the line is at least 3.3:1 on the backgrounds and 3.1:1 on `--panel` (the old line was 2.1:1).

`base.css` adds a candlelit radial vignette on the body; ink on it is 13:1. Layout, overflow and reduced motion are unchanged. **Not browser-verified yet.**

## Items for other owners and the integrator (I did not edit these files)

1. **Hard-coded old plum colours** in `src/battle/Stage.module.css`, `src/ui/Meter.module.css`, `src/ui/WizardSvg.tsx` and `src/ui/Portraits.tsx`. The owners should switch them to tokens or choose matching colours.
2. **QA assertions that encode the 8-key look.** These become wrong by design and need their owner to update them to the 10-key contract before the aggregate run:
   - `qa/duel.mjs` ~l.687 (`Object.keys(m.look).length === 8`);
   - `qa/privacy.mjs` l.92/192/293 (`LOOKKEYS`, "8 appearance keys", the wizard key list, which now includes `avatarMode` and `portrait`);
   - `qa/wizard.mjs` l.126–128.
3. **The Briefing is still three list items:** objective; pace, accuracy and typo; and "New here". `Result` keeps "Your Spirit is gone", the accuracy and typo lines, and "Retry chapter". The win headline is now "The lock breaks." or, for the Devil, "The First Contract burns." I found no QA assertion on the old text.
4. **"120 words a minute"** is still spoken by `devil-taunt` and shown in `newHere` and the chapter label. It stays true only if the engine keeps 120 as the real rival pace (V3-BAL-01).
5. **Browser checks still needed at integration** (none run here):
   - the `first-use`, `story-wins`, `loss-retry` and `cinematic` suites, for the story text and the moved narrator lines;
   - the `layout` and `feedback` suites, for the theme and contrast;
   - the `wizard`, `privacy` and `duel` suites, after their assertions are updated.

## Logs

- `/tmp/midnight-kiro-v3-story-plan.log` is archived as `v3/kiro-v3-story-plan.txt` (identical SHA-256).
- This turn's log `/tmp/midnight-kiro-v3-root-implementation.log` is still being written and will be archived later.
