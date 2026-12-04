// AudioController lifecycle against a recording test double of the audio graph (REQ-AUD-01..03, REQ-AUD-05).
// This proves call order and state, not what a listener hears. Real decode and playback progress are checked by qa/media.mjs.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AudioController, DUCK_LEVEL, LATE_CUE_MS, MAX_CONCURRENT_LOADS, cueUrl, fallbackCue, voiceUrl } from '../src/services/audio/controller.ts';
import type { AudioDeps, ContextLike, GainLike, NodeLike, ParamLike, SourceLike } from '../src/services/audio/controller.ts';

const LEVELS = { master: 80, music: 50, effects: 60, voice: 70, muted: false };

class FakeParam implements ParamLike {
  value = 1;
  targets: number[] = [];
  setTargetAtTime(v: number): void { this.targets.push(v); this.value = v; }
}
class FakeNode implements NodeLike {
  to: NodeLike[] = [];
  connect(n: NodeLike): NodeLike { this.to.push(n); return n; }
}
class FakeGain extends FakeNode implements GainLike { gain = new FakeParam(); }
class FakeSource extends FakeNode implements SourceLike {
  buffer: unknown = null; loop = false; onended: (() => void) | null = null;
  started = 0; stopped = 0;
  start(): void { this.started++; }
  stop(): void { this.stopped++; }
  /** The sound reached its natural end. */
  end(): void { this.onended?.(); }
}
class FakeContext implements ContextLike {
  currentTime = 0; state = 'running'; destination = new FakeNode();
  gains: FakeGain[] = []; sources: FakeSource[] = []; limiter = new FakeNode();
  resumes = 0; suspends = 0; closed = 0;
  createGain(): GainLike { const g = new FakeGain(); this.gains.push(g); return g; }
  createBufferSource(): SourceLike { const s = new FakeSource(); this.sources.push(s); return s; }
  createDynamicsCompressor(): NodeLike { return this.limiter; }
  async decodeAudioData(data: ArrayBuffer): Promise<unknown> { return { bytes: data.byteLength }; }
  async resume(): Promise<void> { this.resumes++; }
  async suspend(): Promise<void> { this.suspends++; }
  close(): Promise<void> { this.closed++; return Promise.resolve(); }
}

interface Rig { audio: AudioController; ctx: FakeContext; clock: { t: number }; urls: string[]; release: (url?: string) => void; fail: Set<string>; pending: Map<string, Array<() => void>>; contexts: FakeContext[] }

/** `hold` keeps fetches pending until `release` is called, so tests control when a decode completes. */
function rig(hold = false, random?: () => number): Rig {
  const clock = { t: 1000 };
  const urls: string[] = [];
  const fail = new Set<string>();
  const pending = new Map<string, Array<() => void>>();
  const contexts: FakeContext[] = [];
  const deps: AudioDeps = {
    createContext: () => { const c = new FakeContext(); contexts.push(c); return c; },
    fetchBytes: url => {
      urls.push(url);
      if (fail.has(url)) return Promise.reject(new Error('404'));
      const bytes = new ArrayBuffer(8);
      if (!hold) return Promise.resolve(bytes);
      return new Promise<ArrayBuffer>(res => { const q = pending.get(url) ?? []; q.push(() => res(bytes)); pending.set(url, q); });
    },
    now: () => clock.t,
    ...(random ? { random } : {}),
  };
  const audio = new AudioController(deps);
  const r: Rig = {
    audio, clock, urls, fail, pending, contexts, get ctx() { return contexts[0] as FakeContext; },
    release: url => { for (const [u, q] of pending) if (!url || u === url) { pending.delete(u); for (const f of q) f(); } },
  };
  return r;
}
const tick = async (n = 6): Promise<void> => { for (let i = 0; i < n; i++) await Promise.resolve(); await new Promise(r => setImmediate(r)); };
const buses = (c: FakeContext): { master: FakeGain; music: FakeGain; effects: FakeGain; voice: FakeGain } => {
  const [master, music, effects, voice] = c.gains as [FakeGain, FakeGain, FakeGain, FakeGain];
  return { master, music, effects, voice };
};
const last = (p: FakeParam): number => p.targets[p.targets.length - 1] as number;

