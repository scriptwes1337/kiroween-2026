import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BIO_MAX, NAME_MAX, STORAGE_KEY, cleanText, defaultProfile, duelLook, isLook, loadProfile, resetProfile, saveProfile, validateProfile,
} from '../src/services/storage.ts';
import type { Profile, StorageLike } from '../src/services/storage.ts';
import { FIXED_HERO } from '../src/app/hero.ts';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

describe('profile validation and corruption (REQ-WIZ-03)', () => {
  it('turns any garbage into the default profile', () => {
    for (const bad of [null, undefined, 5, 'x', [], [1, 2], true, { wizard: 4, settings: [], progress: 'no' }]) {
      assert.deepEqual(validateProfile(bad), defaultProfile());
    }
  });

  it('Sound is on by default; a profile without the preference gets it; only an explicit false opts out; muted and levels are separate', () => {
    assert.equal(defaultProfile().settings.sound, true);
    assert.equal(validateProfile({ settings: { master: 33, muted: true } }).settings.sound, true, 'an older profile lacking the preference');
    const old = validateProfile({ settings: { master: 33, music: 9, muted: true } }).settings;
    assert.deepEqual([old.master, old.music, old.muted, old.sound], [33, 9, true, true]);
    for (const junk of [undefined, null, 0, 'false', 1, {}, []]) assert.equal(validateProfile({ settings: { sound: junk } }).settings.sound, true, String(junk));
    const off = validateProfile({ settings: { sound: false, muted: false, master: 40 } }).settings;
    assert.deepEqual([off.sound, off.muted, off.master], [false, false, 40], 'an explicit opt-out is kept and is not Mute');
    assert.equal(validateProfile(JSON.parse(JSON.stringify(validateProfile({ settings: { sound: false } })))).settings.sound, false, 'it survives a save and load');
  });

  it('v7: any stored wizard (name, look, voice, pronouns, bio) is replaced by the one fixed hero; settings still validate field by field', () => {
    const p = validateProfile({ wizard: { name: 'Ayla', pronouns: 'secret-p', bio: 'secret-b', skin: 'ebony', hairStyle: 'dragon', robe: 'ink', voice: 'ash', gear: 3, avatarMode: 'custom' }, settings: { music: 12, effects: 'loud', muted: true } });
    assert.deepEqual(p.wizard, { ...FIXED_HERO });
    assert.equal(p.wizard.name, 'The Wayfarer');
    assert.equal(p.wizard.voice, 'ember');
    assert.deepEqual([p.wizard.avatarMode, p.wizard.portrait], ['painted', 'ember']);
    assert.equal(p.settings.music, 12);
    assert.equal(p.settings.effects, defaultProfile().settings.effects);
    assert.equal(p.settings.muted, true);
  });
  it('bounds and cleans text: length limits, control characters, whitespace (cleanText); stored private text is dropped', () => {
    assert.equal(cleanText(`  ${'N'.repeat(50)}\u0007\n`, NAME_MAX).length, NAME_MAX);
    assert.ok(!/[\u0000-\u001f]/.test(cleanText(`a\u0000b\n\nc ${'z'.repeat(400)}`, BIO_MAX)));
    assert.ok(cleanText('z'.repeat(400), BIO_MAX).length <= BIO_MAX);
    const p = validateProfile({ wizard: { name: '   ', pronouns: 'x'.repeat(100), bio: 'private' } });
    assert.equal(p.wizard.pronouns, '');
    assert.equal(p.wizard.bio, '');
    assert.equal(p.wizard.name, 'The Wayfarer');
  });
  it('keeps markup as inert text (it is rendered as text, never as HTML)', () => {
    assert.equal(cleanText('<img src=x onerror=alert(1)>', 40), '<img src=x onerror=alert(1)>');
  });

  it('clamps audio levels to 0-100 and only accepts known chapter ids and sane id strings', () => {
    const p = validateProfile({
      settings: { master: 500, music: -5, voice: Number.NaN },
      progress: { completed: ['miso', 'miso', 'rattle', 'bogus', 7], seenScenes: ['story-intro', '<script>', 'a'.repeat(100)], seenHints: ['curse:ink', 'memory', {}] },
    });
    assert.equal(p.settings.master, 100);
    assert.equal(p.settings.music, 0);
    assert.equal(p.settings.voice, defaultProfile().settings.voice);
    assert.deepEqual(p.progress.completed, ['miso', 'rattle']);
    assert.deepEqual(p.progress.seenScenes, ['story-intro']);
    assert.deepEqual(p.progress.seenHints, ['curse:ink', 'memory']);
  });
});

