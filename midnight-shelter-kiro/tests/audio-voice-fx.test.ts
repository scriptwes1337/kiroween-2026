// Voice room effects (v4): routing, dry/wet profiles, dry fallback, tail lifecycle, priority and cinematic duck.
// A recording fake of the WebAudio graph; this proves graph wiring and lifecycle, not how anything sounds.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AudioController, DUCK_LEVEL } from '../src/services/audio/controller.ts';
import type { AudioDeps } from '../src/services/audio/controller.ts';
import { VOICE_PROFILES, voiceProfileFor } from '../src/services/audio/voiceEffects.ts';

const LEVELS = { master: 80, music: 50, effects: 60, voice: 70, muted: false };
let nid = 0;
class Param { value = 1; targets: number[] = []; setTargetAtTime(v: number): void { this.targets.push(v); this.value = v; } setValueAtTime(v: number): void { this.value = v; } }
class Node {
  id = ++nid; kind = 'node'; to: Node[] = []; disconnected = 0;
  connect(n: Node): Node { this.to.push(n); return n; }
  disconnect(): void { this.disconnected++; this.to = []; }
}
class Gain extends Node { override kind = 'gain'; gain = new Param(); }
class Src extends Node { override kind = 'src'; buffer: unknown = null; loop = false; onended: (() => void) | null = null; started = 0; stopped = 0; start(): void { this.started++; } stop(): void { this.stopped++; } end(): void { this.onended?.(); } }
class Conv extends Node { override kind = 'convolver'; buffer: { length: number } | null = null; normalize = false; }
class Biquad extends Node { override kind = 'biquad'; type = ''; frequency = new Param(); }
class Delay extends Node { override kind = 'delay'; delayTime = new Param(); }
class Ctx {
  currentTime = 0; state = 'running'; sampleRate = 44100; destination = new Node(); nodes: Node[] = []; convolverThrows = false; limiter = new Node();
  mk<T extends Node>(n: T): T { this.nodes.push(n); return n; }
  createGain() { return this.mk(new Gain()); }
  createBufferSource() { return this.mk(new Src()); }
  createDynamicsCompressor() { return this.limiter; }
  createConvolver() { if (this.convolverThrows) throw new Error('no convolver'); return this.mk(new Conv()); }
  createBiquadFilter() { return this.mk(new Biquad()); }
  createDelay() { return this.mk(new Delay()); }
  createBuffer(ch: number, len: number) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { length: len, duration: len / 44100, getChannelData: (c: number) => d[c] as Float32Array }; }
  async decodeAudioData(b: ArrayBuffer) { return { bytes: b.byteLength }; }
  async resume() { /* */ } async suspend() { /* */ } async close() { /* */ }
}
class DryCtx extends Ctx { override createConvolver = undefined as unknown as Ctx['createConvolver']; }

function rig(opts: { dry?: boolean; hold?: boolean } = {}) {
  const ctx = opts.dry ? new DryCtx() : new Ctx();
  const pending: Array<() => void> = [];
  const deps: AudioDeps = {
    createContext: () => ctx as never,
    fetchBytes: () => opts.hold ? new Promise(res => pending.push(() => res(new ArrayBuffer(8)))) : Promise.resolve(new ArrayBuffer(8)),
    now: () => 1000, random: () => 0,
  };
  const audio = new AudioController(deps);
  audio.enable(); audio.setLevels(LEVELS);
  const [, music, , voice] = ctx.nodes.filter(n => n.kind === 'gain') as Gain[];
  return { audio, ctx, voiceBus: voice as Gain, musicBus: music as Gain, release: () => { for (const f of pending.splice(0)) f(); } };
}
const tick = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); await new Promise(r => setImmediate(r)); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const of = <T extends Node>(ctx: Ctx, kind: string) => ctx.nodes.filter(n => n.kind === kind) as T[];
const lastSrc = (ctx: Ctx) => of<Src>(ctx, 'src').at(-1) as Src;
/** The wet chain hanging off a source's own gain: send -> delay -> biquad -> convolver -> wet. */
function chainOf(src: Src) {
  const g = src.to[0] as Gain;
  // The source gain feeds its bus (dry) and, when effects are on, a separate send gain that feeds a delay.
  const send = g.to.find(n => n.kind === 'gain' && (n as Gain).to.some(x => x.kind === 'delay')) as Gain | undefined;
  if (!send) return null;
  const delay = send.to[0] as Delay; const lp = delay.to[0] as Biquad; const conv = lp.to[0] as Conv; const wet = conv.to[0] as Gain;
  return { g, send, delay, lp, conv, wet };
}

