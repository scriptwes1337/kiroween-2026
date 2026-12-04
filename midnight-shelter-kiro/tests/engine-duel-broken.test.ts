// Duel rule (kept in combat v3): a side whose OWN ward is broken (Spirit 0) may not begin, finish or cast new
// ordinary spells, status spells or an ultimate. It may still defend a curse already on it, its packets already in
// flight keep flying, and it casts and recasts a valid final seal when the opponent's ward is broken too.
// Everything goes through the real reducers (apply/step); FIXTURE marks direct state setup for a pure invariant.
// Rewritten in combat v3 from the documented contract (the earlier file was not under version control).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { apply, canLaunchOrdinary, sealInFlight, step } from '../src/shared/engine/battle.ts';
import { duelConfig, practiceConfig, storyConfig } from '../src/shared/engine/modes.ts';
import type { Battle, Side } from '../src/shared/engine/types.ts';
import { activeCurse, begin, cast, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

const SEAL = chapterById('devil').finalSeal;
const duel = (seed = 5): Battle => begin(duelConfig(seed, { a: 'Ash', b: 'Briar' }));
const foe = (s: Side): Side => (s === 'a' ? 'b' : 'a');
function breakWard(b: Battle, victim: Side): Battle {
  const from = foe(victim);
  return run(forcePacket(b, from, 'damage', from === 'a' ? 0.995 : 0.005, { damage: 9999 }), 0.1);
}
const launched = (b: Battle, side: Side) => b.lane.filter(p => p.from === side && !p.finisher);

describe('broken-ward duel side cannot start or finish new ordinary spells', () => {
  for (const victim of ['a', 'b'] as const) {
    it(`side ${victim}: breaking while choosing leaves stage done; choose 1-3, keys and ultimate return the same state`, () => {
      let b = edit(duel(), d => { d.sides[victim].charge = 100; });
      b = breakWard(b, victim);
      const s = b.sides[victim];
      assert.equal(s.spirit, 0);
      assert.equal(s.wardBroken, true);
      assert.equal(s.stage, 'done');
      assert.deepEqual(s.hand, []);
      assert.equal(s.task, null);
      assert.equal(canLaunchOrdinary(b, victim), false);
      assert.equal(canLaunchOrdinary(b, foe(victim)), true);
      for (const n of [1, 2, 3]) assert.equal(apply(b, { side: victim, t: 'choose', n }), b);
      for (const k of ['a', 'w', ' ', 'Backspace']) assert.equal(apply(b, { side: victim, t: 'key', key: k }), b);
      assert.equal(apply(b, { side: victim, t: 'ultimate' }), b);
      const later = run(b, 5);
      assert.equal(launched(later, victim).length, 0, 'no phantom launch');
      assert.equal(later.sides[victim].charge, 100, 'charge is kept but unusable');
    });
  }

  it('breaking in the middle of a cast: the unfinished spell fizzles (reported) and later letters do nothing', () => {
    let b = apply(duel(), { side: 'a', t: 'choose', n: 1 });
    const text = b.sides.a.task?.text ?? '';
    b = typeText(b, text.slice(0, 1));
    b = breakWard(b, 'a');
    assert.equal(b.sides.a.task, null);
    assert.equal(b.sides.a.stage, 'done');
    assert.ok(events(b, 'cast').some(e => /fizzles/.test(e.text) && e.side === 'a'));
    const ledger = { ...b.sides.a.ledger };
    b = typeText(b, text.slice(1));
    assert.deepEqual(b.sides.a.ledger, ledger);
    assert.equal(launched(b, 'a').length, 0);
  });

  it('FIXTURE: a broken side holding an ordinary task at its last letter cannot type or complete it', () => {
    let b = breakWard(duel(), 'a');
    b = edit(b, d => { d.sides.a.stage = 'cast'; d.sides.a.task = { kind: 'cast', cardId: 'x', name: 'X', text: 'ab', original: 'ab', typed: 'a', wrong: '', stars: 1, damage: 6, heal: 0, linked: 0 }; d.sides.a.completedCasts = 2; });
    const after = press(b, 'b');
    assert.equal(after, b, 'the key is refused');
    assert.equal(launched(after, 'a').length, 0);
  });

  it('a broken side cannot heal: no ward card can be chosen or finished', () => {
    let b = breakWard(duel(), 'a');
    const c = cast(b, 'lantern-ward');
    assert.equal(c.sides.a.stage, 'done', 'choose refused');
    b = typeText(c, 'lantern ward');
    assert.equal(b.sides.a.spirit, 0);
  });

  it('the opponent keeps every ability, including Soulfire', () => {
    let b = edit(breakWard(duel(), 'a'), d => { d.sides.b.charge = 100; });
    assert.equal(apply(b, { side: 'b', t: 'ultimate' }).phase, 'cutin');
  });
});

describe('what a broken side keeps', () => {
  it('a curse already active on the broken side keeps its timer and its defence keys', () => {
    let b = duel();
    b = run(forcePacket(b, 'b', 'curse', 0.005, { curse: 'ink' }), 1.15); // curse arrives on a and becomes active
    assert.equal(b.sides.a.curse?.phase, 'active');
    b = breakWard(b, 'a');
    assert.equal(b.sides.a.curse?.phase, 'active');
    const target = b.sides.a.curse?.target ?? '';
    b = typeText(b, target);
    assert.equal(b.sides.a.curse, null, 'the defence still works');
    assert.ok(events(b, 'curse-broken').length >= 1);
  });

  it('a timed-out curse on a broken side leaves Spirit at 0 and the match going', () => {
    let b = run(forcePacket(duel(), 'b', 'curse', 0.005, { curse: 'bones' }), 1.15);
    b = breakWard(b, 'a');
    b = run(b, 12);
    assert.equal(b.sides.a.curse, null);
    assert.equal(b.sides.a.spirit, 0);
    assert.equal(b.phase, 'playing');
  });

  it('a packet launched before the break keeps flying and lands with its strength', () => {
    let b = forcePacket(duel(), 'a', 'damage', 0.5, { damage: 9 });
    b = breakWard(b, 'a');
    assert.equal(launched(b, 'a').length, 1);
    b = run(b, 1.5);
    assert.equal(b.sides.b.spirit, 100 - 9);
  });

  it('a ward broken by a failed curse obeys the same rule and the opponent is offered the seal', () => {
    let b = edit(duel(), d => { d.sides.a.spirit = 3; });
    b = run(forcePacket(b, 'b', 'curse', 0.005, { curse: 'ink' }), 1.15);
    b = run(b, 10);
    assert.equal(b.sides.a.wardBroken, true);
    assert.equal(b.sides.a.stage, 'done');
    assert.equal(b.sides.b.stage === 'final' || b.sides.b.task?.kind === 'cast', true);
  });
});

describe('both wards broken: valid seals and recasts only', () => {
  const both = (seed = 9): Battle => run(forcePacket(forcePacket(duel(seed), 'a', 'damage', 0.995, { damage: 9999 }), 'b', 'damage', 0.005, { damage: 9999 }), 0.1);

  it('both sides end in the final stage with the seal text, deterministically', () => {
    const b = both();
    for (const s of ['a', 'b'] as const) { assert.equal(b.sides[s].stage, 'final'); assert.equal(b.sides[s].task?.text, SEAL); }
    assert.equal(JSON.stringify(both()), JSON.stringify(b));
  });

  it('neither side can launch an ordinary spell or Soulfire, only the seal', () => {
    let b = edit(both(), d => { d.sides.a.charge = 100; });
    assert.equal(apply(b, { side: 'a', t: 'ultimate' }), b);
    assert.equal(canLaunchOrdinary(b, 'a'), false);
    b = typeText(b, SEAL, 'a');
    assert.ok(sealInFlight(b, 'a'));
    assert.equal(b.sides.a.stage, 'done', 'a broken side whose seal flies waits (no ordinary hand)');
    assert.equal(apply(b, { side: 'a', t: 'choose', n: 1 }), b);
  });

  it('equal seals in flight cancel; both recast; a later clean seal wins', () => {
    let b = typeText(typeText(both(), SEAL, 'a'), SEAL, 'b');
    b = run(b, 2);
    assert.equal(events(b, 'final-countered').length, 2);
    assert.equal(b.sides.a.stage, 'final');
    assert.equal(b.sides.b.stage, 'final');
    b = run(typeText(b, SEAL, 'a'), 3);
    assert.equal(b.result?.winner, 'a');
  });

  it('the side broken first joins the final stage when the second ward breaks', () => {
    let b = breakWard(duel(), 'a');
    assert.equal(b.sides.a.stage, 'done');
    b = breakWard(b, 'b');
    assert.equal(b.sides.a.stage, 'final');
    assert.equal(b.sides.b.stage, 'final');
  });
});

describe('Story and Practice are unaffected', () => {
  it('canLaunchOrdinary is true for both sides and the player loses at once at zero Spirit', () => {
    for (const cfg of [storyConfig('miso', 1), practiceConfig('miso', 1, 40)]) {
      let b = begin(cfg);
      assert.equal(canLaunchOrdinary(b, 'a'), true);
      b = cast(edit(b, d => { d.sides.a.spirit = 1; }), 'lantern-ward');
      b = press(b, 'x');
      assert.equal(b.phase, 'lost');
      assert.equal(canLaunchOrdinary(b, 'a'), false, 'nothing after the result');
      assert.equal(step(b, 1), b);
    }
  });

  it('activeCurse helper still works on story', () => {
    const b = activeCurse(begin(storyConfig('miso', 3)), 'ink');
    assert.equal(b.sides.a.curse?.phase, 'active');
  });
});
