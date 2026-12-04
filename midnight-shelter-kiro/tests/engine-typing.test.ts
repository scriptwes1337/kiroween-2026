import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apply, accuracyOf, botMoveView, wpmOf } from '../src/shared/engine/battle.ts';
import { CHAPTER_BALANCE } from '../src/shared/engine/balance.ts';
import { storyConfig } from '../src/shared/engine/modes.ts';
import { typeKey } from '../src/shared/engine/typing.ts';
import { begin, cast, press, run, typeText } from './helpers.ts';
import type { ChapterId } from '../src/shared/engine/types.ts';

const fresh = (chapter: ChapterId = 'miso') => begin(storyConfig(chapter, 11));

describe('typing a card (REQ-BAT-02, REQ-BAT-03)', () => {
  it('a wrong key costs Spirit, helps the rival by 0.4 words, shows pending text and starts panic', () => {
    let b = cast(fresh(), 'lantern-ward'); // ward text: "lantern ward"
    const windupBefore = botMoveView(b)?.typed ?? 0;
    b = press(b, 'x');
    assert.equal(b.sides.a.spirit, 99);
    assert.equal(b.sides.a.ledger.mistakes, 1);
    assert.equal(b.sides.a.ledger.attempts, 1);
    assert.equal(b.sides.a.task?.typed, '');
    assert.equal(b.sides.a.task?.wrong, 'x');
    assert.ok(Math.abs((botMoveView(b)?.typed ?? 0) - windupBefore - 2) < 1e-9, '0.4 standard words = 2 rival characters');
    assert.equal(b.sides.a.panicLeft, 1);
  });

  it('typo damage follows the chapter table 1/2/2/2', () => {
    for (const [chapter, dmg] of [['miso', 1], ['rattle', 2], ['moth', 2], ['devil', 2]] as const) {
      assert.equal(CHAPTER_BALANCE[chapter].typoDamage, dmg);
      const b = press(cast(fresh(chapter), 'lantern-ward'), 'q');
      assert.equal(b.sides.a.spirit, 100 - dmg, chapter);
    }
  });

  it('must correct before committing: the right key is refused until Backspace removes the wrong one', () => {
    let b = cast(fresh(), 'lantern-ward');
    b = press(b, 'x');
    b = press(b, 'l'); // the correct next letter, but a wrong one is pending
    assert.equal(b.sides.a.task?.typed, '');
    assert.equal(b.sides.a.task?.wrong, 'xl');
    assert.equal(b.sides.a.ledger.mistakes, 2, 'the extra key is also a wrong input');
    b = press(press(b, 'Backspace'), 'Backspace');
    assert.equal(b.sides.a.task?.wrong, '');
    b = press(b, 'l');
    assert.equal(b.sides.a.task?.typed, 'l');
  });

  it('Backspace repairs text but never erases the attempt history or refunds Spirit', () => {
    let b = cast(fresh(), 'lantern-ward');
    b = typeText(b, 'lan');
    b = press(b, 'z');
    const spirit = b.sides.a.spirit;
    const ledger = { ...b.sides.a.ledger };
    b = press(b, 'Backspace');
    b = press(b, 'Backspace');
    assert.deepEqual(b.sides.a.ledger, ledger);
    assert.equal(b.sides.a.spirit, spirit);
    assert.equal(b.sides.a.task?.typed, 'la');
  });

  it('Space inside an unfinished word is a wrong submit; Space at a word start is an ignored empty boundary', () => {
    let b = cast(fresh(), 'lantern-ward');
    const same = press(b, ' ');
    assert.equal(same, b, 'empty boundary space is a no-op');
    b = typeText(b, 'lan');
    b = press(b, ' ');
    assert.equal(b.sides.a.ledger.mistakes, 1);
    assert.equal(b.sides.a.task?.wrong, ' ');
  });

  it('a Space after a finished word commits it and counts the word, but only the finished card launches a spell', () => {
    let b = cast(fresh(), 'lantern-ward');
    b = typeText(b, 'lantern');
    assert.equal(b.sides.a.ledger.words, 0);
    b = press(b, ' ');
    assert.equal(b.sides.a.task?.typed, 'lantern ');
    assert.equal(b.sides.a.ledger.words, 1);
    assert.equal(b.lane.length, 0, 'no packet for a partial card');
  });

  it('the final character registers the cast with no Space needed', () => {
    let b = cast(fresh(), 'hallowed-ward'); // "Hallowed Lantern Ward!"
    b = typeText(b, 'Hallowed Lantern Ward');
    assert.equal(b.sides.a.stage, 'cast');
    b = press(b, '!');
    assert.notEqual(b.sides.a.stage, 'cast');
    assert.ok(b.lane.some(p => p.damage === 12 && p.from === 'a'), 'final-word packet carries the card power');
  });

  it('is case-sensitive', () => {
    let b = cast(fresh(), 'hallowed-ward');
    b = press(b, 'h');
    assert.equal(b.sides.a.task?.wrong, 'h');
  });

  it('ignores non-playable input: modifiers, function keys, multi-character strings, non-ASCII', () => {
    const b = cast(fresh(), 'lantern-ward');
    for (const key of ['Shift', 'Control', 'F5', 'Tab', 'ab', 'é', '😀', '']) assert.equal(press(b, key), b, JSON.stringify(key));
  });

  it('bounds pending wrong text and does not charge for keys beyond the bound', () => {
    let b = cast(fresh(), 'lantern-ward');
    for (let i = 0; i < 30; i++) b = press(b, 'z');
    assert.equal(b.sides.a.task?.wrong.length, 8);
    assert.equal(b.sides.a.ledger.mistakes, 8);
  });

  it('reports accuracy and WPM from the ledger and typing time', () => {
    let b = cast(fresh(), 'lantern-ward');
    b = typeText(b, 'lant');
    b = press(b, 'x');
    b = press(b, 'Backspace');
    b = run(b, 1);
    assert.equal(b.sides.a.ledger.correct, 4);
    assert.equal(b.sides.a.ledger.attempts, 5);
    assert.equal(accuracyOf(b, 'a'), 80);
    assert.ok(wpmOf(b, 'a') > 0);
  });

  it('typeKey is pure and does not mutate its input', () => {
    const buf = { typed: 'ab', wrong: '' };
    const r = typeKey('abc', buf, 'c');
    assert.deepEqual(buf, { typed: 'ab', wrong: '' });
    assert.equal(r.complete, true);
  });

  it('input is refused outside a casting stage', () => {
    const b = fresh();
    assert.equal(b.sides.a.stage, 'choose');
    assert.equal(press(b, 'a'), b);
    assert.equal(apply(b, { side: 'b', t: 'key', key: 'a' }), b, 'the bot side takes no intents');
  });
});
