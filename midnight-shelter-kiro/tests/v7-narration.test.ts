// Tutorial narration: the recorded MiniMax clips (keys, files, availability), which moments play (and which never do), and the
// success hold. The clip table (content/tutorial-narration.json) is filled as assets are delivered: while it is empty the
// asset checks below are vacuous; once populated they check every listed clip against disk and the additive manifest.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { apply } from '../src/shared/engine/battle.ts';
import { trainingConfig, TRAINING_STEPS } from '../src/shared/engine/modes.ts';
import { BOSS_DEMO_TASK, LESSONS, lessonDoneText } from '../src/screens/training/lessons.ts';
import { CLIPS, CLIP_KEYS, HANDOFF_CLIPS, entryClip, clipFile, clipVoiceKey, hasClip, isTutorialVoice, narrationMoment, readHoldMs, wordCount } from '../src/screens/training/narration.ts';
import { begin, run } from './helpers.ts';

const ctx = (o: Partial<{ started: boolean; done: boolean; failed: boolean }> = {}) => ({ started: true, done: false, failed: false, ...o });

describe('narration clips', () => {
  it('the requested keys: 14 lesson entries, 5 handoffs and the lesson 14 demonstration cue; playback key v7:tutorial-<key>', () => {
    assert.deepEqual([...CLIP_KEYS], [...TRAINING_STEPS, 'typo-backspace', 'memory-hide', 'memory-peek', 'memory-type', 'final-seal', 'boss-demo']);
    assert.equal(entryClip('boss'), 'boss-demo', 'lesson 14 enters with the demonstration cue, never the older cast-it cue');
    assert.equal(entryClip('cast'), 'cast');
    if (CLIPS['boss-demo']) assert.equal(CLIPS['boss-demo'].text, BOSS_DEMO_TASK, 'the recorded words are the panel task');
    assert.equal(clipVoiceKey('cast'), 'v7:tutorial-cast');
    assert.equal(clipFile('final-seal'), 'v7/audio/tutorial-final-seal.m4a');
    assert.ok(isTutorialVoice('v7:tutorial-memory-hide') && !isTutorialVoice('v7:opening-1') && !isTutorialVoice(null));
    assert.deepEqual([...HANDOFF_CLIPS].length, 5);
  });

  it('every delivered clip is a known key with text and a positive length, a file in public/, and a line in the additive manifest', () => {
    const manifestPath = '../evidence/midnight-shelter-rebuild/v7/tutorial-voice-assets.sha256';
    const delivered = Object.keys(CLIPS);
    for (const k of delivered) {
      assert.ok(CLIP_KEYS.includes(k), `unknown clip ${k}`);
      assert.ok(CLIPS[k]!.text.trim().length > 0 && CLIPS[k]!.seconds > 0, k);
      assert.ok(existsSync(`public/${clipFile(k)}`), `${k}: file missing`);
    }
    if (delivered.length) {
      assert.ok(existsSync(manifestPath), 'tutorial-voice-assets.sha256 is required once clips are listed');
      const listed = readFileSync(manifestPath, 'utf8').split('\n').filter(Boolean).map(l => l.split(/\s+/)[1]);
      assert.deepEqual(new Set(listed), new Set(delivered.map(clipFile)), 'the manifest lists exactly the delivered clips');
    }
  });

  it('with no clip there is nothing to play (no synthesized fallback): availability is decided by the table only', () => {
    assert.equal(hasClip('cast', {}), false);
    assert.equal(hasClip('cast', { cast: { text: 'x', seconds: 1 } }), true);
  });
});

describe('success hold from reading text', () => {
  it('3 s floor, 300 ms a word, longer floor for the last lesson, bounded', () => {
    assert.equal(readHoldMs('Spell cast.', false), 3000);
    assert.equal(readHoldMs('Spell cast.', true), 6000);
    const long = Array.from({ length: 40 }, () => 'word').join(' ');
    assert.equal(readHoldMs(long, false), 8000);
    assert.equal(readHoldMs(long, true), 13500);
    assert.equal(readHoldMs(Array.from({ length: 200 }, () => 'w').join(' '), true), 14000);
    for (const st of TRAINING_STEPS) {
      const ms = readHoldMs(lessonDoneText(st, begin(trainingConfig(st, 3))), st === 'boss');
      assert.ok(ms >= 3000 && ms <= 14000, st);
    }
    assert.ok(readHoldMs(lessonDoneText('boss', begin(trainingConfig('boss', 3))), true) > readHoldMs(LESSONS.cast.done, false));
    assert.equal(wordCount('a b  c'), 3);
  });
});

