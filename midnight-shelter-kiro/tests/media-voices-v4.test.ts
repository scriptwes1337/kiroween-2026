// The 79 v4 voice files: 25 story lines (public/audio/voices-v4) and 54 nonverbal reactions (public/audio/reactions-v4).
// Byte-level checks against evidence/midnight-shelter-rebuild/media-voices-v4.sha256 and the finalized provenance.
// Native decoding in Chrome is qa/v4-audio.mjs; it is not claimed by this test.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { REACTION_ACTORS, REACTION_FILES, REACTION_KINDS, REACTION_TAKES } from '../src/services/audio/reactions.ts';
import { STORY_VOICE_KEYS } from '../src/services/audio/storyVoices.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const ev = join(root, '..', 'evidence', 'midnight-shelter-rebuild');
const manifest = readFileSync(join(ev, 'media-voices-v4.sha256'), 'utf8').trim().split('\n').map(l => { const [hash, path] = l.split(/\s+/); return { hash: hash as string, path: path as string }; });
type ProvFile = { path: string; sha256: string; kind: string; actor?: string; reaction?: string; durationSeconds: number; format: string; source: { versionId: string; taskId: string } };
const prov = JSON.parse(readFileSync(join(ev, 'media-voices-v4-provenance.json'), 'utf8')) as { finalized: boolean; allSeventyNineReady: boolean; finalFiles: ProvFile[] };
const baseline = readFileSync(join(ev, 'media-manifest.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/)[1]);
const v3 = readFileSync(join(ev, 'media-additions.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/)[1]);
const expected = [...STORY_VOICE_KEYS.map(k => `audio/voices-v4/${k}.m4a`), ...REACTION_FILES.map(f => `audio/reactions-v4/${f}.m4a`)].sort();
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

describe('v4 voice media (79 files)', () => {
  it('the manifest lists exactly the 25 story and 54 reaction paths, none of them a baseline or v3 path', () => {
    assert.equal(manifest.length, 79);
    assert.deepEqual(manifest.map(m => m.path).sort(), expected);
    for (const m of manifest) assert.ok(!baseline.includes(m.path) && !v3.includes(m.path), m.path);
  });

  it('every file exists and matches its manifest hash; all 79 hashes are distinct', () => {
    for (const m of manifest) {
      const p = join(pub, m.path);
      assert.ok(existsSync(p), m.path);
      assert.equal(sha(p), m.hash, m.path);
    }
    assert.equal(new Set(manifest.map(m => m.hash)).size, 79);
  });

  it('every file is an MP4 (AAC) container', () => {
    for (const m of manifest) assert.equal(readFileSync(join(pub, m.path)).toString('ascii', 4, 8), 'ftyp', m.path);
  });

  it('provenance is finalized, covers the same 79 files with the same hashes, and every file has its own source version', () => {
    assert.equal(prov.finalized, true);
    assert.equal(prov.allSeventyNineReady, true);
    assert.equal(prov.finalFiles.length, 79);
    for (const f of prov.finalFiles) assert.equal(f.sha256, manifest.find(m => m.path === f.path)?.hash, f.path);
    assert.equal(new Set(prov.finalFiles.map(f => f.source.versionId)).size, 79, 'no source version is used twice');
    for (const f of prov.finalFiles) { assert.match(f.source.taskId, /^tsk_/); assert.match(f.format, /44\.1 kHz, mono/); }
  });

  it('reaction pools are complete: 6 actors x (3 cast, 2 hurt, 2 laugh, 1 ultimate, 1 death)', () => {
    const r = prov.finalFiles.filter(f => f.kind === 'reaction');
    assert.equal(r.length, 54);
    for (const a of REACTION_ACTORS) for (const k of REACTION_KINDS) assert.equal(r.filter(f => f.actor === a && f.reaction === k).length, REACTION_TAKES[k], `${a} ${k}`);
  });

  it('recorded durations are sane: story 1-20 s, reactions 0.15-5.0 s (natural whole performances)', () => {
    for (const f of prov.finalFiles) {
      const [lo, hi] = f.kind === 'story-voice' ? [1, 20] : [0.15, 5.0];
      assert.ok(f.durationSeconds >= lo && f.durationSeconds <= hi, `${f.path} ${f.durationSeconds}`);
    }
  });
});
