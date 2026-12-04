import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHAPTER_IDS } from '../src/content/index.ts';
import type { ChapterId } from '../src/content/index.ts';
import { TRAINING_STEPS } from '../src/shared/engine/modes.ts';
import { GUARD_MS, deathFlag, initialFlow, isUnlocked, nextChapter, reduceFlow, releaseScreen } from '../src/app/flow.ts';
import { validateProfile } from '../src/services/storage.ts';
import type { FlowEvent, FlowState, Screen } from '../src/app/flow.ts';
import { defaultProfile } from '../src/services/storage.ts';
import type { Progress } from '../src/services/storage.ts';

type Body = FlowEvent extends infer E ? (E extends unknown ? Omit<E, 'origin' | 'at'> : never) : never;
let clock = 10_000;
/** A pointer event: never guarded. */
const click = (s: FlowState, e: Body): FlowState => reduceFlow(s, { ...e, origin: 'pointer', at: (clock += 1) } as FlowEvent);
const progress = (p: Partial<Progress> = {}): Progress => ({ ...defaultProfile().progress, ...p });
const at = (s: FlowState): string => s.screen.name + ('scene' in s.screen ? `:${s.screen.scene}` : '') + ('chapter' in s.screen ? `:${s.screen.chapter}` : '');

describe('first use (REQ-FLW-01, REQ-FLW-02)', () => {
  it('v7 Play game: title, opening, story intro, every tutorial lesson (count from the list), then the MAP; a node plays the intro, then briefing and battle', () => {
    let s = initialFlow(progress());
    assert.equal(at(s), 'title');
    s = click(s, { type: 'begin-story' });
    assert.equal(at(s), 'opening', 'no character creation: the opening comes first');
    s = click(s, { type: 'opening-done' });
    assert.equal(at(s), 'cinematic:story-intro');
    assert.ok(s.progress.seenScenes.includes('opening'));
    s = click(s, { type: 'next' });
    assert.equal(at(s), 'training');
    assert.ok(s.progress.seenScenes.includes('story-intro'));
    for (let i = 0; i < TRAINING_STEPS.length - 1; i++) { s = click(s, { type: 'training-next' }); assert.equal(at(s), 'training'); assert.equal(s.screen.name === 'training' ? s.screen.step : -1, i + 1); }
    s = click(s, { type: 'training-next' });
    assert.equal(at(s), 'map', 'the tutorial ends on the map, never straight into an enemy');
    assert.equal(s.progress.trainingDone, true);
    assert.equal(nextChapter(s.progress), 'miso', 'the first level is the highlighted next node');
    s = click(s, { type: 'select-chapter', chapter: 'miso' });
    assert.equal(at(s), 'cinematic:miso-intro');
    s = click(s, { type: 'next' });
    assert.equal(at(s), 'briefing:miso');
    s = click(s, { type: 'start-battle' });
    assert.equal(at(s), 'battle:miso');
    assert.ok(TRAINING_STEPS.length > 6, 'the guided tutorial has more than the old six lessons');
  });

  it('skipping the opening, the story intro and the training lands in the same places as finishing them', () => {
    let s = click(click(initialFlow(progress()), { type: 'begin-story' }), { type: 'opening-done' });
    s = click(s, { type: 'skip' });
    assert.equal(at(s), 'training');
    s = click(s, { type: 'training-skip' });
    assert.equal(at(s), 'map');
  });

  it('a returning player resumes on the map with progress intact: no opening, intro or training again; the old wizard editor is unreachable', () => {
    const p = progress({ wizardSaved: true, trainingDone: true, seenScenes: ['story-intro', 'miso-intro', 'miso-release'], completed: ['miso'] });
    let s = click(initialFlow(p), { type: 'begin-story' });
    assert.equal(at(s), 'opening', 'a pre-v7 player sees the new opening once');
    s = click(s, { type: 'opening-done' });
    assert.equal(at(s), 'map');
    assert.deepEqual(s.progress.completed, ['miso'], 'no reset');
    s = click(s, { type: 'select-chapter', chapter: 'rattle' });
    assert.equal(at(s), 'cinematic:rattle-intro');
    const t = initialFlow(p);
    assert.equal(click(t, { type: 'open', target: 'wizard' }), t, 'no wizard editor');
    assert.equal(click(t, { type: 'wizard-done' }), t);
  });

  it('when every chapter is won, Play game goes to the map', () => {
    const p = progress({ wizardSaved: true, trainingDone: true, seenScenes: ['opening', 'story-intro'], completed: [...CHAPTER_IDS] });
    assert.equal(nextChapter(p), null);
    assert.equal(at(click(initialFlow(p), { type: 'begin-story' })), 'map');
  });

  it('events that do not belong to the current screen are ignored (same object)', () => {
    const s = initialFlow(progress());
    for (const e of [{ type: 'next' }, { type: 'start-battle' }, { type: 'battle-won' }, { type: 'retry' }, { type: 'quit-confirm' }, { type: 'training-next' }] as Body[]) {
      assert.equal(click(s, e), s, e.type);
    }
  });
});

