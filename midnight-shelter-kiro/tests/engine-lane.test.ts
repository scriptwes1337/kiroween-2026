import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { advanceLane, LANE_SPEED } from '../src/shared/engine/lane.ts';
import { storyConfig } from '../src/shared/engine/modes.ts';
import type { Packet } from '../src/shared/engine/types.ts';
import { begin, cast, events, forcePacket, run, typeText } from './helpers.ts';

const pk = (id: number, from: 'a' | 'b', pos: number): Packet => ({ id, from, kind: 'damage', damage: 5, pos });

describe('lane clash and arrival (REQ-BAT-08)', () => {
  it('crossing takes the configured 2.8 seconds and nothing arrives early', () => {
    const early = advanceLane([pk(1, 'a', 0)], BALANCE.laneSeconds - 0.01);
    assert.equal(early.events.length, 0);
    assert.ok((early.packets[0]?.pos ?? 0) > 0.99);
    const done = advanceLane([pk(1, 'a', 0)], BALANCE.laneSeconds + 0.01);
    assert.equal(done.events[0]?.type, 'arrive');
    assert.equal(done.packets.length, 0);
  });

  it('equal opposing packets clash at the midpoint of the gap, at the exact time they meet, and both vanish', () => {
    const r = advanceLane([pk(1, 'a', 0), pk(2, 'b', 1)], 2);
    assert.equal(r.events.length, 1);
    const ev = r.events[0];
    assert.equal(ev?.type, 'clash');
    if (ev?.type === 'clash') {
      assert.ok(Math.abs(ev.at - 1.4) < 1e-9);
      assert.ok(Math.abs(ev.pos - 0.5) < 1e-9);
      assert.deepEqual([ev.aLeft, ev.bLeft], [0, 0]);
    }
    assert.equal(r.packets.length, 0);
  });

  it('a stronger packet survives a clash weakened by the weaker one, then still has to arrive', () => {
    const strong: Packet = { ...pk(1, 'a', 0), damage: 48 };
    const weak: Packet = { ...pk(2, 'b', 1), damage: 10 };
    const r = advanceLane([strong, weak], 1.5);
    const clash = r.events[0];
    assert.equal(clash?.type, 'clash');
    if (clash?.type === 'clash') assert.deepEqual([clash.aLeft, clash.bLeft], [38, 0]);
    assert.equal(r.packets.length, 1);
    assert.equal(r.packets[0]?.damage, 38);
    const later = advanceLane(r.packets, 2);
    const arrive = later.events[0];
    assert.equal(arrive?.type === 'arrive' ? arrive.packet.damage : -1, 38, 'arrival uses the surviving strength');
  });

  it('a packet with no strength cannot clash', () => {
    const r = advanceLane([{ ...pk(1, 'a', 0), damage: 0 }, pk(2, 'b', 1)], 2);
    assert.equal(r.events.filter(e => e.type === 'clash').length, 0);
  });

  it('a long dt cannot let opposing packets tunnel through each other', () => {
    const r = advanceLane([pk(1, 'a', 0.45), pk(2, 'b', 0.55)], 1.0);
    assert.equal(r.events.filter(e => e.type === 'clash').length, 1);
  });

  it('events are sorted by time, mixing clashes and arrivals', () => {
    const packets = [pk(1, 'a', 0.9), pk(2, 'b', 0.95), pk(3, 'a', 0.0), pk(4, 'b', 0.6), pk(5, 'a', 0.98)];
    const r = advanceLane(packets, 2.8);
    const times = r.events.map(e => e.at);
    assert.ok(times.length >= 3);
    assert.deepEqual(times, [...times].sort((x, y) => x - y));
  });

  it('packets that already crossed, and packets moving the same way, never clash', () => {
    assert.equal(advanceLane([pk(1, 'a', 0.8), pk(2, 'b', 0.2)], 0.5).events.filter(e => e.type === 'clash').length, 0);
    assert.equal(advanceLane([pk(1, 'a', 0.1), pk(2, 'a', 0.3)], 0.5).events.length, 0);
  });

  it('a packet is consumed in order: one a-packet facing two b-packets clashes with the nearest first', () => {
    const r = advanceLane([pk(1, 'a', 0), pk(2, 'b', 0.6), pk(3, 'b', 1)], 2);
    const clashes = r.events.filter(e => e.type === 'clash');
    assert.equal(clashes.length, 1);
    const c = clashes[0];
    if (c?.type === 'clash') assert.equal(c.b.id, 2);
    assert.ok(r.packets.some(p => p.id === 3));
  });

  it('a strong packet can clash with several weak ones in a row', () => {
    const strong: Packet = { ...pk(1, 'a', 0), damage: 20 };
    const r = advanceLane([strong, { ...pk(2, 'b', 0.6), damage: 5 }, { ...pk(3, 'b', 0.9), damage: 5 }], 2);
    const clashes = r.events.filter(e => e.type === 'clash');
    assert.equal(clashes.length, 2);
    assert.equal(r.packets[0]?.damage, 10);
  });

  it('is deterministic and does not mutate its input', () => {
    const input = [pk(1, 'a', 0.2), pk(2, 'b', 0.7)];
    const snapshot = JSON.stringify(input);
    const a = advanceLane(input, 0.3);
    assert.equal(JSON.stringify(input), snapshot);
    assert.equal(JSON.stringify(a), JSON.stringify(advanceLane(input, 0.3)));
    assert.ok(LANE_SPEED > 0);
  });
});

