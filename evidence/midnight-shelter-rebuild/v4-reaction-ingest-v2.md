# v4 reactions: ingest under policy v2 (Kiro CLI, asset-only)

**Result: 33 of 54 accepted** (13 earlier accepts unchanged, plus 20 newly accepted), and **21 flagged for regeneration**.
- **Manifests:** the 79-file manifest (`media-voices-v4.sha256`) is **not written**. `media-voices-v4-provenance.json` is marked `policyV2.status: PENDING`.
- **Not claimed:** human listening, emotion, ASR or Chrome decode.
- **Unchanged:** runtime source, QA, content, the 13 earlier files, the 25 story files, and the 101 + 22 baseline files.

## Policy v2 (root decision: natural complete performances; supersedes the v1 1.5 s and relative-edge guards)
**Bounds (documented actual values):**
- cast, hurt, ultimate, death: **0.2–3.0 s**, reported above 2.5 s.
- laugh: **0.6–4.5 s**, reported above 4.0 s.
- Root may use these in `qa/v4-audio.mjs`; I did not edit it.

**Rules:**
- whole natural performance preferred; internal pauses, breath and quiet room tone are not defects
- edge artefact = burst <= 0.2 s within 50 ms of the file start or end, isolated by >= 0.1 s from the voice; it lies outside the kept region (no filtering)
- truncated = voice touching a file edge while that 10 ms edge window is > adaptive threshold + 6 dB (absolute level, not relative to the peak), or sustained non-decaying voice at the edge
- if the whole is truncated or outside the bounds, one clearly complete event of the same category (quiet >= 50 ms before and >= 150 ms after inside the file, main event) may be used; otherwise flag
- isolated spike > 30 dB over the active median lasting <= 20 ms: flag (beyond gentle cleanup)
- processing: 50 ms lead and 150 ms tail (room tone from the source where available, else digital silence pad), fades only over that non-vocal lead/tail, mono, linear gain to -22 LUFS capped at -2.5 dBFS peak, no limiter, no pitch/speed/EQ, AAC 128k 44.1 kHz; quieter results are accepted and reported

**Corrections made during this pass (all logged in `raw/v4-reaction-ingest-v2-20261203T2350.txt`; superseded outputs were deleted and are not in the result):**
- **v2a:** voice that was still loud at a file edge was judged only as "decaying". That was too lenient.
- **v2b:** added the absolute edge rule.
- **v2c:** a single complete event is now allowed before a take is flagged.
- **v2d:** the edge-artefact window widened from 20 to 50 ms. A 20 ms pop 30 ms from the end had capped one file's gain.
- **Mistake:** one rerun executed in parallel with its own patch and used the old script. Its files were deleted and the run was repeated sequentially.

