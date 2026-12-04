// v7 batch 2: the delivered media registries (story films, opening, seal voices, finishers, enemy ultimates), the seal
// recitation at launch (director), and that every registered file is in a hash manifest checked by verify:media.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { CHAPTERS, CHAPTER_IDS, STORY_SCENES, chapterById } from '../src/content/index.ts';
import { OPENING_PASSAGES } from '../src/content/opening.ts';
import { ENEMY_ULTIMATES, FINISHERS, V7_CLIP_SECONDS, finaleSpec } from '../src/cinematics/manifest.ts';
import { SEAL_VOICES, STORY_FILMS, STORY_FILM_SCENES, storyFilmFor, v7AudioUrl } from '../src/cinematics/v7Media.ts';
import { PREPARE_CUE, actionsFor, sfxKey } from '../src/services/audio/director.ts';
// @ts-expect-error plain .mjs script without types
import { REQUIRED, readManifest } from '../scripts/verify-media.mjs';
import type { GameEvent } from '../src/shared/engine/types.ts';

const pub = (p: string): string => `public${p}`;
const v7Paths = (): Set<string> => new Set((REQUIRED as Array<[string, string, number]>)
  .filter(([label]) => label.startsWith('v7-')).flatMap(([, path]) => (readManifest(path) as Array<{ path: string }>).map(e => `/${e.path}`)));

describe('v7 story films (the fixed Ember hero)', () => {
  it('covers every story scene with a delivered Ember film file at native length (the defeat film is the replacement)', () => {
    assert.deepEqual([...STORY_FILM_SCENES].sort(), Object.keys(STORY_SCENES).sort());
    const delivered = STORY_FILM_SCENES.filter(s => STORY_FILMS[s].status === 'delivered');
    assert.equal(delivered.length, 10);
    for (const s of delivered) {
      const f = storyFilmFor(s);
      assert.ok(f, s);
      assert.equal(f.video, `/v7/story/ember-${s}.mp4`);
      assert.ok(existsSync(pub(f.video)) && existsSync(pub(f.poster)), s);
      assert.ok([124, 158, 192, 362].includes(f.frames) && Math.abs(f.seconds - f.frames / 24) < 1e-9, `${s}: native length`);
    }
    assert.equal(storyFilmFor('defeat')?.frames, 362, 'the 15.083 s replacement, not the withheld 8 s film');
    assert.equal(storyFilmFor('victory')?.seconds, 8, 'the victory film is the Ember film, not the staged painting');
    assert.equal(storyFilmFor('nope'), null);
  });
});

