# v4 reactions: reject diagnosis (Kiro CLI, QA/audio session)

Read-only diagnosis of the 41 rejected takes in `v4-reaction-ingest.md`. I made **no** edits to media, manifests, source, QA or the 13 accepted files. There was no browser and no regeneration, and **no human listening** and **no ASR** of the reactions.

## Counts
- **Accepted today:** 13 (unchanged).
- **Of the 41 rejected:** **10 salvageable** by selecting one complete event, and **31 need regeneration**.
- **If the salvage is applied and verified:** 23 of 54, and **31 still missing**.

## Method
- **Envelope:** decode to mono, 10 ms RMS windows. Noise floor is the 10th percentile. Sound threshold is the ingest's own: max(floor + 12, peak − 45, −62), capped at −45 dB.
- **Edge windows:** the first and last 10 ms window are classed by **absolute** level against that threshold and the floor, not by "within 30 dB of the maximum".
- **Events:** segments above the threshold, merged across gaps under 0.25 s (0.6 s for laughs, to keep breath pauses).
- **Edge artefacts:** a burst of 0.2 s or less touching the first or last 20 ms of the file is treated as an **edge artefact**: a click or pop from the generator, not phonation.
- **Salvage requires one event that:**
  - fits the category length (0.3–1.5 s cry, 1.5–3.0 s laugh);
  - has ≥ 50 ms of sub-threshold audio before it and ≥ 150 ms after it **inside the file**;
  - has a crest (peak window minus median window) ≤ 22 dB, so about 6 dB of limiting or less;
  - is the main event, within 8 dB of the loudest non-artefact event.
- **Not done:** no cropping inside phonation, no speed or pitch changes, no fake variants.

## Is the edge guard over-strict?
- **Partly.**
  - Many sources start with a near-silent room floor of about −55 to −66 dB, or digital −93 to −96 dB.
  - Many end with a **10–180 ms click** in the last few hundredths of a second, often the loudest window in the file (for example `player-ash-hurt-01` at 3.73–3.77 s, peak −5.3 dB).
  - That click is not a cut-off vocal. The ingest's "ends mid-sound" flag fires on it, and so does "starts mid-sound" on a 20–180 ms start burst.
- **Still genuine:** where a long event really runs into the file edge, the flag is right. 15 rejected takes have real phonation at the start or end.
- **Takeaway:** a guard that ignores sub-0.2 s edge artefacts **and then selects one complete event** recovers the 10 below. Relaxing thresholds alone would not, and would risk accepting truly cut takes.

## Salvage candidates (10): one complete event, interval in the source file
| Key | Source version | Keep interval (s) | Why | Edge artefacts excluded | Floor / threshold / file peak (dB) |
|---|---|---|---|---|---|
| `devil-hurt-01` | `ver_f78d3b64b00e` | 0.30–0.73 | complete hurt 0.3-0.73 s (0.43 s), quiet before/after, crest 3.8 dB | 2.63-2.76 s pk -14.7 | -95.1 / -59.7 / -14.7 |
| `revenant-hurt-02` | `ver_7d470282d5a9` | 0.82–1.48 | complete hurt 0.82-1.48 s (0.66 s), quiet before/after, crest 9.7 dB | 0.0-0.02 s pk -44.8 | -66.0 / -54.0 / -17.7 |
| `undertaker-cast-02` | `ver_54a27d9610a8` | 1.29–2.57 | complete cast 1.29-2.57 s (1.28 s), quiet before/after, crest 10.1 dB | 0.0-0.02 s pk -41.7 | -58.0 / -46.0 / -21.9 |
| `player-ash-hurt-01` | `ver_2fafbe6f0a35` | 1.91–2.40 | complete hurt 1.91-2.4 s (0.49 s), quiet before/after, crest 12.6 dB | 3.73-3.77 s pk -5.3 | -63.7 / -50.3 / -5.3 |
| `player-ash-hurt-02` | `ver_9fc11db894fd` | 0.48–1.49 | complete hurt 0.48-1.49 s (1.01 s), quiet before/after, crest 20.1 dB | 2.39-2.5 s pk -23.9 | -66.0 / -54.0 / -21.9 |
| `player-ash-death-01` | `ver_7d8f327e4bab` | 0.22–0.60 | complete death 0.22-0.6 s (0.38 s), quiet before/after, crest 6.9 dB | none | -63.3 / -51.3 / -26.6 |
| `player-ember-death-01` | `ver_b6ead90fc83d` | 1.62–2.57 | complete death 1.62-2.57 s (0.95 s), quiet before/after, crest 15.2 dB | none | -58.1 / -46.1 / -23.8 |
| `player-ember-hurt-02` | `ver_933c7d230728` | 0.46–1.32 | complete hurt 0.46-1.32 s (0.86 s), quiet before/after, crest 16.8 dB | none | -62.5 / -50.5 / -15.0 |
| `player-ember-ultimate-01` | `ver_08b3b3097a7f` | 1.59–2.61 | complete ultimate 1.59-2.61 s (1.02 s), quiet before/after, crest 3.0 dB | none | -55.6 / -45 / -20.7 |
| `player-ember-cast-03` | `ver_1296c6324a22` | 0.50–0.93 | complete cast 0.5-0.93 s (0.43 s), quiet before/after, crest 8.2 dB | 0.0-0.15 s pk -38.1 | -55.9 / -45 / -18.8 |