## Newly accepted (20): mono AAC 128k 44.1 kHz, 0 decode errors, distinct hashes
| Key | Source version | Vocal (s, in source) | Vocal length | Kept interval | How | LUFS | Peak dBFS | Edge artefacts outside the kept region |
|---|---|---|---|---|---|---|---|---|
| `clown-cast-03` | `ver_44eb21a2de42` | 0.46–3.09 | 2.63 s (above report bound) | 0.41–3.24 | whole performance | -22.0 | -10.7 | 0.0-0.14 s (-49.5 dB), 3.4-3.48 s (-14.9 dB) |
| `clown-laugh-01` | `ver_ae6cbe68cfd6` | 0.09–3.73 | 3.64 s | 0.04–3.88 | whole performance | -24.1 | -2.5 | none |
| `devil-hurt-01` | `ver_f78d3b64b00e` | 0.30–2.23 | 1.93 s | 0.25–2.38 | whole performance | -22.1 | -6.1 | 2.63-2.76 s (-14.7 dB) |
| `devil-laugh-02` | `ver_bff13b9772d2` | 0.00–1.58 | 1.58 s | 0.00–1.73 | whole performance | -22.0 | -3.2 | 2.56-2.68 s (-9.3 dB) |
| `player-ash-death-01` | `ver_7d8f327e4bab` | 0.22–0.60 | 0.38 s | 0.17–0.75 | one complete event out of 2 (voice still sounding at the file end (last 10 ms -35.5 dB, threshold -51.3)) | -22.1 | -6.1 | none |
| `player-ash-hurt-01` | `ver_2fafbe6f0a35` | 1.25–3.09 | 1.84 s | 1.20–3.24 | whole performance | -22.1 | -3.9 | 3.73-3.77 s (-5.3 dB) |
| `player-ash-hurt-02` | `ver_9fc11db894fd` | 0.48–1.49 | 1.01 s | 0.43–1.64 | whole performance | -22.9 | -2.6 | 2.39-2.5 s (-23.9 dB) |
| `player-ash-laugh-02` | `ver_518ac27a3c79` | 0.05–0.92 | 0.87 s | 0.00–1.07 | one complete event out of 2 (voice still sounding at the file end (last 10 ms -32.1 dB, threshold -50.6)) | -22.0 | -8.0 | none |
| `player-ash-ultimate-01` | `ver_9e7ecc3da5fa` | 0.87–2.06 | 1.19 s | 0.82–2.21 | whole performance | -22.0 | -9.4 | 2.66-2.7 s (-11.2 dB) |
| `player-ember-cast-03` | `ver_1296c6324a22` | 0.50–0.93 | 0.43 s | 0.45–1.08 | whole performance | -22.0 | -8.1 | 0.0-0.15 s (-38.1 dB) |
| `player-ember-death-01` | `ver_b6ead90fc83d` | 0.80–2.87 | 2.07 s | 0.75–3.00 | whole performance | -23.0 | -2.5 | none |
| `player-ember-hurt-02` | `ver_933c7d230728` | 0.46–1.32 | 0.86 s | 0.41–1.47 | one complete event out of 4 (voice still sounding at the file end (last 10 ms -24.9 dB, threshold -50.5)) | -22.1 | -3.4 | none |
| `player-ember-laugh-01` | `ver_f08f5c47b8ba` | 0.13–2.64 | 2.51 s | 0.08–2.79 | whole performance | -22.0 | -3.2 | none |
| `player-ember-ultimate-01` | `ver_08b3b3097a7f` | 0.50–2.61 | 2.11 s | 0.45–2.76 | whole performance | -22.0 | -6.0 | none |
| `revenant-hurt-02` | `ver_7d470282d5a9` | 0.82–1.48 | 0.66 s | 0.77–1.63 | whole performance | -22.1 | -6.3 | 0.0-0.02 s (-44.8 dB), 2.73-2.75 s (-17.7 dB) |
| `revenant-ultimate-01` | `ver_46531160fc4d` | 0.83–1.77 | 0.94 s | 0.78–1.78 | whole performance | -22.0 | -4.8 | 0.0-0.18 s (-38.8 dB) |
| `undertaker-cast-02` | `ver_54a27d9610a8` | 1.29–2.57 | 1.28 s | 1.24–2.72 | whole performance | -22.1 | -6.4 | 0.0-0.02 s (-41.7 dB) |
| `undertaker-cast-03` | `ver_a1207b6ddf4c` | 0.00–2.92 | 2.92 s (above report bound) | 0.00–3.07 | whole performance | -22.0 | -10.0 | 3.45-3.47 s (-20.1 dB) |
| `undertaker-hurt-01` | `ver_727f78a8539c` | 0.01–2.99 | 2.98 s (above report bound) | 0.00–3.14 | whole performance | -22.0 | -7.5 | none |
| `undertaker-hurt-02` | `ver_1af9f29f0765` | 0.04–0.72 | 0.68 s | 0.00–0.87 | whole performance | -22.0 | -6.7 | 1.66-1.78 s (-18.5 dB) |

**Notes:**
- **Quieter than −22 LUFS** because the peak cap applied without a limiter: `clown-laugh-01` −24.1, `player-ember-death-01` −23.0 and `player-ash-hurt-02` −22.9.
- **One complete event used** where a later burst in the file was truncated: `player-ash-laugh-02` (a 0.87 s chuckle), `player-ash-death-01` (0.38 s) and `player-ember-hurt-02` (0.86 s).
- **Over 2.5 s, reported:** `undertaker-hurt-01` 2.98 s, `undertaker-cast-03` 2.92 s and `clown-cast-03` 2.63 s.

