# v4 voice plan: regenerate every character voice (read-only audit and plan)

Kiro CLI, QA/audio session, 2026-12-03. Read-only: no code, assets, tests, Chrome or build were touched. Log: `/tmp/kiro-v4-voice-audit.log`.

## Counts (from files, not assumed)

**Current voice files:** `midnight-shelter-kiro/public/audio/voices/` holds **39** `.m4a` files. `content/voices.json` lists 39 keys and 39 files; they are part of the 101-file baseline (54 audio, 39 of them voices).
- **25 dialogue lines**, shown as text in story scenes. The current audio says **exactly** the displayed text (0 mismatches out of 25 keys used in `content/story.json`).
- **10 spoken barks**, heard in battle and not shown as text: `player-{ember,ash}-{cast,hurt,ultimate}` and `{clown,undertaker,revenant,devil}-attack`.
- **4 nonverbal laughs:** `{clown,undertaker,revenant,devil}-laugh`.

**Other dialogue keys reused as barks:**

| Key | Bark use | Also shown in |
|---|---|---|
| `<boss>-memory` | memory-ward bark (Devil: `devil-taunt`) | scenes |
| `player-*-defy` | curse broken | scenes |
| `player-*-death` | Result screen | scenes |
| `player-*-promise` | Wizard screen voice preview | scenes |

**Unvoiced story lines:** `content/story.json` has 32 lines; **10 narrator lines** ("Kiro Town" speaker) have **no voice key**. They are optional new scope (see the end).

**Unused legacy voices:** none. The legacy `midnight-shelter/src/lib/voice-manifest.ts` defines exactly the same 39 keys, and the rebuild uses all 39.

## Current provenance (from `evidence/midnight-shelter/campaign-audio-manifest.json`)
- **Dialogue and barks** (35): MiniMax Design `generate_speech:speech-2.8-hd`, composition `cmp_7674b97b4c2a`, one task per key.
- **Laughs** (4): `generate_speech:seed-audio-1.0` from a nonverbal prompt.
- **Current voice IDs:**

| Voice ID | Used for |
|---|---|
| `English_PatientMan` | Warden |
| `English_ConfidentWoman` | Ember |
| `English_Deep-tonedMan` | **both Ash and Tomas** (an identity clash; give them different voices in v4) |
| `English_Comedian` | Elias |
| `English_LovelyLady` | Mara |
| `Eglish_horror_movie_narrator_vv1` | Devil |

- **Emotion:** each line used a single provider emotion tag: calm, sad, angry, fearful or happy. That is the likely source of the flat or robotic delivery.
- **Generation scripts:** the legacy session ran its runners from `/tmp`; no generation script is in the repo. The prompts are the line texts in the manifest above. The rebuild has no TTS script.

## Rules for v4 generation (for the orchestrator)
1. **Paths:** write new files to `public/audio/voices-v4/<key>.m4a` with **the same 39 keys**. Never overwrite the 39 baseline files, the other 62 baseline files or the 22 v3 additions.
2. **Spoken text:**
   - The text spoken must be **exactly** the "Spoken text" column below. For dialogue it equals the displayed subtitle; do not rewrite it.
   - Do not put direction words, brackets or stage notes in the text sent to the model. Direction goes only into the provider's voice, emotion or style fields. If a model reads instructions aloud, that take is rejected.
   - Nonverbal tags such as breaths or a laugh inside the text are allowed only if the chosen model documents them as non-spoken. Otherwise rely on the voice or style prompt.
3. **Laughs:** a nonverbal model or prompt, with no words at all.
4. **Acting:**
   - Original English performances in a dark fantasy, Souls-like tone. **No impersonation** of any real actor or existing character.
   - Distinct voices per character, and Ash must not share Tomas's voice.
5. **Format:** mono or stereo AAC `.m4a`, 44.1 or 48 kHz, natural room-free dry read, peaks at or below −1 dBFS, a 50–150 ms lead-in. Keep the length close to the current one, because subtitle pacing does not depend on audio.

## Actor briefs
- **Ember** (player): weary, resolute young adult woman; tired but unbreakable; quiet strength, no heroic shouting except the ultimate.
- **Ash** (player): weary, resolute adult man; a lower register than Rowan; must be clearly different from Tomas.
- **Warden Rowan:** urgent, compassionate older guardian who has not slept in a week.
- **Elias / Grinwick:** hysterical and tragic; a clown's bright mania cracking into grief.
- **Tomas / The Pallbearer:** grieving, low, slow, exhausted father.
- **Mara / The Black Veil:** haunted but warm librarian; whispering menace that softens into her own voice when freed.
- **The Devil:** commanding, cruel, unhurried, amused; never shouts except in defeat (`devil-break`).

