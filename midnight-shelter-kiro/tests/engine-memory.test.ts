import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { practiceConfig, storyConfig } from '../src/shared/engine/modes.ts';
import type { Battle } from '../src/shared/engine/types.ts';
import { activeCurse, begin, curseArrives, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

/** A story battle whose script goes straight to the memory ward. */
function memoryBattle(cfg = storyConfig('miso', 31), hints = false): Battle {
  return begin({ ...cfg, script: ['memory'] }, { hints });
}
/** v5: the word is a seeded draw from the rival's bank; every test reads it from the battle. */
const wordOf = (b: Battle): string => b.sides.a.memory?.word ?? '';
void chapterById;

describe('memory ward (REQ-CHL-02)', () => {
  it('starts locked and waiting: input is refused, the rival and the lane are frozen', () => {
    let b = memoryBattle();
    assert.equal(b.sides.a.stage, 'memory-ready');
    assert.equal(press(b, wordOf(b)[0] as string), b);
    b = forcePacket(b, 'b', 'damage', 0.5, { damage: 9 });
    const pressure = b.sides.b.pressure;
    const spirit = b.sides.a.spirit;
    b = run(b, 5);
    assert.equal(b.sides.b.pressure, pressure);
    assert.equal(b.sides.a.spirit, spirit);
    assert.equal(b.lane[0]?.pos, 0.5);
  });

  it('Enter starts a free 3-second study; the field stays locked until the word hides', () => {
    let b = apply(memoryBattle(), { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study');
    assert.equal(b.sides.a.memory?.studyLeft, 3, 'Grinwick reveal is 3.0 s');
    assert.equal(b.sides.a.spirit, 100, 'the first reveal is free');
    assert.equal(press(b, wordOf(b)[0] as string), b, 'typing is locked while studying');
    b = run(b, 1.5);
    assert.equal(b.sides.a.stage, 'memory-study');
    b = run(b, 1.6);
    assert.equal(b.sides.a.stage, 'memory-hidden');
  });

  it('after hiding, the word can be typed from memory and completes with a packet and charge', () => {
    let b = run(apply(begin({ ...storyConfig('miso', 31), script: ['memory', 'hand'] }), { side: 'a', t: 'confirm' }), 3.1);
    b = typeText(b, wordOf(b));
    assert.ok(b.lane.some(p => p.from === 'a' && p.damage === BALANCE.memoryDamage));
    assert.equal(b.sides.a.charge, BALANCE.memoryCharge);
    assert.equal(b.sides.a.stage, 'choose', 'the script returns to the hand');
  });

  it('a peek (Enter or the peek intent) costs 4 Spirit in Story and shows the word for 2 seconds', () => {
    let b = run(apply(memoryBattle(), { side: 'a', t: 'confirm' }), 3.1);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study');
    assert.equal(b.sides.a.spirit, 100 - 4);
    assert.equal(b.sides.a.memory?.studyLeft, 2);
    assert.equal(b.sides.a.memory?.peeks, 1);
    b = run(b, 2.1);
    assert.equal(b.sides.a.stage, 'memory-hidden');
    b = apply(b, { side: 'a', t: 'peek' });
    assert.equal(b.sides.a.spirit, 100 - 8);
  });

  it('practice peeks are free', () => {
    let b = begin({ ...practiceConfig('miso', 3, 30), script: ['memory'], hints: false });
    b = run(apply(b, { side: 'a', t: 'confirm' }), 3.1);
    b = apply(b, { side: 'a', t: 'peek' });
    assert.equal(b.sides.a.spirit, 100);
    assert.equal(b.sides.a.stage, 'memory-study');
  });

  it('typed progress survives a peek', () => {
    let b = run(apply(memoryBattle(), { side: 'a', t: 'confirm' }), 3.1);
    b = typeText(b, wordOf(b).slice(0, 2));
    b = run(apply(b, { side: 'a', t: 'peek' }), 2.1);
    assert.equal(b.sides.a.task?.typed, wordOf(b).slice(0, 2));
  });

  it('refuses a peek that would kill the wizard', () => {
    let b = run(apply(memoryBattle(), { side: 'a', t: 'confirm' }), 3.1);
    b = edit(b, d => { d.sides.a.spirit = 4; });
    b = apply(b, { side: 'a', t: 'peek' });
    assert.equal(b.sides.a.spirit, 4);
    assert.equal(b.sides.a.stage, 'memory-hidden');
    assert.equal(events(b, 'peek').length, 1);
  });

  it('a wrong letter during recall is a normal typo (cost, assist, pending text)', () => {
    let b = run(apply(memoryBattle(), { side: 'a', t: 'confirm' }), 3.1);
    b = press(b, wordOf(b)[0] === 'z' ? 'y' : 'z');
    assert.equal(b.sides.a.spirit, 99);
    assert.equal(b.sides.a.task?.wrong.length, 1);
  });

  it('a curse takes priority during recall and memory resumes afterwards', () => {
    let b = run(apply(memoryBattle(), { side: 'a', t: 'confirm' }), 3.1);
    b = typeText(b, wordOf(b).slice(0, 1));
    b = activeCurse(b, 'ink');
    assert.equal(apply(b, { side: 'a', t: 'peek' }), b, 'no peeking mid-curse');
    b = typeText(b, b.sides.a.curse!.target);
    assert.equal(b.sides.a.stage, 'memory-hidden');
    assert.equal(b.sides.a.task?.typed, wordOf(b).slice(0, 1));
  });
});

describe('first-occurrence hints freeze the clock (REQ-INS-03)', () => {
  it('the memory hint opens before the study, freezes everything and persists as seen', () => {
    let b = memoryBattle(storyConfig('miso', 31), true);
    assert.equal(b.phase, 'hint');
    assert.equal(b.hint?.id, 'memory');
    const t = b.time;
    assert.equal(run(b, 5), b, 'frozen: step is a no-op');
    assert.equal(b.time, t);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.phase, 'playing');
    assert.deepEqual(b.hintsSeen, ['memory']);
  });

  it('a hint already seen is not shown again', () => {
    const b = begin({ ...storyConfig('miso', 31), script: ['memory'] }, { hints: true, seen: ['memory'] });
    assert.equal(b.phase, 'playing');
  });

  it('a curse hint opens before the telegraph; the curse timer itself is never frozen by a hint', () => {
    let b = begin(storyConfig('miso', 31), { hints: true });
    b = run(forcePacket(b, 'b', 'curse', 0.005, { curse: 'bones' }), 0.1);
    assert.equal(b.phase, 'hint');
    assert.equal(b.sides.a.curse?.telegraphLeft, 1, 'telegraph has not started ticking while the hint is open');
    b = apply(b, { side: 'a', t: 'confirm' });
    b = run(b, 1.1);
    assert.equal(b.phase, 'playing');
    assert.equal(b.sides.a.curse?.phase, 'active');
    const t0 = b.sides.a.curse?.timeLeft ?? 0;
    b = run(b, 1);
    assert.ok((b.sides.a.curse?.timeLeft ?? 99) < t0 - 0.9, 'active curse clock runs');
    assert.notEqual(b.phase, 'hint');
  });

  it('while a curse is active no hint dialog is pending for it', () => {
    let b = begin(storyConfig('miso', 31), { hints: true, seen: ['curse:ink'] });
    b = curseArrives(b, 'ink');
    assert.equal(b.phase, 'playing');
    assert.equal(b.hint, null);
  });
});