describe('chapters: unlock, win, release (REQ-FLW-04, REQ-FLW-05)', () => {
  const ready = progress({ wizardSaved: true, trainingDone: true, seenScenes: ['story-intro'] });

  it('chapters unlock in order after a win', () => {
    assert.equal(isUnlocked(ready, 'miso'), true);
    assert.equal(isUnlocked(ready, 'rattle'), false);
    let s = click(initialFlow(ready), { type: 'open', target: 'map' });
    assert.equal(click(s, { type: 'select-chapter', chapter: 'rattle' }), s, 'a locked chapter does nothing');
    s = click(s, { type: 'select-chapter', chapter: 'miso' });
    s = click(click(click(s, { type: 'next' }), { type: 'start-battle' }), { type: 'battle-won' });
    assert.equal(at(s), 'finale:miso', 'a story win plays the finisher first');
    assert.deepEqual(s.progress.completed, ['miso'], 'the win is recorded before the finisher (closing the tab keeps it)');
    s = click(s, { type: 'finale-done' });
    assert.equal(at(s), 'result:miso');
    assert.deepEqual(s.progress.completed, ['miso']);
    assert.equal(isUnlocked(s.progress, 'rattle'), true);
    assert.equal(isUnlocked(s.progress, 'moth'), false);
  });

  it('a win continues to the release scene and then the map; the Devil ends at the credits', () => {
    let s: FlowState = { screen: { name: 'result', chapter: 'miso', mode: 'story', wpm: 0, outcome: 'won' }, progress: progress({ completed: ['miso'] }), guardUntil: 0 };
    s = click(s, { type: 'result-continue' });
    assert.equal(at(s), 'cinematic:miso-release');
    s = click(s, { type: 'next' });
    assert.equal(at(s), 'map');
    const devil = releaseScreen('devil', progress());
    assert.equal(devil.name === 'cinematic' ? devil.scene : '', 'victory');
    assert.equal(devil.name === 'cinematic' ? devil.next.name : '', 'credits');
    assert.equal(releaseScreen('devil', progress({ seenScenes: ['victory'] })).name, 'credits');
  });

  it('winning a chapter twice does not duplicate progress, and gallery replays never record wins', () => {
    let s: FlowState = { screen: { name: 'battle', chapter: 'miso', mode: 'story', wpm: 0 }, progress: progress({ completed: ['miso'] }), guardUntil: 0 };
    s = click(s, { type: 'battle-won' });
    assert.deepEqual(s.progress.completed, ['miso']);
    let g = click(initialFlow(progress()), { type: 'open', target: 'gallery' });
    g = click(g, { type: 'replay-scene', scene: 'victory' });
    assert.equal(at(g), 'cinematic:victory');
    g = click(g, { type: 'next' });
    assert.equal(at(g), 'gallery');
    assert.deepEqual(g.progress.completed, []);
    assert.deepEqual(g.progress.seenScenes, [], 'a replay does not mark the scene as seen');
  });

  it('practice results never touch story progress', () => {
    let s: FlowState = { screen: { name: 'battle', chapter: 'devil', mode: 'practice', wpm: 120 }, progress: progress(), guardUntil: 0 };
    s = click(s, { type: 'battle-won' });
    assert.deepEqual(s.progress.completed, []);
    assert.equal(at(click(s, { type: 'result-continue' })), 'practice');
  });
});

