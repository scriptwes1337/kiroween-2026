// Combat v3 engine contract. Everything goes through the real reducers (apply/step) and real clocks; FIXTURE marks
// direct state setup that normal play reaches only slowly. Replaces the old duel lockout tests: a broken ward no
// longer stops a side from typing and casting, and a seal in flight no longer stops its caster.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { BALANCE, BOSS_PLANS, CHAPTER_BALANCE, charsPerSecond, unopposedDps } from '../src/shared/engine/balance.ts';
import { apply, botMoveView, canLaunchOrdinary, createBattle, effectivePace, pendingLethal, planOf, sealInFlight, step } from '../src/shared/engine/battle.ts';
import { duelConfig, practiceConfig, storyConfig, trainingConfig } from '../src/shared/engine/modes.ts';
import type { Battle, ChapterId, Side } from '../src/shared/engine/types.ts';
import { begin, cast, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

const SEAL = chapterById('devil').finalSeal;
const duel = (seed = 5): Battle => begin(duelConfig(seed, { a: 'Ash', b: 'Briar' }));
const foe = (s: Side): Side => (s === 'a' ? 'b' : 'a');
function breakWard(b: Battle, victim: Side): Battle {
  const from = foe(victim);
  return run(forcePacket(b, from, 'damage', from === 'a' ? 0.995 : 0.005, { damage: 9999 }), 0.1);
}
/** Run a story battle with an idle player whose Spirit never runs out (FIXTURE: very high Spirit). */
const sturdy = (b: Battle): Battle => edit(b, d => { d.sides.a.spirit = 1e6; });

describe('rival clock is real standard-word typing (wpm x 5 / 60 characters a second)', () => {
  for (const c of ['miso', 'rattle', 'moth', 'devil'] as const) {
    it(`${c}: in pure windup the rival types exactly ${CHAPTER_BALANCE[c].wpm * 5 / 60} characters a second`, () => {
      let b = sturdy(begin(storyConfig(c, 3)));
      const v0 = botMoveView(b);
      assert.ok(v0 && v0.step === 'windup' && v0.typed === 0);
      const dt = 0.5;
      b = run(b, dt);
      const v1 = botMoveView(b);
      assert.ok(v1);
      assert.ok(Math.abs((v1?.typed ?? 0) - charsPerSecond(CHAPTER_BALANCE[c].wpm) * dt) < 1e-6, `${c}: ${v1?.typed}`);
      assert.equal(v1?.charsPerSecond, charsPerSecond(CHAPTER_BALANCE[c].wpm));
    });
  }

  it('a move launches only when its windup is fully typed, then the rival recovers before the next windup', () => {
    let b = sturdy(begin(storyConfig('devil', 3)));
    const first = botMoveView(b);
    assert.equal(first?.moveId, 'brand');
    const secs = (first?.chars ?? 0) / charsPerSecond(120); // 18 / 10 = 1.8 s
    b = run(b, secs - 0.06);
    assert.equal(b.lane.filter(p => p.from === 'b').length, 0, 'not before the windup is typed');
    b = run(b, 0.1);
    const pk = b.lane.filter(p => p.from === 'b');
    assert.equal(pk.length, 1);
    assert.equal(pk[0]?.moveId, 'brand');
    assert.equal(pk[0]?.damage, 12);
    const rec = botMoveView(b);
    assert.equal(rec?.step, 'recovery');
    assert.ok((rec?.secondsLeft ?? 0) > 0.3 && (rec?.secondsLeft ?? 0) <= 0.5 + 1e-9);
    b = run(b, 0.5);
    assert.equal(botMoveView(b)?.step, 'windup');
    assert.equal(botMoveView(b)?.moveId, 'brand', 'the pattern moves on');
  });

  it('a typo adds 2 characters (0.4 standard words) to the rival windup', () => {
    let b = cast(begin(storyConfig('miso', 11)), 'lantern-ward');
    const before = botMoveView(b)?.typed ?? 0;
    b = press(b, 'x');
    assert.ok(Math.abs((botMoveView(b)?.typed ?? 0) - before - BALANCE.assistWords * 5) < 1e-9);
  });

  it('the rival slows to its defence tempo while the player defends an active curse (it is never frozen)', () => {
    let b = sturdy(begin(storyConfig('devil', 3)));
    b = forcePacket(b, 'b', 'curse', 0.005, { curse: 'ink' });
    b = run(b, 1.15); // arrival + 1 s telegraph, curse active
    assert.equal(b.sides.a.curse?.phase, 'active');
    const v0 = botMoveView(b);
    const t0 = v0?.typed ?? 0;
    assert.ok(Math.abs((v0?.charsPerSecond ?? 0) - 10 * BOSS_PLANS.devil.defenceTempo) < 1e-9);
    b = run(b, 0.5);
    const v1 = botMoveView(b);
    if (v1?.step === 'windup' && v0?.step === 'windup' && v1.moveId === v0.moveId) assert.ok(Math.abs(v1.typed - t0 - 3) < 1e-6, `${v1.typed - t0}`);
    assert.ok(b.sides.b.bot && b.sides.b.bot.chars > 0);
  });

  it('countering a rival packet staggers the rival (capped), so counters open a real window', () => {
    let b = sturdy(begin(storyConfig('devil', 3)));
    b = run(b, 1.85); // the first Brand launches
    assert.equal(b.lane.filter(p => p.from === 'b').length, 1);
    b = forcePacket(b, 'a', 'damage', 0, { damage: 30 });
    b = run(b, 1.5);
    const st = events(b, 'stagger');
    assert.equal(st.length, 1);
    assert.equal(st[0]?.amount, BOSS_PLANS.devil.staggerSeconds);
    const ctr = events(b, 'counter')[0];
    assert.ok(ctr && typeof ctr.pos === 'number' && ctr.pos > 0 && ctr.pos < 1);
    assert.equal(ctr?.removed, 12);
    assert.ok(typeof ctr?.packetId === 'number' && typeof ctr?.otherPacketId === 'number');
  });

  it('phases change at Spirit thresholds and the Devil escalates without gaining Spirit', () => {
    let b = sturdy(begin(storyConfig('devil', 3)));
    assert.equal(botMoveView(b)?.phaseId, 'contract');
    const max = b.config.bossSpirit;
    // v7: each phase change freezes the battle in 'powerup' until the player confirms (Continue).
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: Math.ceil(max * 0.45) }), 0.2);
    assert.equal(b.phase, 'powerup');
    b = run(apply(b, { side: 'a', t: 'confirm' }), 0.1);
    assert.equal(botMoveView(b)?.phaseId, 'inferno');
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: Math.ceil(max * 0.3) }), 0.2);
    assert.equal(b.phase, 'powerup');
    b = run(apply(b, { side: 'a', t: 'confirm' }), 0.1);
    assert.equal(botMoveView(b)?.phaseId, 'last-rite');
    assert.equal(events(b, 'phase').length, 2);
    assert.ok(b.sides.b.spirit < max * 0.3);
    const p = BOSS_PLANS.devil;
    const [d0, d1, d2] = [0, 1, 2].map(i => unopposedDps(p, 120, i)) as [number, number, number];
    assert.ok(d0 >= 4 && d0 <= 5, `base ${d0}`);
    assert.ok(d0 < d1 && d1 < d2, `${d0} ${d1} ${d2}`);
  });

  it('every chapter has its own moves and at least two phases; training keeps the generic single move', () => {
    const ids = (['miso', 'rattle', 'moth', 'devil'] as ChapterId[]).map(c => Object.keys(BOSS_PLANS[c].moves).sort().join());
    assert.equal(new Set(ids).size, 4);
    for (const c of ['miso', 'rattle', 'moth', 'devil'] as const) assert.ok(BOSS_PLANS[c].phases.length >= 2);
    const t = planOf(trainingConfig('typo', 1));
    assert.equal(t.phases.length, 1);
    assert.equal(t.moves.damage?.chars, 30);
    assert.equal(botMoveView(begin(trainingConfig('cast', 1))), null, 'a quiet rival has no move');
  });
});

