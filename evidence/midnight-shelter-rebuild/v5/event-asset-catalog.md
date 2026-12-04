# v5 event and asset catalogue (derived from code, 2026-12-03; refreshed to the FINAL v5 code)

## Final v5 state (what changed since the plan version of this file)

- **Accuracy gate removed everywhere** (engine `arrive()` branch deleted; `config.gate` is always 0 and ignored).
  - The `final-failed` event is **no longer emitted**. It remains in the `EventKind` type as legacy only.
  - No UI states an accuracy requirement any more (Briefing, stage note, typing strip, Result, Practice, duel rules). Accuracy is an informative score.
  - Exact typing, typo Spirit cost and the rival assist are unchanged.
- **Memory ward.** Seeded per-rival banks of 22/22/22/24 words that never repeat the last 2. Reveal is 3.0/2.6/2.2/1.8 s and Peek 2.0/1.7/1.5/1.2 s (Grinwick, Pallbearer, Black Veil, Devil). Training uses Grinwick's 3 s. The panel and engine texts state the real seconds, and say "memorise before you type" and "Enter peeks".
- **Journey map** (`MapScreen` + `src/screens/map/*`):
  - the painted bitmap `/v5/scenes/journey-map.webp`, with a drawn SVG fallback on error;
  - the wizard token walks only on the first map visit after a real Story win;
  - reduced motion: no walk, the same arrival sentence;
  - phone: a vertical route.
- **NPC art** (`/v5/npc/*.webp`, built-in image generator): Warden Rowan in every scene; Elias, Tomas and Mara only in their own release scenes. Intros keep the monster art; voice keys are unchanged.
- **Dawn reunion still** `/v5/scenes/dawn-reunion.webp`: the victory scene's lines 2 and 3, shown whole with `contain`.
- **Player-wizard films** (MiniMax, 8 clips, 1280×720, 3.0 s):
  - a painted preset's Soulfire cut-in plays `/v5/video/<preset>-ultimate.mp4`;
  - a painted preset's Story finisher opens with `/v5/video/<preset>-seal.mp4` (3 s, after the real winning arrival), then the v4 boss finisher (8 s);
  - a custom (drawn) wizard keeps the identity-neutral v4 clips and is shown in its own frame (dock portrait or cut-in medallion), never composited into the film;
  - duel cut-ins show the caster's preset film (look enums only) and follow the server clock and reduced motion.
- **Voice atmosphere** (`src/services/audio/voiceEffects.ts`): voice-only parallel wet reverb. Player 12 % (0.6 s), Warden 10 % (0.8 s), enemies 20 % (1.6 s). The dry path is unchanged and the asset files are untouched.

The tables below keep the original inventory. Rows that changed are marked **[v5]**.

Root Kiro CLI. Read-only inventory of what the game **actually** does today. Source of truth:
- engine `EventKind` and every `addEvent` in `src/shared/engine/battle.ts` and `types.ts`;
- app flow `Screen`/`FlowEvent` in `src/app/flow.ts`;
- `src/app/sceneMusic.ts`, `src/services/audio/director.ts` and `reactions.ts`, `src/screens/Result.tsx`;
- `src/cinematics/manifest.ts`;
- `content/story.json` (10 scenes) and `chapters.json`;
- `src/battle/hints.ts`;
- the duel protocol `src/shared/protocol.ts` and `src/screens/DuelSlot.tsx`.

Nothing here is a new implemented feature. Rows marked **requested** or **new** are production candidates only.

## Legend

**Audio categories:**
- **music**: looped score (`menu`, `ambience`, one per boss).
- **cue**: one-shot UI or effect file in `public/audio/*.m4a`.
- **sfx**: the 10 v3 attack/hit effects in `public/audio/sfx/`.
- **reaction**: v4 nonverbal `nv:<actor>:<kind>`, with kinds cast, hurt, laugh, ultimate and death. 54 takes in `public/audio/reactions-v4/` are present but their final manifest is pending.
- **story voice**: a spoken story line. 39 originals in `public/audio/voices/`; 25 v4 regenerations in `public/audio/voices-v4/`, with the final manifest pending.

