# v5 wizard ultimate and seal videos: media ingest

Date: 2026-12-03. Author: Kiro CLI (media-only ingest). Full per-clip record: [wizard-video-assets.json](wizard-video-assets.json). Hashes: [wizard-video-assets.sha256](wizard-video-assets.sha256). Raw proof: `raw/wizard-video-ingest-20261203T155145Z.txt`.

No app source, tests, QA, content or package file was edited. No Chrome, build or server was run. Wiring these files into the app is root's work.

## Jobs

MiniMax H3 (`generate_video:MiniMax-H3`) made 8 jobs in the MiniMax project workspace, outside this session. Each job used params `aspect_ratio 16:9, audio false, duration 4, mode reference, resolution 768p` and count 1. Eight earlier execute attempts were rejected before submission (output primary key). Only the corrected eight jobs were generated, not 16. The 16 files below are 8 videos plus 8 posters made locally from them.

Each job's `@图片1` identity reference is one existing wizard picture. Its workspace copy is byte-identical to `public/assets/wizard/{actor}.webp`, and the hashes are in the JSON. The verbatim prompts are stored per clip in the JSON. Every ultimate clip shares one prompt text and every seal clip shares the other.

| Output | Task | Version (source) | Reference |
|---|---|---|---|
| ember-ultimate | tsk_00d4f7e1b89b | ver_b7aef5186811 | ver_49d8cd37e42b = ember.webp |
| ember-seal | tsk_e3e18369ab12 | ver_5c8203634f6a | ver_49d8cd37e42b = ember.webp |
| rowan-ultimate | tsk_e6c960462b64 | ver_ecb544b60a70 | ver_8bed0950b11c = rowan.webp |
| rowan-seal | tsk_9fcdf4355c37 | ver_9bd3653cfa48 | ver_8bed0950b11c = rowan.webp |
| ash-ultimate | tsk_50b4583c88aa | ver_3ae48ab6a922 | ver_7daacb1a51ce = ash.webp |
| ash-seal | tsk_0885a13dc14f | ver_af965d0d10a1 | ver_7daacb1a51ce = ash.webp |
| morrow-ultimate | tsk_c0db1b442123 | ver_5f429d9a7d8e | ver_8d742a19a182 = morrow.webp |
| morrow-seal | tsk_efaff6b52efd | ver_0faaa04039cb | ver_8d742a19a182 = morrow.webp |

## Sources (ffprobe)

All 8 sources are H.264 High, yuv420p, 1344x768, 24 fps, 107 frames (counted by decoding), 4.458333 s, video only. The file sizes match the supplied records. Provider metadata also says 4.458333 s, although 4 s was requested. The source hashes were the same before and after the ingest.

## Processing

```
ffmpeg -nostdin -i <source> -map 0:v:0 -an -sn -dn -map_metadata -1 \
  -vf "setpts=N*71/(106*24*TB),fps=24,crop=1344:756:0:6,scale=1280:720:flags=lanczos,setsar=1" \
  -frames:v 72 -c:v libx264 -preset slow -crf 20 -profile:v high -pix_fmt yuv420p -g 24 -movflags +faststart <id>.mp4
```

- **Retime of the whole source.** Source frame n is placed at output frame n×71/106, so source frames 0 and 106 become output frames 0 and 71. `fps=24` then keeps 72 frames. This is frame decimation at about 1.486× speed, with no blending, no loop and no held frame. To check the ends, I compared output frame 0 with source frame 0 (PSNR 45.4–47.8 dB) and output frame 71 with source frame 106 (43.5–45.9 dB), after the same crop and scale.
- **Frame.** The source is 1.75:1, not 16:9. I took a centre crop to 1344x756 (6 px off the top and bottom, 1.6 % of the height) and scaled to 1280x720. Nothing is stretched.
- **Posters.** Each poster is one output frame, made with `ffmpeg select=eq(n,N)` to PNG and then `cwebp -q 90 -m 6`, at 1280x720. I used frame 54 (2.25 s, mid-action in shot 2) for seven clips. For ash-ultimate I used frame 71, because a glow covers the face in its frame 54.