describe('sound is off until the player turns it on (REQ-AUD-01)', () => {
  it('nothing loads or plays before enable()', async () => {
    const r = rig();
    r.audio.playCue('hit'); r.audio.playVoice('x'); r.audio.setMusic('menu'); r.audio.setAmbience('ambience');
    await tick();
    assert.equal(r.urls.length, 0);
    assert.equal(r.contexts.length, 0);
    assert.equal(r.audio.status().enabled, false);
  });

  it('enable() builds buses -> master -> limiter -> destination and resumes the context', () => {
    const r = rig();
    r.audio.enable();
    const { master, music, effects, voice } = buses(r.ctx);
    assert.ok(master.to.includes(r.ctx.limiter), 'master feeds the limiter');
    assert.ok(r.ctx.limiter.to.includes(r.ctx.destination), 'limiter feeds the destination');
    for (const b of [music, effects, voice]) assert.ok(b.to.includes(master));
    assert.equal(r.ctx.resumes, 1);
    assert.equal(r.audio.status().enabled, true);
  });

  it('a context that cannot be created leaves sound off and does not throw', () => {
    const audio = new AudioController({ createContext: () => { throw new Error('no audio'); }, fetchBytes: async () => new ArrayBuffer(1), now: () => 0 });
    audio.enable();
    assert.equal(audio.status().enabled, false);
    audio.playCue('hit');
  });

  it('disable() stops everything, closes the context and drops the cache', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); r.audio.playVoice('player-ember-cast');
    await tick();
    const ctx = r.ctx;
    r.audio.disable();
    assert.equal(r.audio.status().enabled, false);
    assert.equal(r.audio.status().voice, null);
    assert.equal(ctx.closed, 1);
    r.audio.enable();
    r.audio.playCue('hit');
    await tick();
    assert.equal(r.contexts.length, 2, 'a fresh context after re-enable');
  });
});

describe('master, mute and per-bus levels (REQ-AUD-01)', () => {
  it('four levels map to gains 0..1 and clamp', () => {
    const r = rig();
    r.audio.enable();
    r.audio.setLevels({ master: 80, music: 50, effects: 150, voice: -5, muted: false });
    const b = buses(r.ctx);
    assert.equal(last(b.master.gain), 0.8);
    assert.equal(last(b.music.gain), 0.5);
    assert.equal(last(b.effects.gain), 1);
    assert.equal(last(b.voice.gain), 0);
  });

  it('master 0 silences the master gain while the buses keep their own levels', () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels({ ...LEVELS, master: 0 });
    const b = buses(r.ctx);
    assert.equal(last(b.master.gain), 0);
    assert.equal(last(b.music.gain), 0.5);
  });

  it('mute sets master to 0, cancels the voice, and unmute restores the master level', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('player-ember-cast');
    await tick();
    assert.equal(r.audio.status().voice, 'player-ember-cast');
    r.audio.setLevels({ ...LEVELS, muted: true });
    const b = buses(r.ctx);
    assert.equal(last(b.master.gain), 0);
    assert.equal(r.audio.status().voice, null, 'mute cancels dialogue');
    assert.equal(r.ctx.sources.at(-1)?.stopped, 1);
    r.audio.setLevels(LEVELS);
    assert.equal(last(b.master.gain), 0.8);
  });

  it('a voice asked for while muted never starts and does not duck', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels({ ...LEVELS, muted: true });
    r.audio.playVoice('player-ember-cast');
    await tick();
    assert.equal(r.urls.length, 0);
    assert.equal(r.audio.status().ducked, false);
    assert.equal(r.audio.bark('x', 1000), false);
  });
});

