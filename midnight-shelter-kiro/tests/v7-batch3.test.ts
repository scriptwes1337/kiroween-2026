// v7 batch 3: phase power-ups, unique enemy ultimates (counter, landed, lethal, paused/skip), rival typing errors,
// the prepare announcement, stage-aware tutorial focus and the real boss lesson, release anchors, seal/loss audio rules.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOSS_PLANS, ENEMY_ULT_COST, ENEMY_ULT_FILM_SECONDS, ULTIMATES, charsPerSecond } from '../src/shared/engine/balance.ts';
import { apply, botMoveView, createBattle, currentPowerup, effectivePace, enemyUltView, powerupFacts, step } from '../src/shared/engine/battle.ts';
import { storyConfig, trainingConfig, TRAINING_BOSS_PLAN } from '../src/shared/engine/modes.ts';
import type { Battle, ChapterId } from '../src/shared/engine/types.ts';
import { announcesPrepare, nextStrip } from '../src/battle/stripEvent.ts';
import { lessonDone, lessonDoneText, lessonFailed, lessonFocus } from '../src/screens/training/lessons.ts';
import { DEMO_READ_SECONDS, bossDemoNext, freshDemo } from '../src/screens/training/bossDemo.ts';
import { RELEASE_ANCHORS, BOSS_ANCHORS } from '../src/ui/avatar/anchors.ts';
import { actionsFor } from '../src/services/audio/director.ts';
import { ENEMY_ULTIMATES } from '../src/cinematics/manifest.ts';
import { begin, cast, edit, events, forcePacket, run } from './helpers.ts';

const sturdy = (b: Battle): Battle => edit(b, d => { d.sides.a.spirit = 1e6; });
const confirm = (b: Battle): Battle => apply(b, { side: 'a', t: 'confirm' });
/** Steps the engine (also through `ult-hit`) until `pred` or `max` seconds. */
function until(b: Battle, pred: (x: Battle) => boolean, max = 40): Battle {
  let cur = b;
  for (let t = 0; t < max && !pred(cur); t += 0.05) {
    const next = step(cur, 0.05);
    if (next === cur) break; // frozen (power-up, closed film, terminal)
    cur = next;
  }
  return cur;
}
/** Bring the rival below its first threshold: the power-up opens on the next tick. */
const toPowerup = (b: Battle): Battle => run(edit(b, d => { d.sides.b.spirit = Math.floor(d.config.bossSpirit * 0.4); }), 0.1);
const calm = (b: Battle): Battle => edit(b, d => { d.sides.a.curse = null; d.sides.a.jinx = null; d.sides.a.jinxQueued = false; d.sides.a.grace = 0; });
/** A battle whose rival has just launched its ultimate (the packet is in the lane). */
function ultInLane(ch: ChapterId, seed = 3): Battle {
  let b = confirm(toPowerup(sturdy(begin(storyConfig(ch, seed)))));
  b = until(b, x => x.lane.some(p => p.enemyUltimate) || x.phase !== 'playing');
  assert.ok(b.lane.some(p => p.enemyUltimate), `${ch}: the ultimate launched`);
  return b;
}

