// Fails when rebuild code reaches into the legacy app. tools/ and scripts/copy-media.mjs are the only places
// allowed to read the baseline (data and media bytes), and they are not part of the bundle.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['src', 'server', 'tests', 'qa'];
const EXT = /\.(ts|tsx|mjs|js|css|json|html)$/;
// "midnight-shelter" followed by a slash or end of a path segment, but not "midnight-shelter-kiro".
const LEGACY_PATH = new RegExp('midnight' + '-shelter(?!-kiro)(/|\\\\|[\'"`])');
const LEGACY_NEXT = /from ['"]next(\/|['"])/;

export function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'results') continue;
    const file = join(dir, name);
    const st = statSync(file);
    if (st.isDirectory()) out.push(...walk(file));
    else if (EXT.test(name)) out.push(file);
  }
  return out;
}

export function scanText(text) {
  const problems = [];
  if (LEGACY_PATH.test(text)) problems.push('references the legacy midnight-shelter app');
  if (LEGACY_NEXT.test(text)) problems.push('imports Next.js');
  return problems;
}

export function checkProvenance() {
  const problems = [];
  for (const dir of SCAN) {
    let files = [];
    try { files = walk(join(root, dir)); } catch { continue; }
    for (const file of files) {
      // This checker's own test deliberately contains examples.
      if (file.endsWith('provenance.test.ts')) continue;
      for (const p of scanText(readFileSync(file, 'utf8'))) problems.push(`${relative(root, file)}: ${p}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = checkProvenance();
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('provenance ok: no legacy imports or paths in src, server, tests, qa');
}
