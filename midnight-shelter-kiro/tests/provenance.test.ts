import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
// @ts-expect-error plain .mjs script without types
import { checkProvenance, scanText } from '../scripts/check-provenance.mjs';

const legacy = 'midnight' + '-shelter';

describe('provenance (REQ-PRV-01)', () => {
  it('flags a path into the legacy app and a Next.js import', () => {
    assert.equal((scanText(`import x from '../../${legacy}/src/lib/battle.ts'`) as string[]).length, 1);
    assert.equal((scanText(`const p = "${legacy}/public/audio"`) as string[]).length, 1);
    assert.equal((scanText(`import Link from 'next/link'`) as string[]).length, 1);
  });

  it('does not flag the new app name', () => {
    assert.deepEqual(scanText(`path: ../${legacy}-kiro/public`), []);
  });

  it('src, server, tests and qa contain no legacy imports or paths', () => {
    assert.deepEqual(checkProvenance(), []);
  });
});