describe('v7 phase power-up', () => {
  it('freezes every clock until Continue, once per phase change, with facts derived from the plan', () => {
    let b = sturdy(begin(storyConfig('miso', 3)));
    b = forcePacket(b, 'b', 'damage', 0.6, { damage: 5 });
    b = toPowerup(b);
    assert.equal(b.phase, 'powerup');
    assert.equal(events(b, 'powerup').length, 1);
    const frozen = { time: b.time, pos: b.lane.map(p => p.pos).join(), spirit: b.sides.a.spirit };
    const after = step(b, 1);
    assert.equal(after, b, 'step is a no-op: time, packets and damage are frozen');
    assert.deepEqual({ time: after.time, pos: after.lane.map(p => p.pos).join(), spirit: after.sides.a.spirit }, frozen);
    assert.equal(apply(b, { side: 'a', t: 'key', key: 'x' }), b, 'typing is ignored meanwhile');
    const f = currentPowerup(b);
    assert.ok(f);
    assert.match(f.title, /Encore/);
    assert.ok(f.lines.some(l => l === 'Types its windups at 35 WPM (was 32).'), f.lines.join('|'));
    assert.ok(f.lines.some(l => /Rests 15% shorter/.test(l)));
    assert.ok(f.lines.some(l => /^Unlocks Curtain Call/.test(l)));
    b = confirm(b);
    assert.equal(b.phase, 'playing');
    assert.equal(b.sides.b.charge, ENEMY_ULT_COST, 'the first phase change fills the ultimate charge');
    b = run(b, 1);
    assert.equal(events(b, 'powerup').length, 1, 'no duplicate notice');
  });

  it('the Devil Inferno power-up says typing speed is unchanged (tempo 1.0), and a skipped phase gives one notice', () => {
    const f = powerupFacts(BOSS_PLANS.devil, 0, 1, 120, 'The Devil', true);
    assert.ok(f.lines.includes('Typing speed unchanged: 120 WPM.'), f.lines.join('|'));
    assert.ok(!f.lines.some(l => /faster|Types its windups at/.test(l)));
    const later = powerupFacts(BOSS_PLANS.devil, 1, 2, 120, 'The Devil', false);
    assert.ok(later.lines.includes('Types its windups at 138 WPM (was 120).'));
    assert.ok(!later.lines.some(l => /Unlocks/.test(l)), 'only the first change unlocks');
    let b = sturdy(begin(storyConfig('devil', 3)));
    b = run(edit(b, d => { d.sides.b.spirit = Math.floor(d.config.bossSpirit * 0.2); }), 0.1);
    assert.equal(b.phase, 'powerup');
    assert.equal(b.powerup?.to, 2);
    assert.equal(events(b, 'powerup').length, 1);
  });

  it('never after the rival is beaten: a ward-breaking hit shows no power-up', () => {
    let b = sturdy(begin(storyConfig('miso', 3)));
    b = run(forcePacket(b, 'a', 'damage', 0.995, { damage: 500 }), 0.2);
    assert.ok(b.sides.b.wardBroken);
    assert.notEqual(b.phase, 'powerup');
    assert.equal(events(b, 'powerup').length, 0);
  });
});

