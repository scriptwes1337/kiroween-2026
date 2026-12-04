# v4 final audio ingest (Kiro CLI, asset-only)

**Result: all 79 v4 voice files are in place:** 25 story lines and 54 reactions.
- **Written:** `media-voices-v4.sha256` (79 entries), and `media-voices-v4-provenance.json` with `finalized: true` and `allSeventyNineReady: true`.
- **Test:** `tests/media-voices-v4.test.ts` was the only test run, with **6 pass, 0 fail, 0 skipped**.
- **Not claimed:** human listening, emotion, or Chrome decode. The Chrome check is root's `qa/v4-audio.mjs` run.
- **Unchanged:** runtime source, QA, content and UI.

## Integrity
- **Baselines:** `media-manifest.sha256` (101) and `media-additions.sha256` (22 v3) both pass `shasum -c`. The 25 story files match their recorded hashes.
- **Earlier accepted reactions:** every one not selected for replacement is byte-identical.
- **The 54 reaction files:**
  - mono AAC 44.1 kHz with 0 decode errors;
  - recorded duration within 0.06 s of the probed duration (compatible with the `qa/v4-audio.mjs` resolver, which reads the latest accepted `ingest*` block);
  - **54 distinct file hashes** and **54 distinct source versions**, so no version is used twice.
- **Across all 79:** 79 distinct hashes and 79 distinct source versions.

## Replacements ingested (22 keys from the 18 supplied jobs)
These use the same policy v2 classifier as before:
- whole natural performances;
- edge clicks left outside the kept region;
- 50 ms lead and 150 ms tail with fades only on non-vocal audio;
- gain toward −22 LUFS capped at −2.5 dBFS, with no limiter, pitch or speed change;
- the best complete candidate chosen per target, and different source versions for multi-target groups.