describe('no idle locks: the final seal flies while its caster keeps playing', () => {
  it('after typing the seal the caster gets an ordinary hand, can cast during the flight, and wins only on arrival', () => {
    let b = begin(storyConfig('miso', 51));
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 }), 0.1);
    assert.equal(b.sides.a.stage, 'final');
    b = typeText(b, chapterById('miso').finalSeal);
    assert.ok(sealInFlight(b, 'a'));
    assert.equal(b.sides.a.stage, 'choose');
    assert.equal(b.sides.a.hand.length, 3);
    assert.equal(canLaunchOrdinary(b, 'a'), true);
    b = apply(b, { side: 'a', t: 'choose', n: 1 });
    assert.equal(b.sides.a.stage, 'cast');
    b = typeText(b, b.sides.a.task?.text.slice(0, 2) ?? '');
    assert.equal(b.sides.a.task?.typed.length, 2, 'typing works while the seal flies');
    b = run(b, 2.6);
    assert.equal(b.phase, 'playing');
    b = run(b, 0.3);
    assert.equal(b.phase, 'won');
  });

  it('a countered seal is queued: the card being typed is kept and the seal reopens right after it', () => {
    let b = begin(storyConfig('miso', 51));
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 }), 0.1);
    b = typeText(b, chapterById('miso').finalSeal);
    b = cast(b, 'lantern-ward');
    b = typeText(b, 'lantern');
    b = forcePacket(edit(b, d => { d.lane = d.lane.filter(p => p.finisher); }), 'b', 'damage', 0.9, { damage: 6 });
    b = run(b, 1.5);
    assert.equal(events(b, 'final-countered').length, 1);
    assert.equal(sealInFlight(b, 'a'), null);
    assert.equal(b.sides.a.stage, 'cast', 'the current card is not thrown away');
    assert.equal(b.sides.a.task?.typed, 'lantern');
    b = typeText(b, ' ward');
    assert.equal(b.sides.a.stage, 'final', 'the seal reopens after the card');
    b = run(typeText(b, chapterById('miso').finalSeal), 3);
    assert.equal(b.phase, 'won');
  });

  it('the ward-broken rival stops starting new moves, but packets it already launched still land', () => {
    let b = begin(storyConfig('devil', 3));
    b = run(b, 1.85);
    assert.equal(b.lane.filter(p => p.from === 'b').length, 1);
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 }), 0.1);
    assert.equal(b.sides.b.wardBroken, true);
    assert.equal(botMoveView(b), null);
    const sp = b.sides.a.spirit;
    b = run(b, 3);
    assert.equal(b.sides.a.spirit, sp - 12);
  });

  it('pendingLethal is advisory: it names the killing packet and never blocks input', () => {
    let b = edit(begin(storyConfig('devil', 3)), d => { d.sides.a.spirit = 10; });
    b = forcePacket(b, 'b', 'damage', 0.5, { damage: 12 });
    const l = pendingLethal(b, 'a');
    assert.ok(l && !l.finisher && l.damage === 12 && Math.abs(l.secondsLeft - 1.4) < 1e-6);
    const typed = apply(b, { side: 'a', t: 'choose', n: 1 });
    assert.notEqual(typed, b, 'the player can still choose');
    assert.equal(run(typed, 1.3).phase, 'playing');
    assert.equal(run(typed, 1.5).phase, 'lost', 'the result happens at impact');
  });
});