describe('dialogue is exclusive, ducks music and cancels cleanly (REQ-AUD-02)', () => {
  it('duck on start, restore when the line ends, then() runs once', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    let done = 0;
    r.audio.playVoice('clown-laugh', () => { done++; });
    assert.equal(r.audio.status().ducked, true, 'ducks while loading');
    assert.equal(last(buses(r.ctx).music.gain), 0.5 * DUCK_LEVEL);
    await tick();
    const src = r.ctx.sources.at(-1) as FakeSource;
    assert.equal(src.started, 1);
    src.end();
    assert.equal(r.audio.status().ducked, false);
    assert.equal(last(buses(r.ctx).music.gain), 0.5);
    assert.equal(done, 1);
    src.end();
    assert.equal(done, 1, 'a second end event is ignored');
  });

  it('a new line stops the previous one, and the old line never calls then()', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    let first = 0;
    r.audio.playVoice('a', () => { first++; });
    await tick();
    const s1 = r.ctx.sources.at(-1) as FakeSource;
    r.audio.playVoice('b');
    await tick();
    assert.equal(s1.stopped, 1);
    s1.end();
    assert.equal(first, 0);
    assert.equal(r.audio.status().voice, 'b');
    assert.equal(r.audio.status().ducked, true, 'still ducked for the new line');
  });

  it('late-start guard: a line cancelled while still loading never starts', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('slow');
    r.audio.cancelVoice();
    r.release();
    await tick();
    assert.equal(r.ctx.sources.length, 0);
    assert.equal(r.audio.status().ducked, false);
  });

  it('scoped cancel: cancelVoiceIf(key) stops that voice even while it is still decoding, never another voice', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('v7:tutorial-curse');
    assert.equal(r.audio.cancelVoiceIf('v7:tutorial-cast'), false, 'a different key is left alone');
    assert.equal(r.audio.cancelVoiceIf('v7:tutorial-curse'), true, 'the pending request is cancelled');
    r.release();
    await tick();
    assert.equal(r.ctx.sources.length, 0, 'the late decode never speaks');
    assert.equal(r.audio.status().ducked, false);
    // A game voice that replaced it (or is playing) is not touched by a later scoped cancel of the tutorial key.
    r.audio.playVoice('v7:tutorial-cast'); r.audio.playVoice('warden-curse');
    assert.equal(r.audio.cancelVoiceIf('v7:tutorial-cast'), false);
    r.release();
    await tick();
    assert.equal(r.audio.status().voice, 'warden-curse');
    // After a natural end nothing is pending, so a scoped cancel is a no-op.
    r.ctx.sources[r.ctx.sources.length - 1]?.end();
    assert.equal(r.audio.cancelVoiceIf('warden-curse'), false);
  });

  it('late-start guard: a second line replaces a still-loading first line', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('one'); r.audio.playVoice('two');
    r.release();
    await tick();
    assert.equal(r.ctx.sources.length, 1);
    assert.equal(r.audio.status().voice, 'two');
  });

  it('leaving (cancelVoice) mid-line stops the source and releases the duck', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('line');
    await tick();
    r.audio.cancelVoice();
    assert.equal((r.ctx.sources.at(-1) as FakeSource).stopped, 1);
    assert.equal(r.audio.status().ducked, false);
    assert.equal(last(buses(r.ctx).music.gain), 0.5);
  });

  it('a missing or undecodable voice file fails silent and releases the duck', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(voiceUrl('gone'));
    r.audio.playVoice('gone');
    await tick();
    assert.equal(r.ctx.sources.length, 0);
    assert.equal(r.audio.status().ducked, false);
    assert.equal(r.audio.status().voice, null);
  });

  it('a sequence plays in order; a cancel in the middle ends the chain', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoiceSequence(['cry', 'laugh', 'again']);
    await tick();
    assert.equal(r.audio.status().voice, 'cry');
    (r.ctx.sources.at(-1) as FakeSource).end();
    await tick();
    assert.equal(r.audio.status().voice, 'laugh');
    r.audio.cancelVoice();
    await tick();
    assert.equal(r.audio.status().voice, null);
    assert.equal(r.ctx.sources.length, 2, 'the third line never started');
  });

  it('a complete sequence ends with the duck released', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoiceSequence(['cry', 'laugh']);
    await tick();
    (r.ctx.sources.at(-1) as FakeSource).end(); await tick();
    (r.ctx.sources.at(-1) as FakeSource).end(); await tick();
    assert.deepEqual([r.audio.status().voice, r.audio.status().ducked], [null, false]);
  });

  it('barks respect their cooldown and never interrupt a playing voice', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    assert.equal(r.audio.bark('boss-attack', 9000), true);
    await tick();
    assert.equal(r.audio.bark('other', 9000), false, 'a voice is already playing');
    (r.ctx.sources.at(-1) as FakeSource).end();
    r.clock.t += 5000;
    assert.equal(r.audio.bark('boss-attack', 9000), false, 'cooldown');
    r.clock.t += 5000;
    assert.equal(r.audio.bark('boss-attack', 9000), true);
  });
});

describe('cues (REQ-AUD-02 late guard, REQ-AUD-03 silent failure)', () => {
  it('plays on the effects bus', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('hit');
    await tick();
    const src = r.ctx.sources.at(-1) as FakeSource;
    assert.equal(src.started, 1);
    const gain = src.to[0] as FakeGain;
    assert.ok(gain.to.includes(buses(r.ctx).effects));
  });

  it(`is dropped if it could only start more than ${LATE_CUE_MS} ms after it was asked for`, async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('counter');
    r.clock.t += LATE_CUE_MS + 1;
    r.release();
    await tick();
    assert.equal(r.ctx.sources.length, 0);
  });

  it('is kept at exactly the limit', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('counter');
    r.clock.t += LATE_CUE_MS;
    r.release();
    await tick();
    assert.equal(r.ctx.sources.length, 1);
  });

  it('a failed file is remembered, not retried, and never throws', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(cueUrl('curse'));
    r.audio.playCue('curse'); await tick();
    r.audio.playCue('curse'); await tick();
    assert.equal(r.urls.filter(u => u === cueUrl('curse')).length, 1);
    assert.equal(r.ctx.sources.length, 0);
  });

  it('is dropped while paused and after disable', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.pause();
    r.audio.playCue('hit'); await tick();
    assert.equal(r.ctx.sources.length, 0);
    r.audio.resume();
    r.audio.playCue('hit'); await tick();
    assert.equal(r.ctx.sources.length, 1);
  });
});

