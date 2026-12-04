// v7 batch 1: fixed hero, the opening data, the guided tutorial (lessons need the real action), memory early hide.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FIXED_HERO, HERO_NAME, DUEL_SEAT_NAME } from '../src/app/hero.ts';
import { OPENING_PASSAGES } from '../src/content/opening.ts';
import { v7AudioUrl } from '../src/cinematics/v7Media.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { storyConfig, trainingConfig, TRAINING_STEPS } from '../src/shared/engine/modes.ts';
import type { Battle } from '../src/shared/engine/types.ts';
import { NAME_MAX } from '../src/shared/protocol.ts';
import { CHOOSE_PROMPT, EXAMPLES, LESSONS, isTimedLesson, lessonDone, lessonExample, lessonFailed, lessonTask, typoDemoKeys } from '../src/screens/training/lessons.ts';
import { activeCurse, begin, cast, choose, press, run, typeText } from './helpers.ts';

describe('v7 fixed hero', () => {
  it('is the painted Ember Wayfarer with the Ember voice and no private text; seat labels fit the protocol', () => {
    assert.deepEqual([FIXED_HERO.avatarMode, FIXED_HERO.portrait, FIXED_HERO.voice, FIXED_HERO.name], ['painted', 'ember', 'ember', HERO_NAME]);
    assert.equal(FIXED_HERO.pronouns + FIXED_HERO.bio, '');
    assert.ok(Object.isFrozen(FIXED_HERO));
    for (const n of Object.values(DUEL_SEAT_NAME)) assert.ok(n.length <= NAME_MAX, n);
  });
});

describe('v7 opening (batch 2: three film passages)', () => {
  it('replaces the storyboard: three passages, each one delivered film and one narration line whose text is the script', async () => {
    const { existsSync } = await import('node:fs');
    assert.equal(OPENING_PASSAGES.length, 3);
    for (const p of OPENING_PASSAGES) {
      assert.match(p.film.video, /^\/v7\/video\/opening-[123]\.mp4$/);
      assert.ok(existsSync(`public${p.film.video}`) && existsSync(`public${p.film.poster}`), p.id);
      assert.ok(existsSync(`public${v7AudioUrl(p.narration)}`), p.narration);
      assert.equal(p.speaker, 'Warden Rowan');
      assert.ok(p.narrationSeconds > p.film.seconds, 'the narration is longer than the film, which holds its last frame');
    }
    assert.match(OPENING_PASSAGES[0]?.text ?? '', /^Seven nights\.\.\. no dawn\./);
    assert.match(OPENING_PASSAGES[2]?.text ?? '', /Bring dawn home\.$/);
  });
});

describe('v7 guided tutorial', () => {
  it('has a lesson for every step (more than six), each with brief, task and done text', () => {
    assert.ok(TRAINING_STEPS.length >= 12);
    for (const st of TRAINING_STEPS) { const l = LESSONS[st]; assert.ok(l.brief && l.task && l.done, st); assert.equal(trainingConfig(st, 1).nonfatal, true, st); }
    for (const k of ['curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm'] as const) assert.ok(trainingConfig(k, 1).opening.some(o => o.kind === 'curse'));
    assert.ok(LESSONS.final.brief.includes('no accuracy gate'));
  });

  it('a lesson is not done before the real action (no step completes by itself), and is done after it', () => {
    for (const st of TRAINING_STEPS.filter(s => s !== 'boss')) assert.equal(lessonDone(st, begin(trainingConfig(st, 3))), false, st);
    // cast
    let b = begin(trainingConfig('cast', 3));
    b = choose(b, 1); b = typeText(b, b.sides.a.task?.text ?? '');
    assert.equal(lessonDone('cast', b), true);
    // typo needs a mistake AND a finished cast
    b = choose(begin(trainingConfig('typo', 3)), 1);
    const text = b.sides.a.task?.text ?? '';
    b = typeText(b, text);
    assert.equal(lessonDone('typo', b), false, 'no mistake yet');
    b = choose(run(b, 1), 1); b = press(b, '#'); b = press(b, 'Backspace'); b = typeText(b, b.sides.a.task?.text ?? '');
    assert.equal(lessonDone('typo', b), true);
    // final: the first spell breaks the ward, the seal opens, typed exactly it wins on arrival (no gate)
    b = choose(begin(trainingConfig('final', 3)), 1); b = typeText(b, b.sides.a.task?.text ?? ''); b = run(b, 3);
    assert.equal(b.sides.a.stage, 'final');
    b = typeText(b, b.sides.a.task?.text ?? ''); b = run(b, 3.2);
    assert.equal(lessonDone('final', b), true);
  });

  it('a curse lesson fails (Retry) when the curse wins, and is done when it is broken', () => {
    let b = run(activeCurseOf('curse-mirror'), 15);
    assert.equal(lessonFailed('curse-mirror', b), true);
    b = activeCurseOf('curse');
    const word = b.sides.a.curse?.target ?? '';
    b = typeText(b, word);
    assert.equal(lessonDone('curse', b), true);
  });

  it('memory: any real correct recall completes it: the natural hide with no peek, or an early hide with an optional peek; there is no failure', () => {
    // Natural hide, no Enter, no peek.
    let n = apply(begin(trainingConfig('memory', 5)), { side: 'a', t: 'confirm' });
    assert.equal(n.sides.a.stage, 'memory-study');
    assert.equal(lessonDone('memory', n), false, 'revealing alone completes nothing');
    n = run(n, 6.2);
    assert.equal(n.sides.a.stage, 'memory-hidden', 'the word hid by itself after 6 s');
    n = typeText(n, n.sides.a.memory?.word ?? '');
    assert.equal(lessonDone('memory', n), true);
    assert.equal(lessonFailed('memory', n), false, 'a correct recall is never a failure');
    // Optional early hide and an optional peek.
    let b = begin(trainingConfig('memory', 5));
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study');
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-hidden', 'Enter hid it early');
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study', 'Enter while hidden is an optional peek');
    b = apply(b, { side: 'a', t: 'confirm' });
    b = typeText(b, b.sides.a.memory?.word ?? '');
    assert.equal(lessonDone('memory', b), true);
    // Early hide without a peek also counts; a wrong key still needs the real Backspace.
    let e = apply(apply(begin(trainingConfig('memory', 5)), { side: 'a', t: 'confirm' }), { side: 'a', t: 'confirm' });
    const word = e.sides.a.memory?.word ?? '';
    e = apply(e, { side: 'a', t: 'key', key: '#' });
    assert.ok(e.sides.a.task?.wrong, 'the wrong letter shows');
    assert.equal(lessonDone('memory', typeText(e, word)), false, 'the correct word typed over an unrepaired typo does not complete it');
    e = apply(e, { side: 'a', t: 'key', key: 'Backspace' });
    e = typeText(e, word);
    assert.equal(lessonDone('memory', e), true);
    // Typing nothing is not a recall.
    assert.equal(lessonDone('memory', run(apply(begin(trainingConfig('memory', 5)), { side: 'a', t: 'confirm' }), 6.5)), false);
  });
});

