// UI helpers that decide what the player reads and which keys reach a battle. Pure functions, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStrip, riderText, URGENT_HOLD_SECONDS } from '../src/battle/stripEvent.ts';
import { nativeControl } from '../src/battle/useBattleScreen.ts';
import type { GameEvent } from '../src/shared/engine/types.ts';

const ev = (id: number, at: number, kind: GameEvent['kind'], text: string): GameEvent => ({ id, at, kind, text });

test('hint events are shown by their title, never by an internal id (REQ-FDB-03)', () => {
  assert.equal(riderText(ev(1, 0, 'hint', 'New: curse:bones. Read it, then press Enter.')), 'New: Bone curse.');
  assert.equal(riderText(ev(2, 0, 'hint', 'New: memory. Read it, then press Enter.')), 'New: Memory ward.');
  assert.equal(riderText(ev(3, 0, 'impact', 'Grinwick\'s spell lands on you: -8 Spirit.')), 'Grinwick\'s spell lands on you: -8 Spirit.');
});

test('an urgent event is not replaced by a minor one within the hold time, but is after it', () => {
  const hit = nextStrip(null, [ev(1, 10, 'impact', 'hit')], 10);
  assert.equal(hit?.text, 'hit');
  const minor = [ev(1, 10, 'impact', 'hit'), ev(2, 10.5, 'choose', 'You choose a card.')];
  assert.equal(nextStrip(hit, minor, 10.5)?.text, 'hit');
  assert.equal(nextStrip(hit, minor, 10 + URGENT_HOLD_SECONDS + 0.01)?.text, 'You choose a card.');
  // A newer urgent event always replaces an older one, and a broken curse counts as urgent.
  assert.equal(nextStrip(hit, [...minor, ev(3, 10.6, 'curse-broken', 'You break the ink curse.')], 10.6)?.text, 'You break the ink curse.');
});

test('keys on a focused button: activation keys stay with the button, letters go to the battle', () => {
  const button = { tagName: 'BUTTON', hasAttribute: () => false, isContentEditable: false } as unknown as EventTarget;
  const typing = { tagName: 'INPUT', hasAttribute: (n: string) => n === 'data-typing', isContentEditable: false } as unknown as EventTarget;
  const text = { tagName: 'INPUT', hasAttribute: () => false, isContentEditable: false } as unknown as EventTarget;
  assert.equal(nativeControl(button, 'Enter'), true);
  assert.equal(nativeControl(button, ' '), true);
  assert.equal(nativeControl(button, 'a'), false);
  assert.equal(nativeControl(typing, 'a'), false);
  assert.equal(nativeControl(text, 'a'), true);
  assert.equal(nativeControl(null, 'a'), false);
});

test('a finished card is one strip line: caster, spell, damage, target, pending arrival (and the heal)', () => {
  const evs: GameEvent[] = [
    { id: 4, at: 2, kind: 'launch', side: 'a', target: 'b', amount: 8, text: 'Wayfarer casts 8 damage at Grinwick. It lands in 2.8 seconds.' },
    { id: 5, at: 2, kind: 'cast', side: 'a', text: 'Wayfarer finishes Candle Shroud.' },
    { id: 6, at: 2, kind: 'heal', side: 'a', amount: 7, text: 'Wayfarer heals 7 Spirit.' },
  ];
  const s = nextStrip(null, evs, 2);
  assert.equal(s?.text, 'Wayfarer casts Candle Shroud: 8 damage at Grinwick. It lands in 2.8 seconds. Heals 7 Spirit.');
  assert.equal(s?.id, 6);
  // A rival launch has no finish event and keeps its own text.
  const rival = nextStrip(null, [{ id: 7, at: 3, kind: 'launch', side: 'b', target: 'a', amount: 8, text: 'Grinwick casts 8 damage at Wayfarer. It lands in 2.8 seconds.' }], 3);
  assert.equal(rival?.text, 'Grinwick casts 8 damage at Wayfarer. It lands in 2.8 seconds.');
});
