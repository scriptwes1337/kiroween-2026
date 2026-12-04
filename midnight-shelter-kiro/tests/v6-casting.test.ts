// v6 casting states: one 'prepare' per spell (never per key), release only on a real launch, pose priority, the
// rival's windup cadence unchanged, the PvP public events, the preparation cue and the pose-art registry.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apply, step } from '../src/shared/engine/battle.ts';
import { BOSS_PLANS } from '../src/shared/engine/balance.ts';
import { duelConfig, practiceConfig, storyConfig } from '../src/shared/engine/modes.ts';
import type { Battle, GameEvent } from '../src/shared/engine/types.ts';
import { RELEASE_SECONDS, actorPose, castCaption, poseOf } from '../src/battle/fx/events.ts';
import { nextStrip } from '../src/battle/stripEvent.ts';
import { PREPARE_CUE, actionsFor, sfxKey } from '../src/services/audio/director.ts';
import { POSE_ACTORS, POSE_ART, poseArtFor, poseArtPath, poseArtState } from '../src/ui/poseArt.ts';
import { begin, choose, edit, press, run, typeText } from './helpers.ts';

/** Steps in small increments and collects every event the engine emits (the event list is capped, this is not). */
function collect(b: Battle, seconds: number, dt = 0.05): { b: Battle; seen: GameEvent[] } {
  const seen: GameEvent[] = [];
  let last = b.events.at(-1)?.id ?? 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    b = step(b, dt);
    for (const e of b.events) if (e.id > last) { seen.push(e); last = e.id; }
  }
  return { b, seen };
}
const quietStory = () => begin({ ...storyConfig('miso', 7), rivalWpm: 0, opening: [] });

describe('v6 player preparation and release (engine events)', () => {
  it('choosing a card emits exactly one prepare (side a, the card name); typing keys and time add none', () => {
    let b = quietStory();
    const before = b.events.filter(e => e.kind === 'prepare').length;
    b = choose(b, 1);
    const task = b.sides.a.task;
    assert.ok(task);
    const preps = b.events.filter(e => e.kind === 'prepare');
    assert.equal(preps.length - before, 1);
    assert.deepEqual({ side: preps.at(-1)?.side, spell: preps.at(-1)?.spell }, { side: 'a', spell: task.name });
    b = typeText(b, task.text.slice(0, Math.max(1, task.text.length - 1)));
    b = press(b, '#'); b = press(b, 'Backspace');
    b = run(b, 2);
    assert.equal(b.events.filter(e => e.kind === 'prepare').length - before, 1, 'no prepare per key, per typo or per tick');
  });

  it('the finished card emits one launch with its spell name, and the release pose lasts RELEASE_SECONDS of engine time', () => {
    let b = choose(quietStory(), 1);
    const task = b.sides.a.task;
    assert.ok(task);
    assert.equal(poseOf(actorPose(b, 'a')), 'prepare');
    b = typeText(b, task.text);
    const launches = b.events.filter(e => e.kind === 'launch' && e.side === 'a');
    assert.equal(launches.length, 1);
    assert.equal(launches[0]?.spell, task.name);
    assert.equal(actorPose(b, 'a'), 'release');
    assert.deepEqual(castCaption(b, 'a')?.kind, 'release');
    assert.equal(castCaption(b, 'a')?.spell, task.name);
    b = run(b, RELEASE_SECONDS - 0.1);
    assert.equal(actorPose(b, 'a'), 'release', 'still releasing just before the window ends');
    b = run(b, 0.2);
    assert.equal(actorPose(b, 'a'), 'idle', 'then idle (choosing the next card)');
    assert.equal(castCaption(b, 'a'), null);
    assert.ok(RELEASE_SECONDS >= 0.7 && RELEASE_SECONDS <= 1.0);
  });

  it('panic (a typo) wins over preparing for its 1 s, then the underlying prepare returns', () => {
    let b = choose(quietStory(), 1);
    b = press(b, '#');
    assert.equal(actorPose(b, 'a'), 'panic');
    b = run(b, 1.05);
    assert.equal(actorPose(b, 'a'), 'prepare', 'still typing the same spell');
  });

  it('opening the final seal and hiding a memory word each emit one prepare', () => {
    let b = begin({ ...storyConfig('miso', 9), rivalWpm: 0, opening: [], script: ['memory'] });
    b = apply(b, { side: 'a', t: 'confirm' });
    const { b: hidden, seen } = collect(b, 3.2);
    assert.equal(hidden.sides.a.stage, 'memory-hidden');
    assert.deepEqual(seen.filter(e => e.kind === 'prepare').map(e => e.spell), ['Memory ward']);
    let f = edit(quietStory(), d => { d.sides.b.spirit = 1; });
    f = choose(f, 1);
    const t = f.sides.a.task;
    assert.ok(t);
    // Real play: a damaging card breaks the rival ward; the final seal opens with one prepare.
    const { b: done } = collect(typeText(f, t.text), 3.5);
    const sealPreps = done.events.filter(e => e.kind === 'prepare' && e.spell === 'Final seal');
    assert.equal(done.sides.a.stage, 'final');
    assert.equal(sealPreps.length, 1);
  });

  it('no accuracy gate came back: a wrong key still costs Spirit and is never progress', () => {
    let b = choose(quietStory(), 1);
    const sp = b.sides.a.spirit;
    b = press(b, '#');
    assert.ok(b.sides.a.spirit < sp);
    assert.equal(b.config.gate, 0);
  });
});

