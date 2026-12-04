#!/usr/bin/env python3
# v7 batch 2 media ingest (Kiro CLI). Additive only: writes new files under public/v7/ and public/v6/poses/,
# never touches the 236 existing files. Sources stay in the MiniMax project store / Codex image folder (read only).
# Films: lossless remux (H.264 stream copy, no audio track, metadata stripped, faststart). Native size and duration.
# Speech: WAV PCM -> AAC-LC m4a, 44.1 kHz stereo, 160 kb/s, faststart. No trim, no gain change.
# Poses: PNG RGBA -> WebP q90 colour with lossless alpha (-alpha_q 100 -exact), whole canvas scaled to 1024 px high
#   (the height of the existing idle sprites), aspect kept, no crop.
# Posters: one decoded frame (index chosen after viewing the contact sheets) -> WebP q90, native size.
import hashlib, json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
PUB = ROOT / 'midnight-shelter-kiro' / 'public'
STORE = Path('/Users/wellesley/Movies/Hub/Projects/Untitled Project/store')
CODEX = Path('/Users/wellesley/.codex/generated_images/01a23691-f961-7e82-aacb-3ce12345ef62')

FILMS = {  # out path (under public) : (source version, poster frame)
  'v7/video/opening-1': ('ver_bc67a2846fdb', None), 'v7/video/opening-2': ('ver_7a214d489384', None),
  'v7/video/opening-3': ('ver_13a8ef51f0ab', None),
  'v7/video/ultimate-clown': ('ver_28e75005d58b', None), 'v7/video/finisher-clown': ('ver_e4d061f73f4b', None),
  'v7/video/ultimate-undertaker': ('ver_5bd0a01bd971', None), 'v7/video/finisher-undertaker': ('ver_6ae3f978e469', None),
  'v7/video/ultimate-revenant': ('ver_ce4b170b7cbb', None), 'v7/video/finisher-revenant': ('ver_12f47f7fe53c', None),
  'v7/video/ultimate-devil': ('ver_c219578f680f', None), 'v7/video/finisher-devil': ('ver_611882593e02', None),
  'v7/story/ember-story-intro': ('ver_a1fa268a9776', None), 'v7/story/ember-miso-intro': ('ver_dfe2400b0925', None),
  'v7/story/ember-miso-release': ('ver_025c18402008', None), 'v7/story/ember-rattle-intro': ('ver_a6f93929236c', None),
  'v7/story/ember-rattle-release': ('ver_20f6a7a50ed1', None), 'v7/story/ember-moth-intro': ('ver_1525d9eb5404', None),
  'v7/story/ember-moth-release': ('ver_a3bf86a6ebb5', None), 'v7/story/ember-devil-intro': ('ver_428660e7b0dc', None),
  'v7/story/ember-victory': ('ver_46a93abf93f4', None),
  # ember-defeat (ver_df4980117eed) WITHHELD: its closing tableau shows the Black Veil twice (cloned enemy). Not shipped.
  # Its replacement ver_6b8b9591a48c was added afterwards with the same remux and poster commands (frame 212); see the record.
}
SPEECH = {
  'v7/audio/opening-1': 'ver_7f3f2ef49a9c', 'v7/audio/opening-2': 'ver_c65e222d5b3e', 'v7/audio/opening-3': 'ver_cdff3a378c5e',
  'v7/audio/seal-miso': 'ver_60cb28dac5bc', 'v7/audio/seal-rattle': 'ver_9ec93ee07fc7',
  'v7/audio/seal-moth': 'ver_1a6d37bf147b', 'v7/audio/seal-devil': 'ver_575b1e1068fb',
}
POSES = {
  'ember-prepare': 'exec-23d946dc-63de-4958-978c-c23b3b71055f', 'ember-release': 'exec-37e1ffc9-84da-48e8-9230-c1e52befdf56',
  'clown-prepare': 'exec-a6b27340-b41d-4e44-b745-6c268913b85f', 'clown-release': 'exec-5b68441a-0243-4260-8412-efee067d0239',
  'undertaker-prepare': 'exec-1493020d-2e0e-410c-906e-a676dedb18ab', 'undertaker-release': 'exec-34adadcb-6e32-46db-8131-828e2007e037',
  'revenant-prepare': 'exec-13b9858a-68f7-4408-85f6-a62500844da9', 'revenant-release': 'exec-8060cbcf-2a20-4597-94d6-5750aeb1386f',
  'devil-prepare': 'exec-b8bb6ceb-8dd6-45b7-a60d-7eb7b30383f8', 'devil-release': 'exec-f1b69f2e-52a1-40b9-8e3b-f33637bcc9fb',
}