describe('specific attack/hit effects fall back to the generic cue', () => {
  it('maps sfx/<who>-attack to cast and sfx/<who>-hit to hit; other keys have no fallback', () => {
    assert.equal(fallbackCue('sfx/devil-attack'), 'cast');
    assert.equal(fallbackCue('sfx/player-hit'), 'hit');
    assert.equal(fallbackCue('hit'), null);
    assert.equal(fallbackCue('sfx/other'), null);
  });

  it('a present effect file plays itself, with no fallback fetch', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('sfx/clown-hit'); await tick();
    assert.deepEqual(r.urls, ['/audio/sfx/clown-hit.m4a']);
    assert.equal(r.ctx.sources.length, 1);
  });

  it('a missing effect file plays the generic cue instead, on the effects bus', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(cueUrl('sfx/undertaker-attack'));
    r.audio.playCue('sfx/undertaker-attack'); await tick(10);
    assert.deepEqual(r.urls, ['/audio/sfx/undertaker-attack.m4a', '/audio/cast.m4a']);
    assert.equal(r.ctx.sources.length, 1);
    assert.ok(((r.ctx.sources[0] as FakeSource).to[0] as FakeGain).to.includes(buses(r.ctx).effects));
  });

  it('the fallback obeys the late-cue guard too', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(cueUrl('sfx/player-hit'));
    r.audio.playCue('sfx/player-hit');
    await tick();
    r.clock.t += LATE_CUE_MS + 1;
    r.release(); await tick(10);
    assert.equal(r.ctx.sources.length, 0);
  });

  it('when both the effect and the generic cue are missing, nothing plays and nothing throws', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(cueUrl('sfx/player-attack')); r.fail.add(cueUrl('cast'));
    r.audio.playCue('sfx/player-attack'); await tick(10);
    assert.equal(r.ctx.sources.length, 0);
  });
});

describe('loading is bounded and deduplicated (REQ-AUD-03)', () => {
  it(`never more than ${MAX_CONCURRENT_LOADS} fetches at once, and all complete`, async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) r.audio.playCue(k);
    await tick();
    assert.equal(r.urls.length, MAX_CONCURRENT_LOADS);
    r.release(); await tick();
    r.release(); await tick();
    assert.equal(r.urls.length, 6);
    assert.equal(r.audio.maxActiveLoads, MAX_CONCURRENT_LOADS);
  });

  it('the same key asked twice is one fetch', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('hit'); r.audio.playCue('hit'); r.audio.playCue('hit');
    await tick();
    assert.equal(r.urls.length, 1);
    assert.equal(r.audio.loadsStarted, 1);
    assert.equal(r.ctx.sources.length, 3, 'but each ask still plays');
  });

  it('cues use /audio/<key>.m4a and voices /audio/voices/<key>.m4a', () => {
    assert.equal(cueUrl('hit'), '/audio/hit.m4a');
    assert.equal(voiceUrl('player-ash-cast'), '/audio/voices/player-ash-cast.m4a');
  });
});

describe('pause and resume (REQ-AUD-02, REQ-AUD-05)', () => {
  it('pause cancels dialogue, suspends the context, and resume resumes it (not mid-line)', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('line');
    await tick();
    r.audio.pause();
    assert.equal(r.ctx.suspends, 1);
    assert.equal(r.audio.status().paused, true);
    assert.equal(r.audio.status().voice, null);
    assert.equal(r.audio.status().ducked, false);
    const resumesBefore = r.ctx.resumes;
    r.audio.resume();
    assert.equal(r.ctx.resumes, resumesBefore + 1);
    assert.equal(r.audio.status().paused, false);
    assert.equal(r.ctx.sources.length, 1, 'the cancelled line did not restart');
  });

  it('pause twice suspends once; resume without pause does nothing', () => {
    const r = rig();
    r.audio.enable();
    r.audio.resume();
    const before = r.ctx.resumes;
    r.audio.pause(); r.audio.pause();
    assert.equal(r.ctx.suspends, 1);
    r.audio.resume(); r.audio.resume();
    assert.equal(r.ctx.resumes, before + 1);
  });

  it('a voice asked for while paused does not start', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.pause();
    r.audio.playVoice('line'); await tick();
    assert.equal(r.ctx.sources.length, 0);
    assert.equal(r.audio.status().ducked, false);
  });

  it('music that finishes loading during a pause starts when play resumes', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu');
    r.audio.pause();
    r.release(); await tick();
    assert.equal(r.audio.status().music, null, 'not started while paused');
    r.audio.resume(); await tick();
    assert.equal(r.audio.status().music, 'menu');
    assert.equal(r.ctx.sources.filter(s => s.loop).length, 1);
  });

  it('music chosen while paused starts on resume, and a later choice wins', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.pause();
    r.audio.setMusic('clown'); r.audio.setMusic('devil');
    await tick();
    r.audio.resume(); await tick();
    assert.equal(r.audio.status().music, 'devil');
  });
});

