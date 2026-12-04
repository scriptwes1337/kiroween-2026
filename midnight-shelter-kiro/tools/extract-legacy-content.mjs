// ONE-OFF tool. Reads authored DATA from the baseline app and writes frozen JSON into content/.
// It is not part of the app bundle and nothing under src/, server/ or tests/ imports the baseline.
// Run from midnight-shelter-kiro/: node --experimental-strip-types tools/extract-legacy-content.mjs
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const legacy = resolve(root, '..', 'midnight-shelter');
const lib = f => pathToFileURL(join(legacy, 'src', 'lib', f)).href;
const out = join(root, 'content');
mkdirSync(out, { recursive: true });
const write = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 2) + '\n');

const enc = await import(lib('encounters.ts'));
const story = await import(lib('campaign-story.ts'));
const texts = await import(lib('gothic-texts.ts'));
const levels = await import(lib('levels.ts'));
const voices = await import(lib('voice-manifest.ts'));

const spells = enc.SPELL_CATALOG.map(c => ({
  id: c.id, name: c.name, text: c.text, stars: c.stars, effect: c.effect, power: c.power, heal: c.heal ?? 0,
}));
write('spells.json', spells);

const bossOf = { miso: 'clown', rattle: 'undertaker', moth: 'revenant', devil: 'devil' };
const bossArt = { clown: ['clown.webp', 'clown-stress.webp'], undertaker: ['undertaker.webp', 'undertaker-stress.webp'], revenant: ['revenant.webp', 'revenant-stress.webp'], devil: ['devil.webp', 'devil-stress.webp'] };
const chapters = Object.keys(bossOf).map((id, index) => {
  const lv = levels.LEVEL_BY_ID[id];
  const boss = bossOf[id];
  const c = story.CHARACTER_STORIES[boss];
  const deck = enc.createDeck(id, { seed: 1 });
  return {
    memoryWord: deck[2].text, interruptWord: deck[3].text, finalSeal: deck[6].text,
    runeChain: [deck[1].text, deck[5].text],
    id, index, boss, bossName: lv.name, title: lv.title,
    legacyDescription: lv.description,
    person: c.name, role: c.role, before: c.before, bargain: c.bargain, rescue: c.rescue,
    art: { normal: bossArt[boss][0], panic: bossArt[boss][1] },
    passage: texts.GOTHIC_TEXTS[id],
    introScene: `${id}-intro`, releaseScene: id === 'devil' ? 'victory' : `${id}-release`,
  };
});
write('chapters.json', chapters);
write('characters.json', story.CHARACTER_STORIES);
write('story.json', { scenes: story.STORY_SCENES, speakers: story.SPEAKER_NAMES });

const files = readdirSync(join(legacy, 'public', 'audio', 'voices')).filter(f => f.endsWith('.m4a')).map(f => f.replace(/\.m4a$/, '')).sort();
const keys = Object.keys(voices.VOICE_ASSETS).sort();
write('voices.json', { keys, files });

const videos = readdirSync(join(legacy, 'public', 'video')).filter(f => f.endsWith('.mp4')).map(f => f.replace(/\.mp4$/, '')).sort();
write('videos.json', videos.map(key => ({ key, mp4: `video/${key}.mp4`, poster: `video/${key}.webp` })));
const { createHash } = await import('node:crypto');
const digest = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
write('snapshot.json', {
  note: 'Frozen counts and digests of the authored content extracted from the baseline; tests compare content/*.json to this.',
  counts: { spells: spells.length, videos: videos.length, voices: keys.length, bosses: chapters.length, scenes: Object.keys(story.STORY_SCENES).length },
  starCounts: Object.fromEntries([1, 2, 3, 4, 5].map(n => [n, spells.filter(c => c.stars === n).length])),
  wardCount: spells.filter(c => c.effect === 'ward').length,
  digests: { spells: digest(spells), story: digest(story.STORY_SCENES), chapters: digest(chapters) },
});
console.log(JSON.stringify({ spells: spells.length, chapters: chapters.length, voices: keys.length, voiceFiles: files.length, videos: videos.length, scenes: Object.keys(story.STORY_SCENES).length }));