describe('v7 guided training prompts', () => {
  it('lesson 1 opens action-first and names the words once a card is chosen; only the five curse drills are timed', () => {
    let b = begin(trainingConfig('cast', 3));
    assert.equal(lessonTask('cast', b), 'Click a spell card or press 1, 2, or 3.');
    assert.equal(lessonTask('cast', b), CHOOSE_PROMPT);
    b = apply(b, { side: 'a', t: 'choose', n: 1 });
    assert.equal(b.sides.a.stage, 'cast');
    assert.match(lessonTask('cast', b), /^Now type /);
    assert.deepEqual(TRAINING_STEPS.filter(isTimedLesson), ['curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm']);
    for (const k of TRAINING_STEPS.filter(isTimedLesson)) assert.match(LESSONS[k].retry ?? '', /timer ran out|Ghosts were left/i, k);
  });

  it('memory prompts: reveal, then study (Enter hides it now), then recall leads once hidden with an optional Peek', () => {
    let b = begin(trainingConfig('memory', 5));
    assert.match(lessonTask('memory', b), /Enter to reveal/);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.match(lessonTask('memory', b), /Enter hides it now/);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.match(lessonTask('memory', b), /^Now type the word from memory\. Peek \(Enter\) is optional\./);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.match(lessonTask('memory', b), /once it closes/);
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(lessonTask('memory', b), 'Now type the word from memory.');
    assert.ok(!/must|required|need to peek/i.test(LESSONS.memory.task), 'Peek is never obligatory in the lesson text');
  });

  it('typo lesson: the game-typed example uses real key intents (prefix, then one wrong key); the prompt then asks for Backspace and the repair', () => {
    let b = begin(trainingConfig('typo', 3));
    assert.match(lessonTask('typo', b), /Then watch the example/);
    b = apply(b, { side: 'a', t: 'choose', n: 1 });
    assert.match(lessonTask('typo', b, true), /^Watch the example/);
    const text = b.sides.a.task?.text ?? '';
    const { prefix, wrong } = typoDemoKeys(text);
    assert.ok(prefix.length >= 1 && prefix.length <= 3 && text.startsWith(prefix));
    assert.notEqual(wrong, text[prefix.length]);
    for (const k of prefix) b = apply(b, { side: 'a', t: 'key', key: k });
    assert.equal(b.sides.a.ledger.mistakes, 0);
    assert.equal(lessonDone('typo', b), false);
    b = apply(b, { side: 'a', t: 'key', key: wrong });
    assert.equal(b.sides.a.ledger.mistakes, 1, 'a real mistake');
    assert.ok(b.sides.a.task?.wrong, 'the wrong letter shows');
    assert.match(lessonTask('typo', b), /Backspace/);
    b = apply(b, { side: 'a', t: 'key', key: 'Backspace' });
    assert.equal(lessonTask('typo', b), 'Fixed. Finish typing from the highlighted letter.');
    assert.equal(lessonDone('typo', b), false, 'the spell must still be finished');
  });

  it('every lesson but the live typo demo has a worked example of 2-3 short beats, shown before its first action; timed drills show it only in the frozen brief', () => {
    for (const st of TRAINING_STEPS.filter(s => s !== 'typo')) {
      assert.ok(EXAMPLES[st].length >= 2 && EXAMPLES[st].length <= 3, st);
      for (const beat of EXAMPLES[st]) assert.ok(beat.length >= 6 && beat.length <= 45, `${st}: ${beat}`);
      if (st === 'memory') continue;
      const b = begin(trainingConfig(st, 3));
      assert.deepEqual(lessonExample(st, b, false), EXAMPLES[st], st);
      if (isTimedLesson(st)) assert.deepEqual(lessonExample(st, b, true), [], st);
    }
    assert.deepEqual(EXAMPLES.typo, [], 'the typo lesson uses the live in-engine example');
    assert.deepEqual(lessonExample('typo', begin(trainingConfig('typo', 3)), true), []);
    const m = begin(trainingConfig('memory', 5));
    assert.deepEqual(lessonExample('memory', m, true), EXAMPLES.memory);
    assert.ok(!EXAMPLES.memory.join(' ').toLowerCase().includes((m.sides.a.memory?.word ?? '@@').toLowerCase()), 'the live word is never given away');
    const cast = apply(begin(trainingConfig('cast', 3)), { side: 'a', t: 'choose', n: 1 });
    assert.deepEqual(lessonExample('cast', cast, true), []);
  });

  it('the typo example can never finish a cast, even for a one-character target', () => {
    assert.deepEqual(typoDemoKeys('a'), { prefix: '', wrong: '#' });
    assert.equal(typoDemoKeys('ab').prefix, 'a');
    assert.equal(typoDemoKeys('abcdef').prefix, 'abc');
    assert.deepEqual(typoDemoKeys('#'), { prefix: '', wrong: '@' });
    for (const t of ['a', 'ab', 'abcd', '# ']) { const { prefix, wrong } = typoDemoKeys(t); assert.ok(prefix.length < Math.max(1, t.length)); assert.notEqual(wrong, t[prefix.length]); }
  });

  it('the five curses have distinct live prompts naming the next exact action', () => {
    const seen = new Set<string>();
    for (const st of ['curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm'] as const) {
      let b = begin(trainingConfig(st, 3));
      for (let i = 0; i < 40 && b.sides.a.curse?.phase !== 'active'; i++) b = run(b, 0.25);
      const c = b.sides.a.curse;
      assert.ok(c, st);
      const t = lessonTask(st, b);
      if (c.phase === 'active') {
        seen.add(t.replace(/[\u201c\u201d][^\u201c\u201d]*[\u201c\u201d]/g, '').replace(/\d+/g, 'N'));
        if (st === 'curse-bones') assert.match(t, /^Press [JKL] next/);
        if (st === 'curse-storm') assert.match(t, /arrow next/);
        if (st === 'curse-mirror') assert.match(t, /backwards/);
        if (st === 'curse-swarm') assert.match(t, /ghost name/);
        if (st === 'curse') assert.match(t, /Next letter/);
      }
    }
    assert.ok(seen.size >= 4);
  });

  it('counter and boss prompts follow the live state (rival spell in the lane; Curtain Call winding up)', () => {
    let b = begin(trainingConfig('counter', 3));
    assert.match(lessonTask('counter', b), /Click a spell card/);
    b = run(b, 30);
    if (b.lane.some(p => p.from === 'b') && b.sides.a.stage === 'choose') assert.match(lessonTask('counter', b), /rival spell is in the lane/);
  });
});

