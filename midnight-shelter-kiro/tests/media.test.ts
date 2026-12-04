import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain .mjs script without types
import { readManifest, verifyDir } from '../scripts/verify-media.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
type Entry = { hash: string; path: string };

describe('media integrity (REQ-PRV-02)', () => {
  it('the manifest lists 101 files: 22 assets, 54 audio (39 voices), 20 video, 5 fonts', () => {
    const entries = readManifest() as Entry[];
    assert.equal(entries.length, 101);
    const count = (p: string) => entries.filter(e => e.path.startsWith(p)).length;
    assert.equal(count('assets/'), 22);
    assert.equal(count('audio/'), 54);
    assert.equal(count('audio/voices/'), 39);
    assert.equal(count('video/'), 20);
    assert.equal(count('fonts/'), 5);
  });

  it('every file in public/ is byte-identical to the baseline hashes', () => {
    assert.deepEqual(verifyDir(join(root, 'public')), []);
  });

  it('the verifier detects a changed copy and a missing copy (working on temporary copies only)', () => {
    const entries = (readManifest() as Entry[]).filter(e => e.path === 'audio/hit.m4a' || e.path === 'audio/cast.m4a');
    const dir = mkdtempSync(join(tmpdir(), 'media-verify-'));
    try {
      mkdirSync(join(dir, 'audio'), { recursive: true });
      const hit = readFileSync(join(root, 'public/audio/hit.m4a'));
      writeFileSync(join(dir, 'audio/hit.m4a'), hit);
      assert.deepEqual(verifyDir(dir, entries), ['missing audio/cast.m4a']);
      writeFileSync(join(dir, 'audio/cast.m4a'), readFileSync(join(root, 'public/audio/cast.m4a')));
      assert.deepEqual(verifyDir(dir, entries), []);
      writeFileSync(join(dir, 'audio/hit.m4a'), Buffer.concat([hit, Buffer.from('x')]));
      assert.deepEqual(verifyDir(dir, entries), ['changed audio/hit.m4a']);
      writeFileSync(join(dir, 'audio/hit.m4a'), hit);
      assert.deepEqual(verifyDir(dir, entries), [], 'restoring the exact bytes passes again');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