def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def run(*a): subprocess.run(a, check=True, capture_output=True)
def probe(p):
  out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(p)], check=True, capture_output=True, text=True).stdout
  return json.loads(out)
def frames(p):
  out = subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', str(p)], check=True, capture_output=True, text=True).stdout
  return int(out.strip())

def main(posters):
  rec = {'films': [], 'speech': [], 'poses': []}
  for out, (ver, _) in FILMS.items():
    src = STORE / f'{ver}.mp4'
    dst = PUB / f'{out}.mp4'; dst.parent.mkdir(parents=True, exist_ok=True)
    run('ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', str(src), '-map', '0:v:0', '-c:v', 'copy', '-an', '-sn', '-dn',
        '-map_metadata', '-1', '-movflags', '+faststart', str(dst))
    n = posters[out]
    png = Path('/private/tmp/ms-v7b2/poster.png')
    run('ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', str(dst), '-vf', f'select=eq(n\\,{n})', '-frames:v', '1', str(png))
    web = PUB / f'{out}.webp'
    run('cwebp', '-quiet', '-q', '90', '-m', '6', str(png), '-o', str(web))
    p = probe(dst); s = p['streams']
    rec['films'].append({'path': f'{out}.mp4', 'poster': f'{out}.webp', 'posterFrame': n, 'sourceVersion': ver, 'sourcePath': str(src),
      'sourceSha256': sha(src), 'sha256': sha(dst), 'posterSha256': sha(web), 'bytes': dst.stat().st_size, 'posterBytes': web.stat().st_size,
      'streams': len(s), 'codec': s[0]['codec_name'], 'profile': s[0].get('profile'), 'width': s[0]['width'], 'height': s[0]['height'],
      'fps': s[0]['r_frame_rate'], 'durationSeconds': float(p['format']['duration']), 'decodedFrames': frames(dst)})
  for out, ver in SPEECH.items():
    src = STORE / f'{ver}.wav'
    dst = PUB / f'{out}.m4a'; dst.parent.mkdir(parents=True, exist_ok=True)
    run('ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', str(src), '-map', '0:a:0', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2',
        '-map_metadata', '-1', '-movflags', '+faststart', str(dst))
    p = probe(dst); s = p['streams']
    rec['speech'].append({'path': f'{out}.m4a', 'sourceVersion': ver, 'sourcePath': str(src), 'sourceSha256': sha(src), 'sha256': sha(dst),
      'bytes': dst.stat().st_size, 'streams': len(s), 'codec': s[0]['codec_name'], 'sampleRate': int(s[0]['sample_rate']),
      'channels': s[0]['channels'], 'durationSeconds': float(p['format']['duration']), 'sourceDurationSeconds': float(probe(src)['format']['duration'])})
  for out, src_id in POSES.items():
    src = CODEX / f'{src_id}.png'
    dst = PUB / 'v6' / 'poses' / f'{out}.webp'; dst.parent.mkdir(parents=True, exist_ok=True)
    run('cwebp', '-quiet', '-q', '90', '-alpha_q', '100', '-exact', '-m', '6', '-resize', '0', '1024', str(src), '-o', str(dst))
    s = probe(dst)['streams'][0]
    rec['poses'].append({'path': f'v6/poses/{out}.webp', 'sourcePath': str(src), 'sourceSha256': sha(src), 'sha256': sha(dst),
      'bytes': dst.stat().st_size, 'width': s['width'], 'height': s['height']})
  print(json.dumps(rec, indent=1))

if __name__ == '__main__':
  main(json.loads(sys.argv[1]))
