# v4 story voices: ASR verification (machine check only)

Date: 2026-12-03. Read-only check by Kiro. No media, app source or config was changed or copied. This is a Whisper transcript comparison. It is not human listening and says nothing about emotion or acting quality.

## Inputs
- ASR: MiniMax Design `transcribe`, Whisper, version `ver_881b86660df6` (source `ver_4c15b7f44e71`), SRT `/Users/wellesley/Movies/Hub/Projects/Untitled Project/store/ver_881b86660df6.srt` (67 cues).
- Reel: 240.17 s verification WAV of the 25 final clips (1 s silence between clips). Offsets come from `v4-story-source-jobs.json` → `verificationWav.offsets` (same table as `v4-story-ingest.md`).
- Expected text: the same table. I checked it against the current `midnight-shelter-kiro/content/story.json` voice lines (`{voice}` expands to ember and ash). All 25 texts match, including the new Devil taunt.
- Method: each cue was assigned to the clip whose window it overlapped (±0.5 s slack, because Whisper cue starts run 0.2 to 0.8 s early). Words were compared after lowercasing and stripping punctuation, then diffed word by word.

## Result: 18 exact, 3 harmless variants, 4 unresolved. It is NOT "all 25 exact".

| Class | Count | Clips |
|---|---|---|
| Exact words (punctuation/case only) | 18 | clown-memory, clown-release, clown-taunt, devil-break, devil-soul, devil-taunt, player-ash-death, player-ash-defy, player-ash-promise, player-ember-death, player-ember-defy, revenant-memory, revenant-release, revenant-taunt, undertaker-release, warden-clown, warden-revenant, warden-undertaker |
| Harmless orthographic/proper-name variant | 3 | devil-march, undertaker-taunt, warden-curse |
| Unresolved possible word mismatch | 4 | player-ember-promise, undertaker-memory, warden-dawn, warden-warning |

### Normalisation applied (only these)
- Punctuation and case (`Devil`/`devil`, `!`/`.`/`,`).
- Split sentences: `promises. Not the people.` for `promises, not the people`, and `write... Yours.` for `write yours`.
- Not blanket-ignored; each is a specific variant:
  - `Kirotown` for `Kiro Town` (devil-march, 36.20-38.62). Spoken the same, spelling variant. The ASR wrote `Kiro Town` as two words in warden-dawn and warden-warning.
  - `neighbor` for `neighbour` (undertaker-taunt 165.36-174.40; warden-curse 183.62-197.48). US spelling by ASR. The word is present.
- Proper names: Elias, Mara, Tomas and Kiro came back as expected everywhere. There were no Thomas, Kyro or other homophones in this ASR run, so no name needed a homophone allowance.

### Unresolved (do not count as passing)
| Clip (reel window) | Cue time | Expected | ASR raw | Difference |
|---|---|---|---|---|
| player-ember-promise (91.43-100.11) | 91.18-92.04 | Then I will break his contracts. No soul left behind. | You preyed on their kindness. Then I will break his contracts. No soul left behind. | Added 5 words at the start. The cue is 0.86 s long for 5 words and ember-defy ended at 90.43 followed by silence, so this may be a Whisper repeat artefact. Cannot confirm. |
| undertaker-memory (140.32-152.03) | 145.20-150.30 | When the fever came, I stayed. He said he could bring my daughter home. | When the fever came, I stayed. He said he could bring me back. Bring my daughter home. | Added `me back. Bring`. Two clean cues (2.3 s and 2.8 s), so the audio probably says it. |
| warden-dawn (199.57-208.47) | 203.32-204.98 | Look! The sun. Elias, Tomas, Mara. You are all here. Kiro Town is alive again! | Look, the sun, Elias, Tomas, Mara. You are in the grave. They are all here. Kiro Town is alive again. | `You are all here` came back as `You are in the grave. They are all here`. The two cues are 1.06 s and 0.60 s, so this may be ASR mis-hearing or a real added phrase. |
| warden-warning (228.03-239.17) | 232.58-235.78 | Kiro Town has not seen dawn in seven nights. We called for our finest wizard. Thank you for coming. | Kiro Town has not seen dawn in seven nights. We called for our help. We have found our finest wizard. Thank you for coming. | Added `help. We have found`. Two clean cues, so the audio probably says it. |

The added phrases in three of these (`me back`, `in the grave`, `We have found`) resemble earlier or alternate scripted wording. I treat that as a hint only, not evidence. Wording in the audio that differs from displayed text is a rider-visible mismatch if confirmed.