**Reaction rules** (`reactions.ts`):
- Cooldowns: cast 6 s, hurt 2.5 s, laugh 9 s, ultimate 0, death 0.
- Priority: death, ultimate and hurt 3; cast 2; laugh 1. One voice at a time, a story line always wins, and no take repeats back to back.

**Status:**
- **existing**: the file and the wiring exist.
- **requested**: asked for in V5 and not made.
- **new**: a proposed asset.
- **pending**: being made by another owner.

**Frequency:**
- **per key**: every keystroke. Never a cutscene, never a voice.
- **frequent**: several times a minute.
- **per battle**, **per chapter**, **once**.

**RM** means reduced motion (`data-motion=reduce`). It must keep the information and drop the motion.

## A. Menus, onboarding, settings, system

| Event (code) | Trigger | Player sees now | Visual candidate | Audio now | Rules | Status | Freq |
|---|---|---|---|---|---|---|---|
| Title screen (`Screen title`) | app start, `open title` | Title buttons: `begin`, `continue`, `practice`, `duel`, `wizard`, `gallery`, `credits`; Sound button | Slow candle and fog idle (CSS); no video | Sound is off until chosen; then music `menu` + `ambience` | Sound off means silent; RM keeps it static | existing | once per session |
| Sound on/off (`data-action=sound`) | click | `data-sound` on/off | — | Context created or closed, cache dropped | Off closes the AudioContext | existing | rare |
| Wizard chooser (`Screen wizard`, `wizard-done`) | `begin-story`, `open wizard` | Mode: painted or custom; 4 portraits; custom enums; name, pronouns and bio (pronouns and bio are local only) | Portrait idle and cast preview (existing CSS) | music `menu` | Private fields never leave the browser | existing | once, then rare |
| Prologue cinematic `story-intro` | first `begin-story` | 4 lines (below) | video `town-night` | 3 story voice lines + `ambience` | Enter next or skip; Space pause; RM shows the poster | existing | once |
| Training Hall (`Screen training`, `TRAINING_STEPS` cast, typo, heal, curse, memory, ultimate) | after the prologue | One lesson line per step; Continue / Skip step / Skip training | Battle UI with a quiet rival | music `menu`; battle sfx and reactions | Nonfatal; pause dialog (fixed in v4 to show during the cut-in) | existing | once |
| Settings dialog | Settings button, pause Settings | Master/music/effects/voice levels, Mute everything, Reduced motion system/on/off, Typo assist | — | Levels apply live; mute sets master to 0 | Opening it in a battle pauses (`useBattleScreen`) | existing | rare |
| Pause dialog (engine `pause`, "Paused.") | Esc, window blur, Back | "Paused" / "Training paused" dialog | Dim; clocks frozen | Audio suspended; a story voice is cancelled | Pause during the cut-in holds the engine, clip and audio together | existing | per battle |
| Quit dialog (`quit-request`, `quit-confirm`, `quit-cancel`) | Leave in pause | "Leave battle?" | — | — | No result panel on leave | existing | rare |
| Hidden tab (`visibilitychange` in `App.tsx`) | tab hidden | (battle: pause) | — | Audio pause and resume | **Not browser-verified** | existing | rare |
| Gallery (`Screen gallery`, `replay-scene`) | Title or Map | 10 scenes with Play | Scene videos | as the scene | Replay records nothing | existing; **no finisher replay buttons** (gap) | rare |
| Credits (`Screen credits`) | Title, or after victory | Credits text | — | music `menu` | — | existing | once |
| Errors: duel `error` (codes bad-json, bad-frame, too-large, unknown-type, bad-field, phase, not-found, full, busy, already-in-room, no-room, rate-limit); connection `lost`; `closed` (opponent-left, idle, server-closing, host-left) | server or socket | Error or notice text in the duel screen | — | none | Never a cutscene | existing | rare |
| Offline | no server for duels | Solo play needs no network; the duel shows a connection notice | — | none | — | existing | rare |

## B. Story journey and chapter boundaries

