// Card identity and effect selection for the v3 battle UI. Pure data and functions (no DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPELLS } from '../src/content/index.ts';
import { CARD_MOTIF, MOTIF_IDS, difficultyPips, motifOf, ornamentAngles, tierOfDamage } from '../src/battle/cards/motifs.ts';
import { clashPoint, latest, spiritChange } from '../src/battle/fx/events.ts';
import type { Battle, GameEvent, Packet } from '../src/shared/engine/types.ts';

test('every one of the 30 spell cards has its own listed motif, and no listed id is unknown', () => {
  assert.equal(SPELLS.length, 30);
  const ids = SPELLS.map(s => s.id).sort();
  assert.deepEqual(Object.keys(CARD_MOTIF).sort(), ids);
  for (const s of SPELLS) assert.ok(MOTIF_IDS.includes(motifOf(s.id)), s.id);
  // Every motif family is used at least once, so no drawing is dead code.
  assert.deepEqual(new Set(Object.values(CARD_MOTIF)).size, MOTIF_IDS.length);
});

test('motif and ornament are stable per id; cards that share a motif get different ornaments', () => {
  assert.equal(motifOf('lantern-ward'), 'lantern');
  assert.deepEqual(ornamentAngles('hex-bolt'), ornamentAngles('hex-bolt'));
  assert.notDeepEqual(ornamentAngles('hex-bolt'), ornamentAngles('omen-flash'));
  // An unknown id (for example from a newer duel server) still gets a valid, repeatable motif.
  assert.equal(motifOf('mystery-card-x'), motifOf('mystery-card-x'));
  assert.equal(motifOf('grave-dust'), 'grave');
});