describe('voice effect profiles', () => {
  it('maps players, the Warden and the four enemies; cues and others get none', () => {
    assert.equal(voiceProfileFor('v7:tutorial-cast')?.id, 'warden');
    assert.equal(voiceProfileFor('v:v7:tutorial-memory-hide')?.id, 'warden');
    assert.equal(voiceProfileFor('player-ember-promise')?.id, 'player');
    assert.equal(voiceProfileFor('player-ash')?.id, 'player');
    assert.equal(voiceProfileFor('v:warden-curse')?.id, 'warden');
    for (const e of ['clown-taunt', 'undertaker', 'revenant-memory', 'devil-taunt', 'devil']) assert.equal(voiceProfileFor(e)?.id, 'enemy', e);
    assert.equal(voiceProfileFor('sfx/devil-hit'), null);
    assert.equal(voiceProfileFor('menu'), null);
  });
  it('profiles are conservative: wet <= 0.2, player shortest and brightest, enemy darkest and longest', () => {
    const { player, warden, enemy } = VOICE_PROFILES;
    for (const p of [player, warden, enemy]) assert.ok(p.wet > 0 && p.wet <= 0.2);
    assert.ok(player.irSeconds < warden.irSeconds && warden.irSeconds < enemy.irSeconds);
    assert.ok(player.lowpassHz > warden.lowpassHz && warden.lowpassHz > enemy.lowpassHz);
  });
});

describe('graph routing', () => {
  it('a story line keeps its dry path to the voice bus and adds a parallel wet send with the Warden profile', async () => {
    const r = rig();
    r.audio.playVoice('warden-curse'); await tick();
    const src = lastSrc(r.ctx);
    const c = chainOf(src);
    assert.ok(c, 'wet chain built');
    assert.ok(c.g.to.includes(r.voiceBus), 'dry: source gain -> voice bus');
    assert.equal(c.delay.delayTime.value, VOICE_PROFILES.warden.preDelay);
    assert.equal(c.lp.type, 'lowpass');
    assert.equal(c.lp.frequency.value, 5000);
    assert.equal(c.conv.buffer?.length, Math.round(0.8 * 44100));
    assert.equal(c.wet.gain.value, 0.1);
    assert.ok(c.wet.to.includes(r.voiceBus), 'wet -> voice bus (same bus, so voice level, mute and master still apply)');
    assert.equal(r.audio.status().voiceFx, 1);
  });
  it('an enemy reaction uses the darker, longer enemy profile; a player reaction the short chamber', async () => {
    const r = rig();
    r.audio.reaction('devil', 'hurt'); await tick();
    let c = chainOf(lastSrc(r.ctx));
    assert.equal(c?.wet.gain.value, 0.2); assert.equal(c?.lp.frequency.value, 2800); assert.equal(c?.conv.buffer?.length, Math.round(1.6 * 44100));
    lastSrc(r.ctx).end();
    r.audio.reaction('player-ember', 'cast'); await tick();
    c = chainOf(lastSrc(r.ctx));
    assert.equal(c?.wet.gain.value, 0.12); assert.equal(c?.lp.frequency.value, 6000);
  });
  it('music and effect cues are never routed through a voice effect', async () => {
    const r = rig();
    r.audio.setMusic('menu'); r.audio.playCue('sfx/player-attack'); await tick();
    for (const s of of<Src>(r.ctx, 'src')) assert.equal(chainOf(s), null);
    assert.equal(of(r.ctx, 'convolver').length, 0);
  });
});

describe('dry fallback', () => {
  it('a context without a convolver plays the line dry, and then() still runs once', async () => {
    const r = rig({ dry: true });
    let done = 0;
    r.audio.playVoice('devil-taunt', () => { done++; }); await tick();
    const src = lastSrc(r.ctx);
    assert.equal(chainOf(src), null);
    assert.ok((src.to[0] as Gain).to.includes(r.voiceBus));
    src.end(); src.end();
    assert.equal(done, 1);
  });
  it('a node that throws while building falls back to dry without an error', async () => {
    const r = rig(); r.ctx.convolverThrows = true;
    r.audio.playVoice('clown-taunt'); await tick();
    assert.equal(chainOf(lastSrc(r.ctx))?.conv ?? null, null);
    assert.equal(r.audio.status().voice, 'clown-taunt');
  });
  it('voiceEffects = false plays every line dry', async () => {
    const r = rig(); r.audio.voiceEffects = false;
    r.audio.playVoice('warden-warning'); await tick();
    assert.equal(chainOf(lastSrc(r.ctx)), null);
  });
});

