# V4 finisher assets (delivery record)

Six MiniMax H3 tasks (project `p_411d7fb9039494767da791b0`, composition `cmp_a4d9432e2163`) were completed externally. This worker only probed, retimed and converted them. Task IDs, version IDs, full verbatim prompts (copied unmodified from the MiniMax execute arguments, in `clips[].prompt`), source probes, commands and hashes are in `finisher-assets.json`; the 12 file hashes are in `finisher-assets.sha256`.

| id | task | video version | output | frames | processing |
|---|---|---|---|---|---|
| clown | tsk_1ce15b18134c | ver_e42ea8dee8fc | 8.000 s | 192 | lossless remux, faststart |
| undertaker | tsk_81077f1a5197 | ver_1b5f38470619 | 8.000 s | 192 | lossless remux, faststart |
| revenant | tsk_69cb57b4d527 | ver_dbd952848fab | 8.000 s | 192 | lossless remux, faststart |
| devil | tsk_da59c9f5724b | ver_9868a1432480 | 8.000 s | 192 | lossless remux, faststart |
| ultimate | tsk_513cec063f56 | ver_cf0b69d975c1 | 3.000 s (source 4.458333 s, 107 frames) | 72 | whole clip retimed, setpts factor 3/4.458333, fps 24, libx264 CRF 18 |
| death | tsk_65c0c9a683ed | ver_b1106780bcb8 | 6.000 s (source 6.583333 s, 158 frames) | 144 | whole clip retimed, setpts factor 6/6.583333, fps 24, libx264 CRF 18 |

All MP4s: H.264, yuv420p, 1344x768, 24 fps, no audio, moov before mdat (faststart). The four boss sources had moov at the end, so they were remuxed (stream copy) rather than copied byte-identical. Posters: PNG to WebP via `cwebp -q 90 -m 6`, 1344x768. Files are in `midnight-shelter-kiro/public/v4/video/{id}.mp4|webp`.

## Checks run
- ffprobe with frame counting on all 6 MP4s: durations exact (8/8/8/8/3/6 s), no audio stream.
- `verify-media.mjs`: original 101/101 and additions 22/22 unchanged.

## Visual inspection (limited)
One 2x2 contact sheet per clip (6%, 35%, 55%, 93% of duration) in `finisher-assets/{id}-contact.jpg`, viewed by an image-reading tool. This is not full playback and not human review.
- clown: closing circle, beam into chest sigil, luminous human-shaped soul and ash pile at the end. Matches the brief in the sampled frames.
- undertaker: chained figure with bell, beam hits the bell, soul on the grave path at the end. Bell split and chain snaps not visible in the sampled frames.
- revenant: ledger and circle, beams across the ledger, close-up of the veiled face (before the veil split), soul above the open book at the end. Veil/moth fragmentation not sampled.
- devil: circle, beam through the contract pages, headless armored silhouette with a chest seal mid-collapse, empty circle with ash at the end. No soul appears, as intended.
- ultimate: no boss; runic circle, glowing ring sweep, quiet embers. The left foreground is dark but not strictly empty of stone and debris in sampled frames. The crescent wave is not clearly visible.
- death: contract maker, soul-flame travelling on chains to the palm, closing pose. The cloak-shaped smoke shadow in the empty left space was not clearly visible in the sampled frames.
- Any fixed player face: none seen. Possible small artifacts between sampled frames are unchecked.

## Known limits
Contact sheets sample four frames per clip. No audio, strobe, or motion-smoothness check was run. Retimed clips (ultimate, death) were slowed/sped uniformly with no frame blending; ultimate plays 1.486x faster, death 1.097x faster.

## Cleanup note
During contact-sheet creation, my first loop ran under zsh, which does not word-split an unquoted variable. The `-ss ... -i ...` argument string was passed as one argument and ffmpeg created six zero-byte files in `public/v4/video/`, named after those arguments (one per clip). I did not notice them. They were removed afterwards (six regular files, each 0 bytes, names containing ` -ss ` and ` -i ` plus a clip id). Afterwards the directory contains exactly the 12 canonical files, all nonzero. The sha256 manifest still verifies, and the original 101 and additions 22 files still match.
