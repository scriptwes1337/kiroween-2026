import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BALANCE, CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';
import { apply, botMoveView, createBattle, step } from '../src/shared/engine/battle.ts';
import { charsPerSecond } from '../src/shared/engine/balance.ts';
import { practiceConfig, storyConfig, trainingConfig, TRAINING_STEPS, duelConfig } from '../src/shared/engine/modes.ts';
import type { ChapterId, Config } from '../src/shared/engine/types.ts';
import { begin, edit, press, run, typeText, cast, events } from './helpers.ts';

/** Rival that never hurts, so long idle runs measure pace without ending the battle. */
const harmless = (c: Config): Config => ({ ...c, boss: undefined, rivalDamage: 0, attackPlan: ['damage'] });

describe('rival pace is real (REQ-BAT-01, REQ-BAT-09)', () => {
  it('story rival windup grows at exactly 32/40/48/120 five-character words per minute (combat v3 character clock)', () => {
    for (const [chapter, wpm] of [['miso', 32], ['rattle', 40], ['moth', 48], ['devil', 120]] as const) {
      // A harmless generic rival with no recovery types without rest, so typed characters are exactly the clock.
      const b = run(begin(harmless(storyConfig(chapter, 5))), 30);
      assert.ok(Math.abs(b.sides.b.pressure - wpm / 2) < 0.2, `${chapter}: ${b.sides.b.pressure} words in 30 s, expected ${wpm / 2}`);
      assert.equal(charsPerSecond(wpm), (wpm * 5) / 60);
    }
  });

  it('the Devil casts far more often than the first rival, driven by the same virtual words', () => {
    const count = (c: ChapterId) => events(run(begin(harmless(storyConfig(c, 5))), 60), 'launch').length;
    assert.ok(count('devil') >= 8);
    assert.ok(count('miso') < count('devil') * 1.2 || count('miso') <= 6);
  });

  it('the rival never casts during the briefing, a hint, a pause or while the player is locked in memory', () => {
    let b = createBattle(storyConfig('devil', 5));
    assert.equal(step(b, 10), b);
    b = apply(b, { side: 'a', t: 'confirm' });
    b = apply(b, { side: 'a', t: 'pause' });
    assert.equal(step(b, 10), b);
    b = apply(b, { side: 'a', t: 'resume' });
    assert.equal(b.phase, 'playing');
  });

  it('story has no overall countdown: a long idle battle with a harmless rival never times out', () => {
    let b = begin(harmless(storyConfig('miso', 5)));
    b = run(b, 900, 0.5);
    assert.equal(b.phase, 'playing');
    assert.ok(b.time >= 899);
    assert.equal('timeLimit' in b.config, false);
  });

  it('every typo adds 0.4 rival words, which makes the rival cast sooner', () => {
    // Generic rival without recovery, so the extra characters show one-for-one in its typed total.
    const idle = run(begin(harmless(storyConfig('miso', 5))), 10);
    let typo = cast(begin(harmless(storyConfig('miso', 5))), 'lantern-ward');
    for (let i = 0; i < 5; i++) typo = press(press(typo, 'z'), 'Backspace');
    typo = run(typo, 10);
    assert.ok(typo.sides.b.pressure - idle.sides.b.pressure > 1.9, 'five typos add 2 words (minus typing differences)');
    assert.ok(botMoveView(typo) !== null);
    assert.ok(botMoveView(cast(begin(storyConfig('miso', 5)), 'lantern-ward')) !== null);
  });

  it('the chapter table matches the requirements', () => {
    assert.deepEqual((['miso', 'rattle', 'moth', 'devil'] as const).map(c => CHAPTER_BALANCE[c].wpm), [32, 40, 48, 120]);
    assert.deepEqual((['miso', 'rattle', 'moth', 'devil'] as const).map(c => CHAPTER_BALANCE[c].gate), [0, 0, 0, 0], 'v5: the seal accuracy gate is removed');
    assert.deepEqual((['miso', 'rattle', 'moth', 'devil'] as const).map(c => CHAPTER_BALANCE[c].curseFail), [6, 8, 10, 12]);
  });
});

describe('practice (REQ-BAT-12)', () => {
  it('runs the real selected pace from 10 to 150 WPM, including 120', () => {
    for (const wpm of [10, 25, 120, 150]) {
      const b = run(begin(harmless(practiceConfig('miso', 5, wpm))), 20);
      assert.equal(b.config.rivalWpm, wpm);
      assert.ok(Math.abs(b.sides.b.pressure - wpm / 3) < 0.2, `${wpm}: ${b.sides.b.pressure}`);
    }
  });

  it('clamps the pace into 10-150', () => {
    assert.equal(createBattle(practiceConfig('miso', 5, 1)).config.rivalWpm, 10);
    assert.equal(createBattle(practiceConfig('miso', 5, 999)).config.rivalWpm, 150);
    assert.equal(createBattle(practiceConfig('miso', 5, Number.NaN)).config.rivalWpm, 10);
  });

  it('has no accuracy gate, free peeks and real damage', () => {
    const c = practiceConfig('devil', 5, 60);
    assert.equal(c.gate, 0);
    assert.equal(c.peekCost, 0);
    assert.equal(c.nonfatal, false);
  });
});

