# v4 story voices: ingest record (Kiro CLI, QA/audio session)

**Result: 25 of 25 story voice files are in `midnight-shelter-kiro/public/audio/voices-v4/<key>.m4a`.**
- **Not claimed:** human listening, or ASR of all 25. One external ASR pass is pending on the verification WAV below.
- **Source code:** untouched.
- **Manifest:** the combined 79-file manifest is **not** finalised; it waits for the 54 nonverbal takes.

## Sources
- `v4-story-source-jobs.json` holds the 25 orchestrator records exactly as supplied (task, version, model `generate_speech:seed-audio-1.0`, local path, prompt and params). Each record also has Kiro's `ingest` block, and the file ends with the `verificationWav` table. It contains no URLs, tokens or account config.
- **Checks before processing:**
  - The 25 keys are exactly `STORY_VOICE_KEYS`.
  - The quoted text in every prompt equals the current `content/story.json` line (0 mismatches), including the **new Devil taunt** (`ver_b192d8b2f27a`). The old preview is not shipped.
  - Every source is PCM 16-bit, 44.1 kHz, stereo, with a probed duration within 0.05 s of its record, and the 25 source hashes are distinct.
  - `content/story.json` is unchanged.

## Processing (no voice filters)
- **Trim, silence only:**
  - The start is 50 ms before the first 10 ms window above −55 dB RMS.
  - The end is 250 ms after the last such window, clamped to the file.
  - Breaths above that level are kept.
- **Fades and format:** 5 ms fade-in and 50 ms fade-out, then a mono downmix, matching the baseline voices (mono 44.1 kHz AAC).
- **Gain:** a linear gain to −21.5 LUFS, capped so the sample peak is ≤ −2.5 dBFS.
- **Encoding:** AAC 128 kb/s at 44.1 kHz. No pitch, speed, EQ or compression changes.
- **Peak limiting, five clips only:** their single loudest transients blocked the target, so I added a short peak limiter (−2.5 dBFS, 2 ms attack, 50 ms release).

| Key | Loudest-transient reduction | Note |
|---|---|---|
| `player-ash-defy` | ~9.4 dB | 1 window at 6.08 s |
| `undertaker-memory` | ~11.9 dB | 2 windows at about 11.67 s, near the end, possibly a click |
| `warden-revenant` | ~2.6 dB | |
| `revenant-release` | ~2.4 dB | |
| `warden-curse` | ~2.2 dB | |

**Flag for listening:** `player-ash-defy` and `undertaker-memory`.

## Results (`ffprobe`, full PCM decode, `astats`, EBU R128)
- All 25 are `aac, 44100 Hz, 1 channel`, 2.92–14.27 s long, with **0 decode errors**.
- Integrated loudness is **−22.0 to −21.5 LUFS** and every sample peak is ≤ **−2.45 dBFS**. Every clip has a non-zero signal (RMS −24.9 to −21.2 dB).
- **25 distinct final hashes** (in the JSON `ingest.sha256`).
- The baselines still verify: `media-manifest.sha256` (101 files) and `media-additions.sha256` (22 v3 files) both pass `shasum -c`.

**Possible source-side tail cut (inferred, for the ASR or listening check):**
- `revenant-release` and `warden-curse` are still at −27 to −39 dB RMS in their last 100 ms of source.
- `devil-march` and `devil-soul` are at −34 to −46 dB, which could be breath or room tone.
- The generator may have ended these mid-sound. My trim kept everything up to the file end and added only the 50 ms fade-out.

## External verification WAV (one ASR pass for all 25)
- **Path:** `/Users/wellesley/Movies/Hub/Projects/Untitled Project/inputs/v4-story-verification.wav`. This is a regular file I created.
- **Format:** PCM 16-bit, 44.1 kHz, mono, **240.170 s**.
- **SHA-256:** in `v4-story-source-jobs.json` → `verificationWav.sha256`.
- **Layout:** 1 s of silence, then each final clip decoded in key order (alphabetical), each followed by 1 s of silence. It contains only clip audio and silence, with no spoken labels.
- **Offsets:** computed from the decoded sample counts of the finals.

| key | start (s) | end (s) | exact expected text |
|---|---|---|---|
| clown-memory | 1.000 | 10.380 | I only wanted the children to laugh again. He promised they would never be afraid. |
| clown-release | 11.380 | 20.080 | My name was Elias. I remember their laughter now. Please, do not let him take it again. |
| clown-taunt | 21.080 | 27.940 | A wizard! Do a trick for me. Make the screaming stop. |
| devil-break | 28.940 | 33.120 | No. Their names belong to me! |
| devil-march | 34.120 | 38.990 | Rise, my faithful. Kiro Town is ours. |
| devil-soul | 39.990 | 49.030 | Such a gifted wizard. Such a generous soul. Welcome to my collection. |
| devil-taunt | 50.030 | 61.020 | You call them curses. I call them agreements. You freed three names from my ledger. Now I will write yours. |
| player-ash-death | 62.020 | 64.940 | No! My soul! |
| player-ash-defy | 65.940 | 72.060 | You preyed on their kindness. Their debts end with me. |
| player-ash-promise | 73.060 | 79.300 | Then I will break his contracts. No soul left behind. |
| player-ember-death | 80.300 | 83.680 | No! My soul! |
| player-ember-defy | 84.680 | 90.430 | You preyed on their kindness. Their debts end with me. |
| player-ember-promise | 91.430 | 100.110 | Then I will break his contracts. No soul left behind. |
| revenant-memory | 101.110 | 112.590 | I hid them between the shelves. He promised the fire would never reach them. Then he locked the doors. |
| revenant-release | 113.590 | 126.940 | My name is Mara. He owns the promises, not the people. Destroy the first contract in the clock tower. |
| revenant-taunt | 127.940 | 139.320 | Every name in this book is a person I could not save. Shall I write yours next? |
| undertaker-memory | 140.320 | 152.030 | When the fever came, I stayed. He said he could bring my daughter home. |
| undertaker-release | 153.030 | 163.220 | I am Tomas. I was afraid she would be alone. Tell her I never stopped looking. |
| undertaker-taunt | 164.220 | 174.970 | I dug a grave for every neighbour. There is one left. It has your name. |
| warden-clown | 175.970 | 183.300 | Elias is free. The funeral bell is still ringing. Follow it to the graveyard. |
| warden-curse | 184.300 | 198.570 | Those creatures were our neighbours. The Devil offered to save the people they loved. He took their souls instead. |
| warden-dawn | 199.570 | 208.470 | Look! The sun. Elias, Tomas, Mara. You are all here. Kiro Town is alive again! |
| warden-revenant | 209.470 | 219.020 | The three souls are free. But the Devil can bind them again. End this in the clock tower. |
| warden-undertaker | 220.020 | 227.030 | You brought Tomas back. The last contract is hidden in the town library. |
| warden-warning | 228.030 | 239.170 | Kiro Town has not seen dawn in seven nights. We called for our finest wizard. Thank you for coming. |

## ASR status (orchestrator)
- **Ember promise:** an independent Whisper ASR matches the exact text, including "contracts".
- **New Devil taunt:** ASR pending.
- **All 25 together:** pending, on the WAV above.

## Raw evidence (`raw/`)
- `v4-story-ingest-20261203T2320.txt`: the full log, including an inconsistent log capture for 8 keys. Those values were re-measured directly from the final files for the JSON.
- `v4-story-verification-offsets-20261203T2320.txt`
- `v4-story-ingest-kiro-v4-*.txt`: the processing, limiter, peak, verification and JSON-update scripts used. The originals were temporary helpers in `/tmp`, now removed.
