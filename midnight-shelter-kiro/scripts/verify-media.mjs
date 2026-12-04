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
// v7 batch 2 adds four more (59 new files, 295 in all): 11 films + posters (opening, finishers, enemy ultimates), 10 Ember
// story films + posters (the defeat film is the replacement ver_6b8b9591a48c; the first one was withheld), 7
// narration/seal voices and 10 pose images. v7 batch 4 adds 4 empty battle arenas and the neutral Wayfarer defeat film + poster (301 in all).
// These are REQUIRED: a missing manifest counts as a failure, so a final run can never pass without them.
export const v4AudioPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'media-voices-v4.sha256');
export const v5NpcPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'npc-art-assets.sha256');
export const v5WizardVideoPath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'wizard-video-assets.sha256');
export const v5ScenePath = resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'scene-art-assets.sha256');
const v7 = (name) => resolve(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v7', name);
export const v7FilmPath = v7('film-assets.sha256');
export const v7StoryPath = v7('story-film-assets.sha256');
export const v7VoicePath = v7('voice-assets.sha256');
export const v7PosePath = v7('pose-assets.sha256');
export const v7ArenaPath = v7('arena-assets.sha256');
export const v7NeutralDefeatPath = v7('neutral-defeat-assets.sha256');
// v7 tutorial narration (additive MiniMax Design clips, public/v7/audio/tutorial-<key>.m4a). The clip table
// content/tutorial-narration.json lists what has been delivered; while it is empty nothing is required. Once it lists clips,
// this manifest is REQUIRED and must list exactly those files (a missing manifest or a clip without a line fails).
export const v7TutorialVoicePath = v7('tutorial-voice-assets.sha256');
export const tutorialClipsPath = resolve(root, 'content', 'tutorial-narration.json');
export function tutorialClipFiles() {
  if (!existsSync(tutorialClipsPath)) return [];
  const clips = JSON.parse(readFileSync(tutorialClipsPath, 'utf8')).clips ?? {};
  return Object.keys(clips).sort().map(k => `v7/audio/tutorial-${k}.m4a`);
}
/** Required manifests after the first three, with their exact file counts. */
export const REQUIRED = [
  ['v4-audio', v4AudioPath, 79], ['v5-npc', v5NpcPath, 4], ['v5-scenes', v5ScenePath, 2], ['v5-wizard-video', v5WizardVideoPath, 16],
  ['v7-films', v7FilmPath, 22], ['v7-story', v7StoryPath, 20], ['v7-voices', v7VoicePath, 7], ['v7-poses', v7PosePath, 10], ['v7-arenas', v7ArenaPath, 4], ['v7-neutral-defeat', v7NeutralDefeatPath, 2],
];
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
  for (const [label, path, count] of REQUIRED) {
    if (!existsSync(path)) { console.log(`${label}: manifest missing (${path})`); bad++; continue; }
    const entries = readManifest(path);
    if (entries.length !== count) { console.log(`${label}: manifest lists ${entries.length} files, expected ${count}`); bad++; }
    sets.push([label, entries]);
  }
  const clipFiles = tutorialClipFiles();
  if (clipFiles.length) {
    if (!existsSync(v7TutorialVoicePath)) { console.log(`v7-tutorial-voices: manifest missing (${v7TutorialVoicePath}) but ${clipFiles.length} clips are listed`); bad++; }
    else {
      const entries = readManifest(v7TutorialVoicePath);
      const listed = new Set(entries.map(e => e.path));
      for (const f of clipFiles) if (!listed.has(f)) { console.log(`v7-tutorial-voices: ${f} is not in the manifest`); bad++; }
      for (const e of entries) if (!clipFiles.includes(e.path)) { console.log(`v7-tutorial-voices: manifest lists ${e.path} but content/tutorial-narration.json does not`); bad++; }
      sets.push(['v7-tutorial-voices', entries]);
    }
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