describe('defeat, retry and quit (REQ-FLW-06, REQ-FLW-07)', () => {
  const inBattle = (chapter: ChapterId, p: Progress = progress()): FlowState => ({ screen: { name: 'battle', chapter, mode: 'story', wpm: 0 }, progress: p, guardUntil: 0 });

  it('a loss shows the result panel; Retry goes to the briefing and never replays a cinematic, however often', () => {
    let s = click(inBattle('rattle'), { type: 'battle-lost' });
    assert.equal(at(s), 'finale:rattle', 'a story loss plays the death finale once');
    s = click(s, { type: 'finale-done' });
    assert.equal(at(s), 'result:rattle');
    for (let i = 0; i < 6; i++) {
      s = click(s, { type: 'retry' });
      assert.equal(at(s), 'briefing:rattle');
      s = click(click(s, { type: 'start-battle' }), { type: 'battle-lost' });
      assert.equal(at(s), 'result:rattle', 'a repeated loss goes straight to the result (no second automatic death)');
    }
  });

  it('v7: the FIRST Devil defeat plays the complete defeat scene (no generic death finale first), then the panel with its audio handled; later losses are fast', () => {
    let s = click(inBattle('devil'), { type: 'battle-lost' });
    assert.equal(at(s), 'cinematic:defeat');
    assert.ok(s.progress.seenScenes.includes(deathFlag('devil')), 'the first loss is recorded at once');
    s = click(s, { type: 'skip' });
    assert.equal(at(s), 'result:devil', 'no generic death finale before or after it');
    assert.equal(s.screen.name === 'result' ? s.screen.audioHandled : undefined, true, 'the result does not replay a death cry or laugh');
    s = click(click(click(s, { type: 'retry' }), { type: 'start-battle' }), { type: 'battle-lost' });
    assert.equal(at(s), 'result:devil', 'second loss: fast result');
    assert.equal(s.screen.name === 'result' ? s.screen.audioHandled : 'x', undefined, 'a fast result plays its own short ending once');
    s = click(s, { type: 'watch-defeat' });
    assert.equal(at(s), 'cinematic:defeat');
    s = click(s, { type: 'skip' });
    assert.equal(at(s), 'result:devil', 'skipping returns to the same panel');
    // The other chapters keep the death finale on their first loss.
    const m = click(inBattle('miso'), { type: 'battle-lost' });
    assert.equal(at(m), 'finale:miso');
  });

  it('Retry only exists after a loss', () => {
    const won: FlowState = { screen: { name: 'result', chapter: 'miso', mode: 'story', wpm: 0, outcome: 'won' }, progress: progress(), guardUntil: 0 };
    assert.equal(click(won, { type: 'retry' }), won);
  });

  it('practice retry goes back into the battle with the same pace', () => {
    const lost: FlowState = { screen: { name: 'result', chapter: 'moth', mode: 'practice', wpm: 90, outcome: 'lost' }, progress: progress(), guardUntil: 0 };
    const s = click(lost, { type: 'retry' });
    assert.deepEqual(s.screen, { name: 'battle', chapter: 'moth', mode: 'practice', wpm: 90 });
  });

  it('quit asks first: cancel returns to the same battle, confirm leaves without a win or loss', () => {
    const b = inBattle('miso');
    let s = click(b, { type: 'quit-request' });
    assert.equal(s.screen.name, 'quit');
    assert.deepEqual(click(s, { type: 'quit-cancel' }).screen, b.screen);
    s = click(s, { type: 'quit-confirm' });
    assert.equal(at(s), 'map');
    assert.deepEqual(s.progress, b.progress);
    const practice = click(click({ ...b, screen: { name: 'battle', chapter: 'miso', mode: 'practice', wpm: 30 } }, { type: 'quit-request' }), { type: 'quit-confirm' });
    assert.equal(at(practice), 'practice');
  });

  it('opening other screens is impossible mid-battle, mid-scene or while the quit dialog is open', () => {
    const b = inBattle('miso');
    assert.equal(click(b, { type: 'open', target: 'title' }), b);
    const q = click(b, { type: 'quit-request' });
    assert.equal(click(q, { type: 'open', target: 'title' }), q);
  });
});