describe('storage round trip', () => {
  it('saves and loads the same profile', () => {
    const st = new MemoryStorage();
    const p: Profile = { ...defaultProfile(), wizard: { ...defaultProfile().wizard, name: 'Mira', bio: 'Fictional bell ringer.' } };
    p.progress.completed = ['miso'];
    assert.equal(saveProfile(st, p), true);
    assert.deepEqual(loadProfile(st), validateProfile(p));
  });

  it('corrupt JSON, a missing store and a throwing store all fall back to defaults without throwing', () => {
    const st = new MemoryStorage();
    st.setItem(STORAGE_KEY, '{not json');
    assert.deepEqual(loadProfile(st), defaultProfile());
    assert.deepEqual(loadProfile(null), defaultProfile());
    const throwing: StorageLike = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
    assert.deepEqual(loadProfile(throwing), defaultProfile());
    assert.equal(saveProfile(throwing, defaultProfile()), false);
    assert.equal(saveProfile(null, defaultProfile()), false);
    resetProfile(throwing);
  });

  it('reset removes the saved profile', () => {
    const st = new MemoryStorage();
    saveProfile(st, defaultProfile());
    resetProfile(st);
    assert.equal(st.getItem(STORAGE_KEY), null);
  });

  it('a saved profile has a fixed shape with no typed-text or battle fields', () => {
    const st = new MemoryStorage();
    saveProfile(st, { ...defaultProfile(), wizard: { ...defaultProfile().wizard, bio: 'secret-marker-bio' } });
    const saved = JSON.parse(st.getItem(STORAGE_KEY) as string);
    assert.deepEqual(Object.keys(saved).sort(), ['progress', 'settings', 'v', 'wizard']);
    assert.deepEqual(Object.keys(saved.progress).sort(), ['completed', 'seenHints', 'seenScenes', 'trainingDone', 'wizardSaved']);
    assert.deepEqual(Object.keys(saved.settings).sort(), ['effects', 'master', 'music', 'muted', 'reducedMotion', 'sound', 'typoAssist', 'voice']);
    assert.ok(!/typed|text|battle|keys/i.test(Object.keys(saved.wizard).join() + Object.keys(saved.progress).join() + Object.keys(saved.settings).join()));
  });
});

describe('duel payload privacy (REQ-WIZ-03, REQ-DUE-05)', () => {
  it('contains only a display name and appearance enums: never pronouns, bio, voice or progress', () => {
    const w = { ...defaultProfile().wizard, name: 'Ayla', pronouns: 'secret-pronouns', bio: 'secret-marker-bio', voice: 'ash' as const };
    const payload = duelLook(w);
    const text = JSON.stringify(payload);
    assert.ok(!text.includes('secret-pronouns') && !text.includes('secret-marker-bio') && !text.includes('ash'));
    assert.deepEqual(Object.keys(payload).sort(), ['look', 'name']);
    assert.deepEqual(Object.keys(payload.look).sort(), ['avatarMode', 'build', 'gear', 'hairColor', 'hairStyle', 'height', 'portrait', 'robe', 'skin', 'staff']);
    assert.equal(isLook(payload.look), true);
  });

  it('isLook rejects extra fields, missing fields and unknown values', () => {
    const look = duelLook(defaultProfile().wizard).look;
    assert.equal(isLook({ ...look, bio: 'x' }), false);
    assert.equal(isLook({ ...look, robe: 'gold' }), false);
    const { skin: _skin, ...missing } = look;
    assert.equal(isLook(missing), false);
    assert.equal(isLook(null), false);
    assert.equal(isLook('look'), false);
  });
});

