// v5 memory ward: per-rival word banks, seeded draws, history exclusion and fixed exposures; plus the seal gate
// removal across Story, Practice and the duel (the same authoritative engine the server runs).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { drawMemoryWord, MEMORY_BANKS, MEMORY_EXPOSURE, MEMORY_HISTORY, memoryExposure } from '../src/shared/engine/memory.ts';
import { duelConfig, practiceConfig, storyConfig, trainingConfig } from '../src/shared/engine/modes.ts';
import type { Battle, ChapterId, Config, Side } from '../src/shared/engine/types.ts';
import { begin, cast, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

const CH: readonly ChapterId[] = ['miso', 'rattle', 'moth', 'devil'];
const mean = (xs: readonly number[]) => xs.reduce((a, c) => a + c, 0) / xs.length;
const memoryOnly = (cfg: Config): Battle => begin({ ...cfg, script: ['memory'] });
/** Plays one memory stage to completion with real intents and returns the battle in its next stage. */
function finishMemory(b: Battle): Battle {
  let cur = run(apply(b, { side: 'a', t: 'confirm' }), 3.1);
  cur = typeText(cur, cur.sides.a.memory?.word ?? '');
  return cur;
}

describe('memory banks', () => {
  it('each rival has at least 20 distinct lowercase ASCII words, none shared between rivals', () => {
    const seen = new Map<string, ChapterId>();
    for (const c of CH) {
      const bank = MEMORY_BANKS[c];
      assert.ok(new Set(bank).size >= 20, `${c}: ${new Set(bank).size}`);
      assert.equal(new Set(bank).size, bank.length, `${c} has duplicates`);
      for (const w of bank) {
        assert.match(w, /^[a-z]+$/, `${c}: ${w}`);
        assert.ok(!seen.has(w), `${w} is in ${seen.get(w)} and ${c}`);
        seen.set(w, c);
      }
    }
  });

  it('includes each chapter authored memory word in its own bank', () => {
    for (const c of CH) assert.ok(MEMORY_BANKS[c].includes(chapterById(c).memoryWord), c);
  });

  it('complexity grows from rival to rival (mean and longest word length increase)', () => {
    const means = CH.map(c => mean(MEMORY_BANKS[c].map(w => w.length)));
    const longest = CH.map(c => Math.max(...MEMORY_BANKS[c].map(w => w.length)));
    for (let i = 1; i < CH.length; i++) {
      assert.ok((means[i] as number) > (means[i - 1] as number), `mean ${means.join(' ')}`);
      assert.ok((longest[i] as number) >= (longest[i - 1] as number), `longest ${longest.join(' ')}`);
    }
    assert.ok(Math.min(...MEMORY_BANKS.devil.map(w => w.length)) >= 8, 'every Devil word has 8 letters or more');
  });
});

describe('seeded draws', () => {
  it('the first draw is seeded: different seeds give different first words, and it is not always the authored word', () => {
    for (const c of CH) {
      const firsts = new Set(Array.from({ length: 40 }, (_, s) => drawMemoryWord(s * 97 + 1, c, 0, [])));
      assert.ok(firsts.size >= 8, `${c}: ${firsts.size} distinct first words over 40 seeds`);
      assert.ok([...firsts].some(w => w !== chapterById(c).memoryWord));
    }
  });

  it('is deterministic for the same seed, round and history', () => {
    for (const c of CH) assert.equal(drawMemoryWord(123, c, 3, ['a', 'b']), drawMemoryWord(123, c, 3, ['a', 'b']));
  });

  it(`never repeats either of the previous ${MEMORY_HISTORY} words, over long seeded runs, and never runs out`, () => {
    for (const c of CH) for (const seed of [1, 2, 3, 99, 4242]) {
      const hist: string[] = [];
      for (let round = 0; round < 200; round++) {
        const w = drawMemoryWord(seed, c, round, hist);
        assert.ok(MEMORY_BANKS[c].includes(w));
        assert.ok(!hist.slice(-MEMORY_HISTORY).includes(w), `${c} seed ${seed} round ${round}: ${w} after ${hist.slice(-2)}`);
        hist.push(w);
      }
      assert.ok(new Set(hist).size >= 15, `${c}: ${new Set(hist).size} distinct words in 200 draws`);
    }
  });

  it('in a battle the memory stages use the rival bank, record a bounded history and avoid the last two words', () => {
    for (const c of CH) {
      let b = memoryOnly(storyConfig(c, 77));
      const words: string[] = [];
      for (let i = 0; i < 8; i++) {
        assert.equal(b.sides.a.stage, 'memory-ready', `${c} round ${i}`);
        const w = b.sides.a.memory?.word ?? '';
        assert.ok(MEMORY_BANKS[c].includes(w), `${c}: ${w}`);
        assert.ok(!words.slice(-2).includes(w));
        assert.ok((b.sides.a.memoryHistory?.length ?? 0) <= MEMORY_HISTORY);
        words.push(w);
        b = edit(finishMemory(b), d => { d.lane = []; });
      }
    }
  });

  it('Practice uses the chosen rival bank and exposure', () => {
    const b = apply(memoryOnly(practiceConfig('devil', 5, 60)), { side: 'a', t: 'confirm' });
    assert.ok(MEMORY_BANKS.devil.includes(b.sides.a.memory?.word ?? ''));
    assert.equal(b.sides.a.memory?.studyLeft, 1.8);
  });
});

describe('fixed exposures and keyboard Peek', () => {
  const want: Record<ChapterId, [number, number]> = { miso: [3.0, 2.0], rattle: [2.6, 1.7], moth: [2.2, 1.5], devil: [1.8, 1.2] };
  for (const c of CH) {
    it(`${c}: reveal ${want[c][0]} s, Peek ${want[c][1]} s by Enter, Peek costs 4 Spirit in Story`, () => {
      assert.deepEqual(memoryExposure(c), { reveal: want[c][0], peek: want[c][1] });
      let b = apply(memoryOnly(storyConfig(c, 9)), { side: 'a', t: 'confirm' });
      assert.equal(b.sides.a.stage, 'memory-study');
      assert.equal(b.sides.a.memory?.studyLeft, want[c][0]);
      b = run(b, want[c][0] - 0.1);
      assert.equal(b.sides.a.stage, 'memory-study', 'still shown just before the reveal ends');
      b = run(b, 0.15);
      assert.equal(b.sides.a.stage, 'memory-hidden');
      const sp = b.sides.a.spirit;
      b = apply(b, { side: 'a', t: 'confirm' }); // Enter while hidden = Peek
      assert.equal(b.sides.a.stage, 'memory-study');
      assert.equal(b.sides.a.memory?.studyLeft, want[c][1]);
      assert.equal(b.sides.a.spirit, sp - 4);
      assert.match(events(b, 'peek').at(-1)?.text ?? '', new RegExp(`${want[c][1]} seconds`));
    });
  }

  it('Peek is free in Practice and the exposures strictly shrink for harder rivals', () => {
    let b = run(apply(memoryOnly(practiceConfig('moth', 5, 40)), { side: 'a', t: 'confirm' }), 2.3);
    const sp = b.sides.a.spirit;
    b = apply(b, { side: 'a', t: 'peek' });
    assert.equal(b.sides.a.spirit, sp);
    assert.equal(b.sides.a.memory?.studyLeft, 1.5);
    for (let i = 1; i < CH.length; i++) {
      assert.ok(MEMORY_EXPOSURE[CH[i] as ChapterId].reveal < MEMORY_EXPOSURE[CH[i - 1] as ChapterId].reveal);
      assert.ok(MEMORY_EXPOSURE[CH[i] as ChapterId].peek < MEMORY_EXPOSURE[CH[i - 1] as ChapterId].peek);
    }
  });

  it('the memory event text states the real reveal time; Training alone shows the word 6 s (peek 3 s), every other mode is unchanged', () => {
    const b = memoryOnly(storyConfig('devil', 9));
    assert.match(events(b, 'memory').at(-1)?.text ?? '', /1\.8 seconds/);
    const t0 = begin(trainingConfig('memory', 1));
    assert.match(events(t0, 'memory').at(-1)?.text ?? '', /6 seconds/, 'the notice names the training reveal');
    let t = apply(t0, { side: 'a', t: 'confirm' });
    assert.equal(t.sides.a.memory?.studyLeft, 6);
    t = run(t, 5.9);
    assert.equal(t.sides.a.stage, 'memory-study', 'still shown just before 6 s');
    t = run(t, 0.2);
    assert.equal(t.sides.a.stage, 'memory-hidden');
    t = apply(t, { side: 'a', t: 'confirm' }); // Enter while hidden = Peek (free in Training)
    assert.equal(t.sides.a.memory?.studyLeft, 3);
    assert.match(events(t, 'peek').at(-1)?.text ?? '', /3 seconds/);
    // Enter still hides at once, and the helper's mode argument leaves every other mode exactly as before.
    const early = apply(apply(begin(trainingConfig('memory', 1)), { side: 'a', t: 'confirm' }), { side: 'a', t: 'confirm' });
    assert.equal(early.sides.a.stage, 'memory-hidden');
    for (const c of CH) for (const m of ['story', 'practice', 'duel'] as const) assert.deepEqual(memoryExposure(c, m), MEMORY_EXPOSURE[c]);
    assert.deepEqual(memoryExposure('miso', 'training'), { reveal: 6, peek: 3 });
    assert.deepEqual(memoryExposure('devil'), { reveal: 1.8, peek: 1.2 });
  });
});

describe('seal without an accuracy gate, in every mode (same engine the duel server runs)', () => {
  const sealOf = (c: ChapterId) => chapterById(c).finalSeal;
  function breakFoe(b: Battle, from: Side = 'a'): Battle {
    return run(forcePacket(b, from, 'damage', from === 'a' ? 0.995 : 0.005, { damage: 9999 }), 0.1);
  }
  it('Practice: a seal at 20 % lifetime accuracy wins on arrival', () => {
    let b = breakFoe(begin(practiceConfig('devil', 3, 60)));
    b = edit(b, d => { d.sides.a.ledger.correct = 20; d.sides.a.ledger.attempts = 100; });
    b = run(typeText(b, sealOf('devil')), 3);
    assert.equal(b.phase, 'won');
  });

  it('Duel: gate is 0 and a low-accuracy seal from either side wins on arrival', () => {
    assert.equal(duelConfig(1, { a: 'A', b: 'B' }).gate, 0);
    for (const winner of ['a', 'b'] as const) {
      let b = begin(duelConfig(5, { a: 'A', b: 'B' }));
      b = breakFoe(b, winner);
      b = edit(b, d => { d.sides[winner].ledger.correct = 10; d.sides[winner].ledger.attempts = 100; });
      b = run(typeText(b, sealOf('devil'), winner), 3);
      assert.equal(b.phase, 'won');
      assert.equal(b.result?.winner, winner);
      assert.equal(events(b, 'final-failed').length, 0);
    }
  });

  it('ordinary spells keep exact typing and the typo penalties (Spirit, rival assist, Backspace)', () => {
    let b = cast(begin(storyConfig('rattle', 11)), 'lantern-ward');
    const sp = b.sides.a.spirit;
    b = press(b, 'x');
    assert.equal(b.sides.a.spirit, sp - CHAPTER_BALANCE.rattle.typoDamage);
    assert.equal(b.sides.a.task?.wrong, 'x');
    b = typeText(b, 'lantern ward');
    assert.equal(b.sides.a.task?.kind, 'cast', 'no completion while a wrong key is pending');
    b = press(b, 'Backspace');
    while ((b.sides.a.task?.wrong ?? '') !== '') b = press(b, 'Backspace');
    b = typeText(b, 'lantern ward'.slice(b.sides.a.task?.typed.length ?? 0));
    assert.ok(b.lane.some(p => p.from === 'a' && p.cardId === 'lantern-ward'));
  });
});
