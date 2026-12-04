# Story v3: coherence review, three pitches, and a recommended spine

**Author:** Kiro CLI (v3 root/spec owner). **Status:** a plan only. No content, runtime, QA or media file was changed. I ran no test, browser, build or server.

**Inputs read:**
- `midnight-shelter-kiro/content/{story,characters,chapters,voices}.json`
- `src/screens/{Briefing,MapScreen,Result}.tsx` (the text only)
- `evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md`
- the baseline media provenance: `evidence/midnight-shelter/campaign-{audio,video}-manifest.json` and `CAMPAIGN-ASSETS.md`

Line references are to `content/story.json` scene ids.

## 1. What the current story does well

- **Strong premise.** Kind neighbours (Elias, Tomas, Mara) are cursed by bargains made out of love. That gives every boss a sympathetic reveal (`*-memory`) and a release (`*-release`).
- **The final seals already carry the meaning.**
  - Elias: "Elias, your name is your own."
  - Tomas: "Tomas, your family is waiting."
  - Mara: "Mara, no promise can own your soul."
  - Devil: "By this name, the last seal breaks."
  - Typing a person's name back to them is the act of freeing them.
- **The media supports more than the text uses:**
  - `town-night` shows Rowan carrying a lantern and a **wax-sealed notice**.
  - `devil-intro` shows **three floating soul lanterns** above the Devil's throne and the clock gears reversing.
  - `town-dawn` shows the clock resuming and the three restored.
  - `soul-taken` shows the three re-forming beside the Devil.

## 2. Coherence gaps

| # | Gap | Where |
|---|---|---|
| G1 | **Repeated player line.** "Then I will break his contracts. No soul left behind." is the only `promise` voice. It plays in the prologue, Chapter I and Chapter III. "You preyed on their kindness. Their debts end with me." (`defy`) plays in Chapter II and the Devil scene. The player has no victory line at all. | `story-intro`, `miso-intro`, `moth-intro`, `rattle-intro`, `devil-intro`, `victory` |
| G2 | **The contract is never defined.** What it says, why breaking it needs *typed* words, and why a typo hurts are all left open. Cards, wards, curses, jinxes, memory and the seal have no story meaning. | all scenes, Briefing text |
| G3 | **The Devil is never unlocked.** The game never says why freeing three people opens the clock tower. Rowan says "The last contract is hidden in the town library" after Tomas, but the Devil's is the real last one, so this contradicts Mara's "first contract in the clock tower". | `rattle-release` → `warden-undertaker`, `moth-release` |
| G4 | **The fates don't connect.** Tomas's missing daughter never returns. The children Elias wanted to protect, and the families in Mara's library, are never seen again. Victory narration lists the three but resolves none of their wishes. | `rattle-intro`, `victory` |
| G5 | **Rowan's role is thin.** Rowan is a narrator who points to the next location. Why Rowan was spared, what "the Midnight Shelter" (the game's title) is, and what Rowan does in the endings are never explained. | all `warden-*` |
| G6 | **The bad ending is unmotivated.** Why do the freed three become monsters again when the wizard falls? The notes and narration say it happens but give no rule. | `defeat` |
| G7 | **Meta text in fiction.** The Devil's voiced taunt says "At one hundred and twenty words a minute". The chapter label says "Rival 120 WPM". The Briefing hard-codes "120 words a minute". The v3 balance change (request 2) may make "120" misleading unless 120 stays the honest rival pace. | `devil-intro`, `Briefing.tsx` |
| G8 | **Leftover vocabulary.** The Chapter II memory word is `whisker` (from the earlier animal-shelter game). `interruptWord`/`runeChain` in `chapters.json` are unused by the rebuild. | `chapters.json` |
| G9 | **The speaker label "The Wayfarer"** is shown for the player's lines even though the player chose a name. Whether the UI substitutes the name needs checking with the UI owner. | `speakers.player` |
| G10 | **Map and Briefing are rules-only.** The map says "Break four contracts in order". The Briefing gives WPM, accuracy and "New here" lines. Neither says *who* you are freeing or *what you will get*. | `MapScreen.tsx`, `Briefing.tsx` |

## 3. Three pitches (each keeps the characters, the 10 videos and all existing voice lines)

### Pitch A: "The Shelter Ledger" (recommended)