describe('v7 opening, seal voices, finishers and enemy ultimates', () => {
  it('each seal recitation is the chapter\'s exact final seal text, and its file exists', () => {
    for (const id of CHAPTER_IDS) {
      assert.equal(SEAL_VOICES[id].text, chapterById(id).finalSeal, id);
      assert.ok(existsSync(pub(v7AudioUrl(SEAL_VOICES[id].stem))), id);
      assert.ok(SEAL_VOICES[id].seconds > 2.8, 'longer than the 2.8 s flight: it must carry into the finisher');
    }
    assert.equal(CHAPTERS.length, 4);
  });

  it('every boss finisher is its v7 film (hero + boss) at native length, with no seal prefix and captions inside it', () => {
    for (const [boss, spec] of Object.entries(FINISHERS)) {
      assert.equal(spec.clip?.video, `/v7/video/finisher-${boss}.mp4`);
      assert.equal(spec.clip?.selfContained, true);
      assert.equal(spec.duration, V7_CLIP_SECONDS);
      assert.equal(spec.prefix, undefined, 'the hero is already in the film: no duplicate seal-break prefix');
      assert.ok(spec.beats.every(b => b.at < spec.duration), boss);
      for (const b of spec.beats) assert.doesNotMatch(b.caption, /bone|split|behead|breathes again|walks home|Soulfire/i, `${boss}: "${b.caption}" claims something the film does not show`);
      assert.ok(existsSync(pub(spec.clip?.video ?? '')) && existsSync(pub(spec.clip?.poster ?? '')), boss);
    }
    assert.equal(Math.round(V7_CLIP_SECONDS * 24), 158);
    for (const id of CHAPTER_IDS) assert.equal(finaleSpec('finisher', id).prefix, undefined);
  });

  it('the four enemy ultimates are registered (files exist) but not wired to play yet', () => {
    const names = Object.values(ENEMY_ULTIMATES).map(u => u.name);
    assert.deepEqual(names, ['Curtain Call', 'Last Bell', 'Mourning Choir', 'Contract Eclipse']);
    for (const u of Object.values(ENEMY_ULTIMATES)) {
      assert.equal(u.wired, false);
      assert.equal(u.playsOn, 'uncountered-ultimate-impact');
      assert.ok(existsSync(pub(u.clip.video)) && existsSync(pub(u.clip.poster)), u.boss);
    }
  });

  it('every registered v7 path is listed in a v7 hash manifest, and the manifests have the exact counts', () => {
    const listed = v7Paths();
    const registered = [
      ...OPENING_PASSAGES.flatMap(p => [p.film.video, p.film.poster, v7AudioUrl(p.narration)]),
      ...STORY_FILM_SCENES.flatMap(s => { const f = storyFilmFor(s); return f ? [f.video, f.poster] : []; }),
      ...Object.values(SEAL_VOICES).map(v => v7AudioUrl(v.stem)),
      ...Object.values(FINISHERS).flatMap(f => [f.clip?.video ?? '', f.clip?.poster ?? '']),
      ...Object.values(ENEMY_ULTIMATES).flatMap(u => [u.clip.video, u.clip.poster]),
    ];
    for (const p of registered) assert.ok(listed.has(p), `${p} is hash-checked`);
    const counts = Object.fromEntries((REQUIRED as Array<[string, string, number]>).map(([l, , n]) => [l, n]));
    assert.deepEqual([counts['v7-films'], counts['v7-story'], counts['v7-voices'], counts['v7-poses']], [22, 20, 7, 10]);
    // The old v4 boss finisher files stay hash-checked (unused, never deleted).
    const v4 = readFileSync('../evidence/midnight-shelter-rebuild/v4/finisher-assets.sha256', 'utf8');
    for (const b of ['clown', 'undertaker', 'revenant', 'devil']) assert.match(v4, new RegExp(`v4/video/${b}\\.mp4`));
  });
});

describe('v7 seal recitation at launch (director)', () => {
  const ev = (o: Partial<GameEvent>): GameEvent => ({ id: 1, at: 0, kind: 'launch', text: '', ...o });
  it('your final seal launch plays its chapter recitation instead of the cast bark; the seal start preloads it', () => {
    assert.deepEqual(actionsFor(ev({ side: 'a', cardId: 'final-seal', spell: 'Final seal' }), { boss: 'clown', voice: 'ember', chapter: 'miso' }),
      [{ t: 'cue', key: sfxKey('player', 'attack') }, { t: 'seal', stem: 'seal-miso' }]);
    assert.deepEqual(actionsFor(ev({ kind: 'prepare', side: 'a', cardId: 'final-seal' }), { boss: 'devil', voice: 'ember', chapter: 'devil' }),
      [{ t: 'cue', key: PREPARE_CUE }, { t: 'preload', stem: 'seal-devil' }]);
  });
  it('a duel view (spell name only) recites the Devil seal; the opponent\'s seal and ordinary spells never recite', () => {
    assert.deepEqual(actionsFor(ev({ side: 'a', spell: 'Final seal' }), { boss: 'devil', voice: 'ember', foe: 'wizard', chapter: 'devil' })[1], { t: 'seal', stem: 'seal-devil' });
    const foe = actionsFor(ev({ side: 'b', spell: 'Final seal' }), { boss: 'devil', voice: 'ember', foe: 'wizard', chapter: 'devil' });
    assert.ok(foe.every(a => a.t !== 'seal'));
    const ordinary = actionsFor(ev({ side: 'a', cardId: 'ember-bolt', spell: 'Ember bolt' }), { boss: 'clown', voice: 'ember', chapter: 'miso' });
    assert.ok(ordinary.every(a => a.t !== 'seal') && ordinary.some(a => a.t === 'bark'));
    // Impact of the seal never speaks again (no duplicate on arrival).
    assert.ok(actionsFor(ev({ kind: 'impact', target: 'b', amount: 99, cardId: 'final-seal' }), { boss: 'clown', voice: 'ember', chapter: 'miso' }).every(a => a.t !== 'seal'));
  });
});
