import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BALANCE, CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';
import { CURSE_KINDS, ARROWS } from '../src/shared/engine/curses.ts';
import { storyConfig, trainingConfig } from '../src/shared/engine/modes.ts';
import type { Battle, CurseKind } from '../src/shared/engine/types.ts';
import { activeCurse, begin, curseArrives, events, press, run, typeText, edit } from './helpers.ts';
import { apply } from '../src/shared/engine/battle.ts';

const base = () => begin(storyConfig('miso', 21));
const curseOf = (b: Battle) => {
  const c = b.sides.a.curse;
  assert.ok(c, 'a curse is active');
  return c;
};

describe('five defensive curses (REQ-CHL-01)', () => {
  it('a curse arrives as a lane packet, then telegraphs for 1 second with the lane frozen', () => {
    let b = curseArrives(base(), 'ink');
    assert.equal(curseOf(b).phase, 'telegraph');
    const pos = b.lane.map(p => p.pos);
    b = run(b, 0.5);
    assert.equal(curseOf(b).phase, 'telegraph');
    assert.ok(curseOf(b).telegraphLeft < 0.6 && curseOf(b).telegraphLeft > 0.4);
    assert.deepEqual(b.lane.map(p => p.pos), pos, 'rival packets hold still during the safe stop');
    b = run(b, 0.6);
    assert.equal(curseOf(b).phase, 'active');
  });

  it('input during the telegraph is ignored and not charged', () => {
    const b = curseArrives(base(), 'ink');
    assert.equal(press(b, 'a'), b);
  });

  it('ink: typing the word breaks it on the last character (no Space), adds 20 charge and a grace period', () => {
    let b = activeCurse(base(), 'ink');
    const target = curseOf(b).target;
    b = typeText(b, target);
    assert.equal(b.sides.a.curse, null);
    assert.equal(b.sides.a.charge, BALANCE.ultimate.gainCurseBroken);
    assert.equal(b.sides.a.grace, BALANCE.graceSeconds);
    assert.equal(events(b, 'curse-broken').length, 1);
  });

  it('ink: a wrong letter costs 1 Spirit, helps the rival and must be repaired first', () => {
    let b = activeCurse(base(), 'ink');
    const target = curseOf(b).target;
    const wrong = target[0] === 'z' ? 'y' : 'z';
    const pressure = b.sides.b.pressure;
    b = press(b, wrong);
    assert.equal(b.sides.a.spirit, 100 - BALANCE.curseTypoDamage);
    assert.ok(b.sides.b.pressure > pressure);
    b = press(b, target[0] as string);
    assert.equal(curseOf(b).typed, '', 'correct key is refused while wrong text is pending');
    b = press(press(b, 'Backspace'), 'Backspace');
    b = typeText(b, target);
    assert.equal(b.sides.a.curse, null);
  });

  it('mirror: the target is the shown word reversed', () => {
    const b = activeCurse(base(), 'mirror');
    const c = curseOf(b);
    assert.equal(c.target, c.shown.split('').reverse().join(''));
    assert.notEqual(c.target, c.shown);
    assert.equal(typeText(b, c.target).sides.a.curse, null);
  });

  it('bones: J K L in order; a wrong key restarts from the first key and costs Spirit', () => {
    let b = activeCurse(base(), 'bones');
    const keys = curseOf(b).keys;
    assert.ok(keys.every(k => 'jkl'.includes(k)));
    b = press(b, keys[0] as string);
    assert.equal(curseOf(b).index, 1);
    const wrong = 'jkl'.split('').find(k => k !== keys[1]) as string;
    b = press(b, wrong);
    assert.equal(curseOf(b).index, 0);
    assert.equal(curseOf(b).restarts, 1);
    assert.equal(b.sides.a.spirit, 99);
    assert.equal(events(b, 'curse-reset').length, 1);
    for (const k of keys) b = press(b, k);
    assert.equal(b.sides.a.curse, null);
  });

  it('bones ignores keys that are not J/K/L without charging', () => {
    const b = activeCurse(base(), 'bones');
    assert.equal(press(b, 'q'), b);
  });

  it('storm: arrow keys in order, a wrong arrow restarts', () => {
    let b = activeCurse(base(), 'storm');
    const keys = curseOf(b).keys;
    assert.ok(keys.every(k => (ARROWS as readonly string[]).includes(k)));
    const wrong = ARROWS.find(k => k !== keys[0]) as string;
    b = press(b, wrong);
    assert.equal(curseOf(b).index, 0);
    assert.equal(b.sides.a.spirit, 99);
    for (const k of keys) b = press(b, k);
    assert.equal(b.sides.a.curse, null);
  });

  it('swarm: any remaining ghost name, cleared on its last character with no Space, in any order', () => {
    let b = activeCurse(base(), 'swarm');
    const names = [...curseOf(b).names];
    assert.equal(names.length, 3);
    assert.equal(new Set(names.map(n => n[0])).size, 3, 'distinct first letters');
    const order = [names[2] as string, names[0] as string, names[1] as string];
    b = typeText(b, order[0] as string);
    assert.deepEqual(curseOf(b).cleared, [order[0]]);
    assert.equal(curseOf(b).typed, '', 'registered on the final character');
    b = typeText(b, order[1] as string);
    assert.equal(b.sides.a.curse !== null, true);
    b = typeText(b, order[2] as string);
    assert.equal(b.sides.a.curse, null);
    assert.equal(b.sides.a.ledger.mistakes, 0);
  });

  it('swarm: a letter that matches no remaining name is wrong; Backspace repairs a partial name for free', () => {
    let b = activeCurse(base(), 'swarm');
    const names = curseOf(b).names;
    const used = new Set(names.map(n => n[0]));
    const bad = 'abcdefghijklmnopqrstuvwxyz'.split('').find(ch => !used.has(ch)) as string;
    b = press(b, bad);
    assert.equal(b.sides.a.spirit, 99);
    b = press(b, (names[0] as string)[0] as string);
    const spirit = b.sides.a.spirit;
    b = press(b, 'Backspace');
    assert.equal(curseOf(b).typed, '');
    assert.equal(b.sides.a.spirit, spirit);
    assert.equal(press(b, ' '), b, 'a Space is not a ghost-name input');
  });

  it('timeout: the window runs, then the curse fails for the chapter value and clears', () => {
    let b = activeCurse(base(), 'ink');
    const t0 = curseOf(b).timeLeft;
    b = run(b, 2);
    assert.ok(curseOf(b).timeLeft < t0 - 1.9, 'active curse timer runs');
    b = run(b, CHAPTER_BALANCE.miso.curseSeconds);
    assert.equal(b.sides.a.curse, null);
    assert.equal(b.sides.a.spirit, 100 - CHAPTER_BALANCE.miso.curseFail - 0 - spiritLostElsewhere(b));
    assert.equal(events(b, 'curse-failed').length, 1);
  });

  it('every kind times out the same way: the chapter failure cost, a cleared curse and a grace period', () => {
    for (const kind of CURSE_KINDS) {
      let b = edit(activeCurse(base(), kind), d => { d.lane = []; d.config.rivalWpm = 0; });
      b = run(b, CHAPTER_BALANCE.miso.curseSeconds + 0.1);
      assert.equal(b.sides.a.curse, null, kind);
      assert.equal(b.sides.a.spirit, 100 - CHAPTER_BALANCE.miso.curseFail, kind);
      assert.equal(b.sides.a.grace > 0, true, kind);
    }
  });

  it('only one defence challenge at a time: a second curse arriving during the first fizzles', () => {
    let b = activeCurse(base(), 'ink');
    const first = curseOf(b).target;
    b = curseArrives(b, 'bones');
    assert.equal(curseOf(b).kind, 'ink');
    assert.equal(curseOf(b).target, first);
  });

  it('the cast in progress survives a curse and resumes afterwards', () => {
    let b = base();
    b = edit(b, d => { d.sides.a.hand = [d.sides.a.hand[0]!]; });
    b = apply(b, { side: 'a', t: 'choose', n: 1 });
    const text = b.sides.a.task!.text;
    b = typeText(b, text.slice(0, 2));
    b = activeCurse(b, 'ink');
    assert.equal(press(b, text[2] as string).sides.a.task?.typed, text.slice(0, 2), 'typing goes to the curse, not the cast');
    b = typeText(b, curseOf(b).target);
    assert.equal(b.sides.a.task?.typed, text.slice(0, 2));
    b = typeText(b, text.slice(2));
    assert.equal(b.sides.a.stage, 'choose');
  });

  it('every kind builds a valid challenge', () => {
    for (const kind of CURSE_KINDS) {
      const c = curseOf(activeCurse(base(), kind as CurseKind));
      assert.equal(c.kind, kind);
      assert.ok(c.shown.length > 0);
    }
  });

  it('the training curse is nonfatal: failing it never drops Spirit below 1', () => {
    let b = begin(trainingConfig('curse', 4));
    b = edit(b, d => { d.sides.a.spirit = 3; });
    b = run(b, 3 + 1 + 12);
    assert.ok(b.sides.a.spirit >= 1);
    assert.notEqual(b.phase, 'lost');
  });
});

/** The rival may land a normal spell during a long run; account for any impact so the timeout assertion is exact. */
function spiritLostElsewhere(b: Battle): number {
  return b.events.filter(e => e.kind === 'impact' && e.target === 'a').reduce((n, e) => n + (e.amount ?? 0), 0)
    + b.events.filter(e => e.kind === 'typo').reduce((n, e) => n + (e.amount ?? 0), 0);
}