| Key | Source version (task) | Vocal in source (s) | Final s | LUFS | Peak dBFS | Note |
|---|---|---|---|---|---|---|
| `clown-cast-02` | `ver_155a4c2a32fb` (`tsk_aae22cfc34ca`) | 0.42–1.87 (1.45 s) | 1.65 | -22.0 | -9.6 |  |
| `clown-death-01` | `ver_d0596de4dc53` (`tsk_f8e799373aad`) | 0.45–1.09 (0.64 s) | 0.84 | -22.0 | -9.8 |  |
| `clown-hurt-01` | `ver_39f6d68a7cb4` (`tsk_e7b174a656d4`) | 0.08–1.58 (1.5 s) | 1.7 | -22.0 | -6.4 |  |
| `devil-cast-02` | `ver_e0d4fe369b76` (`tsk_22213c9ee48b`) | 0.45–2.50 (2.05 s) | 2.25 | -22.0 | -6.2 |  |
| `devil-cast-03` | `ver_da7e4a24894b` (`tsk_22213c9ee48b`) | 0.38–1.39 (1.01 s) | 1.21 | -22.0 | -6.7 |  |
| `devil-death-01` | `ver_ae5971131425` (`tsk_2b51ea0e4f8e`) | 0.38–1.72 (1.34 s) | 1.54 | -22.1 | -3.4 |  |
| `devil-hurt-02` | `ver_d35acfabc7a0` (`tsk_fb9d5e767750`) | 0.50–1.61 (1.11 s) | 1.31 | -22.0 | -7.4 |  |
| `devil-laugh-01` | `ver_74e4cafeefff` (`tsk_b85e9c58ac64`) | 0.00–2.88 (2.88 s) | 3.08 | -22.2 | -2.6 | voice begins at the file start, below threshold + 6 dB |
| `devil-ultimate-01` | `ver_1a26a47f9a65` (`tsk_850234791033`) | 0.92–2.79 (1.87 s) | 2.07 | -22.0 | -7.9 |  |
| `player-ash-cast-01` | `ver_8d7b1500497d` (`tsk_32c640c3e863`) | 0.47–1.62 (1.15 s) | 1.35 | -23.0 | -2.5 |  |
| `player-ash-cast-02` | `ver_15100c9bf272` (`tsk_32c640c3e863`) | 0.02–0.82 (0.8 s) | 1.0 | -22.1 | -2.6 |  |
| `player-ember-cast-01` | `ver_34f016a18d0e` (`tsk_5083c47e72c5`) | 0.44–1.31 (0.87 s) | 1.07 | -22.0 | -5.5 |  |
| `player-ember-cast-02` | `ver_4f29dc3f9657` (`tsk_5083c47e72c5`) | 0.48–2.98 (2.5 s) | 2.7 | -22.0 | -3.3 |  |
| `player-ember-laugh-02` | `ver_ad384fdcc3e2` (`tsk_ae13dc41109a`) | 0.50–2.71 (2.21 s) | 2.41 | -22.0 | -2.7 |  |
| `revenant-cast-02` | `ver_5a18a5d610d1` (`tsk_004aa9349473`) | 1.51–3.39 (1.88 s) | 2.08 | -24.4 | -2.8 | first encode peaked at -2.4 dBFS after AAC; re-encoded with the gain cap at -2.8 dBFS |
| `revenant-hurt-01` | `ver_2529c936ad34` (`tsk_7d6c81669f4a`) | 0.49–2.40 (1.91 s) | 2.11 | -23.1 | -2.5 | optional quality replacement; old file 1b8cd8c05d6a kept in history |
| `revenant-laugh-01` | `ver_c5885eda2a46` (`tsk_f76f9f4b469c`) | 0.47–3.99 (3.52 s) | 3.72 | -26.4 | -2.5 |  |
| `undertaker-cast-01` | `ver_28bcebfc56ed` (`tsk_3d9678327119`) | 0.47–2.16 (1.69 s) | 1.89 | -22.0 | -4.3 |  |
| `undertaker-death-01` | `ver_87a56f7d9b0e` (`tsk_ba2975cae92b`) | 1.00–2.02 (1.02 s) | 1.22 | -22.1 | -6.9 |  |
| `undertaker-laugh-01` | `ver_1281ce8d156e` (`tsk_54116bf0bcf0`) | 0.00–3.99 (3.99 s) | 4.19 | -25.3 | -2.5 | voice begins at the file start, below threshold + 6 dB |
| `undertaker-laugh-02` | `ver_9bc716e2d280` (`tsk_54116bf0bcf0`) | 1.06–3.99 (2.93 s) | 3.13 | -22.0 | -2.7 |  |
| `undertaker-ultimate-01` | `ver_37b493d2a8e0` (`tsk_96dae62dd8c0`) | 0.45–2.99 (2.54 s) | 2.74 | -22.0 | -11.6 | over the 2.5 s report bound |

**Optional replacements:**
- `devil-cast-01`: kept existing accepted take (no clean third candidate).
- **`devil-cast-01`:** stays the earlier accepted take. MediaKit heard "let that so" and Whisper "Let us so", which is ambiguous, not proven speech. No clean unused third Devil cast candidate was left after filling 02 and 03.
- **`player-ash-hurt-01`:** stays as it is. MediaKit's "fuck off" is not confirmed: Whisper heard "Oh".

**Candidates not used:** every candidate's classification is in `v4-reaction-source-jobs.json` → `replacementJobs.candidates`. Rejected candidates had voice sounding at a file edge, no vocal event, or a whole performance outside the bounds.

**Quieter results, kept rather than crushed with a limiter:**
- `player-ash-cast-01`: -23.0 LUFS (peak-capped at -2.5 dBFS).
- `revenant-cast-02`: -24.4 LUFS (peak-capped at -2.8 dBFS).
- `revenant-hurt-01`: -23.1 LUFS (peak-capped at -2.5 dBFS).
- `revenant-laugh-01`: -26.4 LUFS (peak-capped at -2.5 dBFS).
- `undertaker-laugh-01`: -25.3 LUFS (peak-capped at -2.5 dBFS).

## Blockers
- **None for the media set.**
- **Still to do:**
  - Root's serialized `qa/v4-audio.mjs` run (native Chrome decode and routing).
  - An optional ASR word screen of the 21 new replacement takes; the earlier reel screened the old sources only.
  - Human listening (not claimed).

## Raw
- `raw/v4-final-audio-ingest-20261204T0030.txt`: log including candidate classification, encodes, the `revenant-cast-02` re-encode and the focused test output.
- `v4/raw/reaction-ingest/v3-*.txt`: the scripts used.
