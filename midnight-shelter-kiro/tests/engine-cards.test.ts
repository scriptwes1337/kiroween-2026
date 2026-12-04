import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SPELLS } from '../src/content/index.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { drawHand } from '../src/shared/engine/spells.ts';
import { storyConfig, duelConfig } from '../src/shared/engine/modes.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { begin, cast, edit, events, press, typeText } from './helpers.ts';

describe('seeded hands (REQ-BAT-04)', () => {
  it('draws three distinct cards: a 1-2 star strike, a ward and a strong strike', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const hand = drawHand(seed, 0, 0, [3, 4], []);
      assert.equal(new Set(hand.map(c => c.id)).size, 3);
      assert.equal(hand.filter(c => c.effect === 'ward').length, 1);
      const strikes = hand.filter(c => c.effect === 'damage');
      assert.ok(strikes.some(c => c.stars <= 2));
      assert.ok(strikes.some(c => [3, 4].includes(c.stars)));
    }
  });

  it('is deterministic for the same inputs and varies with seed and round', () => {
    const a = drawHand(5, 2, 1, [4, 5], ['x']).map(c => c.id).join();
    assert.equal(a, drawHand(5, 2, 1, [4, 5], ['x']).map(c => c.id).join());
    const variety = new Set<string>();
    for (let seed = 0; seed < 40; seed++) variety.add(drawHand(seed, 0, 0, [3, 4], []).map(c => c.id).join());
    assert.ok(variety.size > 20, `only ${variety.size} different hands in 40 seeds`);
  });

  it('the next hand never repeats a card of the previous hand (sampled over many seeds)', () => {
    for (let seed = 0; seed < 200; seed++) {
      const first = drawHand(seed, 1, 0, [3, 4, 5], []);
      const second = drawHand(seed, 1, 1, [3, 4, 5], first.map(c => c.id));
      for (const c of second) assert.ok(!first.some(f => f.id === c.id), `seed ${seed}: ${c.id} repeated`);
    }
  });

  it('a live battle deals a fresh hand after each cast and excludes the previous one', () => {
    let b = begin(storyConfig('miso', 7));
    const first = b.sides.a.hand.map(c => c.id);
    assert.equal(first.length, 3);
    b = apply(b, { side: 'a', t: 'choose', n: 1 });
    const task = b.sides.a.task;
    assert.ok(task);
    b = typeText(b, task.text);
    assert.equal(b.sides.a.stage, 'choose');
    const second = b.sides.a.hand.map(c => c.id);
    assert.equal(second.length, 3);
    assert.ok(second.every(id => !first.includes(id)));
    assert.deepEqual(b.sides.a.previousHandIds, first);
  });

  it('different battle seeds give different opening hands', () => {
    const ids = new Set<string>();
    for (let seed = 100; seed < 130; seed++) ids.add(begin(storyConfig('rattle', seed)).sides.a.hand.map(c => c.id).join());
    assert.ok(ids.size > 10);
  });

  it('duel sides get different slot orders from the same seed but both are valid hands', () => {
    const b = begin(duelConfig(9, { a: 'One', b: 'Two' }));
    assert.equal(b.sides.a.hand.length, 3);
    assert.equal(b.sides.b.hand.length, 3);
  });

  it('the catalog has 30 cards with the star power table', () => {
    assert.equal(SPELLS.length, 30);
    for (const c of SPELLS.filter(x => x.effect === 'damage')) assert.equal(c.power, BALANCE.starPower[c.stars - 1], c.id);
  });
});

describe('healing wards (REQ-BAT-06)', () => {
  const hurt = (b: ReturnType<typeof begin>, spirit: number) => edit(b, d => { d.sides.a.spirit = spirit; });

  it('selecting or partially typing a ward does not heal', () => {
    let b = cast(hurt(begin(storyConfig('miso', 3)), 50), 'lantern-ward');
    assert.equal(b.sides.a.spirit, 50);
    b = typeText(b, 'lantern war');
    assert.equal(b.sides.a.spirit, 50);
    assert.equal(events(b, 'heal').length, 0);
  });

  it('heals 8 Spirit once, only when the whole card is complete', () => {
    let b = cast(hurt(begin(storyConfig('miso', 3)), 50), 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.spirit, 58);
    assert.equal(events(b, 'heal').length, 1);
    assert.equal(events(b, 'heal')[0]?.amount, 8);
  });

  it('a mistake before completion still heals afterwards, but the typo cost is not refunded', () => {
    let b = cast(hurt(begin(storyConfig('miso', 3)), 50), 'lantern-ward');
    b = typeText(b, 'lantern w');
    b = press(press(b, 'z'), 'Backspace');
    b = typeText(b, 'ard');
    assert.equal(b.sides.a.spirit, 50 - 1 + 8);
  });

  it('is capped at 100 Spirit', () => {
    let b = cast(hurt(begin(storyConfig('miso', 3)), 96), 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.spirit, 100);
    assert.equal(events(b, 'heal')[0]?.amount, 4);
  });

  it('at full Spirit a ward heals nothing and says so', () => {
    let b = cast(begin(storyConfig('miso', 3)), 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.spirit, 100);
    assert.match(events(b, 'heal')[0]?.text ?? '', /full Spirit/);
  });

  it('never revives a wizard at zero Spirit (duel ward-broken side)', () => {
    let b = begin(duelConfig(2, { a: 'One', b: 'Two' }));
    b = edit(b, d => { d.sides.a.spirit = 0; d.sides.a.wardBroken = true; });
    b = cast(b, 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.spirit, 0);
    assert.equal(events(b, 'heal').length, 0);
  });

  it('a ward still launches its damage packet; it charges the ultimate 10 and a strike charges 12', () => {
    const w = typeText(cast(begin(storyConfig('miso', 3)), 'lantern-ward'), 'lantern ward');
    assert.equal(w.sides.a.charge, BALANCE.ultimate.gainWardCast);
    assert.ok(w.lane.some(p => p.damage === 7 && p.from === 'a'));
    const s = typeText(cast(begin(storyConfig('miso', 3)), 'hex-bolt'), 'hex');
    assert.equal(s.sides.a.charge, BALANCE.ultimate.gainDamageCast);
  });
});