test('cast difficulty pips follow the real incantation length at the band edges', () => {
  assert.deepEqual([1, 6, 7, 14, 15, 27, 28, 44, 45, 68].map(difficultyPips), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  // Every 5-star card is a 5-pip cast and every 1-star card a 1-pip cast in the real content.
  for (const s of SPELLS) {
    if (s.stars === 5) assert.equal(difficultyPips(s.text.length), 5, s.id);
    if (s.stars === 1) assert.equal(difficultyPips(s.text.length), 1, s.id);
  }
  assert.deepEqual([6, 7, 12, 20, 32, 48].map(tierOfDamage), [1, 1, 2, 3, 4, 5]);
});

const battleAt = (time: number, events: GameEvent[]): Battle => ({ time, events } as unknown as Battle);
const ev = (id: number, at: number, kind: GameEvent['kind'], extra: Partial<GameEvent> = {}): GameEvent => ({ id, at, kind, text: '', ...extra });

test('health pulse: the latest Spirit change in the window, as a signed delta; zero impacts never pulse', () => {
  const b = battleAt(10, [ev(1, 9.5, 'impact', { target: 'a', amount: 8 }), ev(2, 9.8, 'heal', { side: 'a', amount: 7 })]);
  assert.deepEqual(spiritChange(b, 'a'), { id: 2, delta: 7 });
  assert.equal(spiritChange(battleAt(10, [ev(1, 9.9, 'impact', { target: 'a', amount: 0 })]), 'a'), null);
  assert.deepEqual(spiritChange(battleAt(10, [ev(3, 9.9, 'typo', { side: 'a', target: 'a', amount: 2 })]), 'a'), { id: 3, delta: -2 });
  // Out of the window: nothing (the pulse does not replay later).
  assert.equal(latest(battleAt(20, [ev(1, 9.9, 'impact', { target: 'a', amount: 8 })]), () => true), undefined);
});

test('clash mark sits between the two packets that met', () => {
  const p = (id: number, from: 'a' | 'b', pos: number, damage: number): Packet => ({ id, from, kind: 'damage', damage, pos });
  const before = [p(1, 'a', 0.40, 20), p(2, 'b', 0.44, 8), p(3, 'b', 0.9, 12)];
  const after = [p(1, 'a', 0.42, 12), p(3, 'b', 0.88, 12)];
  assert.ok(Math.abs(clashPoint(before, after) - 0.42) < 1e-9);
  assert.equal(clashPoint([], []), 0.5);
});

import { wizardPose } from '../src/battle/fx/events.ts';
import { moveLine, wpmFromCps } from '../src/battle/hudText.ts';
import type { BotMoveView } from '../src/shared/engine/battle.ts';

test('wizard pose: panic wins over casting, a recent hit shows as hit, a recent launch as release (v6: 0.85 s)', () => {
  const at = (panicLeft: number, time: number, events: GameEvent[]) => ({ time, events, config: {}, sides: { a: { panicLeft } } } as unknown as Battle);
  assert.equal(wizardPose(at(0, 10, [])), 'idle');
  assert.equal(wizardPose(at(0, 10, [ev(1, 9.7, 'launch', { side: 'a' })])), 'release');
  assert.equal(wizardPose(at(0, 10, [ev(1, 9.2, 'launch', { side: 'a' })])), 'release', 'inside RELEASE_SECONDS (0.85 s)');
  assert.equal(wizardPose(at(0, 10, [ev(1, 9.1, 'launch', { side: 'a' })])), 'idle', 'after RELEASE_SECONDS');
  assert.equal(wizardPose(at(0.6, 10, [ev(1, 9.7, 'launch', { side: 'a' })])), 'panic');
  assert.equal(wizardPose(at(0.6, 10, [ev(2, 9.6, 'impact', { target: 'a', amount: 8 })])), 'hit');
});

test('rival HUD line names the move, its windup progress, the opening and a stagger; pace converts 5-char words', () => {
  const m = (o: Partial<BotMoveView>): BotMoveView => ({ moveId: 'm', name: 'Grave Toll', kind: 'damage', step: 'windup', typed: 12, chars: 30, secondsLeft: 1.5, damage: 10, volley: 1,
    phaseId: 'p', phaseName: 'P', phaseIndex: 0, phaseCount: 1, charsPerSecond: 10 / 3, ...o });
  assert.equal(moveLine(m({})), 'WINDUP · Grave Toll 12/30');
  assert.equal(moveLine(m({ volley: 3 })), 'WINDUP · Grave Toll ×3 12/30');
  assert.equal(moveLine(m({ step: 'recovery', secondsLeft: 1.25 })), 'OPENING · 1.3s');
  assert.match(moveLine(m({ step: 'stagger' })), /^STAGGERED/);
  assert.equal(wpmFromCps(10), 120);
  assert.equal(Math.round(wpmFromCps(10 / 3)), 40);
});

import * as format from '../src/battle/format.ts';
const { percentDown, seconds } = format;

test('friendly numbers: seconds round up to a tenth, unknown waits are a dash, percentages never round up', () => {
  assert.equal(seconds(1.2345), '1.3s');
  assert.equal(seconds(0.04), '0.1s');
  assert.equal(seconds(0), '0.0s');
  assert.equal(seconds(-2), '0.0s');
  assert.equal(seconds(Infinity), '—');
  assert.equal(seconds(NaN), '—');
  assert.equal(percentDown(96.99), '96.9%');
  assert.equal(percentDown(97), '97.0%');
  assert.equal(percentDown(NaN), '—');
  // A windup with a fractional engine progress prints whole characters only.
  const view = { moveId: 'm', name: 'Toll', kind: 'damage', step: 'windup', typed: 12.3333333, chars: 30, secondsLeft: Infinity, damage: 1, volley: 1, phaseId: 'p', phaseName: 'P', phaseIndex: 0, phaseCount: 1, charsPerSecond: 0 } as BotMoveView;
  assert.equal(moveLine(view), 'WINDUP · Toll 12/30');
  assert.equal(moveLine({ ...view, step: 'recovery' }), 'OPENING · —');
  assert.equal(wpmFromCps(NaN), 0);
});

test('v5: the final seal has no accuracy requirement, so the UI has no seal-gate status helper any more', () => {
  assert.equal('sealGateStatus' in format, false);
});
