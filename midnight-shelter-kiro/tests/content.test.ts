import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHAPTERS, CREDITS, SNAPSHOT, SPELLS, SPEAKER_NAMES, STORY_SCENES, VIDEOS, VOICE_FILES, VOICE_KEYS, chapterById } from '../src/content/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p: string) => existsSync(join(root, 'public', p));
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

describe('preserved content matches the frozen baseline snapshot (REQ-PRV-03)', () => {
  it('has 30 spells, 10 videos, 39 voices and 4 bosses', () => {
    assert.equal(SPELLS.length, SNAPSHOT.counts.spells);
    assert.equal(SPELLS.length, 30);
    assert.equal(VIDEOS.length, 10);
    assert.equal(VOICE_KEYS.length, 39);
    assert.equal(VOICE_FILES.length, 39);
    assert.equal(CHAPTERS.length, 4);
    assert.equal(Object.keys(STORY_SCENES).length, SNAPSHOT.counts.scenes);
  });

  it('keeps the star distribution, the five wards and stable digests', () => {
    for (const n of [1, 2, 3, 4, 5] as const) assert.equal(SPELLS.filter(c => c.stars === n).length, SNAPSHOT.starCounts[String(n) as '1'], `${n} stars`);
    assert.equal(SPELLS.filter(c => c.effect === 'ward').length, 5);
    assert.equal(digest(SPELLS), SNAPSHOT.digests.spells);
    assert.equal(digest(STORY_SCENES), SNAPSHOT.digests.story);
    assert.equal(digest(CHAPTERS), SNAPSHOT.digests.chapters);
  });

  it('spells have unique ids, non-empty ASCII text and a heal only on wards', () => {
    assert.equal(new Set(SPELLS.map(c => c.id)).size, 30);
    for (const c of SPELLS) {
      assert.ok(c.text.length > 0 && /^[\x20-\x7e]+$/.test(c.text), c.id);
      assert.equal(c.heal > 0, c.effect === 'ward', c.id);
    }
  });

  it('keeps the four bosses with their stable internal ids and people', () => {
    assert.deepEqual(CHAPTERS.map(c => c.id), ['miso', 'rattle', 'moth', 'devil']);
    assert.deepEqual(CHAPTERS.map(c => c.boss), ['clown', 'undertaker', 'revenant', 'devil']);
    assert.match(chapterById('miso').person, /Elias/);
    assert.match(chapterById('rattle').person, /Tomas/);
    assert.match(chapterById('moth').person, /Mara/);
    assert.match(chapterById('devil').finalSeal, /last seal/);
  });
});

describe('content points at real media files', () => {
  it('every video and poster exists in public/video', () => {
    for (const v of VIDEOS) { assert.ok(pub(v.mp4), v.mp4); assert.ok(pub(v.poster), v.poster); }
  });

  it('every voice key has an .m4a file and there are no extra files', () => {
    assert.deepEqual([...VOICE_KEYS].sort(), [...VOICE_FILES].sort());
    for (const k of VOICE_KEYS) assert.ok(pub(`audio/voices/${k}.m4a`), k);
  });

  it('every scene uses a known video and every voice line resolves for both player voices', () => {
    const videoKeys = new Set(VIDEOS.map(v => v.key));
    for (const [id, scene] of Object.entries(STORY_SCENES)) {
      assert.ok(videoKeys.has(scene.video), `${id} video ${scene.video}`);
      assert.ok(scene.lines.length > 0);
      for (const line of scene.lines) {
        assert.ok(line.text.length > 0);
        assert.ok(SPEAKER_NAMES[line.speaker], `${id}: speaker ${line.speaker}`);
        for (const voice of ['ember', 'ash']) {
          if (line.voice) assert.ok(VOICE_KEYS.includes(line.voice.replace('{voice}', voice)), `${id}: ${line.voice}`);
        }
      }
    }
  });

  it('boss art, fonts and music exist', () => {
    for (const c of CHAPTERS) { assert.ok(pub(`assets/${c.art.normal}`)); assert.ok(pub(`assets/${c.art.panic}`)); }
    for (const f of ['fonts/courier-prime/CourierPrime-Regular.ttf', 'fonts/im-fell-english/IMFeENrm28P.ttf', 'audio/menu.m4a', 'audio/devil.m4a', 'audio/celebration.m4a', 'audio/town-screams.m4a']) assert.ok(pub(f), f);
  });

  it('every chapter intro and release scene exists', () => {
    for (const c of CHAPTERS) { assert.ok(STORY_SCENES[c.introScene], c.introScene); assert.ok(STORY_SCENES[c.releaseScene], c.releaseScene); }
    assert.ok(STORY_SCENES['story-intro'] && STORY_SCENES['defeat']);
  });
});

describe('credits are accurate and distinct (REQ-PRV-04)', () => {
  const text = (id: string) => CREDITS.sections.find(s => s.id === id)?.text ?? '';
  it('credits MiniMax Design for music, voices, laughs, crowds and video, separately from built-in image generation and code art', () => {
    assert.match(text('minimax'), /MiniMax Design/);
    for (const w of ['music', 'voice', 'laughs', 'crowd', 'video']) assert.match(text('minimax').toLowerCase(), new RegExp(w), w);
    assert.match(text('imagegen'), /built-in image generation/);
    assert.doesNotMatch(text('imagegen'), /MiniMax/);
    assert.match(text('code-art'), /SVG\/CSS/);
    assert.doesNotMatch(text('code-art'), /MiniMax|image generation tool/);
  });

  it('states the honest limits and who wrote the code', () => {
    assert.match(text('limits'), /No human playtest/);
    assert.match(text('code'), /Kiro CLI/);
  });

  it('v7: credits the poses and arenas to image generation, the films to MiniMax, and promise no customization', () => {
    assert.match(text('imagegen'), /10 casting poses/);
    assert.match(text('imagegen'), /4 empty battle arenas/);
    assert.match(text('minimax'), /neutral defeat film/);
    assert.match(text('minimax'), /ultimates/);
    assert.match(text('limits'), /no character customization/);
    for (const s of CREDITS.sections) assert.doesNotMatch(s.text, /custom wizard mode|customi[sz]e your|choose your wizard/i, s.id);
  });
});
