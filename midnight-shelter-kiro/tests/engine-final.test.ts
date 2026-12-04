import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';
import { accuracyOf, sealInFlight, step } from '../src/shared/engine/battle.ts';
import { practiceConfig, storyConfig, trainingConfig } from '../src/shared/engine/modes.ts';
import type { Battle, ChapterId } from '../src/shared/engine/types.ts';
import { begin, cast, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

/** Break the rival's ward through a real arriving packet. */
function breakWard(b: Battle): Battle {
  return run(forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 }), 0.1);
}
const seal = (c: ChapterId) => chapterById(c).finalSeal;

describe('ward break and the final seal (REQ-BAT-10)', () => {
  it('zero rival Spirit breaks the ward, opens the seal at once and stops new rival launches', () => {
    let b = begin(storyConfig('miso', 51));
    b = breakWard(b);
    assert.equal(b.sides.b.spirit, 0);
    assert.equal(b.sides.b.wardBroken, true);
    assert.equal(b.sides.a.stage, 'final');
    assert.equal(b.sides.a.task?.text, seal('miso'));
    assert.equal(events(b, 'ward-break').length, 1);
    b = run(b, 40);
    assert.equal(b.lane.filter(p => p.from === 'b').length + events(b, 'launch').filter(e => e.side === 'b').length, 0, 'the rival never launches again');
  });

  it('existing rival packets and curses keep running after the break', () => {
    let b = begin(storyConfig('miso', 51));
    b = forcePacket(b, 'b', 'damage', 0.5, { damage: 5 });
    b = breakWard(b);
    assert.ok(b.lane.some(p => p.from === 'b'), 'packet still flying');
    const spirit = b.sides.a.spirit;
    b = run(b, 2);
    assert.equal(b.sides.a.spirit, spirit - 5, 'and it still lands');
  });

  it('a cast in progress finishes first, then the seal opens', () => {
    let b = cast(begin(storyConfig('miso', 51)), 'lantern-ward');
    b = typeText(b, 'lantern ');
    b = breakWard(b);
    assert.equal(b.sides.a.stage, 'cast');
    b = typeText(b, 'ward');
    assert.equal(b.sides.a.stage, 'final');
  });

  it('victory needs the final packet to ARRIVE, not just be typed', () => {
    let b = breakWard(begin(storyConfig('miso', 51)));
    b = typeText(b, seal('miso'));
    assert.ok(sealInFlight(b, 'a'), 'combat v3: the seal flies as data');
    assert.equal(b.sides.a.stage, 'choose', 'combat v3: the caster keeps playing during the flight');
    assert.equal(b.phase, 'playing');
    b = run(b, 2.7);
    assert.equal(b.phase, 'playing');
    b = run(b, 0.2);
    assert.equal(b.phase, 'won');
    assert.deepEqual(b.result, { winner: 'a', reason: 'seal' });
    assert.equal(step(b, 1), b);
    assert.equal(press(b, 'a'), b);
  });

  it('a rival spell weaker than the fragile seal does not counter it', () => {
    let b = breakWard(begin(storyConfig('miso', 51)));
    b = typeText(b, seal('miso'));
    b = forcePacket(edit(b, d => { d.lane = d.lane.filter(p => p.finisher); }), 'b', 'damage', 0.9, { damage: 3 });
    b = run(b, 3);
    assert.equal(b.phase, 'won');
  });

  it('a countered final seal returns to casting and must be recast', () => {
    let b = breakWard(begin(storyConfig('miso', 51)));
    b = typeText(b, seal('miso'));
    b = forcePacket(edit(b, d => { d.lane = d.lane.filter(p => p.finisher); }), 'b', 'damage', 0.9, { damage: 6 });
    b = run(b, 2);
    assert.equal(events(b, 'final-countered').length, 1);
    assert.equal(b.sides.a.stage, 'final');
    assert.equal(b.sides.a.task?.typed, '');
    assert.equal(b.phase, 'playing');
    b = run(typeText(b, seal('miso')), 3);
    assert.equal(b.phase, 'won');
  });

  it('v5: a seal typed at very low accuracy wins on arrival in Story; no gate, no final-failed', () => {
    for (const c of ['miso', 'rattle', 'moth', 'devil'] as const) {
      let b = breakWard(begin(storyConfig(c, 51)));
      b = edit(b, d => { d.sides.a.ledger.correct = 30; d.sides.a.ledger.attempts = 100; });
      assert.ok(accuracyOf(b, 'a') < 50);
      b = run(typeText(b, seal(c)), 3);
      assert.equal(b.phase, 'won', c);
      assert.equal(events(b, 'final-failed').length, 0);
      assert.equal(b.config.gate, 0);
    }
  });

  it('v5: even a custom nonzero gate in the config is ignored by the seal arrival', () => {
    let b = breakWard(begin({ ...storyConfig('devil', 3), gate: 99 }));
    b = edit(b, d => { d.sides.a.ledger.correct = 1; d.sides.a.ledger.attempts = 100; });
    b = run(typeText(b, seal('devil')), 3);
    assert.equal(b.phase, 'won');
  });

  it('v5: the seal still needs its exact text; a wrong key costs Spirit, helps the rival and blocks progress until fixed', () => {
    let b = breakWard(begin(storyConfig('devil', 3)));
    const text = seal('devil');
    const sp = b.sides.a.spirit;
    b = typeText(b, text.slice(0, 5));
    b = press(b, '#');
    assert.equal(b.sides.a.spirit, sp - CHAPTER_BALANCE.devil.typoDamage);
    assert.equal(b.sides.a.task?.wrong, '#');
    const typed = b.sides.a.task?.typed;
    b = typeText(b, text.slice(5));
    assert.equal(b.sides.a.task?.kind, 'final', 'the seal cannot complete with a pending wrong key');
    assert.equal(b.sides.a.task?.typed, typed);
    assert.equal(b.lane.filter(p => p.finisher).length, 0);
    b = press(b, 'Backspace');
    while ((b.sides.a.task?.wrong ?? '') !== '') b = press(b, 'Backspace');
    b = typeText(b, text.slice(5));
    assert.equal(b.lane.filter(p => p.finisher).length, 1, 'launched only after the fix');
    b = run(b, 3);
    assert.equal(b.phase, 'won');
  });

  it('practice has no accuracy gate', () => {
    let b = breakWard(begin(practiceConfig('devil', 3, 60)));
    b = edit(b, d => { d.sides.a.ledger.correct = 10; d.sides.a.ledger.attempts = 100; });
    b = run(typeText(b, seal('devil')), 3);
    assert.equal(b.phase, 'won');
  });
});