describe('duel: launched packets, counters and recasts still resolve (the broken-side lockout is in engine-duel-broken)', () => {
  it('the living winner keeps a normal hand while its own seal flies, and canLaunchOrdinary stays true for it', () => {
    let b = breakWard(duel(), 'a');
    assert.equal(b.sides.b.stage, 'final');
    b = typeText(b, SEAL, 'b');
    assert.ok(sealInFlight(b, 'b'));
    assert.equal(b.sides.b.stage, 'choose');
    assert.equal(canLaunchOrdinary(b, 'b'), true);
    assert.equal(canLaunchOrdinary(b, 'a'), false);
    b = apply(b, { side: 'b', t: 'choose', n: 1 });
    assert.equal(b.sides.b.stage, 'cast');
  });

  it('a packet the broken side launched BEFORE its break can counter the winner seal; the winner recasts and wins', () => {
    let b = duel();
    b = forcePacket(b, 'a', 'damage', 0.6, { damage: 8 }); // already flying when a's ward breaks
    b = breakWard(b, 'a');
    b = typeText(b, SEAL, 'b');
    b = run(b, 2);
    assert.equal(events(b, 'final-countered').length, 1);
    assert.equal(b.sides.b.stage, 'final');
    b = run(b, 1.5); // the rest of the packet lands
    b = run(typeText(b, SEAL, 'b'), 3);
    assert.equal(b.phase, 'won');
    assert.equal(b.result?.winner, 'b');
  });

  it('both wards broken: both sides get the seal; equal seals cancel and both recast; deterministic', () => {
    const go = () => {
      let b = duel(9);
      b = run(forcePacket(forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 }), 'b', 'damage', 0.005, { damage: 9999 }), 0.1);
      return b;
    };
    let b = go();
    assert.equal(b.sides.a.stage, 'final');
    assert.equal(b.sides.b.stage, 'final');
    assert.equal(JSON.stringify(go()), JSON.stringify(b));
    b = typeText(typeText(b, SEAL, 'a'), SEAL, 'b');
    b = run(b, 2);
    assert.equal(events(b, 'final-countered').length, 2);
    b = run(typeText(b, SEAL, 'a'), 3);
    assert.equal(b.result?.winner, 'a');
  });
});