- **Rowan and the notice.** Seven nights ago the Devil nailed a wax-sealed notice to the Midnight Shelter. It is the **First Contract**, and its terms are simple: night lasts until every frightened soul signs.
- **The three bargains.** Elias, Tomas and Mara each signed one clause to save someone they loved. Each **signature** is one of three locks on the clock tower. Each **promise** they made burns in one of **three soul lanterns** above the Devil's throne, which is what the `devil-intro` video shows.
- **Rowan's refusal.** Rowan refused to sign and kept the Shelter's lamps burning. Rowan sent for a wizard.
- **What typing means.** A written contract can only be undone by exact writing, so every spell is written. Mistakes are ink blots, and the contract feeds on them. Spirit is the ink of your own name: when it runs dry, the ledger can take you.
- **What each victory does.** Freeing a person (typing their true name back as the final seal) erases their signature. That opens one lock on the tower and relights one lamp in the Shelter. Their promise still burns in its lantern, which is why the Devil "can bind them again" (`warden-revenant`).
- **The ending.**
  - With all three signatures erased, the tower door opens.
  - The First Contract's own clause is "night lasts until every frightened soul signs". Burning it frees the three lanterns, and the clock strikes dawn. In `town-dawn` the townspeople raise lanterns.
  - If you fall, the Devil adds *your* name to the ledger and uses your soul to relight the three promises. Elias, Tomas and Mara are dragged back into their cursed forms, which matches the existing defeat narration and `devil-march`'s "restored servants".

### Pitch B: "Seven Nights"

- Each night the Devil collects one more soul, and the town's bell counts the nights.
- The wizard must reach the tower before the seventh bell, with each chapter framed as one night.
- **Weakness:** it suggests a time limit, which contradicts "no overall Story timer". It also invents urgency the gameplay doesn't have.
- The causal link between the three people and the tower would still need explaining.

### Pitch C: "The Warden's Debt" (twist)

- Rowan *did* sign. The price was to bring a gifted wizard to the tower.
- The existing Rowan lines ("We called for our finest wizard. Thank you for coming.") become dramatic irony.
- The final scene reveals Rowan's clause, and victory frees Rowan too.
- **Weaknesses:**
  - It needs new Rowan voice lines for the reveal.
  - It changes the tone of the existing dawn line ("Look! The sun…").
  - It makes the guide untrustworthy in a game whose instructions come from Rowan, which hurts clarity.

**Recommendation: A.**
- It explains G2, G3, G5 and G6 with a single rule.
- It uses what the videos already show: the sealed notice, the three soul lanterns and the clock resuming.
- It gives every spell type a plain meaning, and it needs only a few new voice lines.

## 4. Recommended spine (Pitch A) in three acts

**One rule the player can repeat:** *The First Contract holds the night. Each person freed by writing their true name back erases one signature and breaks one lock on the tower. Break all three locks, then burn the contract to free their promises.*

### What each mechanic means (shown once in the Training Hall, then in hints)

| Mechanic | Meaning in the story | Hint wording (non-voiced) |
|---|---|---|
| Strike card | "Strike out a clause": your ink is a bolt | "Strikes cross out the boss's clauses. Bigger cards, bigger blots on the contract." |
| Ward card | A lamp blessing from the Shelter | "Wards are Rowan's lamplight: finish the whole verse to heal." |
| Typo | An ink blot: the contract drinks it | "A blot on your page. It hurts you and feeds your rival." |
| Curse | The boss's fine print fighting back | "Fine print! Answer it before it binds you." |
| Word jinx | The Devil's forgery of your words | "Forgery: the word you were writing changed." |
| Memory ward | Remembering the person, which cannot be forged (it already resists jinx) | "Remember their word. What you truly remember can't be forged." |
| Final seal | Writing the person's true name back. It must *reach* them, so it travels and can be intercepted | "Deliver their name. If a clause catches it, write it again." |
| Spirit | The ink of your own name | "Your Spirit is the ink in your own name. If it runs dry, the ledger takes you." |
| Soulfire | All the Shelter's lamps at once | "Every lamp in the Shelter answers you." |

### Act I: Arrival
- **Prologue** (`story-intro`, video `town-night`): keep all three voice lines. Add **one** narrator line after `warden-curse`. It adds only what Rowan does not say, so it doesn't repeat "seven nights" or "neighbours":
  - *"The notice Rowan carries is the First Contract. Every signature on it is a lock on the clock tower, and every promise burns in a lantern above the Devil's throne."*
- **Training Hall:** Rowan's "written magic" rules use the hint wording in the table above (UI text, non-voiced).
- **Chapter I: The carnival (Elias, Grinwick)**
  - Objective: "Write Elias's name back and break the first lock on the tower."
  - `miso-intro`: keep `clown-taunt` and `clown-memory`. Replace the repeated `player-{voice}-promise` with the new `player-{voice}-vow-elias` (§6).
  - Win, then `miso-release`: keep `clown-release`.
  - `warden-clown` stays verbatim. Add a narrator line before it: *"Elias's signature fades from the notice. The first lock on the tower breaks, and a lamp relights in the Shelter."*
  - Map: Chapter I shows a relit lamp and "1 of 3 locks broken".