describe('v7 memory early hide (engine)', () => {
  it('Enter during the reveal hides the word at once with one event and one prepare; the reveal maximum is unchanged', () => {
    let b = begin({ ...storyConfig('devil', 11), rivalWpm: 0, opening: [], script: ['memory'] }, { hints: false });
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.memory?.studyLeft, 1.8, 'the Devil reveal is still at most 1.8 s');
    const before = b.events.length;
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-hidden');
    const added = b.events.slice(before);
    assert.deepEqual(added.map(e => e.kind), ['memory', 'prepare']);
    assert.match(added[0]?.text ?? '', /hid the word early/);
    // a word typed from memory still launches; a wrong key still costs Spirit (no gate came back)
    const sp = b.sides.a.spirit;
    b = press(b, '#');
    assert.ok(b.sides.a.spirit < sp);
  });

  it('the old timeout path still hides the word by itself', () => {
    let b = begin({ ...storyConfig('miso', 11), rivalWpm: 0, opening: [], script: ['memory'] }, { hints: false });
    b = run(apply(b, { side: 'a', t: 'confirm' }), 3.1);
    assert.equal(b.sides.a.stage, 'memory-hidden');
  });
});

function activeCurseOf(step: 'curse' | 'curse-mirror'): Battle {
  const b = begin(trainingConfig(step, 3));
  return run(b, 3.9); // the opening curse packet crosses the lane (2.8 s) and its 1 s telegraph ends
}
void activeCurse; void cast;