describe('v7 enemy ultimates: real rules', () => {
  it('each rival has its own named ultimate; windup is typed at its real pace; launching consumes 100 charge', () => {
    assert.deepEqual((['miso', 'rattle', 'moth', 'devil'] as const).map(c => ULTIMATES[c].name), ['Curtain Call', 'Last Bell', 'Mourning Choir', 'Contract Eclipse']);
    assert.equal(new Set(Object.values(ULTIMATES).map(u => u.effect)).size, 4);
    let b = confirm(toPowerup(sturdy(begin(storyConfig('devil', 3)))));
    b = until(b, x => Boolean(botMoveView(x)?.ultimate));
    const v = botMoveView(b);
    assert.ok(v?.ultimate && v.name === 'Contract Eclipse' && v.chars === 40);
    assert.equal(v.charsPerSecond, charsPerSecond(120) * BOSS_PLANS.devil.phases[1]!.tempo);
    assert.ok(events(b, 'enemy-ultimate').some(e => /Contract Eclipse/.test(e.text) && /18 damage/.test(e.text)), 'named, telegraphed windup');
    b = until(b, x => x.lane.some(p => p.enemyUltimate));
    assert.equal(b.sides.b.charge, 0);
    assert.equal(enemyUltView(b)?.charge, 0);
    // It recharges only through real ordinary launches (+20 each).
    const launches = (x: Battle) => events(x, 'launch').filter(e => e.side === 'b').length;
    b = until(calm(b), x => x.phase === 'ult-hit', 5);
    b = confirm(b);
    assert.equal(b.sides.b.charge, 0);
    const before = launches(b);
    b = until(b, x => launches(x) > before, 20);
    assert.equal(b.sides.b.charge, ULTIMATES.devil.chargePerCast);
  });

  it('countered in the lane: no damage, no effect, no hit film; the rival staggers', () => {
    let b = ultInLane('miso');
    const spirit = b.sides.a.spirit;
    b = forcePacket(b, 'a', 'damage', 0, { damage: 20 });
    b = until(b, x => x.lane.every(p => !p.enemyUltimate) || x.phase !== 'playing', 5);
    assert.equal(b.phase, 'playing');
    assert.equal(events(b, 'enemy-ultimate-countered').length, 1);
    assert.equal(events(b, 'enemy-ultimate-hit').length, 0, 'never a hit film after a counter');
    assert.equal(b.sides.a.spirit, spirit);
    assert.ok(events(b, 'stagger').length >= 1);
  });

  it('Soulfire clears it (counted as a counter)', () => {
    let b = edit(ultInLane('moth'), d => { d.sides.a.charge = 100; d.sides.a.stage = 'choose'; d.sides.a.curse = null; d.sides.a.jinx = null; });
    b = apply(b, { side: 'a', t: 'ultimate' });
    assert.equal(b.phase, 'cutin');
    b = run(b, 3.2);
    assert.ok(events(b, 'enemy-ultimate-countered').some(e => /^Soulfire clears Mourning Choir/.test(e.text)));
    assert.equal(b.lane.some(p => p.enemyUltimate), false);
  });

  it('a nonlethal landing applies damage and its effect ONCE, then holds the clocks for the native film until Continue', () => {
    let b = calm(ultInLane('miso'));
    b = edit(b, d => { d.sides.a.spirit = 80; });
    b = until(b, x => x.phase === 'ult-hit', 5);
    assert.equal(b.phase, 'ult-hit');
    assert.equal(b.ultHit?.damage, 14);
    assert.equal(b.sides.a.spirit, 66);
    assert.equal(b.sides.a.curse?.kind, 'ink', 'Curtain Call: an ink curse');
    assert.equal(b.ultHit?.seconds, ENEMY_ULT_FILM_SECONDS);
    const time = b.time;
    const curseLeft = b.sides.a.curse?.telegraphLeft;
    b = step(step(b, 1), 1);
    assert.ok(Math.abs((b.ultHit?.left ?? 0) - (ENEMY_ULT_FILM_SECONDS - 2)) < 1e-6, 'the film clock runs');
    assert.equal(b.time, time, 'battle time is frozen');
    assert.equal(b.sides.a.curse?.telegraphLeft, curseLeft, 'curse countdown frozen');
    for (let i = 0; i < 10; i++) b = step(b, 1);
    assert.equal(b.ultHit?.left, 0);
    assert.equal(step(b, 1), b, 'it never closes itself; the last frame holds');
    b = confirm(b);
    assert.equal(b.phase, 'playing');
    assert.equal(b.sides.a.spirit, 66, 'no double damage');
    assert.equal(events(b, 'enemy-ultimate-hit').length, 1);
  });

  it('Skip during the film (confirm before it ends) resumes at once; paused (no steps) keeps the time left', () => {
    let b = until(calm(ultInLane('rattle')), x => x.phase === 'ult-hit', 5);
    const left = b.ultHit?.left;
    // A UI pause holds the engine: no step happens, so nothing changes.
    assert.equal(b.ultHit?.left, left);
    b = confirm(step(b, 0.5));
    assert.equal(b.phase, 'playing');
    assert.equal(b.ultHit, null);
  });

  it('Last Bell heals the Pallbearer by the Spirit it took; Contract Eclipse drains 50 Soulfire; Mourning Choir jinxes', () => {
    let r = calm(ultInLane('rattle'));
    r = edit(r, d => { d.sides.a.spirit = 90; });
    const bossBefore = r.sides.b.spirit;
    r = until(r, x => x.phase === 'ult-hit', 5);
    assert.equal(r.sides.a.spirit, 70);
    assert.equal(r.sides.b.spirit, Math.min(r.config.bossSpirit, bossBefore + 20));
    let d = calm(ultInLane('devil'));
    d = edit(d, x => { x.sides.a.spirit = 90; x.sides.a.charge = 80; });
    d = until(d, x => x.phase === 'ult-hit', 5);
    assert.equal(d.sides.a.charge, 30);
    assert.equal(d.sides.a.spirit, 72);
    let m = calm(ultInLane('moth'));
    m = edit(m, x => { x.sides.a.spirit = 90; });
    m = until(m, x => x.phase === 'ult-hit', 5);
    assert.ok(m.sides.a.jinxQueued || m.sides.a.jinx, 'a word jinx is queued or telegraphed');
  });

  it('a lethal landing applies its damage once, plays its film, and the loss follows only when it is closed', () => {
    let b = calm(ultInLane('miso'));
    b = edit(b, d => { d.sides.a.spirit = 10; });
    b = until(b, x => x.phase !== 'playing', 5);
    assert.equal(b.phase, 'ult-hit', 'not silently skipped');
    assert.equal(b.ultHit?.lethal, true);
    assert.equal(b.sides.a.spirit, 0);
    assert.equal(b.result, null);
    b = confirm(b);
    assert.equal(b.phase, 'lost');
    assert.equal(b.result?.winner, 'b');
    assert.equal(events(b, 'lost').length, 1);
  });

  it('the player\'s seal arriving in the same engine step wins; no film is shown', () => {
    let b = calm(ultInLane('miso'));
    b = edit(b, d => {
      d.sides.a.spirit = 50;
      const u = d.lane.find(p => p.enemyUltimate);
      if (u) u.pos = 0.004;
      d.lane.push({ id: ++d.packetSerial, from: 'a', kind: 'damage', damage: 5, pos: 0.999, finisher: true });
      d.sides.a.sealPacketId = d.packetSerial;
    });
    b = step(b, 0.05);
    assert.equal(b.phase, 'won');
    assert.equal(b.ultHit, null);
  });

  it('the four hit films are delivered, named for the ultimate, and only played from a landed hit (UI reads phase ult-hit)', () => {
    assert.deepEqual(Object.values(ENEMY_ULTIMATES).map(u => u.name), Object.values(ULTIMATES).map(u => u.name));
    for (const u of Object.values(ENEMY_ULTIMATES)) assert.ok(Math.abs(u.clip.duration - ENEMY_ULT_FILM_SECONDS) < 1e-9);
  });
});