## Full table: 39 keys
"Spoken text" is what must be said. For `dialogue` it is also the on-screen subtitle; `bark` lines are heard only. The source column gives the current capability, task and version, with the current voice and emotion.

| key | type | spoken text (exact) | actor | emotional direction (not spoken) | where it plays in the rebuild | current source |
|---|---|---|---|---|---|---|
| warden-warning | dialogue | Kiro Town has not seen dawn in seven nights. We called for our finest wizard. Thank you for coming. | Warden Rowan: urgent, compassionate older guardian | urgent relief, voice worn from sleepless nights; warmth on "Thank you for coming." | scene story-intro#0 | generate_speech:speech-2.8-hd tsk_903a1b74ea5f ver_08515d9d55cb (English_PatientMan / calm) |
| warden-curse | dialogue | Those creatures were our neighbours. The Devil offered to save the people they loved. He took their souls instead. | Warden Rowan: urgent, compassionate older guardian | grief held down; quiet anger on "He took their souls instead." | scene story-intro#1 | generate_speech:speech-2.8-hd tsk_a2df4503eb26 ver_0407efbe75e2 (English_PatientMan / sad) |
| player-ember-promise | dialogue | Then I will break his contracts. No soul left behind. | Ember: weary, resolute young adult woman; tired but unbreakable | tired, quiet, absolute resolve | scene story-intro#3; Wizard screen "Preview voice" | generate_speech:speech-2.8-hd tsk_35f57a3d9e63 ver_2f09933c2644 (English_ConfidentWoman / calm) |
| player-ash-promise | dialogue | Then I will break his contracts. No soul left behind. | Ash: weary, resolute adult man (must NOT share Tomas's voice) | tired, quiet, absolute resolve | scene story-intro#3; Wizard screen "Preview voice" | generate_speech:speech-2.8-hd tsk_e9878fcaf44e ver_8202293dd78b (English_Deep-tonedMan / calm) |
| clown-taunt | dialogue | A wizard! Do a trick for me. Make the screaming stop. | Elias (Grinwick): hysterical, tragic; laughter cracking into grief | manic, too-bright, breaking into a plea on "Make the screaming stop." | scene miso-intro#0 | generate_speech:speech-2.8-hd tsk_2da7266d3631 ver_a1f2397c805f (English_Comedian / angry) |
| clown-memory | dialogue | I only wanted the children to laugh again. He promised they would never be afraid. | Elias (Grinwick): hysterical, tragic; laughter cracking into grief | the mask slips; small, ashamed, tearful | scene miso-intro#1; battle bark: Memory ward begins (cooldown 20 s; the Devil uses devil-taunt) | generate_speech:speech-2.8-hd tsk_01c2b3d2d60c ver_e9fcc64812e2 (English_Comedian / sad) |
| clown-release | dialogue | My name was Elias. I remember their laughter now. Please, do not let him take it again. | Elias (Grinwick): hysterical, tragic; laughter cracking into grief | his own gentle voice returns; shaky gratitude | scene miso-release#0 | generate_speech:speech-2.8-hd tsk_4d889a2555ef ver_5be129e2c391 (English_Comedian / sad) |
| warden-clown | dialogue | Elias is free. The funeral bell is still ringing. Follow it to the graveyard. | Warden Rowan: urgent, compassionate older guardian | breath of relief, then urgency returns on the bell | scene miso-release#2 | generate_speech:speech-2.8-hd tsk_53fc32de22b1 ver_98baaa4ef5c1 (English_PatientMan / calm) |
| undertaker-taunt | dialogue | I dug a grave for every neighbour. There is one left. It has your name. | Tomas (The Pallbearer): grieving, low, slow, exhausted father | low, slow, bone-tired threat; no shouting | scene rattle-intro#0 | generate_speech:speech-2.8-hd tsk_e9c8e620a74e ver_d0f21b9ea338 (English_Deep-tonedMan / angry) |
| undertaker-memory | dialogue | When the fever came, I stayed. He said he could bring my daughter home. | Tomas (The Pallbearer): grieving, low, slow, exhausted father | grief, voice catching on "my daughter" | scene rattle-intro#1; battle bark: Memory ward begins (cooldown 20 s; the Devil uses devil-taunt) | generate_speech:speech-2.8-hd tsk_2ab1bb40945f ver_ae98252470c5 (English_Deep-tonedMan / sad) |
| undertaker-release | dialogue | I am Tomas. I was afraid she would be alone. Tell her I never stopped looking. | Tomas (The Pallbearer): grieving, low, slow, exhausted father | quiet, broken, then tender on the last sentence | scene rattle-release#0 | generate_speech:speech-2.8-hd tsk_8313ee0b98cb ver_24d4e5269ed0 (English_Deep-tonedMan / sad) |
| warden-undertaker | dialogue | You brought Tomas back. The last contract is hidden in the town library. | Warden Rowan: urgent, compassionate older guardian | gratitude, then lowered and grave | scene rattle-release#2 | generate_speech:speech-2.8-hd tsk_09bb667b5248 ver_07e2ff9fd666 (English_PatientMan / sad) |
| revenant-taunt | dialogue | Every name in this book is a person I could not save. Shall I write yours next? | Mara (The Black Veil): haunted but warm librarian | whisper-close, sorrow under the threat | scene moth-intro#0 | generate_speech:speech-2.8-hd tsk_ec352b935eeb ver_e558ff642c4b (English_LovelyLady / angry) |
| revenant-memory | dialogue | I hid them between the shelves. He promised the fire would never reach them. Then he locked the doors. | Mara (The Black Veil): haunted but warm librarian | haunted, trembling at "he locked the doors" | scene moth-intro#1; battle bark: Memory ward begins (cooldown 20 s; the Devil uses devil-taunt) | generate_speech:speech-2.8-hd tsk_9bb742f30591 ver_c973f9595a79 (English_LovelyLady / sad) |
| revenant-release | dialogue | My name is Mara. He owns the promises, not the people. Destroy the first contract in the clock tower. | Mara (The Black Veil): haunted but warm librarian | warm and clear again, urgent on the instruction | scene moth-release#0 | generate_speech:speech-2.8-hd tsk_aa3fa8e5d783 ver_cf28d5a34744 (English_LovelyLady / sad) |
| warden-revenant | dialogue | The three souls are free. But the Devil can bind them again. End this in the clock tower. | Warden Rowan: urgent, compassionate older guardian | hope cut by fear; firm resolve on the last sentence | scene moth-release#2 | generate_speech:speech-2.8-hd tsk_baf1d93ddf4e ver_1f883248c371 (English_PatientMan / calm) |
| devil-taunt | dialogue | You call them curses. I call them agreements. At one hundred and twenty words a minute, let us see what your soul is worth. | The Devil: commanding, cruel, unhurried, amused | velvet contempt, unhurried; savours "one hundred and twenty words a minute" | scene devil-intro#0; battle bark substitute for the Devil memory ward (devil only) | generate_speech:speech-2.8-hd tsk_1bf946322665 ver_4f8aa75bf702 (Eglish_horror_movie_narrator_vv1 / angry) |
| player-ember-defy | dialogue | You preyed on their kindness. Their debts end with me. | Ember: weary, resolute young adult woman; tired but unbreakable | controlled anger, protective | scene rattle-intro#2; battle bark: you break a curse (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_1ec888b30521 ver_192c85926528 (English_ConfidentWoman / angry) |
| player-ash-defy | dialogue | You preyed on their kindness. Their debts end with me. | Ash: weary, resolute adult man (must NOT share Tomas's voice) | controlled anger, protective | scene rattle-intro#2; battle bark: you break a curse (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_ffc0b719368e ver_54c39f1a129f (English_Deep-tonedMan / angry) |
| devil-break | dialogue | No. Their names belong to me! | The Devil: commanding, cruel, unhurried, amused | shock turning to rage; a real scream on "belong to me" | scene victory#0 | generate_speech:speech-2.8-hd tsk_703151dab317 ver_b9368ef4f29d (Eglish_horror_movie_narrator_vv1 / angry) |
| warden-dawn | dialogue | Look! The sun. Elias, Tomas, Mara. You are all here. Kiro Town is alive again! | Warden Rowan: urgent, compassionate older guardian | disbelieving joy, nearly crying, rising to a shout on the last sentence | scene victory#2 | generate_speech:speech-2.8-hd tsk_699438cc8e5a ver_a9e353fe3008 (English_PatientMan / happy) |
| devil-soul | dialogue | Such a gifted wizard. Such a generous soul. Welcome to my collection. | The Devil: commanding, cruel, unhurried, amused | intimate, delighted, cruel generosity | scene defeat#1 | generate_speech:speech-2.8-hd tsk_ec736b058f8a ver_c055798176f5 (Eglish_horror_movie_narrator_vv1 / calm) |
| devil-march | dialogue | Rise, my faithful. Kiro Town is ours. | The Devil: commanding, cruel, unhurried, amused | commanding a crowd, triumphant | scene defeat#3 | generate_speech:speech-2.8-hd tsk_d53cc3cd163b ver_8450a52cd04f (Eglish_horror_movie_narrator_vv1 / angry) |
| player-ember-cast | bark (spoken, not shown as text) | By word and will! | Ember: weary, resolute young adult woman; tired but unbreakable | focused breath, a firm incantation, not shouted | battle bark: your completed cast (cooldown 12 s) | generate_speech:speech-2.8-hd tsk_27f8d472d597 ver_df14518e1b3c (English_ConfidentWoman / angry) |
| player-ember-hurt | bark (spoken, not shown as text) | Ah! Hold the ward! | Ember: weary, resolute young adult woman; tired but unbreakable | sharp pained gasp on "Ah!", then strained determination | battle bark: a hit on you (cooldown 7 s) | generate_speech:speech-2.8-hd tsk_c58b894a388f ver_d499f8924b85 (English_ConfidentWoman / fearful) |
| player-ember-ultimate | bark (spoken, not shown as text) | Soulfire convergence! | Ember: weary, resolute young adult woman; tired but unbreakable | gathered breath, rising to a full-voiced release | battle voice: your own Soulfire only | generate_speech:speech-2.8-hd tsk_258f5d0075a6 ver_9d4ed36e008d (English_ConfidentWoman / angry) |
| player-ember-death | dialogue | No! My soul! | Ember: weary, resolute young adult woman; tired but unbreakable | raw fear and disbelief, breaking | scene defeat#0; Result screen on defeat (then the boss laugh) | generate_speech:speech-2.8-hd tsk_c1816d66adcc ver_0279bf3c0ae5 (English_ConfidentWoman / fearful) |
| player-ash-cast | bark (spoken, not shown as text) | By word and will! | Ash: weary, resolute adult man (must NOT share Tomas's voice) | focused breath, a firm incantation, not shouted | battle bark: your completed cast (cooldown 12 s) | generate_speech:speech-2.8-hd tsk_b8892e47124a ver_7374dbc26336 (English_Deep-tonedMan / angry) |
| player-ash-hurt | bark (spoken, not shown as text) | Ah! Hold the ward! | Ash: weary, resolute adult man (must NOT share Tomas's voice) | sharp pained gasp on "Ah!", then strained determination | battle bark: a hit on you (cooldown 7 s) | generate_speech:speech-2.8-hd tsk_e3f9ee0d5292 ver_e260ea13001e (English_Deep-tonedMan / fearful) |
| player-ash-ultimate | bark (spoken, not shown as text) | Soulfire convergence! | Ash: weary, resolute adult man (must NOT share Tomas's voice) | gathered breath, rising to a full-voiced release | battle voice: your own Soulfire only | generate_speech:speech-2.8-hd tsk_ddac8eab17bf ver_4615a4acce3b (English_Deep-tonedMan / angry) |
| player-ash-death | dialogue | No! My soul! | Ash: weary, resolute adult man (must NOT share Tomas's voice) | raw fear and disbelief, breaking | scene defeat#0; Result screen on defeat (then the boss laugh) | generate_speech:speech-2.8-hd tsk_dde2a4ee7391 ver_7989ca4f7c9c (English_Deep-tonedMan / fearful) |
| clown-attack | bark (spoken, not shown as text) | One little mistake. One more scream. | Elias (Grinwick): hysterical, tragic; laughter cracking into grief | giggling menace, sing-song threat | battle bark: rival launch (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_d370346aecf7 ver_0ca94e8000a7 (English_Comedian / angry) |
| undertaker-attack | bark (spoken, not shown as text) | The bell tolls for you. | Tomas (The Pallbearer): grieving, low, slow, exhausted father | heavy, funereal, almost a sigh | battle bark: rival launch (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_d6e128aa6254 ver_4fb4fa103b89 (English_Deep-tonedMan / angry) |
| revenant-attack | bark (spoken, not shown as text) | Forget every word you know. | Mara (The Black Veil): haunted but warm librarian | cold whisper hardening into a command | battle bark: rival launch (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_a7fc809ed9b6 ver_a6e3bdbb1600 (English_LovelyLady / angry) |
| devil-attack | bark (spoken, not shown as text) | Your errors feed me. | The Devil: commanding, cruel, unhurried, amused | cold, quick, pleased | battle bark: rival launch (cooldown 9 s) | generate_speech:speech-2.8-hd tsk_9dc9a7b3c639 ver_cc1284d96bef (Eglish_horror_movie_narrator_vv1 / angry) |
| clown-laugh | nonverbal laugh | (nonverbal: no words) | Elias (Grinwick): hysterical, tragic; laughter cracking into grief | nonverbal only | Result screen on defeat, after your death line | generate_speech:seed-audio-1.0 tsk_82ef8faaa7e3 ver_789dd3c95324 (seed-audio prompt) |
| undertaker-laugh | nonverbal laugh | (nonverbal: no words) | Tomas (The Pallbearer): grieving, low, slow, exhausted father | nonverbal only | Result screen on defeat, after your death line | generate_speech:seed-audio-1.0 tsk_ca05da4bd1c8 ver_781a85340acc (seed-audio prompt) |
| revenant-laugh | nonverbal laugh | (nonverbal: no words) | Mara (The Black Veil): haunted but warm librarian | nonverbal only | Result screen on defeat, after your death line | generate_speech:seed-audio-1.0 tsk_635952c99852 ver_9e438dbf034a (seed-audio prompt) |
| devil-laugh | nonverbal laugh | (nonverbal: no words) | The Devil: commanding, cruel, unhurried, amused | nonverbal only | Result screen on defeat, after your death line | generate_speech:seed-audio-1.0 tsk_e91198774451 ver_425b33daf90e (seed-audio prompt) |

## First three previews (recommended)
1. **Player:** `player-ember-promise`, "Then I will break his contracts. No soul left behind." This tests the weary but resolute player tone. It is also the Wizard screen preview, so it is heard first.
2. **NPC:** `warden-curse`, "Those creatures were our neighbours. The Devil offered to save the people they loved. He took their souls instead." This tests compassion and grief with a held-down anger.
3. **Enemy:** `devil-taunt`, "You call them curses. I call them agreements. At one hundred and twenty words a minute, let us see what your soul is worth." This tests the commanding, cruel delivery and the longest line, including the spoken number.

Approve these three by listening (a human decision; not claimed here) before generating the other 36.

## Replacement mapping, later (owned files, not done now)
- **`src/services/audio/controller.ts`:**
  - Add a voice base switch: `voiceUrl(key)` resolves to `/audio/voices-v4/<key>.m4a`.
  - If the v4 file fails to load, fall back to `/audio/voices/<key>.m4a`, using the same mechanism as the SFX `fallbackCue`. Then a partial delivery never silences a line.
  - No director or key changes are needed, because the keys stay the same.
- **Tests:**
  - `tests/audio.test.ts`: v4 URL first, then fallback to v3 once, and the late-voice guard still applies.
  - `tests/audio-director.test.ts`: every emitted voice key exists in `voices-v4` once delivered, with no skips.
  - A new manifest test for the v4 files.
- **Evidence:** a new `evidence/midnight-shelter-rebuild/media-voices-v4.sha256` (39 lines) and `media-voices-v4-provenance.json`, with per key: tool, model, voice ID, task and version, the exact text, the direction, hash and duration. Write them only after all files are final.
- **Optional narrator scope** (needs the root content owner): the 10 unvoiced narrator lines would need new keys such as `narrator-story-intro-2`, a `voice` field added to `content/story.json` by root, and a narrator actor (a neutral, weathered storyteller). Their exact texts are the current `story.json` lines and must not be rewritten.
- **Credits:** update for the new voice IDs and model (root/UI owner).

## Update (superseding the 39-file regeneration above)
Following the latest user direction (less battle dialogue, more varied nonverbal cries), the scope is now:
- **25 story voice keys**: the story keys in the table above that are used by scenes, for both wizard voices (`STORY_VOICE_KEYS`). Their text is exactly the frozen displayed line, and files go to `public/audio/voices-v4/<key>.m4a`.
- **The 10 spoken battle barks are dropped** and not regenerated: `player-*-{cast,hurt,ultimate}` and `<boss>-attack`. The 4 old laughs are replaced by the new reaction pools.
- **54 nonverbal reactions** (`REACTION_FILES`): 6 actors (`player-ember`, `player-ash`, `clown`, `undertaker`, `revenant`, `devil`) × 9 takes (3 cast, 2 hurt, 2 laugh, 1 ultimate, 1 death).
  - Path: `public/audio/reactions-v4/<actor>-<kind>-<nn>.m4a`.
  - Short cries 0.3–1.5 s, laughs 1.5–3 s, with no words.
- **Warden** is story-only, with no reaction pool.

Implementation and API: `v4-audio-implementation.md`.
