# v4 nonverbal sheets: segmentation check (Kiro CLI, QA/audio session)

**Result: FAIL for both sheets. Nothing was cut, copied or shipped.** `public/audio/reactions-v4/` does not exist. Both baseline manifests still verify: the 101 originals and the 22 v3 additions. No listening review is claimed: this is decoded-PCM analysis only. Raw output: `raw/v4-nv-sheet-check-20261203T2245.txt`. Segmenter: `raw/v4-nv-sheet-segmenter-20261203T2245.zsh.txt`.

## Method
- **Envelope:** `ffmpeg` decodes to mono, computes the RMS of every 10 ms window, and takes a noise floor at the 10th percentile and a level at the 95th percentile.
- **Adaptive threshold:** floor + 35 % of (p95 − floor), never below −55 dB.
- **Segments:** a segment is above-threshold activity. Activity separated by less than **0.5 s** is merged, and blips under 0.12 s are ignored.
- **Cross-checks:** a 0.25 s-gap pass to look inside merged blocks, and `silencedetect n=-40dB d=0.5`.
- **Expected:** 9 wordless takes in order (cast 0.7, 0.8, 0.9 s; hurt 0.6, 0.9 s; laugh 1.8, 2.1 s; ultimate 1.2 s; death 1.2 s), separated by at least 1.2 s of silence.

## player-ember
**Source:** `ver_3190042343d5.wav`, task `tsk_0f7369353f79`, PCM 16-bit, 44.1 kHz, stereo, 20.00 s, peak −8.0 dBFS. Floor −61.4 dB, p95 −26.0 dB, threshold −49.0 dB.

| # | 0.5 s gaps: start–end (length) | max 10 ms RMS |
|---|---|---|
| 1 | 0.00–0.16 s (0.16 s) | −32.6 dB |
| 2 | 1.75–2.25 s (0.50 s) | −18.8 dB |
| 3 | 3.80–4.30 s (0.50 s) | −19.5 dB |
| 4 | 5.92–6.53 s (0.61 s) | −14.6 dB |
| 5 | 7.85–8.29 s (0.44 s) | −23.5 dB |
| 6 | 10.05–10.64 s (0.59 s) | −28.7 dB |
| 7 | 11.26–12.00 s (0.74 s) | −34.3 dB |
| 8 | 12.71–18.09 s (5.38 s) | −17.0 dB |
| 9 | 19.68–19.98 s (0.30 s) | −15.5 dB |

**Inside block 8 (0.25 s gaps):** it splits into 12.71–13.91 s (1.20 s) and 14.34–18.09 s (3.75 s). The internal gap is only 0.43 s, below the required 1.2 s.

**Why it fails:**
- The count of 9 is coincidental and does not match the requested order or lengths.
- Segment 1 is a 0.16 s sound at the very start, not a take.
- Segment 8 merges at least two events with too little silence between them.
- The last segment rises to about −16 dB and stops abruptly at 19.98 s (RMS −18 dB, then −73 dB at the file end), so it is **cut off by the 20 s limit**.
- Segments 6 and 7 are much quieter (−28.7 and −34.3 dB peak RMS), so it is unclear whether they are full takes.
- **Inferred only, not used:** segments 2–5 could be the three casts and the first hurt, but the expected lengths do not line up. The ultimate and death takes cannot be identified.

## devil
**Source:** `ver_d3570708325c.wav`, task `tsk_12df9696b056`, PCM 16-bit, 44.1 kHz, stereo, 21.28 s, peak −8.8 dBFS. Floor −94.5 dB, p95 −21.1 dB, threshold −55.0 dB.

| # | 0.5 s gaps: start–end (length) | max 10 ms RMS |
|---|---|---|
| 1 | 0.46–1.28 s (0.82 s) | −17.5 dB |
| 2 | 4.95–5.97 s (1.02 s) | −17.0 dB |
| 3 | 7.90–8.96 s (1.06 s) | −17.8 dB |
| 4 | 11.05–12.05 s (1.00 s) | −18.3 dB |
| 5 | 13.36–15.31 s (1.95 s) | −27.5 dB |
| 6 | 17.45–18.73 s (1.28 s) | −19.5 dB |
| 7 | 19.77–21.28 s (1.51 s) | −28.7 dB |

**Inside segment 6 (0.25 s gaps):** 17.45–17.97 s and 18.32–18.73 s (gap 0.35 s).

**Why it fails:**
- **Only 7 segments, 2 short of 9.**
- The last segment is still at about −36 to −42 dB at the file end (21.28 s), so its **tail is cut off**.
- The first four segments are all about 1 s and equally loud. That does not match three casts of 0.7–0.9 s followed by two hurts of 0.6–0.9 s.
- Which categories are missing cannot be determined from the envelope alone: possibly one or two takes were merged or skipped, and a laugh and a death are the likeliest to be at the cut-off end.

## Recommendation for the four remaining actor sheets, and a redo of these two
- **One take per generation**, or a sheet with at least **2 s of silence** between takes.
- Allow enough total length, at least about 30 s for 9 takes, so the last take is not cut off by the file limit.
- No sound before the first take.
- Keep the same actor reference audio and normal pitch and speed. Then the same segmenter (0.5 s gaps, adaptive threshold) can verify exactly 9 ordered segments before anything is cut.
- I will process a pool only when all 9 takes of that actor validate. A partial pool is not shipped.

## Spoken preview record (as reported by the orchestrator; not verified by me)
- **Ember promise:** a Whisper ASR check (`ver_c9bb5fb6372b`) reports the exact text, including the plural "contracts" (an earlier ASR heard the singular).
- **Devil preview:** ASR `ver_53753504e539` matches the **old** taunt. Root has replaced the Devil taunt in story with new text: "You call them curses. I call them agreements. You freed three names from my ledger. Now I will write yours." So the old preview is an identity reference only and must not ship as the story line. A new generation of the new text is needed.
