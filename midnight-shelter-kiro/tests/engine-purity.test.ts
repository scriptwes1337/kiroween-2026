import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const shared = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'shared');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
// Built from pieces so this test file never matches itself.
const FORBIDDEN = ['Date' + '.', 'new ' + 'Date', 'Math.' + 'random', 'set' + 'Timeout', 'set' + 'Interval', 'performance' + '.now', 'request' + 'AnimationFrame', 'doc' + 'ument', 'win' + 'dow', 'local' + 'Storage', "from 'node:", 'from "react'];

describe('the shared engine is pure (REQ-QUA, design §4)', () => {
  it('no clocks, randomness, timers, DOM, storage, Node or React in src/shared', () => {
    const offenders: string[] = [];
    for (const file of files(shared).filter(f => f.endsWith('.ts'))) {
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const bad of FORBIDDEN) if (code.includes(bad)) offenders.push(`${file.split('src/')[1]}: ${bad}`);
    }
    assert.deepEqual(offenders, []);
  });

  it('the engine only reaches outside src/shared for authored content', () => {
    const outside: string[] = [];
    for (const file of files(shared).filter(f => f.endsWith('.ts'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(/from '(\.\.\/\.\.\/[^']+)'/g)) if (!/content\/index\.ts$/.test(m[1] as string)) outside.push(`${file.split('src/')[1]} -> ${m[1]}`);
    }
    assert.deepEqual(outside, []);
  });
});