| Event | Trigger | Player sees now | Visual candidate | Audio | Optional line (only where meaningful) | Status | Freq |
|---|---|---|---|---|---|---|---|
| Map (`Screen map`) **[v5]** | after a release, or `open map` | Journey map: painted bitmap, route board, 5 stops, chapter buttons (same labels), destination panel, one polite status line | Bitmap `/v5/scenes/journey-map.webp` (SVG fallback); the live wizard token | music `menu` + `ambience` | none | **implemented** | per chapter |
| Travel to the next node **[v5]** | first map mount after a real Story win of the newest stop (in-memory, never on revisit or reload) | "On the road from X to Y." then an arrival sentence ("Elias is free. Next destination: …") | 1 s WAAPI walk plus road draw-in; RM: no motion, same sentence | none (future candidate: a soft travel cue) | none | **implemented** | per chapter |
| Chapter select (`select-chapter`) → intro cinematic or briefing | Map button | First time: intro scene; later: briefing | — | — | — | existing | per chapter |
| Briefing (`Screen briefing`, `start-battle`) **[v5]** | after the intro | ≤ 3 lines; "Type the final seal exactly, then let it land." (no accuracy requirement) | Boss portrait | music `menu` | — | existing | per attempt |
| `miso-intro` / `rattle-intro` / `moth-intro` / `devil-intro` | first chapter entry | 3, 3, 3 and 2 lines (§F) | videos `clown-intro`, `undertaker-intro`, `revenant-intro`, `devil-intro` | story voices | as written (§F) | existing | once each |
| `miso-release` / `rattle-release` / `moth-release` **[v5]** | `result-continue` after a story win | 3 lines each; the freed person is labelled Elias / Tomas / Mara | release videos; the speaker portrait is the **freed human** (`/v5/npc/elias|tomas|mara.webp`); Rowan's painted portrait | story voices (+ voice reverb) | as written | **implemented** | once each |
| `victory` → credits **[v5]** | `result-continue` after the Devil win | 3 lines | `town-dawn` video for the Devil's line, then the staged painting `/v5/scenes/dawn-reunion.webp` (contain, whole image) for the narration and Rowan's line | story voices; cue `celebration` on the result | as written | **implemented** | once |
| `defeat` (soul-taken) | **only** `watch-defeat` on a Devil story loss result (optional since v4) | 5 lines | video `soul-taken` | story voices (music none) | as written | existing | optional |

## C. Battle start, cards, typing (Story, Practice, Training, Duel share the engine)

| Engine event / stage | Trigger | Player sees now | Visual now → candidate | Audio now | Rules | Status | Freq |
|---|---|---|---|---|---|---|---|
| `start` | battle begins | "A against B. Choose a spell card." | Stage, HUD, lane | music: boss score | — | existing | per battle |
| Hint (`hint`: memory, curse:ink, curse:bones, curse:swarm, curse:mirror, curse:storm, jinx, final, counter) | first occurrence | Blocking card with one sentence (`hints.ts`); clocks frozen | Card | none | Enter or click after a 400 ms guard; shown once | existing | once each |
| Hand dealt (stage `choose`) | `nextStage` | 3 illustrated cards (name, stars, text, damage, heal, letters, risk) | Card deal: scale 96 → 100 % (v4 fix) | none | RM: no animation | existing | frequent |
| `choose` | key 1/2/3 or tap | "A chooses X (N stars)." + SELECTED | Card turn hand-off (`CastPanel` turn) | none | — | existing | frequent |
| Typing progress (stage `cast`) | **per key** | Typed, next and rest text; Accuracy and pace | Letter colour | **silent by design** (`director.ts`) | **Never voice, never cutscene** | existing | per key |
| `typo` | wrong key | Red pending text, "WRONG KEY" cue, −N Spirit, 1 s panic portrait | Panic or stress portrait (painted `-stress.webp`) | boss `laugh` reaction (9 s cooldown) | Backspace repairs; no refund | existing | frequent |
| Jinx: `jinx` (telegraph) → `jinx-applied` / `jinx-resisted` | rival jinx packet lands | Big WORD JINX label, old → new word; "The ward resists the jinx. −N" | Telegraph banner | cue `curse` | Memory and final seal resist | existing | per battle |
| `cast` (finish) / spell launch `launch` | last letter | "A casts X: N damage at B. It lands in 2.8 seconds." | Packet with motif glyph; launch burst | sfx `player-attack` + `nv:player-*:cast` (6 s) | — | existing | frequent |
| `heal` | ward card finished | "A heals N Spirit." / already full | Spirit meter gain pulse | none | — | existing | per battle |
| Broken-ward fizzle (`cast` "unfinished spell fizzles") | **duel only**, own ward breaks | strip text; stage `done` | — | none | Duel lockout | existing | rare |