describe('narration moments', () => {
  it('every untimed lesson plays its entry clip once on arrival; the five curses and the lesson 14 demonstration play theirs in the frozen brief', () => {
    for (const st of TRAINING_STEPS) {
      const b = begin(trainingConfig(st, 3));
      if (st === 'boss') {
        assert.deepEqual(narrationMoment(st, b, ctx({ started: false })), { id: 'brief', clip: 'boss-demo' });
        assert.equal(narrationMoment(st, b, ctx()), null, 'nothing is narrated while the demonstration plays');
      } else if (st.startsWith('curse')) {
        assert.deepEqual(narrationMoment(st, b, ctx({ started: false })), { id: 'brief', clip: st });
      } else {
        const m = narrationMoment(st, b, ctx());
        assert.ok(m, st);
        assert.equal(m.clip, st);
      }
    }
  });

  it('a timed curse is silent once started: live prompts and keys are never narrated', () => {
    for (const st of ['curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm'] as const) {
      let b = begin(trainingConfig(st, 3));
      for (let i = 0; i < 40 && b.sides.a.curse?.phase !== 'active'; i++) b = run(b, 0.25);
      assert.equal(narrationMoment(st, b, ctx()), null, st);
      b = apply(b, { side: 'a', t: 'key', key: 'x' });
      assert.equal(narrationMoment(st, b, ctx()), null);
    }
  });

  it('success and failure have no recording (their text is enough)', () => {
    const b = begin(trainingConfig('cast', 3));
    assert.equal(narrationMoment('cast', b, ctx({ done: true })), null);
    assert.equal(narrationMoment('cast', b, ctx({ failed: true })), null);
  });

  it('the typo handoff has its own clip; memory plays reveal, study and one recall cue when the word first hides, and never narrates Peek', () => {
    let t = apply(begin(trainingConfig('typo', 3)), { side: 'a', t: 'choose', n: 1 });
    assert.equal(narrationMoment('typo', t, ctx()), null, 'the game-typed example is silent');
    t = apply(t, { side: 'a', t: 'key', key: '#' });
    assert.deepEqual(narrationMoment('typo', t, ctx()), { id: 'typo-backspace', clip: 'typo-backspace' });
    t = apply(t, { side: 'a', t: 'key', key: 'Backspace' });
    assert.equal(narrationMoment('typo', t, ctx()), null);

    let m = begin(trainingConfig('memory', 5));
    const seq: Array<string | undefined> = [];
    const at = (): void => { seq.push(narrationMoment('memory', m, ctx())?.clip); };
    at(); m = apply(m, { side: 'a', t: 'confirm' });   // ready -> reveal
    at(); m = apply(m, { side: 'a', t: 'confirm' });   // study -> hide early
    at(); m = apply(m, { side: 'a', t: 'confirm' });   // hidden -> optional peek
    at(); m = apply(m, { side: 'a', t: 'confirm' });   // peek showing -> hide again
    at();
    assert.deepEqual(seq, ['memory', 'memory-hide', 'memory-type', undefined, 'memory-type'], 'no peek clip: the recall cue is the only one once hidden');
    const ids = new Set<string>(); let q = begin(trainingConfig('memory', 5));
    for (const _ of [1, 2, 3, 4]) { const x = narrationMoment('memory', q, ctx()); if (x) ids.add(x.id); q = apply(q, { side: 'a', t: 'confirm' }); }
    const x5 = narrationMoment('memory', q, ctx()); if (x5) ids.add(x5.id);
    assert.deepEqual([...ids], ['memory-ready', 'memory-study', 'memory-hidden'], 'hiding again after a peek repeats the same id, so it is not replayed');
  });

  it('the final seal clip starts with the seal typing; nothing plays mid-cast', () => {
    let b = apply(begin(trainingConfig('cast', 3)), { side: 'a', t: 'choose', n: 1 });
    assert.equal(narrationMoment('cast', b, ctx()), null);
    b = run(b, 0.5);
    assert.equal(narrationMoment('cast', b, ctx()), null);
  });
});