describe('keyboard guard (REQ-FLW-03)', () => {
  const at0 = 50_000;
  const keyEv = (type: 'begin-story' | 'opening-done' | 'next', t: number, repeat = false): FlowEvent => ({ type, origin: 'key', at: t, repeat } as FlowEvent);

  it('a held Enter (key repeat) advances at most one screen', () => {
    let s = initialFlow(progress());
    s = reduceFlow(s, keyEv('begin-story', at0));
    assert.equal(at(s), 'opening');
    let steps = 0;
    for (let t = at0 + 30; t < at0 + 3000; t += 30) {
      const before = s;
      s = reduceFlow(s, keyEv('opening-done', t, true));
      if (s !== before) steps++;
    }
    assert.equal(steps, 0);
    assert.equal(at(s), 'opening');
  });

  it('a fresh key press inside the guard window is dropped; after the window it works', () => {
    let s = reduceFlow(initialFlow(progress()), keyEv('begin-story', at0));
    assert.equal(at(s), 'opening');
    assert.equal(reduceFlow(s, keyEv('opening-done', at0 + GUARD_MS - 1)), s);
    s = reduceFlow(s, keyEv('opening-done', at0 + GUARD_MS + 1));
    assert.equal(at(s), 'cinematic:story-intro');
  });

  it('mouse and touch are never delayed: a click right after a key transition works at once', () => {
    let s = reduceFlow(initialFlow(progress()), keyEv('begin-story', at0));
    s = reduceFlow(s, { type: 'opening-done', origin: 'pointer', at: at0 + 1 });
    assert.equal(at(s), 'cinematic:story-intro');
    s = reduceFlow(s, { type: 'next', origin: 'pointer', at: at0 + 2 });
    assert.equal(at(s), 'training');
  });

  it('a click transition does not start a guard, so a key press right after it works', () => {
    let s = reduceFlow(initialFlow(progress()), { type: 'begin-story', origin: 'pointer', at: at0 });
    s = reduceFlow(s, keyEv('opening-done', at0 + 5));
    assert.equal(at(s), 'cinematic:story-intro');
  });

  it('system events (battle end from the last typed key) start the guard so typing cannot press the result button', () => {
    let s: FlowState = { screen: { name: 'battle', chapter: 'miso', mode: 'story', wpm: 0 }, progress: progress(), guardUntil: 0 };
    s = reduceFlow(s, { type: 'battle-lost', origin: 'system', at: at0 });
    assert.equal(at(s), 'finale:miso');
    assert.equal(reduceFlow(s, { type: 'finale-done', origin: 'key', at: at0 + 100 }), s, 'a typed key cannot skip the finale at once');
    s = reduceFlow(s, { type: 'finale-done', origin: 'pointer', at: at0 + 100 });
    assert.equal(at(s), 'result:miso');
    s = { ...s, guardUntil: at0 + 400 };
    assert.equal(reduceFlow(s, { type: 'retry', origin: 'key', at: at0 + 100 }), s);
    assert.equal(at(reduceFlow(s, { type: 'retry', origin: 'pointer', at: at0 + 100 })), 'briefing:miso');
  });
});

