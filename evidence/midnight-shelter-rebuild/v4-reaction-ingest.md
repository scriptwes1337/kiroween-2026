# v4 reaction ingest (Kiro CLI, asset-only)

**Result: 13 of 54 takes accepted, 41 rejected. The 79-file manifest is NOT finalised and all-79-ready is false.**
- Files: `midnight-shelter-kiro/public/audio/reactions-v4/<key>.m4a` (13 files). Runtime, source, content, UI, QA, old manifests and the 25 story files were not touched.
- `media-voices-v4.sha256` is deliberately **not written** and `media-voices-v4.test.ts` was not added, because the 54 are not all accepted.
- **Not claimed:** human listening, emotion, ASR (none of these files were checked for stray words) or Chrome decode. The anti-speech guard is the brief text plus the single-event and span checks below.
- Records: `v4-reaction-source-jobs.json` (30 jobs, 54 takes, per-take `ingest` block), `media-voices-v4-provenance.json` (unfinalized), scripts and raw data in `v4/raw/reaction-ingest/`. No URLs, tokens or account config.

## Source checks (all 54)
- Every source is a 44.1 kHz stereo PCM WAV that ffprobe duration-matches its record. The **54 source hashes are distinct**, so no take is a copy of another.
- Source versions are referenced by version ID only. The Ember cast job uses the shorter brief that was supplied for it.

## Method (silence-only, no voice filter)
- Decode to mono as (L+R)/2, 10 ms RMS windows. Noise floor is the 10th-percentile window. Sound threshold is max(floor+12 dB, peak-45 dB, -62 dB), capped at -45 dB.
- **Reject (never force-trim)** a take when any of these hold:
  - it is still sounding in the first or last 10 ms window within 30 dB of its loudest window (onset or tail clipped);
  - the active span is over 1.5 s for a cry (death, ultimate, hurt, cast) or outside 1.5-3.0 s for a laugh, or under 0.3 s for a cry;
  - it has an internal silence over 0.8 s (a second event or sequence).
- **Accepted takes:** 50 ms before the first sound, 150 ms after the last, 5 ms fade-in, 50 ms fade-out (ends at zero), mono, linear gain to -22 LUFS (loop on the decoded AAC, within +/-0.4), AAC 128k, 44.1 kHz. Where a source started within 50 ms of its start or ended inside the tail, digital silence was padded (see `paddedSilenceSeconds` in the provenance).
- **Limiter:** only `devil-cast-01`, a brief ~3.2 dB peak reduction (ceiling -3.2 dBFS, 2 ms attack, 50 ms release). Peak is -3.2 dBFS on the decoded file.
- Sources carry a room-tone floor of about -55 to -65 dB, so lead and tail are quiet room tone (not digital zero) that fades to zero at the last sample. The provenance has lead/tail RMS and the end RMS for each file.

## Failed attempt
- `undertaker-laugh-02` was encoded and then rejected. The laugh body peaks near -33 dB with one 50 ms transient at about -8 dB, so -22 LUFS needs ~19 dB of limiting. Five encode attempts landed at -27.5 to -23.0 LUFS. The output file was deleted.