describe('UI contract fields', () => {
  it('cast packets carry cardId and stars; launch and impact events carry packetId and cardId; heal reports its amount', () => {
    let b = edit(begin(storyConfig('miso', 5)), d => { d.sides.a.spirit = 80; });
    b = cast(b, 'lantern-ward');
    b = typeText(b, 'lantern ward');
    const p = b.lane.find(x => x.from === 'a');
    assert.equal(p?.cardId, 'lantern-ward');
    assert.ok(typeof p?.stars === 'number');
    const l = events(b, 'launch').find(e => e.side === 'a');
    assert.equal(l?.packetId, p?.id);
    assert.equal(l?.cardId, 'lantern-ward');
    assert.ok((events(b, 'heal')[0]?.amount ?? 0) > 0);
    b = run(b, 3);
    const imp = events(b, 'impact').find(e => e.side === 'a');
    assert.equal(imp?.packetId, p?.id);
  });

  it('effectivePace: recent standard-word pace and accuracy over battle time, separate from the lifetime nominal pace', () => {
    let b = cast(begin(storyConfig('miso', 5)), 'lantern-ward');
    // 12 correct keys at 0.2 s each (60 WPM)
    for (const ch of 'lantern ward') { b = run(b, 0.2); b = press(b, ch); }
    const v = effectivePace(b, 'a');
    assert.equal(v.keys, 12);
    assert.ok(Math.abs(v.wpm - 12 / 5 / (b.time / 60)) < 1e-6, `${v.wpm}`);
    assert.equal(v.accuracy, 100);
    assert.ok(v.nominalWpm > 0);
    b = run(b, 12);
    assert.equal(effectivePace(b, 'a').wpm, 0, 'idle time counts in the window');
    assert.equal(effectivePace(createBattle(storyConfig('miso', 1)), 'a').wpm, 0);
  });
});

describe('practice keeps the chapter moves at the chosen pace', () => {
  it('practice at 60 WPM types at 5 characters a second with the chapter plan', () => {
    let b = sturdy(begin(practiceConfig('devil', 5, 60)));
    b = run(b, 1);
    assert.ok(Math.abs((botMoveView(b)?.typed ?? 0) - 5) < 1e-6);
    assert.deepEqual(b.config.boss, BOSS_PLANS.devil);
    assert.equal(step(b, 0), b);
  });
});