describe('no traps and no loops', () => {
  const EVENTS = (): Body[] => {
    const out: Body[] = [
      { type: 'begin-story' }, { type: 'continue' }, { type: 'wizard-done' }, { type: 'opening-done' }, { type: 'next' }, { type: 'skip' }, { type: 'training-next' },
      { type: 'training-skip' }, { type: 'start-battle' }, { type: 'battle-won' }, { type: 'battle-lost' }, { type: 'retry' },
      { type: 'result-continue' }, { type: 'quit-request' }, { type: 'quit-confirm' }, { type: 'quit-cancel' }, { type: 'watch-defeat' },
      { type: 'replay-scene', scene: 'victory' }, { type: 'replay-scene', scene: 'opening' }, { type: 'start-practice', chapter: 'moth', wpm: 80 },
      { type: 'finale-done' }, { type: 'replay-finale', kind: 'finisher', chapter: 'devil' }, { type: 'replay-finale', kind: 'death', chapter: 'miso' },
    ];
    for (const target of ['practice', 'duel', 'wizard', 'gallery', 'credits', 'title', 'map'] as const) out.push({ type: 'open', target });
    for (const chapter of CHAPTER_IDS) out.push({ type: 'select-chapter', chapter });
    return out;
  };
  // States are merged by screen, completed chapters and training status (not by which scenes were seen), which keeps
  // the exploration finite. Merging is an approximation: the check finds traps by screen structure.
  const keyOf = (s: FlowState) => JSON.stringify([s.screen, s.progress.completed, s.progress.trainingDone, s.progress.wizardSaved]);

  it('from every reachable state the title can be reached again, and every state has a way out', () => {
    const seen = new Map<string, FlowState>();
    const edges = new Map<string, string[]>();
    const queue: FlowState[] = [initialFlow(progress())];
    seen.set(keyOf(queue[0] as FlowState), queue[0] as FlowState);
    let t = 1_000_000;
    while (queue.length && seen.size < 6000) {
      const s = queue.shift() as FlowState;
      const out: string[] = [];
      for (const e of EVENTS()) {
        const n = reduceFlow(s, { ...e, origin: 'pointer', at: (t += 1) } as FlowEvent);
        if (n === s) continue;
        const k = keyOf(n);
        out.push(k);
        if (!seen.has(k)) { seen.set(k, n); queue.push(n); }
      }
      edges.set(keyOf(s), out);
    }
    assert.ok(seen.size > 30, `explored ${seen.size} states`);
    // Reverse reachability of any title state.
    const titles = [...seen].filter(([, s]) => s.screen.name === 'title').map(([k]) => k);
    const canReach = new Set(titles);
    for (let changed = true; changed;) {
      changed = false;
      for (const [k, outs] of edges) if (!canReach.has(k) && outs.some(o => canReach.has(o))) { canReach.add(k); changed = true; }
    }
    const trapped = [...seen].filter(([k]) => edges.has(k) && !canReach.has(k)).map(([, s]) => s.screen.name);
    assert.deepEqual(trapped, [], 'every explored state can get back to the title');
    for (const [k, outs] of edges) assert.ok(outs.length > 0, `no way out of ${k.slice(0, 80)}`);
  });

  it('reducing with no events changes nothing: there are no timer-driven transitions', () => {
    const s = initialFlow(progress());
    assert.equal(reduceFlow(s, { type: 'next', origin: 'system', at: 5 } as FlowEvent), s);
  });

  it('the screen union covers every name the UI will render', () => {
    const names: Screen['name'][] = ['title', 'wizard', 'cinematic', 'training', 'map', 'briefing', 'battle', 'quit', 'result', 'practice', 'duel', 'gallery', 'credits', 'finale'];
    assert.equal(new Set(names).size, 14);
  });
});

describe('v4 finale (finisher and death)', () => {
  const won = (mode: 'story' | 'practice', chapter: ChapterId = 'moth'): FlowState =>
    click({ screen: { name: 'battle', chapter, mode, wpm: mode === 'practice' ? 60 : 0 }, progress: progress(), guardUntil: 0 }, { type: 'battle-won' });

  it('a story win goes battle -> finisher -> result exactly once; finale-done twice does nothing more', () => {
    let s = won('story');
    assert.equal(s.screen.name === 'finale' ? `${s.screen.kind}:${String(s.screen.replay)}` : '', 'finisher:false');
    s = click(s, { type: 'finale-done' });
    assert.equal(at(s), 'result:moth');
    assert.equal(click(s, { type: 'finale-done' }), s, 'no way back into the finisher from the result');
    assert.equal(click(s, { type: 'battle-won' }), s, 'a second battle-won (StrictMode, late event) does nothing');
  });

  it('practice wins and losses go straight to the result (fast); a replay is optional and records nothing', () => {
    let s = won('practice');
    assert.equal(at(s), 'result:moth');
    assert.deepEqual(s.progress.completed, []);
    const r = click(s, { type: 'replay-finale', kind: 'finisher', chapter: 'moth' });
    assert.equal(r.screen.name === 'finale' ? String(r.screen.replay) : '', 'true');
    assert.equal(at(click(r, { type: 'finale-done' })), 'result:moth', 'the replay returns to the same result');
    s = click({ screen: { name: 'battle', chapter: 'miso', mode: 'practice', wpm: 60 }, progress: progress(), guardUntil: 0 }, { type: 'battle-lost' });
    assert.equal(at(s), 'result:miso');
  });

  it('gallery replay of a finisher returns to the gallery and records nothing', () => {
    let g = click(initialFlow(progress()), { type: 'open', target: 'gallery' });
    g = click(g, { type: 'replay-finale', kind: 'finisher', chapter: 'devil' });
    assert.equal(at(g), 'finale:devil');
    g = click(g, { type: 'finale-done' });
    assert.equal(at(g), 'gallery');
    assert.deepEqual(g.progress.completed, []);
  });

  it('a held key cannot skip the finale; a click can at once; other screens cannot be opened from it', () => {
    const t0 = 50_000;
    let s: FlowState = { screen: { name: 'battle', chapter: 'rattle', mode: 'story', wpm: 0 }, progress: progress(), guardUntil: 0 };
    s = reduceFlow(s, { type: 'battle-won', origin: 'system', at: t0 });
    assert.equal(reduceFlow(s, { type: 'finale-done', origin: 'key', at: t0 + 500, repeat: true }), s, 'key repeat is ignored');
    assert.equal(reduceFlow(s, { type: 'finale-done', origin: 'key', at: t0 + 200 }), s, 'inside the 400 ms guard');
    assert.equal(at(reduceFlow(s, { type: 'finale-done', origin: 'key', at: t0 + GUARD_MS + 1 })), 'result:rattle');
    assert.equal(at(reduceFlow(s, { type: 'finale-done', origin: 'pointer', at: t0 + 1 })), 'result:rattle');
    assert.equal(click(s, { type: 'open', target: 'title' }), s);
  });
});