## D. Rival, lane, packets, health

| Event | Trigger | Player sees now | Visual | Audio | Status | Freq |
|---|---|---|---|---|---|---|
| Rival windup / opening / stagger (`botMoveView`) | engine clock | Rival meter "WINDUP · move n/N", "OPENING · Xs", "STAGGERED · Xs"; pace label | Meter fill | none | existing | continuous |
| Rival `launch` | windup complete | Incoming packet "Name: N dmg · N.Ns" | Packet, burst | sfx `<boss>-attack` + `nv:<boss>:cast` | existing | frequent |
| Lane travel | every frame | Packet positions; **LETHAL** / **FINISHING** tags | Packets | none | existing | continuous |
| `counter` (clash) | packets meet | "A's spell and B's spell collide…" + CLASH mark | Clash mark at the meeting point | cue `counter` | existing | frequent |
| `impact` on the player / on the rival | arrival with damage | "spell lands on X: −N Spirit"; meter pulse; stress portrait | Stage recoil; boss stress image | sfx `player-hit` + `nv:player:hurt` / sfx `<boss>-hit` + `nv:<boss>:hurt` | existing | frequent |
| `stagger` | player hits during a windup | "B staggers. An opening of X s." | Meter STAGGERED | `nv:<boss>:hurt` | existing | per battle |
| `phase` | boss Spirit crosses a phase threshold (e.g. Devil inferno 60 %, last-rite 30 %) | "B: <phase>. The attacks change." + Phase n/m label | Phase banner (Stage `.phase`) | `nv:<boss>:laugh` | existing; **phase VFX candidate** (Devil only, short) | 1–2 per battle |
| `ward-break` | Spirit 0 | "B's ward breaks. A can cast the final seal." | — → **candidate**: short native crack VFX (≤ 0.6 s) | none | existing text; VFX **new** | once per battle |
| `lost` (player Spirit 0, Story/Practice) | engine | → finale(death) the first time per chapter; else result | §H | — | existing | per loss |

## E. Curses, memory, Soulfire, final seal