describe('music and ambience', () => {
  it('loops, is a no-op for the same key, and crossfades on a new key', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); await tick();
    r.audio.setMusic('menu'); await tick();
    assert.equal(r.ctx.sources.length, 1);
    assert.equal(r.ctx.sources[0]?.loop, true);
    r.audio.setMusic('clown'); await tick();
    assert.equal(r.audio.status().music, 'clown');
    assert.equal(r.ctx.sources.length, 2);
  });

  it('a stale music load never replaces a newer choice', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('clown'); r.audio.setMusic('devil');
    r.release(); await tick();
    assert.equal(r.audio.status().music, 'devil');
    assert.equal(r.ctx.sources.length, 1);
  });

  it('stopMusic clears it; ambience is independent', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); r.audio.setAmbience('ambience'); await tick();
    assert.deepEqual([r.audio.status().music, r.audio.status().ambience], ['menu', 'ambience']);
    r.audio.stopMusic();
    assert.deepEqual([r.audio.status().music, r.audio.status().ambience], [null, 'ambience']);
  });

  it('music is ducked to 35% of its level while a voice plays', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels({ ...LEVELS, music: 40 });
    r.audio.playVoice('line'); await tick();
    assert.ok(Math.abs(last(buses(r.ctx).music.gain) - 0.4 * DUCK_LEVEL) < 1e-9);
  });

  it('subscribers are told about changes and can unsubscribe', async () => {
    const r = rig();
    const seen: string[] = [];
    const off = r.audio.subscribe(s => seen.push(String(s.enabled)));
    r.audio.enable();
    assert.ok(seen.includes('true'));
    off();
    const n = seen.length;
    r.audio.disable();
    assert.equal(seen.length, n);
  });
});

// ---------------------------------------------------------------- v4: reactions, cancelCues, story voice paths
const rx = (file: string) => `/audio/reactions-v4/${file}.m4a`;
const voiceSources = (r: Rig) => r.ctx.sources.filter(src => ((src.to[0] as FakeGain).to as NodeLike[]).includes(buses(r.ctx).voice));

