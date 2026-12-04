// v3 avatar fields (avatarMode, portrait): profile defaults and migration, duel wire validation and privacy.
// Owned by the v3 schema/profile owner. Pure: no DOM, no network.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AVATAR_MODES as WIRE_MODES, LOOK_BASE_KEYS, LOOK_ENUMS, LOOK_KEYS, PORTRAITS as WIRE_PORTRAITS, parseClientFrame, parseLook } from '../src/shared/protocol.ts';
import { AVATAR_MODES, PORTRAITS, STORAGE_KEY, defaultProfile, duelLook, isLook, loadProfile, validateProfile } from '../src/services/storage.ts';
import type { StorageLike } from '../src/services/storage.ts';
import { PAINTED_IDS } from '../src/ui/avatar/painted.ts';

const base = { skin: 'umber', hairStyle: 'braids', hairColor: 'silver', height: 'tall', build: 'broad', robe: 'ink', staff: 'thorn', gear: 'hood' } as const;
class Mem implements StorageLike {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('profile: new wizard defaults and migration of older saves', () => {
  it('a brand-new profile starts as the painted Ember portrait', () => {
    const w = defaultProfile().wizard;
    assert.equal(w.avatarMode, 'painted');
    assert.equal(w.portrait, 'ember');
    assert.equal(loadProfile(new Mem()).wizard.avatarMode, 'painted', 'no save at all = new wizard');
  });

  it('v7: a pre-v3 saved wizard (no avatar fields) now loads as the fixed painted Ember hero; its progress is kept', () => {
    const st = new Mem();
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, wizard: { name: 'Ayla', pronouns: '', bio: '', voice: 'ash', ...base }, settings: {}, progress: { completed: ['miso'] } }));
    const p = loadProfile(st);
    assert.deepEqual([p.wizard.avatarMode, p.wizard.portrait, p.wizard.voice, p.wizard.name], ['painted', 'ember', 'ember', 'The Wayfarer']);
    assert.deepEqual(p.progress.completed, ['miso']);
  });
  it('v7: stored avatar values (valid, unknown, URLs) are ignored; the hero is always painted Ember', () => {
    for (const c of [{ avatarMode: 'painted', portrait: 'morrow' }, { avatarMode: 'photo', portrait: 'ash' }, { avatarMode: 'painted', portrait: 'https://example.com/me.png' }, { avatarMode: 7, portrait: { src: 'x' } }]) {
      const w = validateProfile({ wizard: { name: 'Mo', ...base, ...c } }).wizard;
      assert.deepEqual([w.avatarMode, w.portrait], ['painted', 'ember'], JSON.stringify(c));
      assert.ok((AVATAR_MODES as readonly string[]).includes(w.avatarMode) && (PORTRAITS as readonly string[]).includes(w.portrait));
    }
  });
  it('profile, wire and renderer agree on the same enums', () => {
    assert.deepEqual([...AVATAR_MODES], [...WIRE_MODES]);
    assert.deepEqual([...PORTRAITS], [...WIRE_PORTRAITS]);
    assert.deepEqual([...PORTRAITS], [...PAINTED_IDS], 'every portrait id has painted art data in src/ui/avatar/painted.ts');
  });
});

describe('duel wire: avatar fields are optional enums, everything else is still rejected', () => {
  const frame = (look: unknown) => parseClientFrame(JSON.stringify({ t: 'create', name: 'Ada', look }));
  it('the duel payload of a v3 wizard is exactly ten enum keys, and the server accepts it unchanged', () => {
    const w = { ...defaultProfile().wizard, ...base, avatarMode: 'painted' as const, portrait: 'rowan' as const, pronouns: 'secretP', bio: 'secretB' };
    const { look } = duelLook(w);
    assert.equal(isLook(look), true);
    assert.deepEqual(Object.keys(look).sort(), [...LOOK_KEYS].sort());
    assert.ok(!/secretP|secretB/.test(JSON.stringify(look)));
    const r = frame(look);
    assert.ok(r.ok && r.value.t === 'create' && r.value.look.portrait === 'rowan' && r.value.look.avatarMode === 'painted');
  });

  it('an older 8-key look is valid and normalised to the drawn wizard', () => {
    assert.deepEqual(parseLook({ ...base }), { ...base, avatarMode: 'custom', portrait: 'ember' });
    assert.equal(LOOK_BASE_KEYS.length, 8);
    assert.equal(Object.keys(LOOK_ENUMS).length, 8);
  });

  it('rejects unknown avatar values, URLs, wrong types, extra keys and a missing base key', () => {
    for (const bad of [
      { ...base, avatarMode: 'photo' }, { ...base, avatarMode: '' }, { ...base, avatarMode: null }, { ...base, portrait: 'gandalf' },
      { ...base, portrait: 'https://evil.example/x.png' }, { ...base, portrait: 'data:image/png;base64,AA' }, { ...base, portrait: ['ember'] },
      { ...base, avatarMode: 'painted', portrait: 'ember', bio: 'hi' }, { ...base, src: '/assets/wizard/ember.webp' },
    ]) {
      assert.equal(parseLook(bad), null, JSON.stringify(bad));
      const r = frame(bad);
      assert.equal(r.ok, false, JSON.stringify(bad));
    }
    const { skin: _s, ...missing } = base;
    assert.equal(parseLook({ ...missing, avatarMode: 'painted', portrait: 'ash' }), null);
  });
});