## Genuinely unresolved (21): regenerate these only
| Key | Source version | Reason (measured) |
|---|---|---|
| `clown-cast-02` | `ver_a7883e711718` | voice still sounding at the file end (last 10 ms -41.6 dB, threshold -54.5) |
| `clown-death-01` | `ver_b1fff6767715` | voice already sounding at the file start (first 10 ms -35.1 dB, threshold -62) |
| `clown-hurt-01` | `ver_087d3ab12144` | voice already sounding at the file start (first 10 ms -38.3 dB, threshold -62) |
| `devil-cast-02` | `ver_6886369f9318` | voice still sounding at the file end (last 10 ms -37.8 dB, threshold -62) |
| `devil-cast-03` | `ver_83a9a2801371` | voice still sounding at the file end (last 10 ms -21.0 dB, threshold -50.2) |
| `devil-death-01` | `ver_f174960607ac` | voice already sounding at the file start (first 10 ms -33.5 dB, threshold -58.2) |
| `devil-hurt-02` | `ver_3f18ab365632` | voice still sounding at the file end (last 10 ms -27.0 dB, threshold -48.2) |
| `devil-laugh-01` | `ver_5b5de5cfb1a7` | voice already sounding at the file start (first 10 ms -29.9 dB, threshold -45) |
| `devil-ultimate-01` | `ver_a5d34c430d51` | voice still sounding at the file end (last 10 ms -25.3 dB, threshold -53.3) |
| `player-ash-cast-01` | `ver_40d3d531a941` | voice still sounding at the file end (last 10 ms -32.3 dB, threshold -49.1) |
| `player-ash-cast-02` | `ver_5bcf90769665` | voice still sounding at the file end (last 10 ms -42.3 dB, threshold -62) |
| `player-ember-cast-01` | `ver_9a9a54b1c5b1` | voice still sounding at the file end (last 10 ms -37.6 dB, threshold -45.3) |
| `player-ember-cast-02` | `ver_e352d137dc71` | voice already sounding at the file start (first 10 ms -38.2 dB, threshold -47.5) |
| `player-ember-laugh-02` | `ver_eb4f11c27723` | voice already sounding at the file start (first 10 ms -33.4 dB, threshold -45) |
| `revenant-cast-02` | `ver_a77cbb76d5de` | voice already sounding at the file start (first 10 ms -38.2 dB, threshold -53.4) |
| `revenant-laugh-01` | `ver_84f7b94188eb` | voice already sounding at the file start (first 10 ms -39.2 dB, threshold -54.1) |
| `undertaker-cast-01` | `ver_0db755858cd7` | voice still sounding at the file end (last 10 ms -30.3 dB, threshold -45) |
| `undertaker-death-01` | `ver_31fc031ec6de` | whole performance 0.11 s is outside 0.2-3.0 s and no single complete event fits |
| `undertaker-laugh-01` | `ver_9defd62e8107` | voice still sounding at the file end (last 10 ms -37.2 dB, threshold -55.2) |
| `undertaker-laugh-02` | `ver_35007dba046c` | isolated spike 34.8 dB over the active median (1 x 10 ms), beyond gentle cleanup |
| `undertaker-ultimate-01` | `ver_8efa4f15c2d8` | whole performance 3.63 s is outside 0.2-3.0 s and no single complete event fits |

**Prompt hint for these:** one complete, wordless performance of the category. Begin after **≥ 0.5 s of silence** and let the voice fully decay with **≥ 1 s of silence** at the end of the file. The flagged takes start or end in sounding voice, typically at a round file length such as 1.5, 1.78, 2.0 or 2.9 s.

## Pools now (accepted / required)
| Actor | cast 3 | hurt 2 | laugh 2 | ultimate 1 | death 1 |
|---|---|---|---|---|---|
| player-ember | 1/3 | 2/2 | 1/2 | 1/1 | 1/1 |
| player-ash | 1/3 | 2/2 | 2/2 | 1/1 | 1/1 |
| clown | 2/3 | 1/2 | 2/2 | 1/1 | 0/1 |
| undertaker | 2/3 | 2/2 | 0/2 | 0/1 | 0/1 |
| revenant | 2/3 | 2/2 | 1/2 | 1/1 | 1/1 |
| devil | 1/3 | 1/2 | 1/2 | 0/1 | 0/1 |

