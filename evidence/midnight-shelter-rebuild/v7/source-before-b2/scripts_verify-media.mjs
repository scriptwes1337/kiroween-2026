// Verifies byte-identity of media against the SHA-256 manifest recorded before the rebuild.
// Usage: node scripts/verify-media.mjs [dir ...]   (default: public; use dist after a build)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'media-manifest.sha256');
// v3 additive media (new generated files only; the originals above are never touched). Checked as a second manifest.
export const additionsPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'media-additions.sha256');
// v4 additive media: the 12 finisher/death/ultimate clips and posters (UI owner). Its paths are written from the repo root
// ("midnight-shelter-kiro/public/v4/..."), so that prefix is stripped to get the path inside public/ or dist/.
export const v4VideoPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v4', 'finisher-assets.sha256');
// v4 final audio (79: 25 story voices + 54 nonverbal reactions), v5 NPC art (4), v5 scene art (2), v5 player-wizard films
// (8 + 8 posters). Seven disjoint manifests, 236 files in all.
// These are REQUIRED: a missing manifest counts as a failure, so a final run can never pass without them.
export const v4AudioPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'media-voices-v4.sha256');
export const v5NpcPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'npc-art-assets.sha256');
export const v5WizardVideoPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'wizard-video-assets.sha256');
export const v5ScenePath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'scene-art-assets.sha256');
const PREFIX = /^midnight-shelter-kiro\/public\//;
export function readManifest(path = manifestPath) {
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => {
    const m = /^([0-9a-f]{64})\s+(\S.*)$/.exec(line);
    if (!m) throw new Error(`bad manifest line: ${line}`);
    return { hash: m[1], path: m[2].replace(PREFIX, '') };
  });
}
export function verifyDir(dir, entries = readManifest()) {
  const problems = [];
  for (const { hash, path } of entries) {
    const file = join(dir, path);
    if (!existsSync(file)) { problems.push(`missing ${path}`); continue; }
    const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
    if (actual !== hash) problems.push(`changed ${path}`);
  }
  return problems;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['public'];
  const sets = [['original', readManifest()]];
  if (existsSync(additionsPath)) sets.push(['additions', readManifest(additionsPath)]);
  if (existsSync(v4VideoPath)) sets.push(['v4-video', readManifest(v4VideoPath)]);
  let bad = 0;
  for (const [label, path, count] of [['v4-audio', v4AudioPath, 79], ['v5-npc', v5NpcPath, 4], ['v5-scenes', v5ScenePath, 2], ['v5-wizard-video', v5WizardVideoPath, 16]]) {
    if (!existsSync(path)) { console.log(`${label}: manifest missing (${path})`); bad++; continue; }
    const entries = readManifest(path);
    if (entries.length !== count) { console.log(`${label}: manifest lists ${entries.length} files, expected ${count}`); bad++; }
    sets.push([label, entries]);
  }
  // No two manifests may share a path: an addition may never replace an original or an earlier addition.
  const seen = new Map();
  for (const [label, entries] of sets) for (const e of entries) {
    if (seen.has(e.path)) { console.log(`${label} overlaps ${seen.get(e.path)}: ${e.path}`); bad++; } else seen.set(e.path, label);
  }
  for (const d of dirs) {
    for (const [label, entries] of sets) {
      const problems = verifyDir(resolve(root, d), entries);
      console.log(`${d} ${label}: ${entries.length - problems.length}/${entries.length} files match`);
      for (const p of problems) console.log(`  ${p}`);
      bad += problems.length;
    }
  }
  const total = sets.reduce((n, [, e]) => n + e.length, 0);
  console.log(`${sets.length} manifests, ${total} files listed, ${seen.size} distinct paths`);
  process.exit(bad ? 1 : 0);
}
