// Full-battle simulations with a SOFTWARE CONTROLLER (tests/controller.ts). The controller types at a fixed WPM
// with seeded mistakes and a reaction delay. Results describe game balance in the engine, not human ability:
// "wins at 60 WPM" means "the controller wins", not "a person typing 60 WPM will". Seeds are fixed and the sample
// is small, so this is bounded sampling, not proof.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { accuracyOf } from '../src/shared/engine/battle.ts';
import { practiceConfig, storyConfig, trainingConfig } from '../src/shared/engine/modes.ts';
import type { ChapterId } from '../src/shared/engine/types.ts';
import { DEFAULT_SKILL, play } from './controller.ts';
import { begin } from './helpers.ts';

const SEEDS = [1, 2, 3, 4, 5];
const skill = (wpm: number, accuracy = 0.99, seed = 1) => ({ ...DEFAULT_SKILL, wpm, accuracy, seed });

function outcomes(chapter: ChapterId, wpm: number, accuracy = 0.99) {
  return SEEDS.map(seed => play(begin(storyConfig(chapter, seed * 31), { hints: true }), skill(wpm, accuracy, seed), 500, 0.05));
}

describe('story simulations: all four chapters can be WON by the controller', () => {
  // Controller speeds chosen with margin above the minimum found in the balance sweep (see evidence).
  for (const [chapter, wpm] of [['miso', 40], ['rattle', 50], ['moth', 60], ['devil', 120]] as const) {
    it(`${chapter}: the ${wpm}-WPM controller wins every sampled seed through cards, curses, memory and the final seal`, () => {
      for (const r of outcomes(chapter, wpm)) {
        assert.equal(r.battle.phase, 'won', `${chapter} seed result ${r.battle.phase} after ${Math.round(r.seconds)}s`);
        assert.equal(r.battle.result?.winner, 'a');
        assert.equal(r.battle.sides.b.wardBroken, true, 'the ward broke before the seal');
        assert.ok(accuracyOf(r.battle, 'a') > 0, 'the run typed for real');
      }
    });
  }
});

describe('story simulations: all four chapters can be LOST', () => {
  for (const [chapter, wpm] of [['miso', 4], ['rattle', 8], ['moth', 15], ['devil', 40]] as const) {
    it(`${chapter}: the ${wpm}-WPM controller is defeated on every sampled seed`, () => {
      for (const r of outcomes(chapter, wpm)) {
        assert.equal(r.battle.phase, 'lost', `${chapter} ended ${r.battle.phase}`);
        assert.deepEqual(r.battle.result, { winner: 'b', reason: 'spirit' });
        assert.ok(r.battle.sides.a.spirit <= 0);
      }
    });
  }

  it('the Devil at 120 WPM is a real escalation: a 60-WPM controller has a clearly worse record than a 120-WPM one', () => {
    const slow = outcomes('devil', 60).filter(r => r.battle.phase === 'won');
    const fast = outcomes('devil', 120).filter(r => r.battle.phase === 'won');
    assert.equal(fast.length, SEEDS.length);
    const slowMean = slow.reduce((n, r) => n + r.seconds, 0) / Math.max(1, slow.length);
    const fastMean = fast.reduce((n, r) => n + r.seconds, 0) / fast.length;
    assert.ok(slow.length < SEEDS.length || slowMean > fastMean * 1.5, 'slower typing should lose sometimes or take far longer');
  });
});

describe('mistakes still cost in a played battle (v5: no seal accuracy gate)', () => {
  it('a fast but sloppy controller (85% key accuracy) pays for its typos: less Spirit left and a longer fight than a clean one', () => {
    for (const seed of SEEDS) {
      const sloppy = play(begin(storyConfig('moth', seed * 31), { hints: true }), skill(80, 0.85, seed), 300, 0.05);
      const clean = play(begin(storyConfig('moth', seed * 31), { hints: true }), skill(80, 0.99, seed), 300, 0.05);
      assert.ok(sloppy.battle.sides.a.ledger.mistakes > clean.battle.sides.a.ledger.mistakes * 3, `seed ${seed}`);
      const cost = (r: typeof sloppy) => (r.battle.phase === 'won' ? 0 : 1000) + r.seconds - r.battle.sides.a.spirit;
      assert.ok(cost(sloppy) > cost(clean), `seed ${seed}: sloppy ${sloppy.battle.phase} ${Math.round(sloppy.seconds)}s ${sloppy.battle.sides.a.spirit} Spirit, clean ${clean.battle.phase} ${Math.round(clean.seconds)}s ${clean.battle.sides.a.spirit} Spirit`);
      assert.notEqual(sloppy.battle.phase, 'playing', `seed ${seed}: the sloppy run reached a result inside 300 s (no seal retry loop)`);
    }
  });
});

describe('practice and training simulations', () => {
  it('practice at the real 120 WPM rival pace is winnable by a fast controller and has no accuracy gate', () => {
    const r = play(begin(practiceConfig('miso', 31, 120), { hints: true }), skill(120, 0.97), 300, 0.05);
    assert.equal(r.battle.phase, 'won');
  });

  it('practice has real defeat: a 150-WPM rival beats a very slow controller', () => {
    const r = play(begin(practiceConfig('miso', 31, 150), { hints: true }), skill(4, 0.9), 400, 0.05);
    assert.equal(r.battle.phase, 'lost');
  });

  it('training is nonfatal: even a hopeless controller never loses in 90 seconds', () => {
    for (const step of ['cast', 'typo', 'curse'] as const) {
      const r = play(begin(trainingConfig(step, 7)), skill(5, 0.3), 90, 0.05);
      assert.equal(r.battle.phase, 'playing', step);
      assert.ok(r.battle.sides.a.spirit >= 1);
    }
  });
});