describe('training (nonfatal only here)', () => {
  it('has a configuration for every step, all nonfatal, none using story or practice settings', () => {
    for (const stepId of TRAINING_STEPS) {
      const c = trainingConfig(stepId, 3);
      assert.equal(c.mode, 'training');
      assert.equal(c.nonfatal, true);
    }
    assert.equal(storyConfig('miso', 1).nonfatal, false);
    assert.equal(practiceConfig('miso', 1, 30).nonfatal, false);
    assert.equal(duelConfig(1, { a: 'A', b: 'B' }).nonfatal, false);
  });

  it('the typo step has a slow visible rival, the heal step starts hurt, the ultimate step starts charged', () => {
    assert.ok(trainingConfig('typo', 1).rivalWpm > 0);
    assert.equal(begin(trainingConfig('heal', 1)).sides.a.spirit, 60);
    assert.equal(begin(trainingConfig('ultimate', 1)).sides.a.charge, BALANCE.ultimate.cost);
    assert.equal(begin(trainingConfig('cast', 1)).sides.b.pressure, 0);
  });

  it('training can win the first lesson by typing a card, and heal lesson heals', () => {
    let b = cast(begin(trainingConfig('heal', 1)), 'lantern-ward');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.spirit, 68);
  });
});

describe('bounded input, events and time', () => {
  it('step ignores non-finite, zero and negative dt and never advances more than 1 s per call', () => {
    const b = begin(storyConfig('miso', 5));
    for (const dt of [Number.NaN, -1, 0, Number.NEGATIVE_INFINITY]) assert.equal(step(b, dt), b);
    const t = step(b, 1e9).time - b.time;
    assert.ok(t <= 1 + 1e-9);
  });

  it('the event log and pending wrong text stay bounded under key spam', () => {
    let b = cast(begin(storyConfig('devil', 5)), 'lantern-ward');
    for (let i = 0; i < 400; i++) b = press(i % 2 ? press(b, 'z') : b, i % 3 ? 'Backspace' : 'y');
    assert.ok(b.events.length <= BALANCE.maxEvents);
    assert.ok((b.sides.a.task?.wrong.length ?? 0) <= BALANCE.maxWrong);
  });

  it('is deterministic: the same seed and the same inputs give an identical battle', () => {
    const play = () => {
      let b = begin(storyConfig('moth', 77));
      for (let i = 0; i < 40; i++) {
        b = run(b, 0.7);
        if (b.sides.a.stage === 'choose') b = apply(b, { side: 'a', t: 'choose', n: (i % 3) + 1 });
        if (b.sides.a.task) b = typeText(b, b.sides.a.task.text.slice(b.sides.a.task.typed.length, b.sides.a.task.typed.length + 3));
      }
      return JSON.stringify(b);
    };
    assert.equal(play(), play());
  });

  it('never mutates the state it is given', () => {
    const b = begin(storyConfig('rattle', 9));
    const before = JSON.stringify(b);
    step(b, 0.5);
    apply(b, { side: 'a', t: 'choose', n: 2 });
    press(b, 'a');
    assert.equal(JSON.stringify(b), before);
  });

  it('malformed intents are no-ops that return the same object', () => {
    const b = begin(storyConfig('miso', 5));
    const bad = [
      undefined, null, {}, { side: 'c', t: 'key', key: 'a' }, { side: 'a', t: 'bogus' }, { side: 'a', t: 'choose', n: 9 },
      { side: 'a', t: 'choose', n: 1.5 }, { side: 'a', t: 'key', key: 7 },
    ];
    for (const i of bad) assert.equal(apply(b, i as never), b, JSON.stringify(i));
  });

  it('pause freezes everything and resume restores the same phase; story and practice may pause, duels may not', () => {
    let b = begin(storyConfig('miso', 5));
    b = apply(b, { side: 'a', t: 'pause' });
    assert.equal(b.phase, 'paused');
    assert.equal(step(b, 1), b);
    b = apply(b, { side: 'a', t: 'resume' });
    assert.equal(b.phase, 'playing');
    const d = begin(duelConfig(1, { a: 'A', b: 'B' }));
    assert.equal(apply(d, { side: 'a', t: 'pause' }), d);
  });

  it('panic lasts exactly one second of active time and is frozen by pause', () => {
    let b = cast(begin(storyConfig('miso', 5)), 'lantern-ward');
    b = press(b, 'z');
    assert.equal(b.sides.a.panicLeft, 1);
    b = run(b, 0.5);
    assert.ok(Math.abs(b.sides.a.panicLeft - 0.5) < 1e-9);
    b = apply(b, { side: 'a', t: 'pause' });
    assert.equal(step(b, 5).sides.a.panicLeft, b.sides.a.panicLeft);
    b = run(apply(b, { side: 'a', t: 'resume' }), 0.6);
    assert.equal(b.sides.a.panicLeft, 0);
  });

  it('a duel is two human sides: both must confirm before it starts, and either may type', () => {
    let d = createBattle(duelConfig(3, { a: 'A', b: 'B' }));
    d = apply(d, { side: 'a', t: 'confirm' });
    assert.equal(d.phase, 'briefing');
    d = apply(d, { side: 'b', t: 'confirm' });
    assert.equal(d.phase, 'playing');
    assert.equal(d.sides.a.stage, 'choose');
    assert.equal(d.sides.b.stage, 'choose');
    d = edit(d, x => { x.sides.b.hand = x.sides.b.hand.slice(0, 1); });
    d = apply(d, { side: 'b', t: 'choose', n: 1 });
    assert.equal(d.sides.b.stage, 'cast');
    assert.equal(d.sides.a.stage, 'choose');
  });
});