### Act II: The two who stayed
- **Chapter II: The graveyard (Tomas, the Pallbearer)**
  - Objective: "The Devil made Tomas bury every road out of town. Free him and the roads open." This comes from `characters.json` and invents no new motive.
  - `rattle-intro`: keep `undertaker-taunt`, `undertaker-memory` and `player-{voice}-defy` (its first use, so it is no longer repeated).
  - `rattle-release`: keep `undertaker-release`.
  - **Fix G3** with a narrator line before `warden-undertaker`: *"Two locks broken. The last of the three signatures is in the library, in Mara's ledger."* The voiced "The last contract is hidden in the town library" then reads as "the last of the three", which is still true.
- **Chapter III: The library (Mara, the Black Veil)**
  - Objective: "Every name in Mara's ledger is someone she tried to hide from the fire. Free her and the names are released." This matches the taunt "a person I could not save" and the memory line "Then he locked the doors".
  - `moth-intro`: keep `revenant-taunt` and `revenant-memory`. Replace the repeated promise with the new `player-{voice}-vow-mara`.
  - `moth-release`: keep `revenant-release` ("Destroy the first contract in the clock tower") and `warden-revenant`.
  - Add a narrator line: *"The doors unlock. Among the names Mara hid is a girl called Nell, who went missing in the fever."* This sets up G4. Tomas says his daughter is missing, not dead ("Tell her I never stopped looking"), so a reunion contradicts no line. Nell is a new narrative fact, written in non-voiced text only.

### Act III: The tower
- **Chapter IV: The clock tower (the Devil)**
  - Objective: "Three locks broken. The tower is open. Burn the First Contract."
  - `devil-intro`: add a narrator line first: *"Three locks broken. Above the throne the three promises still burn, and the Devil holds them close."* This matches the video, where three lit lanterns strain toward his claw.
  - Then `devil-taunt`: keep it only if the engine keeps 120 as the honest rival pace (G7). Otherwise use the new `devil-taunt-v3`.
  - Then a new `player-{voice}-tower` replaces the second, repeated `defy`.
- **Victory** (`town-dawn`): keep `devil-break`, the narration and `warden-dawn`. Add:
  - narrator: *"The contract burns and the three lanterns fly free. Tomas finds Nell in the square. Elias hands out paper flowers. Mara reads the ledger aloud, and every name answers."*
  - new `player-{voice}-dawn`: "No soul left behind. Not one."
  - Result handoff: credits.
- **Defeat** (`soul-taken`): keep every voice line. Change the first narrator line to give the rule:
  - *"Your body falls. The Devil adds your name to the ledger, and with your soul he relights their three promises."*
  - The existing second sentence ("Elias, Tomas and Mara are dragged back into their monstrous forms") then follows logically.
  - The second narrator line stays.
  - Result: Retry (unchanged flow).

## 5. Handoff text (all non-voiced; proposed for the UI owner to read from content)

| Moment | Ch I | Ch II | Ch III | Devil |
|---|---|---|---|---|
| Map card subtitle | "Elias's signature" | "Tomas's signature" | "Mara's signature" | "The First Contract" |
| Briefing objective (first line) | "Write Elias's name back." | "Open the buried roads." | "Let the names walk out." | "Burn the First Contract." |
| Win result | "The first lock breaks." | "Two locks broken. The roads are open." | "Three locks broken. The tower door is open." | "The contract burns. The clock strikes dawn." |
| Loss result | "Elias is still bound. Try again." | "Tomas still guards the graves." | "The names are still locked in." | "Your name is in the ledger. Try again." |

The rules lines in the Briefing (rival pace, accuracy, typo cost) stay underneath the objective.

## 6. New voice lines needed (requests only; nothing generated yet)

Use the same MiniMax Speech-2.8-HD stock voices as the baseline: Ember `English_ConfidentWoman`, Ash `English_Deep-tonedMan`, Devil `Eglish_horror_movie_narrator_vv1` (provider spelling). Add the new lines **additively** under a new path with their own manifest (§7). Existing files are never replaced.