describe('v4 first and repeated story death', () => {
  const lose = (s: FlowState): FlowState => click(s, { type: 'battle-lost' });
  const battle = (chapter: ChapterId, p: Progress): FlowState => ({ screen: { name: 'battle', chapter, mode: 'story', wpm: 0 }, progress: p, guardUntil: 0 });

  it('only the first real loss of a chapter plays the death automatically; the flag is per chapter', () => {
    let s = lose(battle('miso', progress()));
    assert.equal(at(s), 'finale:miso');
    assert.ok(s.progress.seenScenes.includes(deathFlag('miso')), 'flag set at the real loss (tab close keeps it)');
    s = click(s, { type: 'finale-done' });
    assert.equal(s.screen.name === 'result' ? String(s.screen.audioHandled) : '', 'true', 'the result after the death finale stays quiet');
    const again = lose(battle('miso', s.progress));
    assert.equal(at(again), 'result:miso');
    assert.equal(again.screen.name === 'result' ? again.screen.audioHandled : 'x', undefined, 'a fast repeat result may play its own brief reaction');
    assert.equal(at(lose(battle('rattle', s.progress))), 'finale:rattle', 'another chapter still gets its first death');
  });

  it('Replay the death goes back to the same result, records nothing, and the result stays quiet afterwards', () => {
    const p = progress({ seenScenes: [deathFlag('moth')] });
    let s = lose(battle('moth', p));
    assert.equal(at(s), 'result:moth');
    s = click(s, { type: 'replay-finale', kind: 'death', chapter: 'moth' });
    assert.equal(s.screen.name === 'finale' ? `${s.screen.kind}:${String(s.screen.replay)}` : '', 'death:true');
    s = click(s, { type: 'finale-done' });
    assert.equal(at(s), 'result:moth');
    assert.equal(s.screen.name === 'result' ? String(s.screen.audioHandled) : '', 'true');
    assert.deepEqual(s.progress.seenScenes, [deathFlag('moth')]);
    assert.equal(at(click(s, { type: 'retry' })), 'briefing:moth', 'Retry stays immediate');
  });

  it('the first-death flag survives the saved-profile validation (reload)', () => {
    const p = lose(battle('devil', progress())).progress;
    const saved = validateProfile(JSON.parse(JSON.stringify({ v: 1, progress: p })));
    assert.ok(saved.progress.seenScenes.includes(deathFlag('devil')));
    assert.equal(at(lose(battle('devil', saved.progress))), 'result:devil');
  });

  it('practice is always a fast result, won or lost, with no flag', () => {
    const pr = (o: 'battle-won' | 'battle-lost') => click({ screen: { name: 'battle', chapter: 'miso', mode: 'practice', wpm: 40 }, progress: progress(), guardUntil: 0 }, { type: o });
    assert.equal(at(pr('battle-won')), 'result:miso');
    assert.equal(at(pr('battle-lost')), 'result:miso');
    assert.deepEqual(pr('battle-lost').progress.seenScenes, []);
  });

  it('a story win: finisher, then a quiet result (the finisher played the win audio)', () => {
    let s = click(battle('rattle', progress()), { type: 'battle-won' });
    s = click(s, { type: 'finale-done' });
    assert.equal(s.screen.name === 'result' ? `${s.screen.outcome}:${String(s.screen.audioHandled)}` : '', 'won:true');
  });
});