describe('lane in a battle', () => {
  it('a cast travels for 2.8 s and its damage lands only on arrival', () => {
    let b = cast(begin(storyConfig('miso', 5)), 'hex-bolt');
    b = typeText(b, 'hex');
    assert.equal(b.lane.length, 1);
    const before = b.sides.b.spirit;
    b = run(b, 2.7);
    assert.equal(b.sides.b.spirit, before, 'no damage while the spell is in flight');
    assert.equal(events(b, 'impact').length, 0);
    b = run(b, 0.2);
    assert.equal(b.sides.b.spirit, before - 6);
    assert.equal(events(b, 'impact').length, 1);
    assert.equal(b.sides.b.panicLeft > 0, true, 'a hit actor panics');
  });

  it('an equal rival spell and player spell counter each other in mid-air: no damage to either side', () => {
    let b = cast(begin(storyConfig('miso', 5)), 'hex-bolt'); // 1 star: 6 damage
    b = typeText(b, 'hex');
    b = forcePacket(b, 'b', 'damage', 1, { damage: 6 });
    const spirits = [b.sides.a.spirit, b.sides.b.spirit];
    b = run(b, 3);
    assert.equal(events(b, 'counter').length, 1);
    assert.deepEqual([b.sides.a.spirit, b.sides.b.spirit], spirits);
    assert.equal(events(b, 'impact').length, 0);
  });

  it('a big spell beats a small one: it carries on weakened and the damage on arrival is what is left', () => {
    let b = cast(begin(storyConfig('miso', 5)), 'excommunication'); // 5 stars: 48 damage
    b = typeText(b, b.sides.a.task!.text);
    b = forcePacket(b, 'b', 'damage', 1, { damage: 10 });
    const hp = b.sides.b.spirit;
    b = run(b, 3);
    assert.equal(b.sides.b.spirit, hp - 38);
    assert.equal(events(b, 'impact')[0]?.amount, 38);
  });

  it('a cheap spell can counter an incoming curse (equal or greater strength)', () => {
    let b = begin(storyConfig('miso', 5));
    b = forcePacket(b, 'b', 'curse', 1, { curse: 'ink' });
    b = forcePacket(b, 'a', 'damage', 0, { damage: 6 });
    b = run(b, 3);
    assert.equal(b.sides.a.curse, null, 'the curse was countered before it arrived');
    assert.equal(events(b, 'counter').length, 1);
  });

  it('a cast is dropped from the lane once it holds the maximum, so the lane stays bounded; typing is unaffected', () => {
    let b = begin(storyConfig('miso', 5));
    for (let i = 0; i < BALANCE.maxPackets; i++) b = forcePacket(b, 'a', 'damage', 0.5, { damage: 1 });
    b = cast(b, 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.lane.length, BALANCE.maxPackets);
    assert.equal(b.sides.a.stage, 'choose', 'the cast still completes');
  });
});