describe('tail lifecycle', () => {
  for (const [name, stop] of [
    ['cancelVoice', (a: AudioController) => a.cancelVoice()],
    ['mute', (a: AudioController) => a.setLevels({ ...LEVELS, muted: true })],
    ['pause', (a: AudioController) => a.pause()],
    ['sound off', (a: AudioController) => a.disable()],
  ] as const) {
    it(`${name} cuts the dry line and its wet tail at once (nodes disconnected, wet gain 0)`, async () => {
      const r = rig();
      r.audio.playVoice('undertaker-memory'); await tick();
      const c = chainOf(lastSrc(r.ctx))!;
      stop(r.audio);
      assert.equal(lastSrc(r.ctx).stopped, 1);
      assert.equal(c.wet.gain.value, 0);
      for (const n of [c.send, c.delay, c.lp, c.conv, c.wet]) assert.ok(n.disconnected >= 1, `${n.kind} disconnected`);
      assert.equal(r.audio.status().voiceFx, 0);
    });
  }
  it('a natural end calls then() once, lets the tail ring out briefly, then frees it', async () => {
    const r = rig();
    let done = 0;
    r.audio.playVoice('player-ember-promise', () => { done++; }); await tick();
    const c = chainOf(lastSrc(r.ctx))!;
    lastSrc(r.ctx).end();
    assert.equal(done, 1);
    assert.equal(r.audio.status().voiceFx, 1, 'tail still ringing');
    assert.equal(c.wet.disconnected, 0);
    await wait(Math.ceil((VOICE_PROFILES.player.preDelay + VOICE_PROFILES.player.irSeconds + 0.1) * 1000) + 60);
    assert.ok(c.wet.disconnected >= 1, 'freed after the tail');
    assert.equal(r.audio.status().voiceFx, 0);
  });
  it('a ringing tail is cleared at once by cancel, mute or pause', async () => {
    const r = rig();
    r.audio.playVoice('devil-soul'); await tick();
    const c = chainOf(lastSrc(r.ctx))!;
    lastSrc(r.ctx).end();
    assert.equal(r.audio.status().voiceFx, 1);
    r.audio.pause();
    assert.equal(c.wet.gain.value, 0);
    assert.equal(r.audio.status().voiceFx, 0);
  });
  it('no stacked tails: the next line fades the previous tail out (15 ms) and frees it', async () => {
    const r = rig();
    r.audio.playVoice('warden-warning'); await tick();
    const first = chainOf(lastSrc(r.ctx))!;
    lastSrc(r.ctx).end();
    r.audio.playVoice('warden-curse'); await tick();
    assert.ok(first.wet.gain.targets.includes(0), 'old tail fading to 0');
    assert.equal(r.audio.status().voiceFx, 1, 'only the new line\'s chain counts');
    await wait(140);
    assert.ok(first.wet.disconnected >= 1);
  });
  it('no stale async effect: a line cancelled while loading never builds a chain', async () => {
    const r = rig({ hold: true });
    r.audio.playVoice('revenant-taunt');
    r.audio.cancelVoice();
    r.release(); await tick();
    assert.equal(of(r.ctx, 'convolver').length, 0);
    assert.equal(of<Src>(r.ctx, 'src').length, 0);
  });
  it('a sequence (death -> laugh via playVoiceSequence) gives each line its own chain', async () => {
    const r = rig();
    r.audio.playVoiceSequence(['player-ash-death', 'devil-laugh']); await tick();
    const a = chainOf(lastSrc(r.ctx))!;
    lastSrc(r.ctx).end(); await tick();
    const b = chainOf(lastSrc(r.ctx))!;
    assert.equal(a.wet.gain.value === 0 || a.wet.gain.targets.includes(0), true, 'first tail fading');
    assert.equal(b.wet.gain.value, 0.2);
  });
});

describe('priority and duck composition with effects', () => {
  it('a higher-priority reaction kills the lower one\'s tail; a story line kills a reaction\'s tail', async () => {
    const r = rig();
    r.audio.reaction('clown', 'laugh'); await tick();
    const laugh = chainOf(lastSrc(r.ctx))!;
    r.audio.reaction('clown', 'hurt'); await tick();
    assert.equal(laugh.wet.gain.value, 0);
    const hurt = chainOf(lastSrc(r.ctx))!;
    r.audio.playVoice('clown-release'); await tick();
    assert.equal(hurt.wet.gain.value, 0);
    assert.equal(r.audio.status().voiceFx, 1);
  });
  it('story dialogue still blocks reactions while it speaks (with effects on)', async () => {
    const r = rig();
    r.audio.playVoice('warden-dawn'); await tick();
    assert.equal(r.audio.reaction('player-ember', 'hurt'), false);
  });
  it('the cinematic duck and the dialogue duck still compose to one duck with effects active', async () => {
    const r = rig();
    r.audio.setCinematicDuck(true);
    r.audio.playVoice('devil-break'); await tick();
    assert.ok(Math.abs(r.musicBus.gain.value - 0.5 * DUCK_LEVEL) < 1e-9);
    lastSrc(r.ctx).end();
    assert.ok(Math.abs(r.musicBus.gain.value - 0.5 * DUCK_LEVEL) < 1e-9, 'cinematic duck still holds');
    r.audio.setCinematicDuck(false);
    assert.ok(Math.abs(r.musicBus.gain.value - 0.5) < 1e-9);
  });
});
