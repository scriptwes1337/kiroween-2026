// v5 root integration (pure parts): NPC portraits in the right story lines, the player-wizard film selection by the
// look's avatarMode/portrait only, the seal-break prefix in front of the boss finisher, and the NPC file hashes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { STORY_SCENES } from '../src/content/index.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { DEATH, FINISHERS, finisherFor } from '../src/cinematics/manifest.ts';
import { SEAL_CAST_BEAT, WIZARD_FILM_SECONDS, filmFor, wizardFilm, withSealPrefix } from '../src/cinematics/wizardFilms.ts';
import { NPC_PORTRAITS, npcFor } from '../src/ui/npc.ts';
import { PORTRAITS } from '../src/services/storage.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const look = (avatarMode: 'painted' | 'custom' | undefined, portrait?: string) => ({
  skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none', avatarMode, portrait,
}) as Parameters<typeof filmFor>[0];

describe('v5 NPC portraits in cinematics', () => {
  it('Warden Rowan uses the painted NPC portrait in every scene; it is not the player preset "rowan"', () => {
    for (const scene of Object.keys(STORY_SCENES)) assert.equal(npcFor(scene, 'warden')?.id, 'warden-rowan', scene);
    assert.equal(NPC_PORTRAITS['warden-rowan'].src, '/v5/npc/warden-rowan.webp');
    assert.ok(!NPC_PORTRAITS['warden-rowan'].src.includes('/assets/wizard/'), 'the NPC never reuses the player preset art');
  });

  it('a freed person is shown only in their own release scene; their intro keeps the monster art', () => {
    assert.equal(npcFor('miso-release', 'clown')?.name, 'Elias');
    assert.equal(npcFor('rattle-release', 'undertaker')?.name, 'Tomas');
    assert.equal(npcFor('moth-release', 'revenant')?.name, 'Mara');
    for (const [scene, sp] of [['miso-intro', 'clown'], ['rattle-intro', 'undertaker'], ['moth-intro', 'revenant'], ['miso-release', 'undertaker'], ['devil-intro', 'devil'], ['victory', 'devil'], ['defeat', 'devil']] as const) {
      assert.equal(npcFor(scene, sp), null, `${scene}/${sp}`);
    }
    assert.equal(npcFor('miso-release', 'player'), null);
  });

  it('every NPC line keeps its voice key (pictures and labels only; 22 voiced keys unchanged)', () => {
    const keys = Object.values(STORY_SCENES).flatMap(s => s.lines.map(l => l.voice).filter(Boolean));
    assert.equal(keys.length, 22);
    assert.ok(keys.includes('clown-release') && keys.includes('undertaker-release') && keys.includes('revenant-release') && keys.includes('warden-warning'));
  });

  it('the four delivered NPC files match evidence/midnight-shelter-rebuild/v5/npc-art-assets.sha256', () => {
    const man = readFileSync(join(root, '..', 'evidence', 'midnight-shelter-rebuild', 'v5', 'npc-art-assets.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/));
    assert.equal(man.length, 4);
    for (const n of Object.values(NPC_PORTRAITS)) {
      const row = man.find(([, p]) => `/${p}` === n.src);
      assert.ok(row, n.src);
      assert.equal(createHash('sha256').update(readFileSync(join(root, 'public', n.src))).digest('hex'), row[0], n.src);
    }
  });
});

describe('v5 player-wizard films', () => {
  it('a painted preset selects its own ultimate and seal films; a custom or unknown look selects none', () => {
    for (const p of PORTRAITS) {
      assert.equal(filmFor(look('painted', p), 'ultimate')?.video, `/v5/video/${p}-ultimate.mp4`);
      assert.equal(filmFor(look('painted', p), 'seal')?.poster, `/v5/video/${p}-seal.webp`);
    }
    assert.equal(filmFor(look('custom', 'ember'), 'ultimate'), null, 'a drawn wizard never gets a baked identity');
    assert.equal(filmFor(look(undefined, 'ash'), 'seal'), null, 'a pre-v3 profile without avatarMode is custom');
    assert.equal(filmFor(look('painted', 'nobody'), 'seal'), null, 'an unknown preset is never guessed');
  });

  it('the ultimate film lasts exactly the engine cut-in; the seal film is 3.0 s', () => {
    assert.equal(wizardFilm('ember', 'ultimate').duration, BALANCE.ultimate.cutinSeconds);
    assert.equal(wizardFilm('morrow', 'seal').duration, WIZARD_FILM_SECONDS);
    assert.equal(WIZARD_FILM_SECONDS, 3);
  });

  // v7: the story no longer applies the prefix (the v7 finisher films already show the Wayfarer); the helper is kept.
  it('withSealPrefix puts the 3 s seal film before a boss finisher and shifts every beat by 3 s', () => {
    const base = finisherFor('moth');
    const s = withSealPrefix(base, wizardFilm('ash', 'seal'));
    assert.equal(s.duration, 3 + base.duration);
    assert.equal(s.prefix?.id, 'wizard-ash-seal');
    assert.deepEqual(s.beats[0], SEAL_CAST_BEAT);
    assert.deepEqual(s.beats.slice(1).map(b => b.at), base.beats.map(b => b.at + 3));
    assert.equal(s.title, base.title);
    assert.equal(s.clip, base.clip, 'the boss finisher clip is unchanged');
    assert.equal(base.duration, 158 / 24, 'the shared spec is not mutated');
  });

  it('no prefix without a film (custom wizard) and never on death or duel endings', () => {
    assert.equal(withSealPrefix(FINISHERS.clown, null), FINISHERS.clown);
    assert.equal(withSealPrefix(DEATH, wizardFilm('ember', 'seal')), DEATH);
  });
});