describe('v4 nonverbal reactions', () => {
  it('play one take on the voice bus from /audio/reactions-v4, and then() runs once at the natural end', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    let done = 0;
    assert.equal(r.audio.reaction('clown', 'laugh', () => { done++; }), true);
    await tick();
    assert.deepEqual(r.urls, [rx('clown-laugh-01')]);
    assert.equal(voiceSources(r).length, 1);
    assert.equal(r.audio.status().reaction, 'clown-laugh-01');
    (r.ctx.sources.at(-1) as FakeSource).end();
    assert.equal(done, 1);
    assert.equal(r.audio.status().reaction, null);
  });

  it('anti-repeat: the same actor and kind never plays the same take twice in a row', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      r.audio.reaction('player-ash', 'cast'); await tick();
      seen.push(r.audio.status().reaction ?? '');
      (r.ctx.sources.at(-1) as FakeSource).end();
    }
    for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], seen.join(','));
    assert.ok(seen.every(x => /^player-ash-cast-0[123]$/.test(x)));
  });

  it('priority: pain/ultimate/death pre-empt a cast, a cast pre-empts a laugh, and equal or lower never stacks', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.reaction('devil', 'laugh'); await tick();
    const laugh = r.ctx.sources.at(-1) as FakeSource;
    assert.equal(r.audio.reaction('devil', 'cast'), true, 'cast beats laugh'); await tick();
    assert.equal(laugh.stopped, 1);
    assert.equal(r.audio.reaction('player-ember', 'laugh'), false, 'laugh does not beat cast');
    assert.equal(r.audio.reaction('clown', 'cast'), false, 'equal priority does not stack');
    assert.equal(r.audio.reaction('player-ember', 'hurt'), true, 'pain beats cast'); await tick();
    assert.equal(r.audio.status().reaction, 'player-ember-hurt-01');
    assert.equal(r.audio.reaction('devil', 'ultimate'), false, 'equal top priority does not interrupt pain');
    assert.equal(voiceSources(r).filter(src => src.stopped === 0).length, 1, 'only one reaction sounds at a time');
  });

  it('priority also applies while the current reaction is still loading', async () => {
    const r = rig(true, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.reaction('clown', 'hurt');
    assert.equal(r.audio.reaction('clown', 'cast'), false);
    r.release(); await tick();
    assert.equal(r.audio.status().reaction, 'clown-hurt-01');
  });

  it('story dialogue always wins: no reaction while a story line is loading or playing, and a story line stops a reaction', async () => {
    const r = rig(true, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.reaction('clown', 'laugh');
    r.release(); await tick();
    const laugh = r.ctx.sources.at(-1) as FakeSource;
    r.audio.playVoice('warden-curse');
    assert.equal(laugh.stopped, 1, 'the story line stopped the reaction');
    assert.equal(r.audio.reaction('player-ember', 'death'), false, 'not even death interrupts a loading story line');
    r.release(); await tick();
    assert.equal(r.audio.status().voice, 'warden-curse');
    assert.equal(r.audio.reaction('player-ember', 'hurt'), false, 'nor a playing one');
    (r.ctx.sources.at(-1) as FakeSource).end();
    assert.equal(r.audio.reaction('player-ember', 'hurt'), true, 'allowed once the line ended');
  });

  it('sparse cooldown through the director bark path (nv:<actor>:<kind>), per actor and kind', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    assert.equal(r.audio.bark('nv:revenant:cast', 6000), true); await tick();
    (r.ctx.sources.at(-1) as FakeSource).end();
    r.clock.t += 3000;
    assert.equal(r.audio.bark('nv:revenant:cast', 6000), false, 'inside the cooldown');
    assert.equal(r.audio.bark('nv:player-ember:cast', 6000), true, 'another actor is independent'); await tick();
    (r.ctx.sources.at(-1) as FakeSource).end();
    r.clock.t += 3001;
    assert.equal(r.audio.bark('nv:revenant:cast', 6000), true, 'after the cooldown');
  });

  it('a missing reaction take is skipped silently: no speech fallback, no generic cue, nothing plays', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add(rx('undertaker-hurt-01'));
    assert.equal(r.audio.reaction('undertaker', 'hurt'), true);
    await tick(10);
    assert.deepEqual(r.urls, [rx('undertaker-hurt-01')], 'only the reaction URL was tried');
    assert.equal(r.ctx.sources.length, 0);
    assert.equal(r.audio.status().reaction, null);
    // The effect for the same event still plays.
    r.audio.playCue('sfx/undertaker-hit'); await tick();
    assert.equal(r.ctx.sources.length, 1);
  });

  it('muted, paused or sound off: no reaction; pause, mute and cancelVoice stop a playing one', async () => {
    const r = rig(false, () => 0);
    assert.equal(r.audio.reaction('clown', 'cast'), false, 'sound off');
    r.audio.enable(); r.audio.setLevels({ ...LEVELS, muted: true });
    assert.equal(r.audio.reaction('clown', 'cast'), false, 'muted');
    r.audio.setLevels(LEVELS);
    r.audio.pause();
    assert.equal(r.audio.reaction('clown', 'cast'), false, 'paused');
    r.audio.resume();
    for (const stop of [() => r.audio.pause(), () => r.audio.setLevels({ ...LEVELS, muted: true }), () => r.audio.cancelVoice()]) {
      r.audio.resume(); r.audio.setLevels(LEVELS);
      r.clock.t += 10000;
      assert.equal(r.audio.reaction('clown', 'hurt'), true); await tick();
      const src = r.ctx.sources.at(-1) as FakeSource;
      stop();
      assert.equal(src.stopped, 1);
      assert.equal(r.audio.status().reaction, null);
    }
  });

  it('a late reaction is dropped (same 450 ms guard as cues)', async () => {
    const r = rig(true, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.reaction('devil', 'hurt');
    r.clock.t += LATE_CUE_MS + 1;
    r.release(); await tick();
    assert.equal(r.ctx.sources.length, 0);
  });

  it('Result chain: death then the boss laugh via then(); leaving cancels the chain', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.reaction('player-ember', 'death', () => { r.audio.reaction('clown', 'laugh'); });
    await tick();
    (r.ctx.sources.at(-1) as FakeSource).end();
    await tick();
    assert.equal(r.audio.status().reaction, 'clown-laugh-01');
    r.audio.cancelVoice();
    assert.equal(r.audio.status().reaction, null);
  });
});

describe('cancelCues()', () => {
  it('stops playing one-shot effects only; music, ambience and the story voice keep playing', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); r.audio.setAmbience('ambience'); r.audio.playVoice('warden-curse');
    r.audio.playCue('sfx/player-attack'); r.audio.playCue('counter');
    await tick(10);
    const cues = r.ctx.sources.filter(src => !src.loop && ((src.to[0] as FakeGain).to as NodeLike[]).includes(buses(r.ctx).effects));
    assert.equal(cues.length, 2);
    r.audio.cancelCues();
    assert.ok(cues.every(src => src.stopped === 1));
    const others = r.ctx.sources.filter(src => !cues.includes(src));
    assert.ok(others.length >= 3 && others.every(src => src.stopped === 0), 'music, ambience and voice untouched');
    assert.equal(r.audio.status().music, 'menu');
    assert.equal(r.audio.status().voice, 'warden-curse');
  });

  it('race: an effect still loading when cancelCues() is called never starts; a new cue afterwards does', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('sfx/devil-hit');
    r.audio.cancelCues();
    r.release(); await tick();
    assert.equal(r.ctx.sources.length, 0);
    r.audio.playCue('sfx/devil-hit');
    r.release(); await tick();
    assert.equal(r.ctx.sources.length, 1, 'later cues are not affected (the cached buffer is reused)');
  });

  it('a cue that already ended is forgotten (no stop on a finished source)', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playCue('hit'); await tick();
    const src = r.ctx.sources[0] as FakeSource;
    src.end();
    r.audio.cancelCues();
    assert.equal(src.stopped, 0);
  });
});