## Accepted (13), all native-decode errors 0, mono AAC 44.1 kHz
| Key | Final s | LUFS | Peak dBFS | Limiter | End RMS 10 ms | SHA-256 (first 12) |
|---|---|---|---|---|---|---|
| `devil-cast-01` | 1.29 | -22.3 | -3.2 | 3.2 dB | -120 dB | e161738b744f |
| `revenant-death-01` | 1.45 | -22 | -6.2 | none | -69.9 dB | a7e90b72403d |
| `revenant-hurt-01` | 1.04 | -22 | -3.7 | none | -77.1 dB | 1b8cd8c05d6a |
| `revenant-laugh-02` | 2.29 | -22 | -3.6 | none | -120 dB | 3f9ffc5a5c5c |
| `revenant-cast-01` | 0.82 | -22 | -8.2 | none | -68.9 dB | d073b7f23096 |
| `revenant-cast-03` | 1.14 | -22 | -8.7 | none | -120 dB | c990eff91cb0 |
| `clown-ultimate-01` | 1.32 | -22 | -10.5 | none | -81.4 dB | 82a9be6e4da4 |
| `clown-laugh-02` | 2.33 | -22 | -6.1 | none | -120 dB | 8e019b9facec |
| `player-ash-laugh-01` | 2.49 | -22.1 | -5.7 | none | -103.8 dB | 2cd72a53580a |
| `clown-hurt-02` | 1.34 | -22 | -8.1 | none | -120 dB | 833feaef5f73 |
| `clown-cast-01` | 1.65 | -22 | -10.1 | none | -120 dB | 71a0135bf3bd |
| `player-ash-cast-03` | 1.23 | -22.1 | -8.2 | none | -120 dB | 81ec7e8cdcee |
| `player-ember-hurt-01` | 1.69 | -22 | -7.2 | none | -74.4 dB | 1b51c9a9b75a |

## Pools (accepted / required)
| Actor | death 1 | ultimate 1 | hurt 2 | laugh 2 | cast 3 |
|---|---|---|---|---|---|
| devil | 0/1 | 0/1 | 0/2 | 0/2 | 1/3 |
| revenant | 1/1 | 0/1 | 1/2 | 1/2 | 2/3 |
| undertaker | 0/1 | 0/1 | 0/2 | 0/2 | 0/3 |
| clown | 0/1 | 1/1 | 1/2 | 1/2 | 1/3 |
| player-ash | 0/1 | 0/1 | 0/2 | 1/2 | 1/3 |
| player-ember | 0/1 | 0/1 | 1/2 | 0/2 | 0/3 |

Complete pools: revenant death (1/1) and clown ultimate (1/1). The six actors need 54 in total, so **41 are missing**.

## Rejected (41), for regeneration
Each rejected take has its measured onset, last sound, span and longest internal silence in `v4-reaction-source-jobs.json` and the provenance file. Regeneration target for every key: **one** event, audible range 0.3-1.5 s for death/ultimate/hurt/cast and 1.5-3.0 s for laugh, a quiet lead of at least 50 ms, and a decayed tail with at least 150 ms of room tone before the file ends. Do not ask for a second event or a closing pop.

