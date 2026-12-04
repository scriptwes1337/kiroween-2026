// The 22 media files added after the 101-file baseline (painted wizards and attack/hit effects). Byte-level checks only:
// hashes, WebP canvas size and alpha flag, MP4 container. Real decoding in Chrome is a separate QA step, not claimed here.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SFX_KEYS } from '../src/services/audio/director.ts';
import { PAINTED_PORTRAITS } from '../src/ui/avatar/painted.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const ev = join(root, '..', 'evidence', 'midnight-shelter-rebuild');
const additions = readFileSync(join(ev, 'media-additions.sha256'), 'utf8').trim().split('\n').map(l => { const [hash, path] = l.split(/\s+/); return { hash, path: path as string }; });
const baseline = readFileSync(join(ev, 'media-manifest.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/)[1]);
const prov = JSON.parse(readFileSync(join(ev, 'media-additions-provenance.json'), 'utf8')) as { count: number; files: Array<{ path: string; sha256: string; durationSeconds?: number; width?: number; height?: number; source: { sha256: string; tool: string } }> };
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

/** WebP VP8X header: canvas size and the alpha flag. */
function webpInfo(p: string): { w: number; h: number; alpha: boolean } {
  const b = readFileSync(p);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  assert.equal(b.toString('ascii', 12, 16), 'VP8X', `${p}: extended WebP (needed for alpha)`);
  const flags = b[20] as number;
  const w = 1 + (b.readUIntLE(24, 3));
  const h = 1 + (b.readUIntLE(27, 3));
  return { w, h, alpha: (flags & 0x10) !== 0 };
}

describe('media additions (22 files)', () => {
  it('the additions manifest lists 22 distinct files, none of them a baseline path; the baseline still lists 101', () => {
    assert.equal(additions.length, 22);
    assert.equal(new Set(additions.map(a => a.hash)).size, 22);
    assert.equal(baseline.length, 101);
    for (const a of additions) assert.ok(!baseline.includes(a.path), `${a.path} must not replace a baseline file`);
  });

  it('every added file exists and matches its manifest hash', () => {
    for (const a of additions) {
      const p = join(pub, a.path);
      assert.ok(existsSync(p), a.path);
      assert.equal(sha(p), a.hash, a.path);
    }
  });

  it('provenance covers exactly the manifest, with matching hashes and a distinct source per generated file', () => {
    assert.equal(prov.count, 22);
    assert.deepEqual(prov.files.map(f => f.path).sort(), additions.map(a => a.path).sort());
    for (const f of prov.files) assert.equal(f.sha256, additions.find(a => a.path === f.path)?.hash);
    const generated = prov.files.filter(f => !f.path.endsWith('-thumb.webp'));
    assert.equal(new Set(generated.map(f => f.source.sha256)).size, generated.length, '18 generated files have 18 different sources');
  });

  it('all 10 effect keys the director can emit are present as files', () => {
    assert.equal(SFX_KEYS.length, 10);
    for (const k of SFX_KEYS) assert.ok(additions.some(a => a.path === `audio/${k}.m4a`), k);
  });

  it('effects are MP4/AAC containers; attacks last 0.7-1.5 s and hits 0.5-1.3 s', () => {
    for (const k of SFX_KEYS) {
      const b = readFileSync(join(pub, 'audio', `${k}.m4a`));
      assert.equal(b.toString('ascii', 4, 8), 'ftyp', k);
      const d = prov.files.find(f => f.path === `audio/${k}.m4a`)?.durationSeconds ?? 0;
      if (k.endsWith('-attack')) assert.ok(d >= 0.7 && d <= 1.5, `${k} ${d}`); else assert.ok(d >= 0.5 && d <= 1.3, `${k} ${d}`);
    }
  });

  it('each portrait has normal and stress images of the same size as painted.ts declares, with an alpha channel, and a 256 px thumbnail', () => {
    for (const p of PAINTED_PORTRAITS) {
      const n = webpInfo(join(pub, p.src));
      const s = webpInfo(join(pub, p.stressSrc));
      const t = webpInfo(join(pub, p.thumbSrc));
      assert.deepEqual([n.w, n.h], [p.width, p.height], `${p.id} normal size`);
      assert.deepEqual([s.w, s.h], [n.w, n.h], `${p.id}: the stress image matches the normal one, so the panic swap does not jump`);
      assert.ok(n.alpha && s.alpha, `${p.id}: transparent background`);
      assert.deepEqual([t.w, t.h], [256, 256], `${p.id} thumbnail`);
    }
  });
});
