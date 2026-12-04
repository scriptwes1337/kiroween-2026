// The director maps engine events to sound (REQ-AUD-04). Pure, so no audio is involved.
// v4: battles use attack/hit effects plus sparse nonverbal reactions ('nv:<actor>:<kind>' barks); no spoken battle lines.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MUSIC_BY_BOSS, SFX_KEYS, actionsFor, playerActor, resolveVoice } from '../src/services/audio/director.ts';
import type { AudioAction, DirectorContext } from '../src/services/audio/director.ts';
import { fallbackCue } from '../src/services/audio/controller.ts';
import { REACTION_COOLDOWN_MS, parseReactionKey, reactionKey } from '../src/services/audio/reactions.ts';
import { STORY_VOICE_KEYS } from '../src/services/audio/storyVoices.ts';
import { CHAPTERS, STORY_SCENES, VOICE_FILES } from '../src/content/index.ts';
import type { EventKind, GameEvent } from '../src/shared/engine/types.ts';
import { musicFor } from '../src/app/sceneMusic.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = join(root, 'public', 'audio');
const ctx: DirectorContext = { boss: 'clown', voice: 'ember' };
const duel: DirectorContext = { boss: 'devil', voice: 'ash', foe: 'wizard' };
const ev = (kind: EventKind, extra: Partial<GameEvent> = {}): GameEvent => ({ id: 1, at: 0, kind, text: '', ...extra });
const files = new Set(readdirSync(AUDIO).filter(f => f.endsWith('.m4a')).map(f => f.replace(/\.m4a$/, '')));
const voices = new Set(readdirSync(join(AUDIO, 'voices')).filter(f => f.endsWith('.m4a')).map(f => f.replace(/\.m4a$/, '')));
const nv = (actor: Parameters<typeof reactionKey>[0], kind: Parameters<typeof reactionKey>[1]): AudioAction => ({ t: 'bark', key: reactionKey(actor, kind), cooldownMs: REACTION_COOLDOWN_MS[kind] });
const BOSSES = Object.keys(MUSIC_BY_BOSS) as DirectorContext['boss'][];
/** Every event shape the director reacts to, for sweeps. */
const SHAPES: Array<[EventKind, Partial<GameEvent>]> = [
  ['launch', { side: 'a' }], ['launch', { side: 'b' }], ['impact', { target: 'a', amount: 3 }], ['impact', { target: 'b', amount: 3 }],
  ['impact', { target: 'a', amount: 0 }], ['impact', { target: 'b', amount: 0 }], ['counter', {}], ['curse', {}], ['jinx', {}],
  ['curse-failed', { side: 'b', target: 'a' }], ['curse-broken', { side: 'a' }], ['typo', { side: 'a', target: 'a' }], ['phase', { side: 'b' }],
  ['stagger', { target: 'b' }], ['ultimate', { side: 'a', text: 'SOULFIRE' }], ['ultimate', { side: 'b', text: 'SOULFIRE' }],
  ['won', { side: 'a', target: 'b' }], ['won', { side: 'b', target: 'a' }], ['lost', { side: 'b', target: 'a' }], ['cast', { side: 'a' }], ['memory', { text: 'Memory ward' }],
];