| Event | Trigger | Player sees now | Visual | Audio | Rules | Status | Freq |
|---|---|---|---|---|---|---|---|
| `curse` (ink, bones, swarm, mirror, storm) | rival curse packet lands | "…curse reaches A. Defend in 1 second." then the task: ink: type the word; bones: J/K/L order; swarm: type any ghost name; mirror: type it backwards; storm: arrow order | Curse panel; ghosts (swarm) | cue `curse` | The timer runs (`curseSeconds` 10/9/8/7); active curse slows the rival (`defenceTempo`) | existing | per battle |
| `curse-reset` | wrong key in bones/storm | "START AGAIN. The order restarted." | Typing cue | none | — | existing | frequent while cursed |
| `curse-broken` | task done | "A breaks the X curse." (Soulfire +20) | — | `nv:player:laugh` | — | existing | per curse |
| `curse-failed` | timer out | "A fails the X curse and loses N Spirit." | Spirit pulse | cue `hit` + `nv:<boss>:laugh` | — | existing | per curse |
| `memory` (ready → study → hidden) **[v5]** | memory script item | "Memorise the word before you type: … it shows for N seconds … While it is hidden, Enter peeks for M seconds (costs S Spirit)." → LOCKED → "The word is hidden. Type it from memory." | Memory panel reveal, then lock | none | Seeded bank word; reveal 3.0/2.6/2.2/1.8 s | **implemented** | per battle |
| `peek` **[v5]** | Enter while hidden, or the Peek button | "Peek: the word shows for M seconds. −4 Spirit" (M = 2.0/1.7/1.5/1.2) / not enough Spirit | Reveal again | none | Practice free | **implemented** | rare |
| Memory answer | correct word typed | `cast` "finishes Memory ward" → packet (12 damage) | Packet | sfx `player-attack` + cast reaction | — | existing | per battle |
| Soulfire charge | casts (+12), ward casts (+10), broken curses (+20), memory (+charge) | Soulfire meter %; button enabled at 100 | Meter | none | — | existing | continuous |
| `ultimate` start ("SOULFIRE CONVERGENCE…") → cut-in → wave launch → impact **[v5]** | Shift+Enter or tap when full | Cut-in 3.0 s (`cutinSeconds`), title + one sentence; then "clears N incoming spells…"; 25 damage wave | painted: `/v5/video/<preset>-ultimate.mp4` (no drawn figure); custom: v4 `/v4/video/ultimate.mp4` + framed medallion; duel: the caster's look, server clock, reduced motion honoured | cue `ultimate` + `nv:player:ultimate` | Pause holds it (not in duels); RM poster | **implemented** | ≤ 1–2 per battle |
| `final` (seal open) **[v5]** | rival `ward-break` | "the final seal is open. Type it, then it must arrive." + seal text (per chapter: "Elias, your name is your own." / "Tomas, your family is waiting." / "Mara, no promise can own your soul." / "By this name, the last seal breaks.") | Seal task panel (the gate note is removed) | none | Jinx-resistant; exact typing | existing | once per battle |
| Seal launch / flight (`data-seal-flight`) | seal typed | Seal packet "FINAL SEAL"; the caster keeps a hand (v3) | Seal packet | sfx `player-attack` | — | existing | once+ |
| `final-countered` | seal clashes (duel; unreachable in Story) | "final seal was countered. Cast it again." (may be replaced in the same step by the reopened `final` line) | — | cue `counter` | — | existing | rare |
| `final-failed` (accuracy gate) **REMOVED (legacy)** | never: the engine no longer checks accuracy on arrival | — | — | — | Kept only as a type member | **not emitted** | never |
| `won` (seal arrives) **[v5]** | seal lands | "A's final seal arrives. The contract breaks." → SealStrike hold (~0.6 s) → finisher (Story) | painted preset: `/v5/video/<preset>-seal.mp4` (3 s, caption "You channel the final seal and release it.") then the v4 boss finisher (8 s); custom: the v4 finisher only, with a framed avatar | `nv:<boss>:death` | Story: finisher once; Practice: result directly | **implemented** | per win |

## F. Story voice lines (exact text in `content/story.json`; do not change voiced text)

**story-intro:**
- warden-warning: "Kiro Town has not seen dawn in seven nights…"
- warden-curse
- narrator (unvoiced, copy and original wording)
- player-{voice}-promise

**miso-intro:** clown-taunt, clown-memory, narrator.

**miso-release:** clown-release, narrator, warden-clown.

**rattle-intro:** undertaker-taunt, undertaker-memory, player-{voice}-defy.

**rattle-release:** undertaker-release, narrator, warden-undertaker.

**moth-intro:** revenant-taunt, revenant-memory, narrator.

**moth-release:** revenant-release, narrator (Nell named), warden-revenant.

**devil-intro:** devil-taunt (v4 text), narrator.

**victory:** devil-break, narrator, warden-dawn.

**defeat:** player-{voice}-death, devil-soul, narrator, devil-march, narrator.

Counts:
- **22 voiced keys** (25 with both player aliases); all others are narrator text only.
- Old spoken battle barks (`*-attack`, `*-laugh`, `*-hurt`, `*-cast` and `*-ultimate` in `voices/`) are original files that **are no longer played in battle** (v4 nonverbal rule).

## G. Practice

| Event | Player sees | Audio | Status |
|---|---|---|---|
| Practice setup (`Screen practice`, `start-practice`) | Rival tiles with WPM, pace presets 10/32/60/90/120/150 and slider | music `menu` | existing |
| Practice battle | as §C–E; first-occurrence hints still on; peek free; **no seal gate already** (`practiceConfig` gate 0, peekCost 0) | boss score | existing |
| Practice win or loss → result **directly** (no finale) | Result panel, Retry → battle | `victory` cue or defeat chain (`Result.tsx`: cue `defeat`, `nv:player:death` then `nv:<boss>:laugh`) | existing |