describe('v6 rival windup preparation (bot)', () => {
  it('each windup start emits one prepare and each launch one release; the cadence is the same pace as before', () => {
    const wpm = 60;
    let b = begin({ ...practiceConfig('miso', 5, wpm), opening: [], hints: false });
    const plan = BOSS_PLANS.miso;
    const first = plan.moves[plan.phases[0]?.pattern[0] ?? plan.fallback];
    assert.ok(first);
    assert.equal(b.events.filter(e => e.kind === 'prepare' && e.side === 'b').at(-1)?.spell, first.name, 'the first windup starts with the battle');
    assert.equal(actorPose(b, 'b'), 'prepare');
    const { seen } = collect(b, 20);
    const launches = seen.filter(e => e.kind === 'launch' && e.side === 'b');
    const preps = seen.filter(e => e.kind === 'prepare' && e.side === 'b');
    assert.ok(launches.length >= 3, `${launches.length} launches`);
    // one prepare per new move: every launch except possibly volley extras is followed by the next windup's prepare
    assert.ok(preps.length >= launches.length - 1 && preps.length <= launches.length + 1, `${preps.length} prepares vs ${launches.length} launches`);
    // The first launch still comes after the move's characters at the rival's pace (v3 cadence unchanged).
    const firstAt = (launches[0]?.at ?? 0) - (b.events.find(e => e.kind === 'start')?.at ?? 0);
    assert.ok(Math.abs(firstAt - first.chars / (wpm * 5 / 60)) < 0.11, `first launch after ${firstAt} s`);
    b = begin({ ...practiceConfig('miso', 5, wpm), opening: [], hints: false });
    b = run(b, first.chars / (wpm * 5 / 60) + 0.05);
    assert.equal(actorPose(b, 'b'), 'release');
  });

  it('the strip never announces a prepare (the caster pop-up shows it; one live event, not two)', () => {
    let b = choose(quietStory(), 1);
    const s = nextStrip(null, b.events, b.time);
    assert.ok(s && !/prepares/.test(s.text), s?.text);
  });
});

describe('v6 PvP: both sides prepare and release from public events', () => {
  it('a duel side choosing a card emits a prepare for that side with the public spell name', () => {
    let b = begin({ ...duelConfig(3, { a: 'Ada', b: 'Bo' }), hints: false });
    b = choose(b, 1, 'b');
    const e = b.events.filter(x => x.kind === 'prepare').at(-1);
    assert.equal(e?.side, 'b');
    assert.equal(e?.spell, b.sides.b.task?.name);
    assert.equal(actorPose(b, 'b'), 'prepare');
    // An opponent view without the task text (as the duel client builds it) still reads 'prepare' from the event.
    const view = edit(b, d => { d.sides.b.task = null; });
    assert.equal(actorPose(view, 'b'), 'prepare');
    assert.equal(castCaption(view, 'b')?.spell, e?.spell);
  });
});

describe('v6 audio and pose art', () => {
  it('a prepare plays the existing charged cue once, distinct from every release (attack) effect; no voice or bark', () => {
    const ev = { id: 1, at: 0, kind: 'prepare', side: 'b', target: 'a', spell: 'Custard Pie', text: '' } as GameEvent;
    const acts = actionsFor(ev, { boss: 'clown', voice: 'ember' });
    assert.deepEqual(acts, [{ t: 'cue', key: PREPARE_CUE }]);
    for (const f of ['player', 'clown', 'undertaker', 'revenant', 'devil'] as const) assert.notEqual(PREPARE_CUE, sfxKey(f, 'attack'));
    assert.deepEqual(actionsFor({ ...ev, side: 'a' }, { boss: 'clown', voice: 'ash' }), [{ t: 'cue', key: PREPARE_CUE }]);
  });

  it('v7: exactly the 10 shipped pose images are delivered (Ember and the four enemies); the 6 preset images are unused, never requested', async () => {
    const { existsSync } = await import('node:fs');
    assert.equal(POSE_ACTORS.length, 8);
    const delivered: string[] = [];
    for (const a of POSE_ACTORS) for (const k of ['prepare', 'release'] as const) {
      const file = `public${poseArtPath(a, k)}`;
      assert.equal(poseArtPath(a, k), `/v6/poses/${a}-${k}.webp`);
      if (['ember', 'clown', 'undertaker', 'revenant', 'devil'].includes(a)) {
        assert.equal(POSE_ART[a][k], 'delivered');
        assert.equal(poseArtFor(a, k), `/v6/poses/${a}-${k}.webp`);
        assert.equal(poseArtState(a, k), 'delivered');
        assert.ok(existsSync(file), `${file} exists`);
        delivered.push(`${a}-${k}`);
      } else {
        assert.equal(POSE_ART[a][k], 'unused');
        assert.equal(poseArtFor(a, k), null, 'an unused pose is never requested');
        assert.equal(poseArtState(a, k), 'unused');
        assert.equal(existsSync(file), false, `${file} must not exist (not shipped)`);
      }
    }
    assert.equal(delivered.length, 10);
    assert.equal(poseArtFor('ember', 'idle'), null, 'idle keeps the existing image');
    assert.equal(poseArtFor('custom', 'prepare'), null, 'an unknown actor never gets painted pose art');
  });
});

describe('v6: no player-facing copy promises an accuracy requirement (the gate is gone since v5)', () => {
  it('no UI source or content string says the seal needs accuracy', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const walk = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const files = [...walk('src'), ...walk('content')].filter(f => /\.(tsx?|json)$/.test(f));
    const bad = files.filter(f => /accuracy must|enough accuracy|% accuracy for the seal|needed \$\{|need \$\{[^}]*\}%/i.test(readFileSync(f, 'utf8')));
    assert.deepEqual(bad, []);
  });
});
