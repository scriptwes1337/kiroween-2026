import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chapterById } from '../src/content/index.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { apply } from '../src/shared/engine/battle.ts';
import { jinxReplacement, rewriteUnfinished } from '../src/shared/engine/jinx.ts';
import { storyConfig } from '../src/shared/engine/modes.ts';
import type { Battle } from '../src/shared/engine/types.ts';
import { activeCurse, begin, cast, edit, events, forcePacket, press, run, typeText } from './helpers.ts';

/** The jinx packet is placed at the end of the lane with no player packets near it, so nothing counters it. */
const jinxArrives = (b: Battle): Battle => run(forcePacket(edit(b, d => { d.lane = []; }), 'b', 'jinx', 0.005), 0.1);
const base = () => begin(storyConfig('moth', 8));

describe('word jinx (REQ-CHL-05)', () => {
  it('telegraphs for 1 second, showing old and new word, with the lane frozen', () => {
    let b = cast(base(), 'hallowed-ward'); // "Hallowed Lantern Ward!"
    b = typeText(b, 'Hallowed Lan');
    b = jinxArrives(b);
    const j = b.sides.a.jinx;
    assert.ok(j);
    assert.equal(j.original, 'Lantern');
    assert.notEqual(j.replacement, j.original);
    assert.equal(j.replacement.length, 'Lantern'.length);
    assert.match(events(b, 'jinx')[0]?.text ?? '', /WORD JINX: Lantern becomes/);
    assert.equal(b.sides.a.task?.text, 'Hallowed Lantern Ward!', 'nothing changes during the telegraph');
    assert.equal(press(b, 'n'), b, 'input is paused during the telegraph');
    b = run(b, 1.1);
    assert.equal(b.sides.a.jinx, null);
  });

  it('rewrites only the unfinished word: earlier words stay typed, partial input of this word is cleared', () => {
    let b = cast(base(), 'hallowed-ward');
    b = typeText(b, 'Hallowed Lan');
    b = jinxArrives(b);
    const replacement = b.sides.a.jinx!.replacement;
    b = run(b, 1.1);
    const t = b.sides.a.task!;
    assert.equal(t.text, `Hallowed ${replacement} Ward!`);
    assert.equal(t.typed, 'Hallowed ');
    assert.equal(t.wrong, '');
    assert.equal(b.sides.a.jinxNote?.original, 'Lantern');
    assert.equal(t.original, 'Hallowed Lantern Ward!');
    assert.equal(events(b, 'jinx-applied').length, 1);
  });

  it('preserves accuracy and attempt history across the rewrite', () => {
    let b = cast(base(), 'hallowed-ward');
    b = typeText(b, 'Hallowed Lan');
    b = press(b, 'x');
    const ledger = { ...b.sides.a.ledger };
    const spirit = b.sides.a.spirit;
    b = run(jinxArrives(b), 1.1);
    assert.deepEqual(b.sides.a.ledger, ledger);
    assert.equal(b.sides.a.spirit, spirit);
  });

  it('after the rewrite the player can finish the new word and the cast', () => {
    let b = cast(base(), 'hallowed-ward');
    b = typeText(b, 'Hallowed Lan');
    b = run(jinxArrives(b), 1.1);
    b = typeText(b, b.sides.a.task!.text.slice(b.sides.a.task!.typed.length));
    assert.equal(b.sides.a.stage, 'choose');
    assert.ok(b.lane.some(p => p.from === 'a' && p.damage === 12));
  });

  it('a word that only lacks its Space counts as finished, so the next word is rewritten', () => {
    let b = cast(base(), 'hallowed-ward');
    b = typeText(b, 'Hallowed');
    b = run(jinxArrives(b), 1.1);
    assert.equal(b.sides.a.jinxNote?.original, 'Lantern');
    assert.equal(b.sides.a.task?.typed, 'Hallowed');
  });

  it('waits while no word is being typed and lands on the next cast', () => {
    let b = jinxArrives(base());
    assert.equal(b.sides.a.jinxQueued, true);
    assert.equal(b.sides.a.jinx, null);
    b = cast(b, 'hallowed-ward');
    assert.ok(b.sides.a.jinx, 'telegraph starts when a word exists');
    assert.equal(b.sides.a.jinxQueued, false);
  });

  it('never runs during an active curse; it waits and starts after the curse', () => {
    let b = cast(base(), 'hallowed-ward');
    b = activeCurse(b, 'bones');
    b = jinxArrives(b);
    assert.equal(b.sides.a.jinx, null);
    assert.equal(b.sides.a.jinxQueued, true);
    for (const k of b.sides.a.curse!.keys) b = press(b, k);
    assert.equal(b.sides.a.curse, null);
    assert.ok(b.sides.a.jinx, 'the queued jinx telegraphs once the curse is gone');
  });

  it('memory text is never rewritten: the jinx deals bounded, reported Spirit damage instead', () => {
    let b = begin({ ...storyConfig('moth', 8), script: ['memory'] });
    b = run(apply(b, { side: 'a', t: 'confirm' }), 3.1);
    const text = b.sides.a.task!.text;
    b = jinxArrives(b);
    assert.equal(b.sides.a.jinx?.resisted, true);
    assert.match(events(b, 'jinx')[0]?.text ?? '', /resists/);
    const spirit = b.sides.a.spirit;
    b = run(b, 1.1);
    assert.equal(b.sides.a.task?.text, text);
    assert.equal(b.sides.a.spirit, spirit - BALANCE.jinxResistDamage);
    assert.equal(events(b, 'jinx-resisted')[0]?.amount, BALANCE.jinxResistDamage);
  });

  it('the final seal is never rewritten either', () => {
    let b = begin(storyConfig('moth', 8));
    b = forcePacket(b, 'a', 'damage', 0.995, { damage: 9999 });
    b = run(b, 0.1);
    assert.equal(b.sides.a.stage, 'final');
    const seal = chapterById('moth').finalSeal;
    b = typeText(b, seal.slice(0, 3));
    b = run(jinxArrives(b), 1.1);
    assert.equal(b.sides.a.task?.text, seal);
    assert.equal(b.sides.a.task?.typed, seal.slice(0, 3));
    assert.equal(events(b, 'jinx-resisted').length, 1);
  });

  it('the damage from a resisted jinx never exceeds the Spirit left', () => {
    let b = begin({ ...storyConfig('moth', 8), script: ['memory'] });
    b = run(apply(b, { side: 'a', t: 'confirm' }), 3.1);
    b = { ...b, sides: { ...b.sides, a: { ...b.sides.a, spirit: 2 } } };
    b = run(jinxArrives(b), 1.1);
    assert.notEqual(b.sides.a.spirit, -2);
    assert.ok(b.sides.a.spirit >= 0);
  });

  it('first jinx shows a frozen hint before its telegraph runs', () => {
    let b = begin(storyConfig('moth', 8), { hints: true, seen: ['curse:ink'] });
    b = cast(b, 'hallowed-ward');
    b = jinxArrives(b);
    assert.equal(b.phase, 'hint');
    assert.equal(b.hint?.id, 'jinx');
    assert.equal(b.sides.a.jinx?.left, 1);
  });

  it('replacement is deterministic, different from the original, and defined for 1-letter and repeated-letter words', () => {
    for (const w of ['grave', 'a', 'oo', 'Ward!', 'ghost']) {
      const [r1] = jinxReplacement(w, 123);
      const [r2] = jinxReplacement(w, 123);
      assert.equal(r1, r2);
      assert.notEqual(r1, w);
      assert.ok(r1.length > 0);
    }
  });

  it('rewriteUnfinished leaves committed words alone', () => {
    const task = { kind: 'cast' as const, cardId: 'x', name: 'x', text: 'ab cd ef', original: 'ab cd ef', typed: 'ab c', wrong: 'q', stars: 1, damage: 1, heal: 0, linked: 1 };
    const out = rewriteUnfinished(task, 1, 'dc');
    assert.equal(out.text, 'ab dc ef');
    assert.equal(out.typed, 'ab ');
    assert.equal(out.wrong, '');
  });
});