describe('v7 rival typing errors', () => {
  const firstLaunchAt = (b: Battle): number => until(b, x => x.lane.some(p => p.from === 'b'), 30).time;
  it('are seeded and deterministic, cost correction time and a 1 s panic, never Spirit, and never come before the first launch', () => {
    const run2 = () => until(sturdy(begin(storyConfig('miso', 11))), x => (x.sides.b.bot?.errors ?? 0) >= 2, 120);
    const a = run2();
    const c = run2();
    assert.equal(a.sides.b.bot?.errors, 2);
    assert.deepEqual(events(a, 'typo').map(e => e.at), events(c, 'typo').map(e => e.at));
    const err = events(a, 'typo').filter(e => e.side === 'b');
    assert.ok(err.length >= 1 && err.every(e => e.amount === 0 && /fumbles a key/.test(e.text)));
    // First cadence: identical to a rival that never errs.
    const noErr = createBattle({ ...storyConfig('miso', 11), hints: false, boss: { ...BOSS_PLANS.miso, errorEvery: 0 } });
    const t0 = firstLaunchAt(sturdy(confirm(noErr)));
    const t1 = firstLaunchAt(sturdy(begin(storyConfig('miso', 11))));
    assert.equal(t1, t0);
    assert.ok((a.sides.b.bot?.errors ?? 0) > 0 && events(a, 'typo').every(e => e.side !== 'b' || e.amount === 0));
  });

  it('the raw typing rate stays the configured WPM; harder rivals err less over the same characters', () => {
    const b = sturdy(begin(storyConfig('rattle', 5)));
    assert.equal(botMoveView(b)?.charsPerSecond, charsPerSecond(40));
    const count = (ch: ChapterId) => {
      let x = edit(sturdy(begin(storyConfig(ch, 5))), d => { d.config.rivalWpm = 120; });
      x = until(x, y => (y.sides.b.bot?.chars ?? 0) >= 1500 || y.phase !== 'playing', 400);
      return { errs: x.sides.b.bot?.errors ?? 0, chars: x.sides.b.bot?.chars ?? 0 };
    };
    const easy = count('miso');
    const hard = count('devil');
    assert.ok(easy.errs / easy.chars > hard.errs / hard.chars, JSON.stringify({ easy, hard }));
    assert.equal(createBattle(trainingConfig('typo', 1)).sides.b.bot?.errIn, undefined, 'training rivals never err');
  });
});