describe('defeat', () => {
  it('story and practice end in real defeat when Spirit reaches zero', () => {
    for (const cfg of [storyConfig('miso', 1), practiceConfig('miso', 1, 40)]) {
      let b = cast(begin(cfg), 'lantern-ward');
      b = edit(b, d => { d.sides.a.spirit = 2; });
      b = press(press(b, 'x'), 'x');
      assert.equal(b.phase, 'lost', cfg.mode);
      assert.deepEqual(b.result, { winner: 'b', reason: 'spirit' });
    }
  });

  it('only the Training Hall is nonfatal', () => {
    let b = cast(begin(trainingConfig('cast', 1)), 'lantern-ward');
    for (let i = 0; i < 150; i++) b = press(press(b, 'x'), 'Backspace');
    assert.equal(b.sides.a.spirit, 1);
    assert.equal(b.phase, 'playing');
  });

  it('a rival packet can kill; the loss happens on arrival, not on launch', () => {
    let b = begin(storyConfig('miso', 1));
    b = edit(b, d => { d.sides.a.spirit = 3; });
    b = forcePacket(b, 'b', 'damage', 0.5, { damage: 6 });
    assert.equal(run(b, 1.0).phase, 'playing');
    assert.equal(run(b, 1.6).phase, 'lost');
  });
});