| New key | Speaker | Text | Replaces |
|---|---|---|---|
| `player-ember-vow-elias`, `player-ash-vow-elias` | player | "Elias. Hold on to that laughter. I'm going to write your name back." | repeated `promise` in `miso-intro` |
| `player-ember-vow-mara`, `player-ash-vow-mara` | player | "Mara, they're still people. I'll read every name." | repeated `promise` in `moth-intro` |
| `player-ember-tower`, `player-ash-tower` | player | "Three souls free. Now yours." | repeated `defy` in `devil-intro` |
| `player-ember-dawn`, `player-ash-dawn` | player | "Elias. Tomas. Mara. Go home." | new line in `victory` (the vow "No soul left behind" stays the prologue's) |
| `devil-taunt-v3` (only if G7 requires it; keep the existing taunt while 120 is honest) | devil | "You call them curses. I call them agreements. Write quickly, wizard. Your soul is the ink." | `devil-taunt` |

Optional, not required for coherence:
- `undertaker-dawn`, voiced as Tomas: "Nell? Nell! I never stopped looking."
- `warden-lantern-1/2/3`, short Rowan lines.

The narrator lines cover these if no new voices are generated.

## 7. Compatibility issues to settle before any edit

1. **Content tests.** `tests/content.test.ts` compares `content/*.json` with `content/snapshot.json` digests and requires 39 voices and 39 files. Any `story.json` or `chapters.json` edit, or any new voice key, fails those tests.
   - `tools/extract-legacy-content.mjs` must **not** be re-run, because it would regenerate from the legacy app and drop v3 text.
   - Needed: a v3 snapshot procedure and test change, coordinated with the engine/tests owner.
2. **Voice keys.** New keys must be resolvable by the audio controller and listed with paths in a v3 manifest. They must not be added to the original 101-file manifest.
3. **Devil pace (G7).** Decide whether "120 WPM" stays the real rival pace with the Devil made harder in other ways, or changes. If it changes, `devil-taunt`, the chapter label, `Briefing.tsx`, the README, the requirements and the FINAL-VERIFICATION wording all need updating.
4. **Map and Briefing text** live in UI source. Moving them into `content/chapters.json` fields (`objective`, `mapSubtitle`, `resultWin`, `resultLoss`) keeps story text in content. That is a UI-owner change.
5. **Memory words.** `whisker` should become story words such as `flowers` (Elias), `roads` (Tomas), `ledger` (Mara) and `midnight` (Devil). This affects engine tests that pin memory text, so it needs coordination.
6. **Speaker label.** Check with the UI owner whether "The Wayfarer" is replaced by the player's name.
7. **New narrator lines.** These add lines to existing scenes and play over the existing video. The scene durations (6–10 s) loop or hold the poster, which is acceptable because Next is manual.
8. **Spec text.** The rebuild's "media are immutable, never regenerate" rule stays for the original 101 files. Additive v3 media is now allowed under its own manifest (addendum).
9. **Pacing.** At most **one** new narrator line per scene before a battle; the endings may have two. Each line is under 30 words, so the 6–10 s videos don't stall.
10. **Voice lists.** Adding keys changes `voices.json`, the 39-voice assertions and `snapshot.json`. That is part of V3-T02. `player-{voice}-promise` and `-defy` stay in use (the prologue and Chapter II).

## 8. Independent critique applied

A read-only Kiro sub-agent reviewed this plan against `story.json`, `chapters.json`, `characters.json` and the video prompts. Accepted and applied:

- **Lanterns.** The lanterns are **lit** in `devil-intro`, so releases now break signatures and locks, and the promises stay lit until the contract burns.
- **Defeat.** It now says "adds your name", not "in place of theirs", so it agrees with "dragged back" and "restored servants".
- **Tomas.** The invented roads motive was dropped; the bargain from `characters.json` is used instead.
- **Mara.** The objective was aligned with "a person I could not save".
- **Prologue.** The duplicated "seven nights" and "neighbours" lines were removed.
- **Mechanics.** Spirit now has a meaning, and the Devil's own clause is stated.
- **Voice lines.** Three were shortened: `vow-mara`, `tower` and `dawn`.

## 9. Decision and implementation (2026-12-03)

- **Decision.** The root selected Pitch A, "The Shelter Ledger", as a user-authorised refinement in the critique-corrected form (§8). No further approval is needed.
- **Implemented in `content/story.json`:**
  - one narrator bridge each in the prologue, the Chapter I and III intros, the three releases and the Devil intro, never as a scene's first line;
  - rewritten non-voiced narration in `victory` and the first narration line of `defeat` ("adds your name to the ledger … relights their three promises").
- **Removed:** the repeated player lines `player-{voice}-promise` (Chapter I and III intros) and `player-{voice}-defy` (Devil intro). The prologue keeps `promise`, and Chapter II keeps `defy`.
- **Unchanged:** every other voiced line is verbatim and in its original order (checked by script), and no new voice key is used. The scene count stays 10 and the voice count 39.
- **Implemented in `content/chapters.json`:** `objective`, `mapSubtitle`, `resultWin`, `resultLoss`, `newHere`, and the memory words `lantern`, `roads`, `ledger`, `midnight`. `whisker`, `necromancy` and `infernal` are gone.
- **Screens:** `MapScreen`, `Briefing` and `Result` now read these fields.
- **New voices (§6):** not generated and not referenced. They are optional only (V3-T04 is conditional).
- **The Devil's spoken "120 words a minute"** stays honest only while the engine keeps 120 as the real rival pace (V3-BAL-01).