describe('audio director v4: effects and nonverbal reactions', () => {
  it('your launch: player attack effect plus a sparse player cast reaction in YOUR profile voice', () => {
    assert.deepEqual(actionsFor(ev('launch', { side: 'a' }), ctx), [{ t: 'cue', key: 'sfx/player-attack' }, nv('player-ember', 'cast')]);
    assert.deepEqual(actionsFor(ev('launch', { side: 'a' }), { ...ctx, voice: 'ash' })[1], nv('player-ash', 'cast'));
  });

  it('each boss launch: that boss\'s attack effect plus its own cast reaction (no spoken attack line)', () => {
    for (const boss of BOSSES) assert.deepEqual(actionsFor(ev('launch', { side: 'b' }), { ...ctx, boss }), [{ t: 'cue', key: `sfx/${boss}-attack` }, nv(boss, 'cast')]);
  });

  it('a real hit (amount > 0, on arrival) plays the target\'s hit effect and the target\'s pain reaction', () => {
    assert.deepEqual(actionsFor(ev('impact', { target: 'a', amount: 8 }), ctx), [{ t: 'cue', key: 'sfx/player-hit' }, nv('player-ember', 'hurt')]);
    for (const boss of BOSSES) assert.deepEqual(actionsFor(ev('impact', { target: 'b', amount: 8 }), { ...ctx, boss }), [{ t: 'cue', key: `sfx/${boss}-hit` }, nv(boss, 'hurt')]);
  });

  it('countered, blocked or zero-damage arrivals are completely silent, for every context', () => {
    for (const c of [ctx, duel, ...BOSSES.map(boss => ({ ...ctx, boss }))]) for (const target of ['a', 'b'] as const) {
      assert.deepEqual(actionsFor(ev('impact', { target, amount: 0 }), c), []);
      assert.deepEqual(actionsFor(ev('impact', { target }), c), []);
    }
  });

  it('no spoken battle line is ever emitted: every bark is a nonverbal reaction key, and there is no voice action', () => {
    for (const c of [ctx, duel, ...BOSSES.map(boss => ({ ...ctx, boss })), { ...ctx, voice: 'ash' as const }]) {
      for (const [k, extra] of SHAPES) for (const a of actionsFor(ev(k, extra), c)) {
        assert.notEqual(a.t, 'voice', `${k} must not speak`);
        if (a.t === 'bark') assert.ok(parseReactionKey(a.key), `${k}: ${a.key} is not a nonverbal reaction`);
      }
    }
  });

  it('typing stays silent; a typo can only make the boss laugh (sparse), and the old memory/defy/cast barks are gone', () => {
    assert.deepEqual(actionsFor(ev('typo', { side: 'a', target: 'a', amount: 1 }), ctx), [nv('clown', 'laugh')]);
    assert.deepEqual(actionsFor(ev('cast', { side: 'a' }), ctx), []);
    assert.deepEqual(actionsFor(ev('memory', { text: 'Memory ward begins' }), ctx), []);
    for (const k of ['start', 'heal', 'choose', 'pause', 'hint', 'final', 'peek', 'curse-reset', 'jinx-applied', 'jinx-resisted'] as EventKind[]) assert.deepEqual(actionsFor(ev(k), ctx), [], k);
    assert.ok(REACTION_COOLDOWN_MS.laugh >= 5000 && REACTION_COOLDOWN_MS.cast >= 5000, 'sparse: laughs and casts have multi-second cooldowns');
  });

  it('curses: the cue for curse and jinx; a failed curse is a hit plus a boss laugh; a broken curse is your defiant laugh', () => {
    assert.deepEqual(actionsFor(ev('curse'), ctx), [{ t: 'cue', key: 'curse' }]);
    assert.deepEqual(actionsFor(ev('jinx'), ctx), [{ t: 'cue', key: 'curse' }]);
    assert.deepEqual(actionsFor(ev('curse-failed', { side: 'b', target: 'a', amount: 6 }), ctx), [{ t: 'cue', key: 'hit' }, nv('clown', 'laugh')]);
    assert.deepEqual(actionsFor(ev('curse-broken', { side: 'a' }), ctx), [nv('player-ember', 'laugh')]);
    assert.deepEqual(actionsFor(ev('counter'), ctx), [{ t: 'cue', key: 'counter' }]);
  });

  it('boss phase change laughs, a stagger hurts, and a won battle (side a) plays the boss death cry; a lost one is left to the Result screen', () => {
    assert.deepEqual(actionsFor(ev('phase', { side: 'b' }), { ...ctx, boss: 'devil' }), [nv('devil', 'laugh')]);
    assert.deepEqual(actionsFor(ev('stagger', { target: 'b' }), { ...ctx, boss: 'revenant' }), [nv('revenant', 'hurt')]);
    assert.deepEqual(actionsFor(ev('won', { side: 'a', target: 'b' }), { ...ctx, boss: 'undertaker' }), [nv('undertaker', 'death')]);
    assert.deepEqual(actionsFor(ev('lost', { side: 'b', target: 'a' }), ctx), []);
  });

  it('Soulfire: yours plays the cue and your exertion cry; anyone else\'s is the cue only', () => {
    const start = (side: 'a' | 'b') => ev('ultimate', { side, text: 'SOULFIRE CONVERGENCE. Incoming magic and any curse will be cleared.' });
    assert.deepEqual(actionsFor(start('a'), { ...ctx, voice: 'ash' }), [{ t: 'cue', key: 'ultimate' }, nv('player-ash', 'ultimate')]);
    for (const c of [ctx, duel, { ...ctx, boss: 'devil' as const }]) assert.deepEqual(actionsFor(start('b'), c), [{ t: 'cue', key: 'ultimate' }]);
    assert.deepEqual(actionsFor(ev('ultimate', { side: 'a', text: 'Soulfire Convergence clears 1 incoming spell.' }), ctx), []);
  });

  it('unknown duel opponent: effects only, never a reaction of theirs and never your voice for them', () => {
    const theirs = SHAPES.filter(([, e]) => e.side === 'b' || e.target === 'b');
    for (const [k, extra] of theirs) {
      const acts = actionsFor(ev(k, extra), duel);
      assert.ok(acts.every(a => a.t === 'cue'), `${k} ${JSON.stringify(extra)}: ${JSON.stringify(acts)}`);
    }
    assert.deepEqual(actionsFor(ev('launch', { side: 'b' }), duel), [{ t: 'cue', key: 'sfx/player-attack' }]);
    assert.deepEqual(actionsFor(ev('impact', { target: 'b', amount: 4 }), duel), [{ t: 'cue', key: 'sfx/player-hit' }]);
    assert.deepEqual(actionsFor(ev('typo', { side: 'a', target: 'a' }), duel), []);
    // Your own events in a duel still use your local profile voice.
    assert.deepEqual(actionsFor(ev('impact', { target: 'a', amount: 4 }), duel), [{ t: 'cue', key: 'sfx/player-hit' }, nv('player-ash', 'hurt')]);
  });

  it('playerActor maps the profile voice', () => {
    assert.equal(playerActor('ember'), 'player-ember');
    assert.equal(playerActor('ash'), 'player-ash');
  });

  it('there are exactly 10 effect keys, all files exist, and every emitted effect has a generic fallback', () => {
    assert.deepEqual([...SFX_KEYS].sort(), ['clown', 'devil', 'player', 'revenant', 'undertaker'].flatMap(f => [`sfx/${f}-attack`, `sfx/${f}-hit`]).sort());
    assert.deepEqual(SFX_KEYS.filter(k => !existsSync(join(AUDIO, `${k}.m4a`))), []);
    for (const c of [ctx, duel, ...BOSSES.map(boss => ({ ...ctx, boss }))]) for (const [k, extra] of SHAPES) for (const a of actionsFor(ev(k, extra), c)) {
      if (a.t !== 'cue') continue;
      if (a.key.startsWith('sfx/')) { assert.ok(SFX_KEYS.includes(a.key)); const fb = fallbackCue(a.key); assert.ok(fb && files.has(fb)); }
      else assert.ok(files.has(a.key), a.key);
    }
  });
});

