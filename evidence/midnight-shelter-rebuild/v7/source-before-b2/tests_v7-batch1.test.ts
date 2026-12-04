// v7 batch 1: fixed hero, the opening data, the guided tutorial (lessons need the real action), memory early hide.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FIXED_HERO, HERO_NAME, DUEL_SEAT_NAME } from '../src/app/hero.ts';
import { OPENING_FILM, OPENING_SHOTS } from '../src/content/opening.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { storyConfig, trainingConfig, TRAINING_STEPS } from '../src/shared/engine/modes.ts';
import type { Battle } from '../src/shared/engine/types.ts';
import { NAME_MAX } from '../src/shared/protocol.ts';
import { LESSONS, lessonDone, lessonFailed } from '../src/screens/training/lessons.ts';
import { activeCurse, begin, cast, choose, press, run, typeText } from './helpers.ts';

describe('v7 fixed hero', () => {
  it('is the painted Ember Wayfarer with the Ember voice and no private text; seat labels fit the protocol', () => {
    assert.deepEqual([FIXED_HERO.avatarMode, FIXED_HERO.portrait, FIXED_HERO.voice, FIXED_HERO.name], ['painted', 'ember', 'ember', HERO_NAME]);
    assert.equal(FIXED_HERO.pronouns + FIXED_HERO.bio, '');
    assert.ok(Object.isFrozen(FIXED_HERO));
    for (const n of Object.values(DUEL_SEAT_NAME)) assert.ok(n.length <= NAME_MAX, n);
  });
});

describe('v7 opening storyboard', () => {
  it('names the premise, every enemy in the roll call and the hero; uses existing stills; the film is pending', () => {
    const named = OPENING_SHOTS.map(s => s.name);
    for (const n of ['The Devil', 'Grinwick', 'The Pallbearer', 'The Black Veil', 'The Wayfarer']) assert.ok(named.includes(n), n);
    for (const s of OPENING_SHOTS) assert.match(s.still, /^\/(video|assets)\/[a-z/-]+\.webp$/);
    assert.equal(OPENING_FILM.status, 'pending');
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

  it('memory: done only after hiding early with Enter, one peek and typing the word; typing without practising asks for a retry', () => {
    let b = begin(trainingConfig('memory', 5));
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study');
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-hidden', 'Enter hid it early');
    b = apply(b, { side: 'a', t: 'confirm' });
    assert.equal(b.sides.a.stage, 'memory-study', 'Enter while hidden is a peek');
    b = apply(b, { side: 'a', t: 'confirm' });
    b = typeText(b, b.sides.a.memory?.word ?? '');
    assert.equal(lessonDone('memory', b), true);
    let c = apply(begin(trainingConfig('memory', 5)), { side: 'a', t: 'confirm' });
    c = run(c, 3.2);
    c = typeText(c, c.sides.a.memory?.word ?? '');
    assert.equal(lessonFailed('memory', c), true);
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