describe('v4 story voice paths', () => {
  it('a story key loads /audio/voices-v4/<key> first', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('player-ember-promise'); await tick();
    assert.deepEqual(r.urls, ['/audio/voices-v4/player-ember-promise.m4a']);
    assert.equal(r.audio.status().voice, 'player-ember-promise');
  });

  it('a missing v4 story file falls back to the baseline file of the same key, once', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.fail.add('/audio/voices-v4/devil-taunt.m4a');
    r.audio.playVoice('devil-taunt'); await tick(10);
    assert.deepEqual(r.urls, ['/audio/voices-v4/devil-taunt.m4a', '/audio/voices/devil-taunt.m4a']);
    assert.equal(r.audio.status().voice, 'devil-taunt');
  });

  it('non-story voice keys (old battle barks, laughs) never use the v4 folder', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playVoice('clown-laugh'); await tick();
    assert.deepEqual(r.urls, ['/audio/voices/clown-laugh.m4a']);
  });
});

describe('setCinematicDuck()', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  it('true holds the music at 35% of its configured level; false restores it; music is never stopped', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); await tick();
    r.audio.setCinematicDuck(true);
    assert.ok(near(last(buses(r.ctx).music.gain), 0.5 * DUCK_LEVEL));
    assert.equal(r.audio.status().cinematicDuck, true);
    assert.equal(r.audio.status().music, 'menu');
    assert.equal(r.ctx.sources[0]?.stopped, 0);
    r.audio.setCinematicDuck(false);
    assert.ok(near(last(buses(r.ctx).music.gain), 0.5));
  });

  it('overlapping with dialogue: one duck, not 35% of 35%; ending either keeps the duck while the other still holds it', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setCinematicDuck(true);
    r.audio.playVoice('warden-curse'); await tick();
    const g = () => last(buses(r.ctx).music.gain);
    assert.ok(near(g(), 0.5 * DUCK_LEVEL), `ducked once, got ${g()}`);
    r.audio.setCinematicDuck(false);
    assert.ok(near(g(), 0.5 * DUCK_LEVEL), 'false while a voice still speaks keeps the duck');
    (r.ctx.sources.at(-1) as FakeSource).end();
    assert.ok(near(g(), 0.5), 'restored when the line ends');
    r.audio.setCinematicDuck(true);
    r.audio.playVoice('warden-dawn'); await tick();
    (r.ctx.sources.at(-1) as FakeSource).end();
    assert.ok(near(g(), 0.5 * DUCK_LEVEL), 'the line ending does not lift the cinematic duck');
  });

  it('changing the music volume while ducked keeps 35% of the new level; master and mute stay independent', () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setCinematicDuck(true);
    r.audio.setLevels({ ...LEVELS, music: 80 });
    assert.ok(near(last(buses(r.ctx).music.gain), 0.8 * DUCK_LEVEL));
    r.audio.setLevels({ ...LEVELS, music: 80, muted: true });
    assert.equal(last(buses(r.ctx).master.gain), 0);
    assert.ok(near(last(buses(r.ctx).music.gain), 0.8 * DUCK_LEVEL));
    r.audio.setLevels({ ...LEVELS, music: 80 });
    assert.equal(last(buses(r.ctx).master.gain), 0.8);
  });

  it('pause and resume keep the duck state and do not stop the music', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setMusic('menu'); await tick();
    r.audio.setCinematicDuck(true);
    r.audio.pause(); r.audio.resume();
    assert.equal(r.audio.status().cinematicDuck, true);
    assert.equal(r.audio.status().music, 'menu');
    assert.ok(near(last(buses(r.ctx).music.gain), 0.5 * DUCK_LEVEL));
  });

  it('sound off clears it; a request made while sound is off applies when sound is turned on', () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setCinematicDuck(true);
    r.audio.disable();
    assert.equal(r.audio.status().cinematicDuck, false);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    assert.ok(near(last(buses(r.contexts[1] as FakeContext).music.gain), 0.5), 'not ducked after re-enable');
    r.audio.setCinematicDuck(true);
    r.audio.disable();
    r.audio.setCinematicDuck(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    assert.ok(near(last(buses(r.contexts[2] as FakeContext).music.gain), 0.5 * DUCK_LEVEL), 'held request applied on enable');
  });

  it('reactions and cancelCues do not change it', async () => {
    const r = rig(false, () => 0);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.setCinematicDuck(true);
    r.audio.reaction('clown', 'laugh'); await tick();
    r.audio.cancelCues();
    (r.ctx.sources.at(-1) as FakeSource).end();
    assert.ok(near(last(buses(r.ctx).music.gain), 0.5 * DUCK_LEVEL));
  });
});

