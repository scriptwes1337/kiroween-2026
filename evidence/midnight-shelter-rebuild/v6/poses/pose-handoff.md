# v6 poses: source alpha results (early handoff, measured BEFORE shipping)

Author: Kiro CLI. Measured on the 16 source PNGs, decoded with my own reader (8-bit PNG, colour type and filters handled). Per-file numbers: `raw/source-alpha-stats.json`. Transparency was **requested** (`transparent_background: true`); the numbers below are what was **actually** delivered.

**Result: all 16 have real per-pixel alpha, and none has a baked background.** Every file is RGBA. Every corner is alpha 0 or 1. No border pixel is above alpha 128 (the largest border alpha is 17, `rowan-release`). 40 to 57 % of every canvas is fully transparent. The low-alpha haze (alpha 1 to 32) covers 2.0 to 7.7 %, around the local effects. The figures sit at alpha 224 to 255 (mostly 254, as in the v5 NPC art).

| pose | size | transparent % | figure (alpha ≥ 224) % | haze % | border max alpha | margins L/R/T/B % (alpha > 32) |
|---|---|---|---|---|---|---|
| ember-prepare | 1024x1536 | 47.5 | 49.5 | 2.1 | 1 | 9.2 / 9.8 / 1.0 / 1.1 |
| ember-release | 1024x1536 | 45.1 | 49.3 | 4.3 | 1 | 2.2 / 2.4 / 6.6 / 1.7 |
| rowan-prepare | 1024x1536 | 46.2 | 50.9 | 2.0 | 1 | 8.6 / 9.1 / 0.8 / 0.9 |
| rowan-release | 1024x1536 | 46.7 | 48.1 | 3.9 | **17** | **0.2 / 0.4** / 9.1 / 2.5 |
| ash-prepare | 1024x1536 | 40.4 | 56.0 | 2.5 | 1 | 5.8 / 6.3 / 0.6 / 1.2 |
| ash-release | **1108x1419** | 50.5 | 44.0 | 4.0 | 1 | 1.1 / 1.8 / 4.2 / 2.8 |
| morrow-prepare | 1024x1536 | 40.2 | 55.8 | 2.9 | 1 | 6.4 / 6.7 / 1.0 / 1.0 |
| morrow-release | 1024x1536 | 54.1 | 41.3 | 3.4 | 3 | 1.7 / 1.6 / 9.5 / 6.6 |
| clown-prepare | 1024x1535 | 48.4 | 46.2 | 4.1 | 1 | 6.8 / 6.5 / 2.6 / 1.9 |
| clown-release | 1024x1535 | 56.8 | 34.4 | 6.9 | 7 | 1.0 / 2.2 / 9.9 / 7.5 |
| undertaker-prepare | 1024x1535 | 50.6 | 46.6 | 2.1 | 1 | 5.6 / 5.5 / 3.0 / 2.8 |
| undertaker-release | 1024x1536 | 52.2 | 43.6 | 2.8 | 1 | 1.8 / 2.6 / 10.5 / 7.0 |
| revenant-prepare | 1025x1535 | 47.2 | 47.5 | 3.7 | 1 | 6.6 / 6.9 / 2.0 / 2.1 |
| revenant-release | 1024x1535 | 48.0 | 41.7 | 7.7 | 2 | 1.3 / 2.1 / 13.6 / 6.4 |
| devil-prepare | 1024x1535 | 43.1 | 50.9 | 4.5 | 1 | 3.2 / 2.2 / 2.7 / 1.6 |
| devil-release | 1024x1535 | 53.4 | 38.2 | 6.4 | 1 | 2.1 / 3.4 / 10.7 / 8.7 |

**Requested versus actual margins.** The prompt asked for at least 7 % breathing room. Most poses have less on at least one side: tops and bottoms of 0.6 to 3 % on the prepare poses, and sides of 0.2 to 3.4 % on the release poses, whose arms reach outward. Margins are measured on alpha above 32, so a faint glow can sit closer to the edge. Only `rowan-release` reaches the frame with real coverage (border alpha 17 on the left and right, sides 0.2 / 0.4 %). Its outstretched hand, staff or flash may be **clipped at the canvas edge**; this will be checked visually before it is shipped. `ash-release` has a different canvas (1108 x 1419, wider and shorter than the rest).

No background removal, chroma key or pixel edit is needed or planned. Conversion (format only, 1024 px high, lossless alpha) follows in `pose-assets.md`.