## Outputs (`midnight-shelter-kiro/public/v5/video/`)

All 8 videos are H.264 High, yuv420p, 1280x720, SAR 1:1, 24 fps, 72 frames (counted by decoding), 3.000000 s and 1 stream (no audio). The atom order is `ftyp moov free mdat` (faststart). A full decode with `ffmpeg -f null` reported no errors. All 8 posters decode with `dwebp` at 1280x720. All 16 hashes are unique and none appears in any existing manifest.

| File | Bytes | SHA256 |
|---|---|---|
| ember-ultimate.mp4 | 1738038 | fe8e4475de735219d13c9b8e8717dfe35d76216b05170dfa0a30a76ba633c75b |
| ember-ultimate.webp | 73016 | b0031ce43a90bded6253c5b2031a1d5a4b846fae00088ebb65dfc9e6423fbd62 |
| ember-seal.mp4 | 1398035 | fa5e289c29994b143af81cc8f4a9fddc1562f1952158550c41bc631550e65b56 |
| ember-seal.webp | 72050 | 829d36bfc17801aab2c9b3f13e12b0ef54671cd28eeb7bb2e66079448612332b |
| rowan-ultimate.mp4 | 1956711 | e435665d9acb2b6a38036979b1acbd49d30d3eddd1e3e7b361d24a685d383ef7 |
| rowan-ultimate.webp | 99392 | 8285e411f7d4a587780c6f5f8531f73e2c54954ea833c281a9ce511d8d1d17a1 |
| rowan-seal.mp4 | 1509650 | 724b8301e01674812dc85ab5a099d37d09c84773d3c8496669dca55c7ab134d7 |
| rowan-seal.webp | 75562 | a80afcc50a15d2982f6566282e64e483d0773e0e57987e84d3c812da878c4be9 |
| ash-ultimate.mp4 | 1616711 | 9bb5f7318aa05d56f052508114f8f8b624c73964f67e845a4161d64ee85f5de7 |
| ash-ultimate.webp | 70826 | b11ec6618e9b165d01e8bf8fe450a9868a6e6fd8c1768ac2e0fb8e7091b96dc3 |
| ash-seal.mp4 | 1779652 | a698b24ff45bf72d5768bc9b84228d52204937a85daf47f7cdd32d7711bc9424 |
| ash-seal.webp | 79276 | 04fb617bbb04992837fb02d439343e9456d153e3b578e4df429efe1a5b96c0d6 |
| morrow-ultimate.mp4 | 1647031 | e0eed52d42d1eaa4e9bd221b11b10114799ad629b073d9cb89c73ef35680931e |
| morrow-ultimate.webp | 77270 | e2fe55b7b47727f1161ec658f0d22bd414fd380f6fceaa9570d9d8b643d02d1d |
| morrow-seal.mp4 | 1629645 | 34de33325a980a2d1c1b1ca9a73b47f4801678a4a8230acad324e59ea480dee9 |
| morrow-seal.webp | 67240 | 318f451a5388e60b3539d49b5bea32ec69fd648baf7f615c08cf40bd28b85f05 |

To verify: `cd midnight-shelter-kiro/public && shasum -a 256 -c ../../evidence/midnight-shelter-rebuild/v5/wizard-video-assets.sha256` (16 OK).

## Motion (frame-difference report, which supplements the visual inspection)

The measure is the mean absolute difference between frames, on 160x90 grey frames on a 0–255 scale. No clip has a zero-difference pair, and every clip has 72 of 72 distinct decoded frames (framemd5), so none is a still or a loop.

