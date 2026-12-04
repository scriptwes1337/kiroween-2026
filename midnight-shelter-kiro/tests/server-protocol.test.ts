// Pure validator tests for the duel wire protocol (no sockets).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILDS, GEARS, HAIR_COLORS, HAIR_STYLES, HEIGHTS, ROBES, SKINS, STAFFS } from '../src/services/storage.ts';
import {
  LOOK_ENUMS, LOOK_KEYS, MAX_FRAME_BYTES, NAME_MAX, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, cleanName, isIntentKey, parseClientFrame, parseCode, parseLook, parseServerFrame,
} from '../src/shared/protocol.ts';
import type { ClientMessage } from '../src/shared/protocol.ts';

const look = { skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none' };
const ok = (m: unknown): ClientMessage => {
  const r = parseClientFrame(JSON.stringify(m));
  assert.equal(r.ok, true, JSON.stringify(r));
  return (r as { ok: true; value: ClientMessage }).value;
};
const bad = (raw: unknown, code?: string): void => {
  const r = parseClientFrame(typeof raw === 'string' ? raw : JSON.stringify(raw));
  assert.equal(r.ok, false, `expected rejection of ${typeof raw === 'string' ? raw : JSON.stringify(raw)}`);
  if (code && !r.ok) assert.equal(r.code, code);
};

describe('duel protocol validation', () => {
  it('accepts every well-formed client message', () => {
    // An 8-key look (an older client) is accepted and normalised to the drawn wizard (v3 avatar fields filled in).
    const normal = { ...look, avatarMode: 'custom', portrait: 'ember' };
    assert.deepEqual(ok({ t: 'create', name: 'Ada', look }), { t: 'create', name: 'Ada', look: normal });
    assert.deepEqual(ok({ t: 'join', code: 'AB2CDE', name: 'Bo', look }), { t: 'join', code: 'AB2CDE', name: 'Bo', look: normal });
    // A v3 look with a painted portrait is passed through unchanged.
    const painted = { ...look, avatarMode: 'painted', portrait: 'morrow' };
    assert.deepEqual(ok({ t: 'create', name: 'Ada', look: painted }), { t: 'create', name: 'Ada', look: painted });
    assert.deepEqual(ok({ t: 'ready', on: true }), { t: 'ready', on: true });
    assert.deepEqual(ok({ t: 'leave' }), { t: 'leave' });
    assert.deepEqual(ok({ t: 'intent', seq: 0, kind: 'key', key: 'a' }), { t: 'intent', seq: 0, kind: 'key', key: 'a' });
    assert.deepEqual(ok({ t: 'intent', seq: 5, kind: 'choose', n: 3 }), { t: 'intent', seq: 5, kind: 'choose', n: 3 });
    for (const kind of ['peek', 'ultimate', 'confirm']) assert.deepEqual(ok({ t: 'intent', seq: 1, kind }), { t: 'intent', seq: 1, kind });
  });

  it('the appearance enums match the saved-profile enums exactly', () => {
    assert.deepEqual([...LOOK_ENUMS.skin], [...SKINS]);
    assert.deepEqual([...LOOK_ENUMS.hairStyle], [...HAIR_STYLES]);
    assert.deepEqual([...LOOK_ENUMS.hairColor], [...HAIR_COLORS]);
    assert.deepEqual([...LOOK_ENUMS.height], [...HEIGHTS]);
    assert.deepEqual([...LOOK_ENUMS.build], [...BUILDS]);
    assert.deepEqual([...LOOK_ENUMS.robe], [...ROBES]);
    assert.deepEqual([...LOOK_ENUMS.staff], [...STAFFS]);
    assert.deepEqual([...LOOK_ENUMS.gear], [...GEARS]);
    assert.equal(NAME_MAX, 20);
  });

  it('rejects broken JSON, non-objects and a missing type', () => {
    bad('{nope', 'bad-json');
    bad('', 'bad-json');
    bad('[]', 'bad-frame');
    bad('null', 'bad-frame');
    bad('"create"', 'bad-frame');
    bad('12', 'bad-frame');
    bad({ name: 'Ada' }, 'bad-frame');
    bad({ t: 7 }, 'bad-frame');
    bad({ t: 'teleport' }, 'unknown-type');
    bad({ t: 'pause' }, 'unknown-type');
    bad({ t: 'intent', seq: 1, kind: 'pause' }, 'unknown-type');
    bad({ t: 'intent', seq: 1, kind: 'resume' }, 'unknown-type');
  });

  it('rejects oversize frames before parsing them', () => {
    const pad = 'x'.repeat(MAX_FRAME_BYTES);
    bad(JSON.stringify({ t: 'leave', pad }), 'too-large');
    assert.equal(parseClientFrame(JSON.stringify({ t: 'ready', on: true })).ok, true);
    // multi-byte characters count as bytes, not characters
    bad(`{"t":"leave","x":"${'é'.repeat(1100)}"}`, 'too-large');
  });

  it('rejects every extra field, including side, damage and profile text', () => {
    bad({ t: 'create', name: 'Ada', look, side: 'b' }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look, bio: 'a long story' }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look, pronouns: 'she/her' }, 'bad-field');
    bad({ t: 'join', code: 'ABCD', name: 'Ada', look, voice: 'ash' }, 'bad-field');
    bad({ t: 'ready', on: true, side: 'a' }, 'bad-field');
    bad({ t: 'leave', why: 'x' }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'key', key: 'a', side: 'b' }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'key', key: 'a', damage: 99 }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'peek', spirit: 100 }, 'bad-field');
    bad('{"t":"leave","__proto__":{"x":1}}', 'bad-field');
  });

  it('rejects missing fields', () => {
    bad({ t: 'create', name: 'Ada' }, 'bad-field');
    bad({ t: 'create', look }, 'bad-field');
    bad({ t: 'ready' }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'key' }, 'bad-field');
    bad({ t: 'intent', kind: 'peek' }, 'bad-field');
  });

  it('validates appearance strictly: unknown values, extra and missing properties, wrong types', () => {
    bad({ t: 'create', name: 'Ada', look: { ...look, skin: 'green' } }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look: { ...look, robe: 'Oxblood' } }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look: { ...look, gear: 7 } }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look: { ...look, motto: 'hi' } }, 'bad-field');
    const missing: Record<string, string> = { ...look };
    delete missing.staff;
    bad({ t: 'create', name: 'Ada', look: missing }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look: 'sand' }, 'bad-field');
    bad({ t: 'create', name: 'Ada', look: [] }, 'bad-field');
    assert.equal(parseLook(look) !== null, true);
    assert.equal(LOOK_KEYS.length, 10, 'eight base keys plus avatarMode and portrait');
  });

  it('validates names: length, type and control characters', () => {
    bad({ t: 'create', name: '', look }, 'bad-field');
    bad({ t: 'create', name: '   ', look }, 'bad-field');
    bad({ t: 'create', name: 'x'.repeat(NAME_MAX + 1), look }, 'bad-field');
    bad({ t: 'create', name: 5, look }, 'bad-field');
    bad({ t: 'create', name: null, look }, 'bad-field');
    assert.equal(cleanName('x'.repeat(NAME_MAX)), 'x'.repeat(NAME_MAX));
    assert.equal(cleanName('  A\u0000d\na   Ln '), 'A d a Ln');
    assert.equal(cleanName('A\u202eoB\u200bc'), 'A oB c', 'bidi and zero-width controls cannot spoof a name');
    assert.equal(cleanName('x'.repeat(NAME_MAX * 5)), null);
    assert.equal((ok({ t: 'create', name: ' Ada\u0007 ', look }) as { name: string }).name, 'Ada');
  });

  it('validates room codes against the unambiguous alphabet', () => {
    assert.equal(ROOM_CODE_ALPHABET.length, 31);
    assert.equal(ROOM_CODE_LENGTH, 6);
    for (const ch of 'ILO01') assert.equal(ROOM_CODE_ALPHABET.includes(ch), false);
    assert.equal(parseCode('ab2cde'), 'AB2CDE');
    for (const code of ['ABCDE', 'ABCDEFG', 'AB0CDE', 'AB1CDE', 'ABICDE', 'ABLCDE', 'ABOCDE', 'AB CDE', 'AB-CDE', '', 'ÀBCDEF', 'ßBCDE', 'ſBCDEF', 'ABCD', 12, null, ['A', 'B', 'C', 'D', 'E', 'F']]) assert.equal(parseCode(code), null, String(code));
    bad({ t: 'join', code: 'AB0CDE', name: 'Ada', look }, 'bad-field');
  });

  it('accepts only real keys in key intents', () => {
    for (const k of ['a', 'Z', ' ', '7', '.', "'", '~', 'Backspace', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) assert.equal(isIntentKey(k), true, k);
    for (const k of ['', 'ab', 'Enter', 'Escape', 'Shift', 'Tab', 'é', '😀', '\n', '\u007f', '\u0000', 'backspace', 'arrowup', 'F5', 5, null, undefined, {}]) assert.equal(isIntentKey(k), false, String(k));
    bad({ t: 'intent', seq: 1, kind: 'key', key: 'Enter' }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'key', key: 'ab' }, 'bad-field');
    bad({ t: 'intent', seq: 1, kind: 'key', key: 1 }, 'bad-field');
  });

  it('validates seq and choose numbers', () => {
    bad({ t: 'intent', seq: -1, kind: 'peek' }, 'bad-field');
    bad({ t: 'intent', seq: 1.5, kind: 'peek' }, 'bad-field');
    bad({ t: 'intent', seq: 2147483648, kind: 'peek' }, 'bad-field');
    bad({ t: 'intent', seq: '1', kind: 'peek' }, 'bad-field');
    bad({ t: 'intent', seq: null, kind: 'peek' }, 'bad-field');
    bad('{"t":"intent","seq":1e999,"kind":"peek"}', 'bad-field');
    for (const n of [0, 4, -1, 1.5, '1', null]) bad({ t: 'intent', seq: 1, kind: 'choose', n }, 'bad-field');
    for (const n of [1, 2, 3]) ok({ t: 'intent', seq: 1, kind: 'choose', n });
  });

  it('ready needs a real boolean', () => {
    for (const on of [1, 0, 'true', null, {}]) bad({ t: 'ready', on }, 'bad-field');
  });

  it('parseServerFrame only passes known server types', () => {
    assert.equal(parseServerFrame('{"t":"error","code":"phase","text":"x"}')?.t, 'error');
    assert.equal(parseServerFrame('{"t":"hax"}'), null);
    assert.equal(parseServerFrame('nope'), null);
    assert.equal(parseServerFrame('[]'), null);
  });
});

import { safeWireLook as _safe, projectLook as _proj } from '../src/shared/protocol.ts';
import { FIXED_HERO as _HERO } from '../src/app/hero.ts';
import { describe as _d, it as _it } from 'node:test';
import _assert from 'node:assert/strict';
_d('v7 duel look safety (batch 4)', () => {
  _it('the fixed hero has a valid wire look; a null or malformed server look is displayed as that hero', () => {
    const hero = _proj(_HERO as unknown as Record<string, unknown>);
    _assert.ok(hero);
    _assert.equal(hero.avatarMode, 'painted');
    _assert.equal(hero.portrait, 'ember');
    _assert.deepEqual(_safe(null, hero), hero);
    _assert.deepEqual(_safe({ skin: 'nope' }, hero), hero);
    _assert.deepEqual(_safe(hero, { ...hero, robe: 'ink' }), hero, 'a valid look is kept');
  });
});