describe('story voices', () => {
  it('resolveVoice substitutes the wizard voice and passes through nothing', () => {
    assert.equal(resolveVoice('player-{voice}-promise', 'ash'), 'player-ash-promise');
    assert.equal(resolveVoice('clown-taunt', 'ember'), 'clown-taunt');
    assert.equal(resolveVoice(undefined, 'ember'), null);
    assert.equal(resolveVoice('', 'ember'), null);
  });

  it('there are 25 story voice keys (both wizard voices), each with a baseline file for fallback', () => {
    assert.equal(STORY_VOICE_KEYS.length, 25);
    for (const k of STORY_VOICE_KEYS) assert.ok(voices.has(k), k);
    let n = 0;
    for (const sc of Object.values(STORY_SCENES)) for (const line of sc.lines) for (const v of ['ember', 'ash'] as const) { const key = resolveVoice(line.voice, v); if (key) { n++; assert.ok(STORY_VOICE_KEYS.includes(key), key); } }
    assert.ok(n > 0);
  });

  it('the 39-file baseline voice catalog is unchanged', () => {
    assert.equal(voices.size, 39);
    assert.deepEqual([...VOICE_FILES].map(f => f.replace(/^.*\//, '').replace(/\.m4a$/, '')).sort(), [...voices].sort());
  });

  it('screen music: battle uses the boss score, cinematics use the menu theme with ambience, the defeat scene has none', () => {
    for (const c of CHAPTERS) assert.equal(musicFor({ name: 'battle', chapter: c.id, mode: 'story', wpm: 0 }).music, c.boss);
    assert.deepEqual(musicFor({ name: 'cinematic', scene: 'defeat', next: { name: 'title' }, replay: false }), { music: null, ambience: 'ambience' });
    assert.equal(musicFor({ name: 'title' }).music, 'menu');
  });
});
