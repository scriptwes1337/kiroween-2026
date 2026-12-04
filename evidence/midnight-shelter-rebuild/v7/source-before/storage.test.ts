import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BIO_MAX, NAME_MAX, STORAGE_KEY, cleanText, defaultProfile, duelLook, isLook, loadProfile, resetProfile, saveProfile, validateProfile,
} from '../src/services/storage.ts';
import type { Profile, StorageLike } from '../src/services/storage.ts';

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

  it('keeps valid fields and resets only the invalid ones', () => {
    const p = validateProfile({ wizard: { name: 'Ayla', skin: 'ebony', hairStyle: 'dragon', robe: 'ink', voice: 'ash', gear: 3 }, settings: { music: 12, effects: 'loud', muted: true } });
    assert.equal(p.wizard.name, 'Ayla');
    assert.equal(p.wizard.skin, 'ebony');
    assert.equal(p.wizard.hairStyle, defaultProfile().wizard.hairStyle);
    assert.equal(p.wizard.robe, 'ink');
    assert.equal(p.wizard.voice, 'ash');
    assert.equal(p.wizard.gear, 'none');
    assert.equal(p.settings.music, 12);
    assert.equal(p.settings.effects, defaultProfile().settings.effects);
    assert.equal(p.settings.muted, true);
  });

  it('bounds and cleans text: length limits, control characters, whitespace', () => {
    const p = validateProfile({ wizard: { name: `  ${'N'.repeat(50)}\u0007\n`, pronouns: 'x'.repeat(100), bio: `a\u0000b\n\nc ${'z'.repeat(400)}` } });
    assert.equal(p.wizard.name.length, NAME_MAX);
    assert.ok(p.wizard.pronouns.length <= 24);
    assert.ok(p.wizard.bio.length <= BIO_MAX);
    assert.ok(!/[\u0000-\u001f]/.test(p.wizard.bio));
    assert.equal(validateProfile({ wizard: { name: '   ' } }).wizard.name, defaultProfile().wizard.name, 'a blank name falls back');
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
    assert.deepEqual(Object.keys(saved.settings).sort(), ['effects', 'master', 'music', 'muted', 'reducedMotion', 'typoAssist', 'voice']);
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

  it('the duel payload carries exactly the saved wizard name and look, never progress, pronouns, bio or voice', () => {
    // A profile that has seen death finales and holds private text; the wizard is deliberately NOT the default look, so a
    // payload built from fallback defaults would fail the deepEqual below.
    const st = new MemoryStorage();
    const d = defaultProfile();
    saveProfile(st, {
      ...d,
      wizard: { ...d.wizard, name: 'Ilsa', pronouns: 'secret-pronouns', bio: 'secret-bio', voice: 'ash', skin: 'umber', hairStyle: 'braids', hairColor: 'silver',
        height: 'tall', build: 'slender', robe: 'forest', staff: 'thorn', gear: 'hood', avatarMode: 'custom', portrait: 'morrow' },
      progress: { ...d.progress, wizardSaved: true, seenScenes: ['story-intro', ...DEATH_KEYS] },
    });
    const p = loadProfile(st);
    assert.deepEqual(p.progress.seenScenes, ['story-intro', ...DEATH_KEYS], 'the finale-death keys are stored locally');
    const payload = duelLook(p.wizard);
    assert.deepEqual(payload, { name: 'Ilsa', look: { skin: 'umber', hairStyle: 'braids', hairColor: 'silver', height: 'tall', build: 'slender', robe: 'forest', staff: 'thorn', gear: 'hood', avatarMode: 'custom', portrait: 'morrow' } });
    assert.ok(isLook(payload.look));
    const wire = JSON.stringify(payload);
    assert.ok(!/finale-death|secret-|seenScenes|progress|pronouns|bio|voice/.test(wire), wire);
  });

  it('seenScenes stays bounded at 32 ids even with the four finale-death keys', () => {
    const many = Array.from({ length: 40 }, (_, i) => `scene-${i}`);
    const p = validateProfile({ progress: { seenScenes: [...many, ...DEATH_KEYS] } });
    assert.equal(p.progress.seenScenes.length, 32);
  });
});