## H. Endings, results, retry

| Event | Trigger | Player sees | Visual | Audio | Rules | Status | Freq |
|---|---|---|---|---|---|---|---|
| Finisher finale (`finale` kind finisher) | Story `battle-won` | 8 s, beats seal, circle, beam, shatter, release (Devil: slay), title "CONTRACT BROKEN" / "THE FIRST CONTRACT ENDS"; Skip / Pause | v4 clips clown/undertaker/revenant/devil.mp4 (caster-free) + live wizard layer | finale cues (`audioPlan.ts`), boss score ducked | Enter/Esc skip after 400 ms; Space pause; RM poster + stepped captions | existing | per story win |
| Death finale (`finale` kind death) | **first** Story loss per chapter (`finale-death-<chapter>`) | 6 s, beats falter, circle, claim, ash, title "SOUL CLAIMED" | v4 death.mp4 + live wizard | `nv:player:death` → `nv:<boss>:laugh` once | Skip cancels pending cues | existing | first loss per chapter |
| Repeat loss | later Story losses | Fast result; `replay-death` option | — | defeat chain on the result | — | existing | per loss |
| Result won / lost **[v5]** | after the finale or directly | Outcome, why, accuracy as a score, Retry focused (lost), Continue, Map, Title, `replay-death`, `watch-defeat` (Devil) | — | `victory`/`celebration` cue, or the defeat chain (unless `audioHandled`) | No automatic restart | existing | per battle |
| Retry → briefing (Story) / battle (Practice) | Retry | — | — | voice cancelled | — | existing | per loss |

## I. Duel (private friend duels)

| Event | Trigger | Player sees | Visual | Audio | Status |
|---|---|---|---|---|---|
| Menu (`screen menu`), create or join (`create`, `join`) | Duel button | Name, room code field, privacy note | — | music `menu` | existing |
| Lobby (`room`, `ready`) | room joined | Players, look, Ready/Not ready | Avatars | — | existing |
| Countdown (`start`) | both ready | 3 s countdown | — | — | existing |
| Battle (`snap`) | — | Same battle UI; rival is a wizard (effects-only audio, no opponent voice: private) | — | sfx only for the opponent | existing |
| Away notice | blur | "You are away. The duel keeps running." | — | — | existing |
| Own ward broken (lockout) | Spirit 0 | "Your ward is broken. Defend and wait." | — | — | existing |
| End by seal (`end`, reason seal) | seal lands | Inner finale duel-won / duel-lost (6 s, death.mp4, the **defeated** wizard's live avatar, "RIVAL SEALED" / "SOUL CLAIMED") → result | v4 death.mp4 | loser hears their own death reaction | existing |
| End by opponent-left or idle; `closed`; connection lost | — | Plain result or notice, **no finale** | — | — | existing |
| Rematch | both press Rematch | "wants a rematch" status → countdown | — | — | existing |

## J. Coverage gaps (honest, final v5 state)

- **Still not built (future candidates only):**
  - phase and ward-break VFX beyond text and meter;
  - a travel sound on the map;
  - Gallery finisher and death replay buttons (`replay-death` exists on the Result);
  - an NPC portrait for Nell (she appears in the reunion painting only).
- **Per-preset films exist only for the 4 painted presets.** A custom wizard never gets a film claiming its robe or hair; it gets the neutral clip and a framed avatar.
- **Film caveats** (wizard-video-assets.md):
  - the Morrow seal film's face reads a little younger than the portrait (costume, hair and staff match);
  - the Rowan seal film shows rune carving and a beam, not a ground strike. The caption only says the seal is channelled and released.
- **Unused originals** (preserved, not wired):
  - cue `town-screams.m4a`;
  - `mailroom.webp`, `reception.webp`, `crown.webp`, `hat.webp`, `lantern.webp`, `familiar-cat-v2*.webp`;
  - `miso*`, `moth*`, `rattle*`.
  - The old spoken battle barks in `audio/voices/` are no longer played in battle.
- **Unverified:** hidden-tab behaviour, Safari/Firefox, devices, VoiceOver, human listening and comprehension.
- **Never** give per-key typing a voice or a cutscene.
