# Media upgrade: painted wizard portraits and attack/hit sound effects (inspection and contract)

Kiro CLI, QA/audio session, read-only inspection. I changed no code or media. Raw notes: `/tmp/kiro-player-audio-inspect.log`.

## What exists now (verified by reading)

**The wizard is code-drawn SVG.**
- `src/ui/WizardSvg.tsx`
  - Props: `look`, `panic`, `view: 'full'|'bust'`, `flip`, `title`, `className`.
  - `Portraits.tsx` wraps it as `WizardFace` (bust view).
- Render sites, 13 in 7 files:

| File | Uses |
|---|---|
| `battle/Hud.tsx` | face |
| `battle/Stage.tsx` | full |
| `battle/Cutin.tsx` | full |
| `screens/WizardScreen.tsx` | full preview |
| `screens/Cinematic.tsx` | face in the dialogue dock |
| `screens/DuelSlot.tsx` | 6 uses, including both duel actors, one of them flipped |
| `ui/Portraits.tsx` | the `WizardFace` wrapper |

**Bosses are painted WebP stills.**
- Each boss has a normal and a `-stress` file at 683×1024 (2:3 portrait), in `public/assets/{clown,undertaker,revenant,devil}{,-stress}.webp`.
- Faces are cropped with the per-boss `FACE` table in `Portraits.tsx`. Bodies use `object-fit: contain`.
- Panic swaps in the `-stress` file while `panicLeft > 0`.

**Look and voice are stored apart.**
- `Look` holds 8 enums, defined in `services/storage.ts`, which is UI/shared-owned.
- `Wizard` adds name, pronouns, bio and voice.
- The duel `create`/`join` payload accepts exactly the 8 look enums (`shared/protocol.ts parseLook`, server-owned).

**Audio**
- `services/audio/director.ts` maps each engine event to sound:

| Event | Sound now |
|---|---|
| `launch` from the player (side a) | `cast` cue |
| `launch` from the rival (side b) | `<boss>-attack` voice bark only, with no rival SFX |
| `impact` with amount > 0 | shared `hit` cue for both targets, plus a `player-<voice>-hurt` bark when the player is hit |

- Nothing is boss-specific or player-specific in the SFX.
- `controller.ts` resolves `cueUrl(key) = /audio/<key>.m4a`, so a key such as `sfx/clown-hit` already works with no controller change. A missing file plays nothing, with no error.

**Media integrity**
- `evidence/midnight-shelter-rebuild/media-manifest.sha256` lists 101 files and `tests/media.test.ts` asserts exactly 101.
- These must stay byte-identical and untouched.

## Recommended contract

### Avatar: painted presets plus the existing custom mode
1. **Modes**
   - `appearance.mode = 'painted' | 'drawn'`, with `appearance.preset = 'p1'..'pN'`. Start with 4 to 6 presets covering varied skin tones, hair and builds.
   - **Painted** shows a fixed illustrated wizard. The wizard screen says plainly: "Painted portraits have a fixed look. Choose Drawn to customise every detail."
   - **Drawn** is today's `WizardSvg`, unchanged, with every slider.
   - Robe, staff and sigil:
     - Do not recolour painted art. That cannot be done faithfully and would be a false "matches your sliders" claim.
     - Painted mode keeps only two code overlays: a small **sigil badge** in the robe colour and a **frame trim** colour.
     - These are honest overlays, not a repaint.
2. **Files per preset**, at new paths only:
   - `public/assets/wizard/<preset>.webp` (idle), `<preset>-stress.webp` (being attacked / panic), and `<preset>-attack.webp` (casting).
   - 683×1024 WebP, matching the bosses, so the `FACE`-style crop table and `contain` sizing work the same way.
   - Plus `<preset>-thumb.webp` (square) for the picker.
