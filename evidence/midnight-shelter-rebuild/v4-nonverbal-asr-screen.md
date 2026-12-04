# v4 reactions: ASR screen mapping (read-only; Kiro CLI, QA/audio session)

**Inputs:**
- **Reel:** the reaction verification reel (all 54 raw source performances, 185.02 s, reel version `ver_ad3b9766ff54`).
- **ASR:** MediaKit transcript `ver_7af2e1836049`, copied as [`v4-asr/reactions-reel.mediakit.ver_7af2e1836049.srt.txt`](v4-asr/reactions-reel.mediakit.ver_7af2e1836049.srt.txt). It contains no URLs or account data.
- **Mapping:** cue times were mapped with `v4-reaction-source-jobs.json` → `policyV2.verificationReel.offsets` (±0.3 s), then compared with each take's **shipped interval** (`keep` / `trimSourceSeconds`) in its source.

**Scope:**
- **No changes:** no media, source, QA, Chrome or regeneration.
- **No verdict from ASR:** ASR on laughs, cries and noise often hallucinates. Single tokens (ah, oh, huh, no, yes, yeah, seed, that) are read as **phonetic misreads, not semantic speech**, and are not escalated.
- **Escalated:** only multi-word phrases, or an unusual word, inside the **shipped** interval of an accepted file.
- **Skipped:** pending or flagged takes that are already being replaced. They will get their own check when the replacements arrive.

## All 19 cues
| Reel time (s) | ASR text | Key | Source version | Time in source (s) | Status | Shipped interval (s) | Overlaps shipped audio? | Screen |
|---|---|---|---|---|---|---|---|---|
| 1.72–2.52 | no | clown-cast-01 | ver_1056a1909b0b | 0.72–1.52 | accepted | −0.01–1.64 | yes | single token, not escalated |
| 4.24–5.26 | no | clown-cast-02 | ver_a7883e711718 | 0.74–1.76 | flagged (being replaced) | – | – | skip |
| **30.72–31.90** | **let that so** | **devil-cast-01** | **ver_15f6ebed0806** | 0.58–1.76 | **accepted** | 0.35–1.64 | **yes** | **isolated ASR** |
| 44.84–45.64 | huh | devil-hurt-02 | ver_3f18ab365632 | 1.14–1.94 | flagged | – | – | skip |
| 54.56–55.36 | new yeah | devil-ultimate-01 | ver_a5d34c430d51 | 0.58–1.38 | flagged (being replaced) | – | – | skip; check the replacement |
| **72.12–72.92** | **fuck off** | **player-ash-hurt-01** | **ver_2fafbe6f0a35** | 2.36–3.16 | **accepted (v2)** | 1.20–3.24 (vocal 1.25–3.09) | **yes** | **isolated ASR** |
| 88.16–88.96 | huh | player-ash-ultimate-01 | ver_9e7ecc3da5fa | 1.42–2.22 | accepted (v2) | 0.82–2.21 | yes | single token |
| 93.44–94.24 | huh | player-ember-cast-02 | ver_e352d137dc71 | 0.40–1.20 | flagged | – | – | skip |
| 97.20–98.00 | huh | player-ember-cast-03 | ver_1296c6324a22 | 0.66–1.46 | accepted (v2) | 0.45–1.08 | yes | single token |
| 108.68–109.48 | huh | player-ember-hurt-02 | ver_933c7d230728 | 2.36–3.16 | accepted (v2) | 0.41–1.47 | **no** (only in a discarded later burst) | not shipped |
| 112.68–113.48 | huh | player-ember-laugh-01 | ver_f08f5c47b8ba | 0.36–1.16 | accepted (v2) | 0.08–2.79 | yes | single token |
| 114.84–115.64 | huh | player-ember-laugh-01 | ver_f08f5c47b8ba | 2.52–3.32 | accepted (v2) | 0.08–2.79 | partly | single token |
| 126.08–126.94 | seed | revenant-cast-02 | ver_a77cbb76d5de | 0.08–0.94 | flagged | – | – | skip |
| 131.16–131.96 | yes | revenant-cast-03 | ver_7fe3c40f3a6b | 1.16–1.96 | accepted | 0.43–1.57 | yes | single token |
| **135.56–136.58** | **kariazo** | **revenant-hurt-01** | **ver_9ae3c5afea35** | 0.56–1.58 | **accepted** | 0.44–1.48 | **yes** | **isolated ASR** (unusual multi-syllable token) |
| 165.96–166.76 | yeah | undertaker-hurt-01 | ver_727f78a8539c | 0.62–1.42 | accepted (v2) | 0.00–3.14 | yes | single token |
| 168.16–168.96 | huh | undertaker-hurt-01 | ver_727f78a8539c | 2.82–3.62 | accepted (v2) | 0.00–3.14 | partly | single token |
| 177.00–177.80 | that | undertaker-laugh-02 | ver_35007dba046c | 0.08–0.88 | flagged (spike) | – | – | skip |
| 182.84–183.64 | ah | undertaker-ultimate-01 | ver_8efa4f15c2d8 | 2.52–3.32 | flagged | – | – | skip |

## Isolated ASR requested (accepted takes only, phrase inside the shipped interval)
| Key | Source version | Shipped file | Phrase heard by the reel ASR | Where in the source |
|---|---|---|---|---|
| `devil-cast-01` | `ver_15f6ebed0806` | `public/audio/reactions-v4/devil-cast-01.m4a` | "let that so" | 0.58–1.76 s; the shipped interval is 0.35–1.64 |
| `player-ash-hurt-01` | `ver_2fafbe6f0a35` | `public/audio/reactions-v4/player-ash-hurt-01.m4a` | "fuck off" | 2.36–3.16 s; the shipped interval is 1.20–3.24 |
| `revenant-hurt-01` | `ver_9ae3c5afea35` | `public/audio/reactions-v4/revenant-hurt-01.m4a` | "kariazo" | 0.56–1.58 s; the shipped interval is 0.44–1.48 |

**Recommendation:**
- Run an independent ASR on each **shipped file** (or source version). If two independent passes agree on real words, treat the take as speech: flag and regenerate.
- No verdict is made here.
- `devil-ultimate-01` ("new yeah") is already flagged and being replaced, so no second ASR is needed on its old source; check its replacement instead.
- **Not claimed:** human listening; that any take is or is not wordless.