**Conditions before acceptance (not done here):**
- Process with the existing ingest settings: 50 ms lead, 150 ms tail, fades, −22 LUFS, peak ≤ −2.5 dBFS, crest-limited.
- An **ASR or human word check**: several sources contain multiple bursts of the same category, and the chosen one must be wordless.
- A re-decode.
- `player-ash-hurt-02` (crest 20.1 dB) and `player-ember-hurt-02` (16.8 dB) may need about 2–4 dB of peak limiting.

## Genuine regeneration (31)
| Key | Source version | Reason (measured) | First / last 10 ms (dB) | Floor / threshold (dB) |
|---|---|---|---|---|
| `devil-death-01` | `ver_f174960607ac` | crest 22.3 dB (a spike over a quiet body; ~6 dB limiting); real phonation at the file start | -33.5 / -38.7 | -96.7 / -58.2 |
| `devil-ultimate-01` | `ver_a5d34c430d51` | real phonation at the file end | -93.3 / -25.3 | -93.9 / -53.3 |
| `devil-hurt-02` | `ver_3f18ab365632` | real phonation at the file end | -47.0 / -27.0 | -95.4 / -48.2 |
| `devil-laugh-01` | `ver_5b5de5cfb1a7` | single event 0.0-3.08 s is 3.08 s (> 3.0); real phonation at the file start; real phonation at the file end | -29.9 / -33.8 | -29.3 / -45 |
| `devil-laugh-02` | `ver_bff13b9772d2` | crest 33.6 dB (a spike over a quiet body; ~18 dB limiting); real phonation at the file start | -50.3 / -61.4 | -94.5 / -54.3 |
| `devil-cast-02` | `ver_6886369f9318` | real phonation at the file end | -36.6 / -37.8 | -95.2 / -62 |
| `devil-cast-03` | `ver_83a9a2801371` | real phonation at the file end | -93.4 / -21.0 | -94.0 / -50.2 |
| `revenant-ultimate-01` | `ver_46531160fc4d` | real phonation at the file end | -42.1 / -73.0 | -63.4 / -51.4 |
| `revenant-laugh-01` | `ver_84f7b94188eb` | main event only 0.02 s (< 1.5); real phonation at the file start | -39.2 / -84.0 | -66.1 / -54.1 |
| `undertaker-death-01` | `ver_31fc031ec6de` | main event only 0.11 s (< 0.3) | -37.8 / -82.7 | -61.8 / -49.8 |
| `undertaker-laugh-01` | `ver_9defd62e8107` | main event only 0.82 s (< 1.5); real phonation at the file end | -62.4 / -37.2 | -67.2 / -55.2 |
| `undertaker-laugh-02` | `ver_35007dba046c` | crest 54.2 dB (a spike over a quiet body; ~38 dB limiting); real phonation at the file end | -92.9 / -72.8 | -94.2 / -53.2 |
| `revenant-cast-02` | `ver_a77cbb76d5de` | real phonation at the file start; real phonation at the file end | -38.2 / -55.2 | -65.4 / -53.4 |
| `undertaker-ultimate-01` | `ver_8efa4f15c2d8` | single event 2.08-3.68 s is 1.6 s (> 1.5); real phonation at the file end | -63.9 / -81.3 | -58.5 / -46.5 |
| `undertaker-hurt-01` | `ver_727f78a8539c` | single event 0.01-2.99 s is 2.98 s (> 1.5); crest 28.1 dB (a spike over a quiet body; ~12 dB limiting); real phonation at the file start | -62.1 / -94.0 | -94.4 / -62 |
| `undertaker-hurt-02` | `ver_1af9f29f0765` | no complete in-range event with quiet boundaries | -59.8 / -32.2 | -56.1 / -45 |
| `undertaker-cast-01` | `ver_0db755858cd7` | single event 0.13-2.0 s is 1.87 s (> 1.5); real phonation at the file end | -45.3 / -30.3 | -47.0 / -45 |
| `undertaker-cast-03` | `ver_a1207b6ddf4c` | single event 0.0-2.92 s is 2.92 s (> 1.5); main event only 0.02 s (< 0.3); real phonation at the file start | -60.6 / -85.0 | -94.3 / -62 |
| `clown-death-01` | `ver_b1fff6767715` | crest 32.3 dB (a spike over a quiet body; ~16 dB limiting); real phonation at the file start | -35.1 / -94.1 | -94.6 / -62 |
| `clown-laugh-01` | `ver_ae6cbe68cfd6` | crest 28.5 dB (a spike over a quiet body; ~12 dB limiting) | -64.2 / -94.3 | -62.3 / -50.3 |
| `player-ash-ultimate-01` | `ver_9e7ecc3da5fa` | crest 22.2 dB (a spike over a quiet body; ~6 dB limiting) | -71.9 / -35.0 | -64.7 / -52.7 |
| `player-ash-laugh-02` | `ver_518ac27a3c79` | main event only 0.87 s (< 1.5); main event only 0.26 s (< 1.5); real phonation at the file end | -64.4 / -32.1 | -62.6 / -50.6 |
| `clown-hurt-01` | `ver_087d3ab12144` | single event 0.0-2.24 s is 2.24 s (> 1.5); crest 36.4 dB (a spike over a quiet body; ~20 dB limiting); real phonation at the file start | -38.3 / -96.6 | -94.8 / -62 |
| `clown-cast-02` | `ver_a7883e711718` | real phonation at the file end | -93.2 / -41.6 | -66.5 / -54.5 |
| `clown-cast-03` | `ver_44eb21a2de42` | single event 1.11-3.09 s is 1.98 s (> 1.5) | -49.5 / -78.0 | -71.6 / -59.6 |
| `player-ash-cast-01` | `ver_40d3d531a941` | single event 0.55-2.9 s is 2.35 s (> 1.5); real phonation at the file end | -62.9 / -32.3 | -61.1 / -49.1 |
| `player-ash-cast-02` | `ver_5bcf90769665` | single event 0.46-2.9 s is 2.44 s (> 1.5); crest 43.4 dB (a spike over a quiet body; ~27 dB limiting); real phonation at the file end | -93.0 / -42.3 | -94.1 / -62 |
| `player-ember-laugh-01` | `ver_f08f5c47b8ba` | main event only 1.32 s (< 1.5); crest 26.0 dB (a spike over a quiet body; ~10 dB limiting) | -57.1 / -48.0 | -58.0 / -46.0 |
| `player-ember-laugh-02` | `ver_eb4f11c27723` | real phonation at the file start; real phonation at the file end | -33.4 / -31.3 | -55.1 / -45 |
| `player-ember-cast-01` | `ver_9a9a54b1c5b1` | main event only 0.28 s (< 0.3); real phonation at the file end | -49.0 / -37.6 | -57.3 / -45.3 |
| `player-ember-cast-02` | `ver_e352d137dc71` | real phonation at the file start; real phonation at the file end | -38.2 / -59.7 | -59.5 / -47.5 |