describe('v7 final-seal recitation (its own slot; launch-only; survives screen changes; stops on pause, mute, sound off)', () => {
  const sealSources = (r: Rig): FakeSource[] => r.ctx.sources;
  it('loads /v7/audio/<stem>.m4a once (cached) and plays one line per real launch; v7 batch 3: a NEW launch replaces a line still playing', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    assert.equal(r.audio.playSeal('seal-miso'), true);
    await tick();
    assert.deepEqual(r.urls, ['/v7/audio/seal-miso.m4a']);
    const first = sealSources(r)[0] as FakeSource;
    assert.equal(r.audio.status().seal, 'seal-miso');
    // The seal was countered and really launched again: the old line stops, the new one plays (never both).
    assert.equal(r.audio.playSeal('seal-miso'), true);
    await tick();
    assert.equal(first.stopped, 1);
    assert.equal(sealSources(r).length, 2);
    assert.deepEqual(r.urls, ['/v7/audio/seal-miso.m4a'], 'the decoded buffer is reused');
    first.end();
    assert.equal(r.audio.status().seal, 'seal-miso', 'the stopped first line ending late changes nothing');
    sealSources(r)[1]?.end();
    assert.equal(r.audio.status().seal, null);
  });
  it('cancelVoice (a screen change, a new story line) does NOT stop it; cancelSeal does, and a late load never speaks', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playSeal('seal-devil');
    r.audio.cancelSeal();
    r.release(); await tick();
    assert.equal(sealSources(r).length, 0, 'cancelled while loading: no late speech');
    r.audio.playSeal('seal-devil'); r.release(); await tick();
    const src = sealSources(r)[0] as FakeSource;
    r.audio.cancelVoice();
    assert.equal(src.stopped, 0, 'it carries across the battle-to-finisher transition');
    r.audio.cancelSeal();
    assert.equal(src.stopped, 1);
  });
  it('pause, mute and sound off stop it', async () => {
    for (const stop of ['pause', 'mute', 'off'] as const) {
      const r = rig();
      r.audio.enable(); r.audio.setLevels(LEVELS);
      r.audio.playSeal('seal-moth'); await tick();
      const src = sealSources(r)[0] as FakeSource;
      if (stop === 'pause') r.audio.pause(); else if (stop === 'mute') r.audio.setLevels({ ...LEVELS, muted: true }); else r.audio.disable();
      assert.equal(src.stopped, 1, stop);
    }
  });
  it('has priority: while it loads or plays, nonverbal reactions and barks are refused (no laugh over it)', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playSeal('seal-rattle');
    assert.equal(r.audio.reaction('clown', 'laugh'), false);
    assert.equal(r.audio.bark('nv:player-ember:cast', 0), false);
    await tick();
    assert.equal(r.audio.reaction('devil', 'death'), false);
    sealSources(r)[0]?.end();
    assert.equal(r.audio.reaction('clown', 'laugh'), true, 'allowed again once it ended');
  });
  it('is dropped when it could only start long after the launch; nothing plays with sound off', async () => {
    const r = rig(true);
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.playSeal('seal-miso');
    r.clock.t += 1500; r.release(); await tick();
    assert.equal(sealSources(r).length, 0);
    const off = rig();
    assert.equal(off.audio.playSeal('seal-miso'), false);
  });
  it('preloadVoice fetches the file early, so the launch reuses the decoded buffer (one request)', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    r.audio.preloadVoice('seal-devil'); await tick();
    r.audio.playSeal('seal-devil'); await tick();
    assert.deepEqual(r.urls, ['/v7/audio/seal-devil.m4a']);
    assert.equal(sealSources(r).length, 1);
  });
  it('the opening narration (v:v7:<stem>) is an ordinary exclusive story voice from /v7/audio/', async () => {
    const r = rig();
    r.audio.enable(); r.audio.setLevels(LEVELS);
    let ended = 0;
    r.audio.playVoice('v7:opening-2', () => { ended++; }); await tick();
    assert.deepEqual(r.urls, ['/v7/audio/opening-2.m4a']);
    assert.equal(r.audio.status().voice, 'v7:opening-2');
    r.ctx.sources[0]?.end();
    assert.equal(ended, 1);
  });
});