| Clip | Consecutive mean (min–max) | Largest at frame | First vs last | Peak mean luma | Largest one-frame luma rise |
|---|---|---|---|---|---|
| ember-ultimate | 9.97 (1.79–45.50) | 35 | 43.96 | 131.4 | +31.3 (frame 42) |
| ember-seal | 6.75 (0.95–51.28) | 37 | 34.76 | 71.4 | +12.4 |
| rowan-ultimate | 9.57 (2.87–44.30) | 35 | 34.79 | 94.8 | +13.3 |
| rowan-seal | 6.82 (0.36–41.91) | 35 | 29.65 | 66.7 | +11.5 |
| ash-ultimate | 12.20 (3.03–52.67) | 36 | 47.47 | 119.0 | +15.3 |
| ash-seal | 9.20 (0.44–49.14) | 35 | 46.43 | 107.9 | +22.5 |
| morrow-ultimate | 8.15 (1.82–41.98) | 35 | 28.50 | 111.5 | +21.8 |
| morrow-seal | 8.69 (0.66–42.94) | 35 | 34.99 | 76.2 | +21.5 |

The peak at frames 35–37 in every clip is the hard cut between the prompt's shot 1 and shot 2, at about 1.5 s of the 3 s output.

## Visual inspection (contact sheets)

The sheets are in `wizard-video-assets/{id}-contact.jpg` (1920x720, unlabelled). The top row is the identity reference, then output frames 0 and 18. The bottom row is output frames 36, 54 and 71. `posters-contact.jpg` shows the 8 posters in table order, ultimates and seals alternating. Kiro CLI viewed each sheet with its `read_file` image tool. That is six sampled frames per clip. There was no playback and no human viewing. The first build of the sheets showed streaks in the reference tile, because the transparent pixels were not flattened. I rebuilt them with the reference composited on grey. For ember-ultimate I viewed only the first build. Its five frame tiles are the same as in the final sheet; only the reference tile differs.

| Clip | Identity | Notes |
|---|---|---|
| ember-ultimate | consistent | Push-in while the staff crown lights in a rune halo. Then a full-shot thrust with a golden wave and a lit floor circle. The golden haze is bright (see luma). |
| ember-seal | consistent | Carves a rune into a suspended seal, and a beam leaves the staff. Then the staff hits the stone, with cracks of light and burning fragments. The seal is gold, not infernal red. |
| rowan-ultimate | consistent | Push-in while the crystal lights in a teal rune star. Then a full-shot thrust with a teal halo and floor circle. |
| rowan-seal | consistent | In frame 36 the face is hidden by a motion-blurred swing. In the sampled frames the staff is held level, not driven into the stone, and no shatter is visible. |
| ash-ultimate | consistent | Rune disc at the staff head. Then a pale wave, ending on a lit floor circle. A glow covers the face in frame 54. |
| ash-seal | consistent | Touches the red seal, a local burst follows, then the staff goes into the stone with cracks and fragments. Closest to its prompt. |
| morrow-ultimate | consistent | The amethyst lights. Then a thrust with purple rune shards and a lit floor circle. |
| morrow-seal | **flagged: possible face drift** | The costume, grey-streaked hair, chains and staff match the reference. In frames 0 and 18 the face reads younger and more angular than the reference. Frame 36 hides the face. Not an obviously different character, but the weakest resemblance of the eight. Owner or root review is recommended. |

In every clip the ultimate and seal actions are visibly distinct. The ultimate clips are a halo or wave with a floor circle. The seal clips are a suspended seal, a rune carving and a beam, with impact on the stone. No clip shows a second person, text or UI in the sampled frames. All 8 are preserved, including the flagged one.

## Existing media (verified before and after, all unchanged)

| Manifest | Before | After |
|---|---|---|
| media-manifest.sha256 (original) | 101 OK | 101 OK |
| media-additions.sha256 (v3) | 22 OK | 22 OK |
| v4/finisher-assets.sha256 (v4 video) | 12 OK | 12 OK |
| media-voices-v4.sha256 (dry voices) | 79 OK | 79 OK |
| v5/npc-art-assets.sha256 | 4 OK | 4 OK |

No old path was written. `public/v5/scenes/` (2 files) appeared during this session from another session. I did not create or touch those files.

## Limits

- I inspected six sampled frames per clip with an image tool. Nobody watched the clips at full speed and there was no human review.
- I measured luminance but did not test it against any flash or photosensitivity standard. The ember-ultimate rise of +31.3 at frame 42 is the largest.
- The retime is about 1.49× faster than the generated motion. Whether it reads well at speed is unreviewed.
- There was no browser playback or app integration in this session.