## Pool coverage if the 10 are salvaged (accepted + salvage / required)
| Actor | cast 3 | hurt 2 | laugh 2 | ultimate 1 | death 1 |
|---|---|---|---|---|---|
| player-ember | 1/3 | 2/2 | 0/2 | 1/1 | 1/1 |
| player-ash | 1/3 | 2/2 | 1/2 | 0/1 | 1/1 |
| clown | 1/3 | 1/2 | 1/2 | 1/1 | 0/1 |
| undertaker | 1/3 | 0/2 | 0/2 | 0/1 | 0/1 |
| revenant | 2/3 | 2/2 | 1/2 | 0/1 | 1/1 |
| devil | 1/3 | 1/2 | 0/2 | 0/1 | 0/1 |

## Compact regeneration prompts (one isolated take each; keep the existing identity reference)
Template, keeping the current actor brief and reference audio, then:
> "One single wordless <cast exertion | pain cry | laugh | final death cry | ultimate battle-cry release>, <0.4–1.2 s | 1.8–2.6 s for laugh> of sound. Begin after a full half-second of silence and end with a full second of silence; no click, breath burst or second sound at the start or end. One event only, no words, no music or effects, dry close microphone, normal pitch and speed."

- **Cast or ultimate**, about 0.6–1.2 s: "a sharp effortful exhale rising into a short shout", no spoken word.
- **Hurt**, about 0.4–1.0 s: "a short involuntary pain gasp or grunt", no word.
- **Death**, about 0.8–1.4 s: "a breaking final cry that falls away", no word.
- **Laugh**, 1.8–2.6 s: "one continuous laugh with natural breath catches, ending in silence", no word.

The 0.5 s and 1 s silences address the measured edge clicks and cut tails. The length targets address the takes that ran 1.6–3.1 s as one event.

## Not claimed
- **Interpretation:** 10 ms RMS envelopes only; "edge artefact" is an inference from duration and position.
- **No checks:** no human listening and no ASR. Intelligible speech could not be ruled out for any take.
- **Not processed:** the 10 salvage candidates were **not** processed or accepted.

## Correction (policy v2, later the same day)
Root superseded the strict 1.5 s length and relative-edge guards. Under that policy the "31 genuine regenerations" above are **not valid as a regeneration list**: several were length-only failures, or edge clicks rather than truncation.
- **Re-ingest result:** 33 of 54 accepted and 21 flagged.
- **Authoritative list:** `v4-reaction-ingest-v2.md`.
- **Kept as history:** the analysis above. It is not deleted.