## Other checks
- **New diegetic Devil taunt** (`devil-taunt`, 50.03-61.02): ASR matched all 20 expected words, ending `Now I will write... Yours.` (cue 60.00-60.48). Pace by this ASR is about 110 words per minute over the clip. That is informational only. I made no 120 WPM claim and none is asserted.
- **Possible cut-off tails**: the last words are present in all four flagged clips.
  - revenant-release ends `clock tower.` (cue ends 126.70, window ends 126.94)
  - warden-curse ends `souls instead.` (197.48 vs 198.57)
  - devil-march ends `Kiro Town is ours.` (38.62 vs 38.99)
  - devil-soul ends `welcome to my collection.` (48.64 vs 49.03)

  ASR cannot show that a trailing breath or syllable fade is intact, only that the final word was heard.
- **Audible model tags / direction text**: none. No bracketed, label or performance-direction words appear in any cue. The only extra words are the four unresolved rows above.
- **Ember promise plural**: both `player-ash-promise` and `player-ember-promise` came back as `contracts` (plural). Ash is an exact match. Ember has the extra leading sentence above.
- Other clip checks: ash-death was heard as `No, my soul.` and ember-death as `No, my soul!`. Punctuation only, words match.

## Recommendation
- Counts: 25 clips, 18 exact, 3 harmless variants (21 accepted by ASR), 4 unresolved.
- Run a targeted second ASR (a different engine or a Whisper run with a different version, on the individual clips or short reel windows): `player-ember-promise`, `undertaker-memory`, `warden-dawn`, `warden-warning`. Use the windows above with 1 s padding.
- Regeneration: needed for those clips only if the second ASR confirms the added words. `undertaker-memory` and `warden-warning` are the most likely to need it. `player-ember-promise` may just be an ASR repeat artefact.
- No regeneration is indicated for the other 21 clips by this check.
- Not claimed: human listening, emotion/quality, or that ASR alone proves exact wording.

## Resolution: four independent single-file checks (appended; the findings above are kept as written)

The four clips left unresolved by the full-reel Whisper pass were each transcribed again **on their own**, with `edit_media:transcribe` on the individual source versions. Copies of the SRT files are in [`v4-asr/`](v4-asr/) as plain text, named `<key>.<engine>.<versionId>.srt.txt`. They contain no URLs or account data.

Comparison method: lower-case, keep letters and apostrophes, compare word sequences.

| Key | Source version | Transcript (SRT) | Result |
|---|---|---|---|
| player-ember-promise | `ver_685739158d0b` | Whisper `ver_c9bb5fb6372b`: "Then I will break his contracts. / No soul left behind." | **Exact words**, plural "contracts" |
| undertaker-memory | `ver_276e3665829d` | MediaKit `ver_9803f4f23f98`: "when the fever came / i stayed / he said he could bring / my daughter home" | **Exact words** |
| warden-warning | `ver_74dff9edadae` | MediaKit `ver_3527dab19f70`: "kirotown has not seen dawn in seven nights / we called for our finest wizard / thank you for coming" | All words present; "Kiro Town" written as one word ("kirotown"), a compound-spelling variant |
| warden-dawn | `ver_a00fcf977e7b` | MediaKit `ver_7fb6fd080d38`: "look the son elias thomas mara / you are all here / kiro town is alive again" | All words present. "son" for "sun" is a homophone, the ASR's spelling choice. "thomas" for "Tomas" is a proper-name spelling. |

**Outcome:**
- The independent single-file checks **resolve the earlier full-reel discrepancies**. The extra or repeated phrases the reel pass reported for these clips do not appear when each file is transcribed alone. That suggests reel-level ASR artefacts, but this is inferred.
- **No confirmed spoken-word mismatch remains** across the 25 story clips.
- **Final ASR counts:** 20 exact words (18 from the reel plus Ember promise and Undertaker memory) and 5 orthographic or proper-name variants (devil-march, undertaker-taunt, warden-curse from the reel; warden-warning and warden-dawn here). **0 unresolved.**
- **Proper names and compounds** (documented, not errors): Tomas may be transcribed as "Thomas", Kiro Town as "kirotown", and sun as "son".
- **New Devil taunt:** the full reel already transcribed the new diegetic line exactly.
- **Regeneration:** none is indicated by these technical checks.

**Still NOT claimed:**
- ASR is technical evidence, not 100 % proof of wording, and it is not a human check.
- No human has listened for natural acting or emotional quality.
- The two clips flagged during ingest (`player-ash-defy` and `undertaker-memory`, transient limiting near a possible pop) and the possible source tail cuts (`revenant-release`, `warden-curse`) are **not human-reviewed**.

**References:**
- Full-reel Whisper `ver_881b86660df6`, on source `ver_4c15b7f44e71`, kept as `v4-asr/full-reel.whisper.ver_881b86660df6.srt.txt`.
- The 25 story sources and their ingest results: `v4-story-source-jobs.json`, `v4-story-ingest.md`.