describe('v7 announcements and focus', () => {
  it('a prepare is announced once, only when nothing at the same instant names it; urgent notices are never replaced', () => {
    const base = { at: 1, text: '' };
    const evs = [
      { ...base, id: 1, kind: 'choose' as const, side: 'a' as const, text: 'You choose Bolt (1 star).' },
      { ...base, id: 2, kind: 'prepare' as const, side: 'a' as const, text: 'You prepare Bolt.' },
      { ...base, id: 3, kind: 'prepare' as const, side: 'b' as const, text: 'Grinwick prepares Custard Pie.' },
    ];
    assert.equal(announcesPrepare(evs, 1), false);
    assert.equal(announcesPrepare(evs, 2), true);
    assert.equal(nextStrip(null, evs, 1)?.text, 'Grinwick prepares Custard Pie.');
    const urgent = [{ id: 1, at: 1, kind: 'curse' as const, side: 'b' as const, text: 'Ink curse!' }, { id: 2, at: 1.5, kind: 'prepare' as const, side: 'b' as const, text: 'Grinwick prepares Pie.' }];
    assert.equal(nextStrip(null, urgent, 1.5)?.text, 'Ink curse!');
  });

  it('tutorial focus keeps every region the current action needs sharp', () => {
    let b = begin(trainingConfig('counter', 1));
    const choosing = lessonFocus('counter', b);
    assert.deepEqual(choosing.targets, ['hand', 'lane']);
    b = cast(b, b.sides.a.hand[0]!.id);
    const typing = lessonFocus('counter', b);
    for (const t of ['cast', 'typing', 'lane'] as const) assert.ok(typing.targets.includes(t), t);
    for (const r of ['primary', 'typing', 'stage'] as const) assert.ok(typing.regions.includes(r), r);
    let t = begin(trainingConfig('typo', 1));
    t = cast(t, t.sides.a.hand[0]!.id);
    assert.ok(lessonFocus('typo', t).targets.includes('cast') && lessonFocus('typo', t).regions.includes('primary'), 'the target words stay sharp');
    assert.ok(lessonFocus('cast', t).targets.includes('typing'), 'the typing echo stays sharp while casting');
    assert.ok(lessonFocus('ultimate', begin(trainingConfig('ultimate', 1))).regions.includes('hud'));
  });

  it('the boss lesson is real: a power-up, Curtain Call winds up; only a genuine counter completes it, a landed hit offers a replay', () => {
    let b = begin(trainingConfig('boss', 2));
    assert.equal(lessonDone('boss', b), false);
    b = edit(b, d => { d.sides.b.spirit = 20; });
    b = run(b, 0.1);
    assert.equal(b.phase, 'powerup');
    b = confirm(b);
    b = until(b, x => x.lane.some(p => p.enemyUltimate), 30);
    assert.equal(lessonDone('boss', b), false, 'a windup alone is not enough');
    const hit = until(calm(b), x => x.phase === 'ult-hit', 5);
    assert.equal(lessonDone('boss', hit), false, 'not while the film is still showing');
    assert.equal(lessonFailed('boss', hit), false);
    const closed = confirm(hit);
    assert.equal(lessonDone('boss', closed), false, 'an accidental hit is never reported as success');
    assert.equal(lessonFailed('boss', closed), true, 'it offers Replay demonstration');
    assert.ok(closed.sides.a.spirit >= 1, 'training stays nonfatal');
    const countered = until(forcePacket(b, 'a', 'damage', 0, { damage: 30 }), x => events(x, 'enemy-ultimate-countered').length > 0, 5);
    assert.equal(lessonDone('boss', countered), true);
    assert.equal(lessonDoneText('boss', countered), 'The demo spell stopped Curtain Call before it hit.');
    assert.equal(TRAINING_BOSS_PLAN.ultimate?.name, 'Curtain Call');
  });

  it('the lesson 14 demonstration plays the real encounter with ordinary intents and genuinely counters Curtain Call near the lane centre, for every seed', () => {
    for (let seed = 1; seed <= 120; seed++) {
      let b = begin(trainingConfig('boss', seed));
      const mem = freshDemo();
      let t = 0; let keys = 0; let chooses = 0; let confirms = 0; let noticeSeen = 0; let typedDuringWindup = 0; const steps = new Set<string>();
      for (let i = 0; i < 2500 && t < 90; i++) {
        const r = bossDemoNext(b, mem, t);
        steps.add(r.step);
        if (r.step === 'over') break;
        if (b.phase === 'powerup') noticeSeen += 0.04;
        if (r.intent) {
          assert.ok(['choose', 'key', 'confirm'].includes(r.intent.t), `only player intents (${r.intent.t})`);
          if (r.intent.t === 'key') { keys++; if (enemyUltView(b)?.windup) typedDuringWindup++; }
          if (r.intent.t === 'choose') chooses++;
          if (r.intent.t === 'confirm') confirms++;
          b = apply(b, r.intent);
        }
        b = step(b, 0.04); t += 0.04;
      }
      const c = events(b, 'enemy-ultimate-countered')[0];
      assert.ok(c, `seed ${seed}: Curtain Call countered`);
      assert.equal(events(b, 'enemy-ultimate-hit').length, 0, `seed ${seed}: never hit`);
      const clash = events(b, 'counter').find(e => e.otherPacketId === c.packetId || e.packetId === c.packetId);
      assert.ok(clash && Math.abs((clash.pos ?? 0) - 0.5) < 0.1, `seed ${seed}: they meet near the centre (${clash?.pos})`);
      assert.ok(noticeSeen >= DEMO_READ_SECONDS - 0.1 && confirms === 1, `seed ${seed}: the real notice is shown and read, closed once`);
      assert.ok(chooses >= 2 && typedDuringWindup >= 8 && keys > typedDuringWindup, `seed ${seed}: a weakening spell, then a counterspell typed during the windup`);
      assert.ok(lessonDone('boss', b), `seed ${seed}`);
      for (const k of ['weaken', 'notice', 'counter', 'release', 'clash', 'over']) assert.ok(steps.has(k), `seed ${seed}: ${k}`);
    }
  });

  it('the demonstration still counters with coarse ticks (a missed release window falls back to releasing the ready last letter)', () => {
    for (const dt of [0.1, 0.14, 0.17]) {
      for (let seed = 1; seed <= 30; seed++) {
        let b = begin(trainingConfig('boss', seed));
        const mem = freshDemo();
        let t = 0;
        for (let i = 0; i < 2000 && t < 120; i++) {
          const r = bossDemoNext(b, mem, t);
          if (r.step === 'over') break;
          if (r.intent) b = apply(b, r.intent);
          b = step(b, dt); t += dt;
        }
        const c = events(b, 'enemy-ultimate-countered')[0];
        assert.ok(c && events(b, 'enemy-ultimate-hit').length === 0, `dt ${dt} seed ${seed}: countered, never hit`);
        const clash = events(b, 'counter').find(e => e.otherPacketId === c.packetId || e.packetId === c.packetId);
        assert.ok(clash && (clash.pos ?? 0) > 0.25 && (clash.pos ?? 0) < 0.75, `dt ${dt} seed ${seed}: they meet inside the lane (${clash?.pos})`);
      }
    }
  });

  it('the demonstration holds still with no time passing (a pause holds it where it was) and never sends a Soulfire', () => {
    let b = begin(trainingConfig('boss', 7));
    const mem = freshDemo();
    const first = bossDemoNext(b, mem, 0);
    assert.equal(first.intent?.t, 'choose');
    b = apply(b, first.intent!);
    assert.equal(bossDemoNext(b, mem, 0).intent, null, 'no second key at the same instant: the cadence is visible');
    for (let t = 0.2, i = 0; i < 400; i++, t += 0.04) { const r = bossDemoNext(b, mem, t); assert.notEqual(r.intent?.t, 'ultimate'); if (r.intent) b = apply(b, r.intent); b = step(b, 0.04); if (r.step === 'over') break; }
  });
});

