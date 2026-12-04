import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { apply, step } from '../src/shared/engine/battle.ts';
import { storyConfig } from '../src/shared/engine/modes.ts';
import type { Battle } from '../src/shared/engine/types.ts';
import { activeCurse, begin, edit, events, forcePacket, press, run } from './helpers.ts';

const charged = (b: Battle): Battle => edit(b, d => { d.sides.a.charge = 100; });
const base = () => begin(storyConfig('rattle', 41));

describe('Soulfire Convergence (REQ-BAT-11)', () => {
  it('needs a full charge', () => {
    const b = base();
    assert.equal(apply(b, { side: 'a', t: 'ultimate' }), b);
    assert.equal(apply(edit(b, d => { d.sides.a.charge = 99; }), { side: 'a', t: 'ultimate' }).phase, 'playing');
  });

  it('opens a 3.0 s cut-in (the ultimate clip length) that freezes lane, rival pressure, time and typing', () => {
    let b = forcePacket(charged(base()), 'b', 'damage', 0.5, { damage: 9 });
    b = run(b, 0.3);
    const snapshot = { pos: b.lane[0]?.pos, pressure: b.sides.b.pressure, time: b.time, spirit: b.sides.a.spirit };
    b = apply(b, { side: 'a', t: 'ultimate' });
    assert.equal(b.phase, 'cutin');
    assert.equal(b.sides.a.charge, 0);
    b = run(b, 2.9);
    assert.equal(b.phase, 'cutin');
    assert.deepEqual({ pos: b.lane[0]?.pos, pressure: b.sides.b.pressure, time: b.time, spirit: b.sides.a.spirit }, snapshot);
    assert.equal(press(b, 'a'), b);
    assert.equal(apply(b, { side: 'a', t: 'choose', n: 1 }), b);
    b = run(b, 0.15);
    assert.equal(b.phase, 'playing');
  });

  it('the cut-in lasts the configured 3.0 seconds (the prepared clip), no more', () => {
    assert.equal(BALANCE.ultimate.cutinSeconds, 3.0);
    let b = apply(charged(base()), { side: 'a', t: 'ultimate' });
    b = run(b, BALANCE.ultimate.cutinSeconds - 0.06);
    assert.equal(b.phase, 'cutin');
    b = run(b, 0.12);
    assert.equal(b.phase, 'playing');
  });

  it('clears incoming packets, the current curse and a queued jinx, then launches a counterable 25-damage wave', () => {
    let b = activeCurse(base(), 'ink');
    b = forcePacket(forcePacket(b, 'b', 'damage', 0.7, { damage: 9 }), 'a', 'damage', 0.3, { damage: 6 });
    b = edit(b, d => { d.sides.a.jinxQueued = true; d.sides.a.charge = 100; });
    b = run(apply(b, { side: 'a', t: 'ultimate' }), 3.1);
    assert.equal(b.phase, 'playing');
    assert.equal(b.sides.a.curse, null);
    assert.equal(b.sides.a.jinxQueued, false);
    assert.equal(b.lane.some(p => p.from === 'b'), false, 'incoming rival packets are cleared');
    assert.equal(b.lane.some(p => p.from === 'a' && p.damage === 6), true, 'own packets stay');
    const wave = b.lane.find(p => p.kind === 'ultimate');
    assert.equal(wave?.damage, 25);
    assert.equal(wave?.from, 'a');
    assert.ok((wave?.pos ?? 1) < 0.1, 'launched from the caster end');
    assert.equal(events(b, 'ultimate').length, 2, 'one event on activation, one on release');
  });

  it('the wave can be countered in mid-air and only damages on arrival', () => {
    let b = apply(charged(base()), { side: 'a', t: 'ultimate' });
    b = run(b, BALANCE.ultimate.cutinSeconds + 0.1);
    const hp = b.sides.b.spirit;
    b = run(b, 2.5);
    assert.equal(b.sides.b.spirit, hp, 'not yet arrived');
    b = run(b, 0.5);
    assert.equal(b.sides.b.spirit, hp - 25);
    let c = run(apply(charged(base()), { side: 'a', t: 'ultimate' }), BALANCE.ultimate.cutinSeconds + 0.1);
    c = forcePacket(edit(c, d => { d.lane = d.lane.filter(p => p.kind === 'ultimate'); }), 'b', 'damage', 0.9, { damage: 25 });
    const hp2 = c.sides.b.spirit;
    c = run(c, 3);
    assert.equal(c.sides.b.spirit, hp2);
    assert.equal(events(c, 'counter').length >= 1, true);
  });

  it('is unavailable while the memory field is locked', () => {
    let b = begin({ ...storyConfig('rattle', 41), script: ['memory'] });
    b = charged(b);
    assert.equal(apply(b, { side: 'a', t: 'ultimate' }), b);
  });

  it('a cleared final seal must be cast again', () => {
    let b = base();
    b = edit(b, d => { d.sides.b.spirit = 0; d.sides.b.wardBroken = true; d.sides.a.stage = 'choose'; d.sides.a.charge = 100; });
    b = forcePacket(b, 'b', 'damage', 0.8, { damage: 3 });
    b = forcePacket(b, 'a', 'damage', 0.1, { damage: 0, finisher: true });
    b = edit(b, d => { const own = d.lane.find(p => p.finisher); d.sides.a.sealPacketId = own?.id ?? null; d.lane.push({ id: 99, from: 'b', kind: 'damage', damage: 3, pos: 0.8, finisher: true }); });
    const ownId = b.sides.a.sealPacketId;
    b = run(apply(b, { side: 'a', t: 'ultimate' }), 3.1);
    assert.equal(b.sides.a.sealPacketId, ownId, 'only the rival finisher is cleared, not ours');
    assert.ok(b.lane.some(p => p.id === ownId));
  });

  it('one step() call is bounded to 1 second, so the 3 s cut-in needs several calls, and the rival never runs inside it', () => {
    const b = apply(charged(base()), { side: 'a', t: 'ultimate' });
    const first = step(b, 5);
    assert.equal(first.phase, 'cutin');
    assert.equal(first.sides.b.pressure, 0, 'no rival progress inside the cut-in');
    assert.equal(step(step(first, 1), 0.9).phase, 'cutin', '2.9 s in: still frozen');
    assert.equal(step(step(step(first, 1), 0.9), 0.2).phase, 'playing');
  });
});