| Key | Source s | Active span s | Reason |
|---|---|---|---|
| `devil-death-01` | 1.5 | 1.5 | starts mid-sound; ends mid-sound |
| `devil-ultimate-01` | 1.78 | 1.43 | ends mid-sound |
| `devil-hurt-01` | 2.78 | 2.46 | active vocal span 2.46 s exceeds 1.5 s limit; internal silent gap 1.39 s suggests a sequence/second event |
| `devil-hurt-02` | 1.5 | 1.5 | ends mid-sound |
| `devil-laugh-01` | 3.08 | 3.08 | active vocal span 3.08 s exceeds 3 s limit |
| `devil-laugh-02` | 2.7 | 2.68 | internal silent gap 0.98 s suggests a sequence/second event |
| `devil-cast-02` | 1.28 | 1.28 | starts mid-sound; ends mid-sound; internal silent gap 0.84 s suggests a sequence/second event |
| `devil-cast-03` | 1.5 | 1.06 | ends mid-sound |
| `revenant-ultimate-01` | 1.78 | 1.77 | starts mid-sound; active vocal span 1.77 s exceeds 1.5 s limit |
| `revenant-hurt-02` | 2.78 | 2.75 | starts mid-sound; active vocal span 2.75 s exceeds 1.5 s limit; internal silent gap 1.25 s suggests a sequence/second event |
| `revenant-laugh-01` | 2.4 | 2.37 | starts mid-sound; internal silent gap 1.75 s suggests a sequence/second event |
| `undertaker-death-01` | 1.88 | 1.87 | starts mid-sound; active vocal span 1.87 s exceeds 1.5 s limit; internal silent gap 0.85 s suggests a sequence/second event |
| `undertaker-laugh-01` | 2.5 | 2.49 | ends mid-sound; internal silent gap 1.63 s suggests a sequence/second event |
| `undertaker-laugh-02` | 2.4 | 2.26 | processing attempt failed: the body of the laugh peaks at about -33 dB |
| `revenant-cast-02` | 3 | 2.99 | starts mid-sound; active vocal span 2.99 s exceeds 1.5 s limit |
| `undertaker-ultimate-01` | 3.7 | 3.63 | active vocal span 3.63 s exceeds 1.5 s limit; internal silent gap 1.71 s suggests a sequence/second event |
| `undertaker-hurt-01` | 4.3 | 2.98 | active vocal span 2.98 s exceeds 1.5 s limit |
| `undertaker-hurt-02` | 1.78 | 1.74 | ends mid-sound; active vocal span 1.74 s exceeds 1.5 s limit; internal silent gap 0.94 s suggests a sequence/second event |
| `undertaker-cast-01` | 2 | 1.87 | ends mid-sound; active vocal span 1.87 s exceeds 1.5 s limit |
| `undertaker-cast-02` | 3 | 2.57 | starts mid-sound; active vocal span 2.57 s exceeds 1.5 s limit; internal silent gap 1.27 s suggests a sequence/second event |
| `undertaker-cast-03` | 3.5 | 3.47 | active vocal span 3.47 s exceeds 1.5 s limit |
| `clown-death-01` | 1.5 | 1.31 | starts mid-sound |
| `clown-laugh-01` | 4.08 | 3.64 | active vocal span 3.64 s exceeds 3 s limit |
| `player-ash-ultimate-01` | 2.7 | 1.83 | ends mid-sound; active vocal span 1.83 s exceeds 1.5 s limit |
| `player-ash-hurt-01` | 3.78 | 2.52 | active vocal span 2.52 s exceeds 1.5 s limit |
| `player-ash-hurt-02` | 2.5 | 2.02 | ends mid-sound; active vocal span 2.02 s exceeds 1.5 s limit; internal silent gap 0.90 s suggests a sequence/second event |
| `player-ash-laugh-02` | 2.4 | 2.35 | ends mid-sound; internal silent gap 1.22 s suggests a sequence/second event |
| `clown-hurt-01` | 2.28 | 2.24 | starts mid-sound; active vocal span 2.24 s exceeds 1.5 s limit |
| `clown-cast-02` | 1.2 | 0.4 | ends mid-sound |
| `clown-cast-03` | 3.5 | 3.48 | active vocal span 3.48 s exceeds 1.5 s limit |
| `player-ash-death-01` | 1.7 | 1.48 | ends mid-sound |
| `player-ash-cast-01` | 2.9 | 2.35 | ends mid-sound; active vocal span 2.35 s exceeds 1.5 s limit |
| `player-ash-cast-02` | 2.9 | 2.44 | ends mid-sound; active vocal span 2.44 s exceeds 1.5 s limit |
| `player-ember-death-01` | 3 | 2.07 | active vocal span 2.07 s exceeds 1.5 s limit |
| `player-ember-hurt-02` | 5 | 4.54 | ends mid-sound; active vocal span 4.54 s exceeds 1.5 s limit; internal silent gap 0.90 s suggests a sequence/second event |
| `player-ember-ultimate-01` | 3 | 2.11 | active vocal span 2.11 s exceeds 1.5 s limit |
| `player-ember-laugh-01` | 3 | 2.51 | internal silent gap 0.84 s suggests a sequence/second event |
| `player-ember-laugh-02` | 2.4 | 2.4 | starts mid-sound; ends mid-sound |
| `player-ember-cast-01` | 1.6 | 1.08 | ends mid-sound |
| `player-ember-cast-02` | 2.5 | 2.49 | starts mid-sound; active vocal span 2.49 s exceeds 1.5 s limit; internal silent gap 1.34 s suggests a sequence/second event |
| `player-ember-cast-03` | 1.28 | 0.93 | starts mid-sound |