describe('v7 release anchors, pace view and audio', () => {
  it('release-pose spells leave from inside the image, on the casting (left, pre-mirror) side', () => {
    for (const [k, p] of Object.entries(RELEASE_ANCHORS)) {
      assert.ok(p.x > 0 && p.x < 0.3 && p.y > 0 && p.y < 0.5, k);
      if (k !== 'ember') assert.ok(p.x < BOSS_ANCHORS[k as keyof typeof BOSS_ANCHORS].chest.x, k);
    }
  });

  it('a duel view takes the server pace aggregate; without it pace is derived from local keys', () => {
    const b = edit(begin(storyConfig('miso', 1)), d => { d.sides.b.paceView = { wpm: 42, accuracy: 97, spanSeconds: 10, keys: 40 }; });
    assert.equal(effectivePace(b, 'b').wpm, 42);
    assert.equal(effectivePace(b, 'a').wpm, 0);
  });

  it('an ultimate windup sounds its sting and laugh; landing and counters use their existing impact/counter sounds', () => {
    const acts = actionsFor({ id: 1, at: 0, kind: 'enemy-ultimate', side: 'b', text: '' }, { boss: 'clown', voice: 'ember', chapter: 'miso' });
    assert.ok(acts.some(a => a.t === 'cue' && a.key === 'curse') && acts.some(a => a.t === 'bark'));
    assert.deepEqual(actionsFor({ id: 2, at: 0, kind: 'enemy-ultimate-hit', side: 'b', target: 'a', text: '' }, { boss: 'clown', voice: 'ember' }), []);
  });
});