## External verification reel (all 54 source performances, for one ASR word check)
- **Path:** `/Users/wellesley/Movies/Hub/Projects/Untitled Project/inputs/v4-reactions-verification.wav`.
- **Format:** PCM 16-bit, 44.1 kHz, mono, 185.02 s.
- **Layout:** 1 s of silence, then each whole source as generated, in key order, each followed by 1 s of silence. There are no labels.
- **Includes** the not-yet-accepted candidates. It is not a runtime claim.
- **Offsets and SHA-256:** in `v4-reaction-source-jobs.json` → `policyV2.verificationReel`.
- **Expected:** wordless sounds. An ASR may print "ah" or "oh"; real words would be a reason to regenerate.

| key | start (s) | end (s) |
|---|---|---|
| clown-cast-01 | 1.000 | 2.500 |
| clown-cast-02 | 3.500 | 4.700 |
| clown-cast-03 | 5.700 | 9.200 |
| clown-death-01 | 10.200 | 11.700 |
| clown-hurt-01 | 12.700 | 14.980 |
| clown-hurt-02 | 15.980 | 17.480 |
| clown-laugh-01 | 18.480 | 22.560 |
| clown-laugh-02 | 23.560 | 26.140 |
| clown-ultimate-01 | 27.140 | 29.140 |
| devil-cast-01 | 30.140 | 31.640 |
| devil-cast-02 | 32.640 | 33.920 |
| devil-cast-03 | 34.920 | 36.420 |
| devil-death-01 | 37.420 | 38.920 |
| devil-hurt-01 | 39.920 | 42.700 |
| devil-hurt-02 | 43.700 | 45.200 |
| devil-laugh-01 | 46.200 | 49.280 |
| devil-laugh-02 | 50.280 | 52.980 |
| devil-ultimate-01 | 53.980 | 55.760 |
| player-ash-cast-01 | 56.760 | 59.660 |
| player-ash-cast-02 | 60.660 | 63.560 |
| player-ash-cast-03 | 64.560 | 66.060 |
| player-ash-death-01 | 67.060 | 68.760 |
| player-ash-hurt-01 | 69.760 | 73.540 |
| player-ash-hurt-02 | 74.540 | 77.040 |
| player-ash-laugh-01 | 78.040 | 82.340 |
| player-ash-laugh-02 | 83.340 | 85.740 |
| player-ash-ultimate-01 | 86.740 | 89.440 |
| player-ember-cast-01 | 90.440 | 92.040 |
| player-ember-cast-02 | 93.040 | 95.540 |
| player-ember-cast-03 | 96.540 | 97.820 |
| player-ember-death-01 | 98.820 | 101.820 |
| player-ember-hurt-01 | 102.820 | 105.320 |
| player-ember-hurt-02 | 106.320 | 111.320 |
| player-ember-laugh-01 | 112.320 | 115.320 |
| player-ember-laugh-02 | 116.320 | 118.720 |
| player-ember-ultimate-01 | 119.720 | 122.720 |
| revenant-cast-01 | 123.720 | 125.000 |
| revenant-cast-02 | 126.000 | 129.000 |
| revenant-cast-03 | 130.000 | 131.500 |
| revenant-death-01 | 132.500 | 134.000 |
| revenant-hurt-01 | 135.000 | 136.500 |
| revenant-hurt-02 | 137.500 | 140.280 |
| revenant-laugh-01 | 141.280 | 143.680 |
| revenant-laugh-02 | 144.680 | 147.180 |
| revenant-ultimate-01 | 148.180 | 149.960 |
| undertaker-cast-01 | 150.960 | 152.960 |
| undertaker-cast-02 | 153.960 | 156.960 |
| undertaker-cast-03 | 157.960 | 161.460 |
| undertaker-death-01 | 162.460 | 164.340 |
| undertaker-hurt-01 | 165.340 | 169.640 |
| undertaker-hurt-02 | 170.640 | 172.420 |
| undertaker-laugh-01 | 173.420 | 175.920 |
| undertaker-laugh-02 | 176.920 | 179.320 |
| undertaker-ultimate-01 | 180.320 | 184.020 |