describe('v4 finale-death seen keys (first story loss per chapter plays the death finale once)', () => {
  const DEATH_KEYS = ['finale-death-miso', 'finale-death-rattle', 'finale-death-moth', 'finale-death-devil'];

  it('the four finale-death keys survive save and a reload, next to the existing v3 scene keys', () => {
    const st = new MemoryStorage();
    const v3Seen = ['story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'moth-intro', 'devil-intro', 'defeat'];
    const p = defaultProfile();
    saveProfile(st, { ...p, progress: { ...p.progress, wizardSaved: true, seenScenes: [...v3Seen, ...DEATH_KEYS] } });
    const reload = new MemoryStorage();
    reload.setItem(STORAGE_KEY, st.getItem(STORAGE_KEY) as string); // a fresh page load reads the same stored text
    assert.deepEqual(loadProfile(reload).progress.seenScenes, [...v3Seen, ...DEATH_KEYS]);
  });

  it('a pre-v4 profile without the keys loads unchanged (so its next first loss still plays the death finale)', () => {
    const old = { v: 1, wizard: { name: 'Ayla' }, progress: { completed: ['miso'], wizardSaved: true, trainingDone: true, seenScenes: ['story-intro', 'miso-intro', 'miso-release'], seenHints: [] } };
    const p = validateProfile(old);
    assert.deepEqual(p.progress.seenScenes, ['story-intro', 'miso-intro', 'miso-release']);
    for (const k of DEATH_KEYS) assert.ok(!p.progress.seenScenes.includes(k));
    assert.deepEqual(Object.keys(p.progress).sort(), ['completed', 'seenHints', 'seenScenes', 'trainingDone', 'wizardSaved'], 'no new progress field');
  });

  it('look-alike junk is still dropped by the existing id rule (length and characters), and duplicates collapse', () => {
    const p = validateProfile({ progress: { seenScenes: ['finale-death-miso', 'finale-death-miso', 'finale death <b>', `finale-death-${'x'.repeat(40)}`, 42] } });
    assert.deepEqual(p.progress.seenScenes, ['finale-death-miso']);
  });

  it('v7: the duel payload is the fixed hero look; a stored custom wizard with private text never reaches it, and progress is kept', () => {
    const st = new MemoryStorage();
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, wizard: { name: 'Ilsa', pronouns: 'secret-pronouns', bio: 'secret-bio', voice: 'ash', skin: 'umber', hairStyle: 'braids', avatarMode: 'custom', portrait: 'morrow' },
      progress: { completed: ['miso'], wizardSaved: true, trainingDone: true, seenScenes: ['story-intro', ...DEATH_KEYS] } }));
    const p = loadProfile(st);
    assert.deepEqual(p.progress.seenScenes, ['story-intro', ...DEATH_KEYS], 'the finale-death keys are stored locally');
    assert.deepEqual(p.progress.completed, ['miso'], 'no progress reset');
    const payload = duelLook(p.wizard);
    const { name: _n, pronouns: _p, bio: _b, voice: _v, ...heroLook } = FIXED_HERO;
    void _n; void _p; void _b; void _v;
    assert.deepEqual(payload.look, heroLook);
    assert.ok(isLook(payload.look));
    const wire = JSON.stringify(payload);
    assert.ok(!/Ilsa|finale-death|secret-|seenScenes|progress|pronouns|bio|voice|morrow/.test(wire), wire);
    saveProfile(st, p);
    assert.ok(!/Ilsa|secret-/.test(st.getItem(STORAGE_KEY) as string), 'the old private text is not written back');
  });
  it('seenScenes stays bounded at 32 ids even with the four finale-death keys', () => {
    const many = Array.from({ length: 40 }, (_, i) => `scene-${i}`);
    const p = validateProfile({ progress: { seenScenes: [...many, ...DEATH_KEYS] } });
    assert.equal(p.progress.seenScenes.length, 32);
  });
});
