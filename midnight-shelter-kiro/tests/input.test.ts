import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCKED_DOM_EVENTS, keyToAction } from '../src/services/input.ts';
import type { InputContext, KeyLike } from '../src/services/input.ts';

const ev = (key: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key, repeat: false, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, ...extra });
const cast: InputContext = { side: 'a', stage: 'cast', curseActive: false };
const choose: InputContext = { side: 'a', stage: 'choose', curseActive: false };
const intent = (a: ReturnType<typeof keyToAction>) => (a && a.kind === 'intent' ? a.intent : null);

describe('keyboard mapping (REQ-INP-01..03)', () => {
  it('1, 2, 3 choose a card only while choosing; elsewhere they are ordinary characters', () => {
    assert.deepEqual(intent(keyToAction(ev('2'), choose)), { side: 'a', t: 'choose', n: 2 });
    assert.deepEqual(intent(keyToAction(ev('2'), cast)), { side: 'a', t: 'key', key: '2' });
    assert.deepEqual(intent(keyToAction(ev('1'), { ...choose, curseActive: true })), { side: 'a', t: 'key', key: '1' });
    assert.deepEqual(intent(keyToAction(ev('4'), choose)), { side: 'a', t: 'key', key: '4' });
  });

  it('Enter confirms, Shift+Enter casts the ultimate, Escape is reported to the UI', () => {
    assert.deepEqual(intent(keyToAction(ev('Enter'), cast)), { side: 'a', t: 'confirm' });
    assert.deepEqual(intent(keyToAction(ev('Enter', { shiftKey: true }), cast)), { side: 'a', t: 'ultimate' });
    assert.deepEqual(keyToAction(ev('Escape'), cast), { kind: 'escape' });
  });

  it('letters, space, punctuation, Backspace and arrows become key intents with the right side', () => {
    for (const k of ['a', 'Z', ' ', '!', 'Backspace', 'ArrowUp', 'ArrowLeft', 'j']) {
      assert.deepEqual(intent(keyToAction(ev(k), { ...cast, side: 'b' })), { side: 'b', t: 'key', key: k });
    }
  });

  it('held keys do not repeat, except Backspace', () => {
    assert.equal(keyToAction(ev('a', { repeat: true }), cast), null);
    assert.equal(keyToAction(ev('Enter', { repeat: true }), cast), null);
    assert.equal(keyToAction(ev('Escape', { repeat: true }), cast), null);
    assert.equal(keyToAction(ev('2', { repeat: true }), choose), null);
    assert.notEqual(keyToAction(ev('Backspace', { repeat: true }), cast), null);
  });

  it('ignores chords, IME composition, modifiers, function keys and multi-character key names', () => {
    for (const e of [ev('a', { ctrlKey: true }), ev('v', { metaKey: true }), ev('a', { altKey: true }), ev('a', { isComposing: true })]) assert.equal(keyToAction(e, cast), null);
    for (const k of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'F5', 'Dead', 'Process', 'Unidentified', 'Home']) assert.equal(keyToAction(ev(k), cast), null, k);
  });

  it('paste, drop, cut and composition DOM events are on the always-cancel list', () => {
    for (const t of ['paste', 'drop', 'cut', 'beforeinput', 'compositionstart', 'compositionupdate']) assert.ok((BLOCKED_DOM_EVENTS as readonly string[]).includes(t), t);
  });
});