3. **Component (owned by me as avatar-specific):** a new `src/ui/avatar/WizardArt.tsx` exporting `WizardArt` and `WizardArtFace`.
   - It renders the painted WebP for `mode === 'painted'`, otherwise the existing `WizardSvg`.
   - State: `panic` uses `-stress`. A new `attacking` prop uses `-attack` for 0.6 s after a side-a `launch` event, timed in engine time like panic.
   - Reduced motion keeps the image swap with no movement.
   - If an image fails to load it falls back to `WizardSvg`.
4. **Call-site swap (UI owner, coordinated):**
   - Replace `WizardSvg`/`WizardFace` with `WizardArt`/`WizardArtFace` at the 13 sites. The props are a superset, so this is a one-line change per site.
   - `DuelSlot.tsx` is duel-owned.
   - The `flip` prop is still needed, so the painted files should face right so a CSS mirror works.
5. **Storage and protocol (needs the owners):**
   - Add `appearance: { mode, preset, sigil }` to `Wizard` in `storage.ts`, validated with the bad-value-to-default rule.
   - For duels, either keep phase 1 solo-only (the duel shows the opponent's Drawn look), or add `mode`/`preset` as **enums** to `parseLook` (server owner), which keeps the "name plus appearance enums only" privacy rule.

### Sound effects: distinct attack and being-attacked cues
- **New files** (10), at new paths `public/audio/sfx/`:
  - `player-attack`, `player-hit`
  - `{clown,undertaker,revenant,devil}-attack`
  - `{clown,undertaker,revenant,devil}-hit`
  - All `.m4a` AAC, short (0.3–1.2 s), and loudness-matched to the existing cues.
- **Director mapping**, a change in my file `director.ts`. Sound stays tied to the event: attack on **launch** (a cast flourish), hit only on **arrival** (REQ-FDB-04).

| Event | Today | Proposed |
|---|---|---|
| `launch` side a | `cast` | `sfx/player-attack` (replaces `cast`; keep `cast` as the fallback if the file fails) |
| `launch` side b | bark `<boss>-attack` | cue `sfx/<boss>-attack` **plus** the existing bark (cooldown unchanged) |
| `impact` target a, amount > 0 | `hit` + hurt bark | `sfx/player-hit` + hurt bark |
| `impact` target b, amount > 0 | `hit` | `sfx/<boss>-hit` |
| `impact` amount 0, `counter`, `curse`, `ultimate`, others | unchanged | unchanged (zero-damage impacts stay silent) |

- **Duel:** the opponent is a wizard, so add `DirectorContext.foe: Boss | 'wizard'`. A wizard foe uses `player-attack`/`player-hit`. Wiring it is the duel owner's call site.
- **Tests:** in my files.
  - Update `tests/audio-director.test.ts` for the new mapping.
  - Add a test that every emitted `sfx/*` key exists as a file in the **additions** manifest.
  - Real decode of the 10 new files in `qa/media.mjs` (a browser run, later, with the token).

### Media manifests and provenance
- **Old manifest:** leave `media-manifest.sha256` (101) untouched. `tests/media.test.ts` keeps asserting 101.
- **Additions manifest:** add `evidence/midnight-shelter-rebuild/media-additions.sha256` (SHA-256 plus path).
- **Provenance file:** add `media-additions-provenance.json`. Per file it records:
  - the source tool (for example "MiniMax", "built-in image generation"),
  - the prompt or brief,
  - the date,
  - who generated it (the orchestrator),
  - who copied it into the repo (Kiro CLI),
  - and the statement "not human-reviewed for listening or likeness".
- **Verifier:** `scripts/verify-media.mjs` is shared. The owner should add the additions manifest as a second, separate check that still requires the 101 to be byte-identical.
- **Credits:** `CREDITS.md` and the credits screen (root/UI) name the real sources.

## What I need before editing
- The media files delivered to a staging folder outside `public/`, for example `/tmp/midnight-media-upgrade/`, with their sources noted.
- A go-ahead from the UI owner for the call-site swap and the `storage.ts` field.
- The duel owner's decision on duel scope.

Then I would:
1. Copy the bytes and write the manifest and provenance.
2. Add `WizardArt` and the director mapping.
3. Run the focused Node audio and director tests only.
