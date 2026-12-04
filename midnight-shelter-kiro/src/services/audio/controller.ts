// Audio service. One AudioContext created by a user gesture ("Sound on"), three buses (music, effects, voice) under
// a master gain and limiter. Written against minimal interfaces so tests drive it with a fake context.
//
// Rules (requirements REQ-AUD-*): off until enabled; dialogue is one exclusive voice that ducks the music and is
// cancelled by a new line, skip, pause, mute or leaving; cues that arrive too late are dropped; at most 3 loads
// at once, deduplicated and cached; any load or decode failure is silent.

import { REACTION_PRIORITY, REACTION_TAKES, parseReactionKey, pickTake, reactionFile, storyVoiceUrl } from './reactions.ts';
import type { ReactionActor, ReactionKind } from './reactions.ts';
import { isStoryVoice } from './storyVoices.ts';
import { v7AudioUrl } from '../../cinematics/v7Media.ts';
import { buildVoiceFx, killVoiceFx, voiceProfileFor } from './voiceEffects.ts';
import type { FxContext, FxNode, VoiceFx } from './voiceEffects.ts';
export type { ReactionActor, ReactionKind } from './reactions.ts';

export interface ParamLike { value: number; setTargetAtTime(v: number, at: number, tc: number): void }
export interface NodeLike { connect(n: NodeLike): unknown; disconnect?(): void }
export interface GainLike extends NodeLike { gain: ParamLike }
export interface SourceLike extends NodeLike { buffer: unknown; loop: boolean; onended: (() => void) | null; start(when?: number): void; stop(when?: number): void }
export interface ContextLike {
  currentTime: number; state: string; destination: NodeLike;
  createGain(): GainLike; createBufferSource(): SourceLike; createDynamicsCompressor(): NodeLike;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
  resume(): Promise<void>; suspend(): Promise<void>; close?(): Promise<void>;
}
export interface AudioDeps {
  createContext(): ContextLike;
  fetchBytes(url: string): Promise<ArrayBuffer>;
  now(): number;
  /** [0, 1) random source for reaction takes (anti-repeat). Defaults to Math.random. */
  random?(): number;
}

export interface Levels { master: number; music: number; effects: number; voice: number; muted: boolean }
export const MAX_CONCURRENT_LOADS = 3;
export const DUCK_LEVEL = 0.35;
export const LATE_CUE_MS = 450;
/** A seal recitation that could only start later than this after its launch is dropped (it would no longer match). */
export const SEAL_LATE_MS = 1000;

const AUDIO_BASE = '/audio';
export const cueUrl = (key: string): string => `${AUDIO_BASE}/${key}.m4a`;
export const voiceUrl = (key: string): string => `${AUDIO_BASE}/voices/${key}.m4a`;
/**
 * URLs tried in order for a cache key. Story voices ('v:<key>' for the 25 story keys) try the v4 file, then the baseline
 * file of the same key. Other voice keys (legacy laughs or barks) keep the baseline file only, exactly as before.
 * Reactions ('r:<file>') have exactly one URL: a missing reaction is skipped, never replaced by speech.
 * v7 voices ('v:v7:<stem>': opening narration and final-seal recitations) have exactly one URL, /v7/audio/<stem>.m4a.
 */
const urlsFor = (key: string): string[] => {
  if (key.startsWith('v:v7:')) return [v7AudioUrl(key.slice(5))];
  if (key.startsWith('v:')) { const k = key.slice(2); return isStoryVoice(k) ? [storyVoiceUrl(k), voiceUrl(k)] : [voiceUrl(k)]; }
  if (key.startsWith('r:')) return [`${AUDIO_BASE}/reactions-v4/${key.slice(2)}.m4a`];
  return [cueUrl(key)];
};
/** A specific effect (sfx/<who>-attack|hit) that cannot be loaded plays the generic cue instead. */
export const fallbackCue = (key: string): string | null => (key.startsWith('sfx/') ? (key.endsWith('-attack') ? 'cast' : key.endsWith('-hit') ? 'hit' : null) : null);

export interface AudioStatus { enabled: boolean; music: string | null; voice: string | null; seal: string | null; ambience: string | null; ducked: boolean; paused: boolean; reaction: string | null; cinematicDuck: boolean; voiceFx: number }

interface Playing { src: SourceLike; gain: GainLike; fx?: VoiceFx | null }

export class AudioController {
  private ctx: ContextLike | null = null;
  private master: GainLike | null = null;
  private bus: { music: GainLike; effects: GainLike; voice: GainLike } | null = null;
  private levels: Levels = { master: 70, music: 35, effects: 65, voice: 75, muted: false };
  private cache = new Map<string, Promise<unknown | null>>();
  private queue: Array<() => void> = [];
  private active = 0;
  private musicNode: (Playing & { key: string }) | null = null;
  private ambienceNode: (Playing & { key: string }) | null = null;
  private voiceNode: (Playing & { key: string }) | null = null;
  private voiceToken = 0;
  /** Key of the single voice request in flight (still decoding or playing); null when none. */
  private voiceKey: string | null = null;
  private musicToken = 0;
  private ambienceToken = 0;
  private ducked = false;
  /** Held by a cinematic screen (setCinematicDuck). Combined with the voice duck by OR, never applied twice. */
  private cinematicDuck = false;
  private paused = false;
  /** What the screen asked for, so music that could not start during a pause starts on resume. */
  private wantMusic: string | null = null;
  private wantAmbience: string | null = null;
  private barkAt = new Map<string, number>();
  // Reactions: one at a time on the voice bus, below story dialogue.
  private reactionNode: (Playing & { file: string; priority: number }) | null = null;
  private reactionPending: { priority: number; token: number } | null = null;
  private reactionToken = 0;
  private lastTake = new Map<string, number>();
  private reactionAt = new Map<string, number>();
  /** True from playVoice() until that line ends or is cancelled: a story line is never interrupted by battle sound. */
  private storyActive = false;
  // v7 final-seal recitation: its own slot on the voice bus. It starts at the seal's launch and may outlive the battle
  // screen (the battle-to-finisher transition), so cancelVoice() does not stop it; cancelSeal(), pause, mute and
  // sound off do. While it is loading or playing, reactions and barks are refused (no laugh or cry over it).
  private sealNode: (Playing & { key: string }) | null = null;
  private sealPending: string | null = null;
  private sealToken = 0;
  // One-shot effects, so cancelCues() can stop them and drop pending loads.
  private cueSources = new Set<SourceLike>();
  private cueToken = 0;
  /** Wet tails still decaying after their dry line ended naturally (cleared by cancel, mute, pause, sound off or the next line). */
  private lingeringFx = new Set<VoiceFx>();
  /** Voice room effects on (default). Off, or a context without the nodes, plays every line dry. */
  voiceEffects = true;
  private listeners = new Set<(s: AudioStatus) => void>();
  /** Count of network fetches started, for tests and QA. */
  loadsStarted = 0;
  maxActiveLoads = 0;

  private deps: AudioDeps;
  constructor(deps: AudioDeps) { this.deps = deps; }

  get enabled(): boolean { return this.ctx !== null; }
  status(): AudioStatus {
    return { enabled: this.enabled, music: this.musicNode?.key ?? null, voice: this.voiceNode?.key.replace(/^v:/, '') ?? null, seal: this.sealNode?.key ?? this.sealPending, ambience: this.ambienceNode?.key ?? null, ducked: this.ducked, paused: this.paused, reaction: this.reactionNode?.file ?? null, cinematicDuck: this.cinematicDuck, voiceFx: this.fxActive() };
  }
  subscribe(fn: (s: AudioStatus) => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(): void { const s = this.status(); for (const l of this.listeners) l(s); }

  /** Must be called from a user gesture. Safe to call again. */
  enable(): void {
    if (this.ctx) { if (this.paused) return; void this.ctx.resume().catch(() => undefined); return; }
    try {
      const ctx = this.deps.createContext();
      const master = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      master.connect(limiter);
      limiter.connect(ctx.destination);
      const mk = (): GainLike => { const g = ctx.createGain(); g.connect(master); return g; };
      this.ctx = ctx;
      this.master = master;
      this.bus = { music: mk(), effects: mk(), voice: mk() };
      this.applyLevels();
      void ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
    this.emit();
  }

  disable(): void {
    this.cancelSeal();
    this.cancelVoice();
    this.stopMusic();
    this.stopAmbience();
    const old = this.ctx;
    this.ctx = null; this.master = null; this.bus = null; this.cache.clear(); this.paused = false; this.cinematicDuck = false;
    this.wantMusic = null; this.wantAmbience = null;
    // Closing releases the audio device. A close() that fails changes nothing the player can notice.
    if (old?.close) void old.close().catch(() => undefined);
    this.emit();
  }

  setLevels(l: Levels): void {
    const wasMuted = this.levels.muted;
    this.levels = { ...l };
    if (l.muted && !wasMuted) { this.cancelVoice(); this.cancelSeal(); }
    this.applyLevels();
  }

  private applyLevels(): void {
    if (!this.ctx || !this.master || !this.bus) return;
    const t = this.ctx.currentTime;
    const lv = (n: number): number => Math.max(0, Math.min(1, n / 100));
    this.master.gain.setTargetAtTime(this.levels.muted ? 0 : lv(this.levels.master), t, 0.02);
    this.bus.music.gain.setTargetAtTime(lv(this.levels.music) * (this.ducked || this.cinematicDuck ? DUCK_LEVEL : 1), t, 0.06);
    this.bus.effects.gain.setTargetAtTime(lv(this.levels.effects), t, 0.02);
    this.bus.voice.gain.setTargetAtTime(lv(this.levels.voice), t, 0.02);
  }

  // ---------------------------------------------------------------- loading

  private load(key: string): Promise<unknown | null> {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const ctx = this.ctx;
    const p = new Promise<unknown | null>(resolve => {
      const run = (): void => {
        this.active++;
        this.loadsStarted++;
        this.maxActiveLoads = Math.max(this.maxActiveLoads, this.active);
        const urls = urlsFor(key);
        const attempt = (i: number): Promise<unknown | null> => {
          const url = urls[i];
          if (!url) return Promise.resolve(null);
          if (i > 0) this.loadsStarted++;
          return this.deps.fetchBytes(url)
            .then(bytes => (ctx ? ctx.decodeAudioData(bytes) : null))
            .then(buf => buf ?? attempt(i + 1), () => attempt(i + 1));
        };
        attempt(0)
          .then(buf => resolve(buf ?? null), () => resolve(null))
          .finally(() => { this.active--; const next = this.queue.shift(); next?.(); });
      };
      if (this.active < MAX_CONCURRENT_LOADS) run(); else this.queue.push(run);
    });
    this.cache.set(key, p);
    return p;
  }

  // ---------------------------------------------------------------- one-shot cues

  private startSource(buf: unknown, bus: GainLike, opts: { loop?: boolean; gain?: number } = {}): Playing | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = opts.loop === true;
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    src.connect(g);
    g.connect(bus);
    src.start();
    return { src, gain: g };
  }

  /** Live wet chains: the current voice's, the current reaction's and any tails still decaying. */
  fxActive(): number {
    return [this.voiceNode?.fx, this.reactionNode?.fx, ...this.lingeringFx].filter(f => f && !f.dead).length;
  }

  /** Starts a voice or reaction source with the dry path unchanged plus (if available) its profile's parallel wet send. */
  private startVoiceSource(buf: unknown, bus: GainLike, profileKey: string): Playing | null {
    const p = this.startSource(buf, bus);
    if (!p || !this.ctx) return p;
    // A new line never stacks on an old tail: earlier tails fade out quickly (15 ms) and are freed.
    for (const f of this.lingeringFx) this.fadeKill(f);
    this.lingeringFx.clear();
    const profile = this.voiceEffects ? voiceProfileFor(profileKey) : null;
    p.fx = profile ? buildVoiceFx(this.ctx as unknown as FxContext, profile, p.gain as unknown as FxNode, bus) : null;
    return p;
  }
  /** The dry line ended naturally: its tail may ring out (only while nothing cancels it), then the chain is freed. */
  private releaseFx(fx: VoiceFx | null | undefined): void {
    if (!fx || fx.dead) return;
    this.lingeringFx.add(fx);
    setTimeout(() => { killVoiceFx(fx); this.lingeringFx.delete(fx); this.emit(); }, Math.ceil((fx.tailSeconds + 0.1) * 1000));
  }
  private fadeKill(fx: VoiceFx): void {
    if (fx.dead || !this.ctx) { killVoiceFx(fx); return; }
    try { fx.wetGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015); } catch { /* ignore */ }
    setTimeout(() => killVoiceFx(fx), 100);
  }
  /** Cancel, mute, pause and sound off clear every tail at once. */
  private killAllFx(): void {
    for (const f of this.lingeringFx) killVoiceFx(f);
    this.lingeringFx.clear();
  }

  /** A short effect on the effects bus. Dropped if it could only start long after the event that asked for it. */
  playCue(key: string): void {
    if (!this.ctx || !this.bus || this.paused) return;
    const asked = this.deps.now();
    const bus = this.bus.effects;
    const token = this.cueToken;
    const fb = fallbackCue(key);
    void this.load(key).then(buf => (buf || !fb ? buf : this.load(fb))).then(buf => {
      if (!buf || !this.ctx || this.paused || this.bus?.effects !== bus || token !== this.cueToken) return;
      if (this.deps.now() - asked > LATE_CUE_MS) return;
      const p = this.startSource(buf, bus);
      if (!p) return;
      this.cueSources.add(p.src);
      p.src.onended = () => { this.cueSources.delete(p.src); };
    });
  }

  /**
   * Stops every one-shot effect that is playing and drops every effect still loading (a finisher skip or leaving a
   * screen). Music, ambience, story voice and reactions are not touched, and no bus is reset.
   */
  cancelCues(): void {
    this.cueToken++;
    for (const src of this.cueSources) { src.onended = null; try { src.stop(); } catch { /* already stopped */ } }
    this.cueSources.clear();
  }

  // ---------------------------------------------------------------- nonverbal reactions (v4)

  /** Stops the current reaction and any reaction still loading. */
  private cancelReaction(): void {
    this.reactionToken++;
    this.reactionPending = null;
    const r = this.reactionNode;
    this.reactionNode = null;
    if (r) { r.src.onended = null; try { r.src.stop(); } catch { /* already stopped */ } killVoiceFx(r.fx); }
  }

  /**
   * A nonverbal reaction (cry, laugh, exertion, pain) for one actor. Returns false if it was not started:
   * sound off, paused, muted, a story line is speaking (story always wins), a reaction of the same or higher priority is
   * playing or loading, or the optional `cooldownMs` for this actor and kind has not passed. A higher-priority reaction
   * pre-empts a lower one. The take is chosen without repeating the previous one. A missing or undecodable file skips
   * the reaction silently (never speech). `then` runs only if this very take plays to its natural end.
   */
  reaction(actor: ReactionActor, kind: ReactionKind, then?: () => void, opts: { cooldownMs?: number } = {}): boolean {
    if (!this.ctx || !this.bus || this.paused || this.levels.muted || this.storyActive || this.sealBusy()) return false;
    const priority = REACTION_PRIORITY[kind];
    const current = this.reactionNode?.priority ?? this.reactionPending?.priority ?? 0;
    if ((this.reactionNode || this.reactionPending) && current >= priority) return false;
    const slot = `${actor}:${kind}`;
    const now = this.deps.now();
    const cd = opts.cooldownMs ?? 0;
    const last = this.reactionAt.get(slot);
    if (cd > 0 && last !== undefined && now - last < cd) return false;
    this.cancelReaction();
    this.reactionAt.set(slot, now);
    const take = pickTake(REACTION_TAKES[kind], this.lastTake.get(slot), this.deps.random ?? Math.random);
    this.lastTake.set(slot, take);
    const file = reactionFile(actor, kind, take);
    const token = this.reactionToken;
    const bus = this.bus.voice;
    this.reactionPending = { priority, token };
    void this.load(`r:${file}`).then(buf => {
      if (token !== this.reactionToken) return;
      this.reactionPending = null;
      if (!buf || !this.ctx || this.paused || this.storyActive || this.sealBusy() || this.levels.muted || this.bus?.voice !== bus) return;
      if (this.deps.now() - now > LATE_CUE_MS) return;
      const p = this.startVoiceSource(buf, bus, actor);
      if (!p) return;
      this.reactionNode = { ...p, file, priority };
      p.src.onended = () => {
        if (token !== this.reactionToken) return;
        this.reactionNode = null;
        this.releaseFx(p.fx);
        this.emit();
        then?.();
      };
      this.emit();
    });
    return true;
  }

  // ---------------------------------------------------------------- voice (exclusive, ducks music)

  /**
   * Holds the music at DUCK_LEVEL (35 %) of its configured level while a cinematic needs it (the UI sets true on mount
   * and false on skip, exit or unmount). Combined with the dialogue duck by OR: overlapping reasons never duck twice, and
   * false restores the full level only if no dialogue still needs the duck. Music keeps playing; volume, mute, pause and
   * resume behave as usual. disable() clears it. Before sound is on, the request is remembered and applies when enabled.
   */
  setCinematicDuck(active: boolean): void {
    if (this.cinematicDuck === active) return;
    this.cinematicDuck = active;
    this.applyLevels();
    this.emit();
  }

  private setDuck(on: boolean): void {
    if (this.ducked === on) return;
    this.ducked = on;
    this.applyLevels();
    this.emit();
  }

  /** Stops the current voice (if any) and any voice queued behind it. A voice that finishes loading later is discarded. */
  cancelVoice(): void {
    this.voiceToken++;
    this.voiceKey = null;
    this.storyActive = false;
    this.cancelReaction();
    const v = this.voiceNode;
    this.voiceNode = null;
    if (v) { v.src.onended = null; try { v.src.stop(); } catch { /* already stopped */ } killVoiceFx(v.fx); }
    this.killAllFx();
    this.setDuck(false);
    this.emit();
  }

  /**
   * Scoped cancel: cancels the current voice request (even while it is still loading or decoding) ONLY if it is `key`.
   * Any other voice, reaction or seal is left alone. cancelVoice() keeps its unconditional meaning. Returns whether it cancelled.
   */
  cancelVoiceIf(key: string): boolean {
    if (this.voiceKey !== key) return false;
    this.cancelVoice();
    return true;
  }

  /** Plays one line. Any earlier voice is cancelled first. `then` runs only if this very line finished playing. */
  playVoice(key: string, then?: () => void): void {
    // A naturally ringing tail fades (15 ms) under the next line instead of a hard cut; explicit cancel, mute, pause and
    // sound off still clear tails at once (cancelVoice).
    for (const f of this.lingeringFx) this.fadeKill(f);
    this.lingeringFx.clear();
    this.cancelVoice();
    if (!this.ctx || !this.bus || this.paused || this.levels.muted) return;
    const token = this.voiceToken;
    this.voiceKey = key;
    this.storyActive = true;
    const bus = this.bus.voice;
    this.setDuck(true);
    void this.load(`v:${key}`).then(buf => {
      if (token !== this.voiceToken || !this.ctx || this.paused) return;
      if (!buf) { this.storyActive = false; this.voiceKey = null; this.setDuck(false); return; }
      const p = this.startVoiceSource(buf, bus, key);
      if (!p) { this.storyActive = false; this.voiceKey = null; this.setDuck(false); return; }
      this.voiceNode = { ...p, key: `v:${key}` };
      p.src.onended = () => {
        if (token !== this.voiceToken) return;
        p.src.onended = null;
        this.storyActive = false;
        this.voiceKey = null;
        this.voiceNode = null;
        this.releaseFx(p.fx);
        this.setDuck(false);
        this.emit();
        then?.();
      };
      this.emit();
    });
  }

  /** Plays voices one after another. A cancel, a new voice, pause or mute ends the chain. */
  playVoiceSequence(keys: readonly string[]): void {
    const [first, ...rest] = keys;
    if (!first) return;
    this.playVoice(first, rest.length ? () => this.playVoiceNext(rest) : undefined);
  }
  private playVoiceNext(rest: readonly string[]): void {
    const [first, ...tail] = rest;
    if (!first) return;
    const token = this.voiceToken;
    // Same chain: do not cancel through playVoice (that would bump the token); start directly.
    if (!this.ctx || !this.bus || this.paused) return;
    const bus = this.bus.voice;
    this.storyActive = true;
    this.setDuck(true);
    void this.load(`v:${first}`).then(buf => {
      if (token !== this.voiceToken || !this.ctx || this.paused || !buf) { if (token === this.voiceToken) { this.storyActive = false; this.setDuck(false); } return; }
      const p = this.startVoiceSource(buf, bus, first);
      if (!p) return;
      this.voiceNode = { ...p, key: `v:${first}` };
      p.src.onended = () => {
        if (token !== this.voiceToken) return;
        p.src.onended = null;
        this.storyActive = false;
        this.voiceNode = null; this.releaseFx(p.fx); this.setDuck(false); this.emit();
        if (tail.length) this.playVoiceNext(tail);
      };
      this.emit();
    });
  }

  /** A voice that should not repeat too often (boss barks, wizard grunts). Ignored while another voice plays. */
  bark(key: string, cooldownMs: number): boolean {
    // v4: the director sends nonverbal reactions as 'nv:<actor>:<kind>' barks; they go through reaction() with this cooldown.
    const nv = parseReactionKey(key);
    if (nv) return this.reaction(nv.actor, nv.kind, undefined, { cooldownMs });
    if (!this.ctx || this.voiceNode || this.sealBusy() || this.paused || this.levels.muted) return false;
    const now = this.deps.now();
    const last = this.barkAt.get(key);
    if (last !== undefined && now - last < cooldownMs) return false;
    this.barkAt.set(key, now);
    this.playVoice(key);
    return true;
  }

  // ---------------------------------------------------------------- v7 final-seal recitation

  private sealBusy(): boolean { return this.sealNode !== null || this.sealPending !== null; }

  /** Starts loading a voice without playing it (the seal recitation when the seal begins, so launch has no fetch delay). */
  preloadVoice(stem: string): void {
    if (this.ctx) void this.load(`v:v7:${stem}`);
  }

  /**
   * Plays one final-seal recitation (`stem` under /v7/audio/) for one real seal launch. v7 batch 3: a NEW real launch
   * (after a counter) replaces a recitation still loading or playing; re-renders never call this twice for one launch
   * (the callers handle each engine event id once). Any reaction is stopped first. Dropped if it could only start
   * more than SEAL_LATE_MS after it was asked for. Returns whether it was accepted.
   */
  playSeal(stem: string): boolean {
    if (!this.ctx || !this.bus || this.paused || this.levels.muted) return false;
    if (this.sealBusy()) this.cancelSeal();
    this.cancelReaction();
    const token = ++this.sealToken;
    const asked = this.deps.now();
    const bus = this.bus.voice;
    const key = `v:v7:${stem}`;
    this.sealPending = stem;
    void this.load(key).then(buf => {
      if (token !== this.sealToken) return;
      this.sealPending = null;
      if (!buf || !this.ctx || this.paused || this.levels.muted || this.bus?.voice !== bus || this.deps.now() - asked > SEAL_LATE_MS) { this.emit(); return; }
      const p = this.startVoiceSource(buf, bus, key);
      if (!p) { this.emit(); return; }
      this.sealNode = { ...p, key: stem };
      p.src.onended = () => {
        if (token !== this.sealToken) return;
        p.src.onended = null;
        this.sealNode = null;
        this.releaseFx(p.fx);
        this.emit();
      };
      this.emit();
    });
    this.emit();
    return true;
  }

  /** Stops the seal recitation, or drops it if it is still loading (no late speech after a cancel). */
  cancelSeal(): void {
    this.sealToken++;
    const n = this.sealNode;
    this.sealNode = null;
    this.sealPending = null;
    if (n) { n.src.onended = null; try { n.src.stop(); } catch { /* already stopped */ } killVoiceFx(n.fx); }
    this.emit();
  }

  // ---------------------------------------------------------------- music and ambience

  private fadeOut(n: Playing | null): void {
    if (!n || !this.ctx) return;
    const t = this.ctx.currentTime;
    n.gain.gain.setTargetAtTime(0, t, 0.2);
    const stop = (): void => { try { n.src.stop(); } catch { /* already stopped */ } };
    setTimeout(stop, 900);
  }

  /** Looping music with a crossfade. The same key twice is a no-op. Null stops it. */
  setMusic(key: string | null): void {
    this.wantMusic = key;
    if (this.musicNode?.key === key) return;
    const old = this.musicNode;
    this.musicNode = null;
    const token = ++this.musicToken;
    this.fadeOut(old);
    if (!key || !this.ctx || !this.bus) { this.emit(); return; }
    const bus = this.bus.music;
    void this.load(key).then(buf => {
      if (!buf || token !== this.musicToken || !this.ctx || this.paused) return;
      const p = this.startSource(buf, bus, { loop: true, gain: 0 });
      if (!p) return;
      p.gain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.25);
      this.musicNode = { ...p, key };
      this.emit();
    });
    this.emit();
  }
  stopMusic(): void { this.setMusic(null); }

  /** Quiet looping ambience on the effects bus. */
  setAmbience(key: string | null): void {
    this.wantAmbience = key;
    if (this.ambienceNode?.key === key) return;
    const old = this.ambienceNode;
    this.ambienceNode = null;
    const token = ++this.ambienceToken;
    this.fadeOut(old);
    if (!key || !this.ctx || !this.bus) { this.emit(); return; }
    const bus = this.bus.effects;
    void this.load(key).then(buf => {
      if (!buf || token !== this.ambienceToken || !this.ctx || this.paused) return;
      const p = this.startSource(buf, bus, { loop: true, gain: 0.45 });
      if (p) { this.ambienceNode = { ...p, key }; this.emit(); }
    });
    this.emit();
  }
  stopAmbience(): void { this.setAmbience(null); }

  // ---------------------------------------------------------------- pause

  /** Pause: dialogue is cancelled (it will not resume mid-line), the context is suspended. */
  pause(): void {
    if (this.paused) return;
    this.cancelVoice();
    this.cancelSeal();
    this.paused = true;
    if (this.ctx) void this.ctx.suspend().catch(() => undefined);
    this.emit();
  }
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    if (this.ctx) void this.ctx.resume().catch(() => undefined);
    // Music or ambience whose load finished (or was requested) during the pause starts now.
    if (this.ctx && this.wantMusic && this.musicNode?.key !== this.wantMusic) { const k = this.wantMusic; this.musicNode = null; this.wantMusic = null; this.setMusic(k); }
    if (this.ctx && this.wantAmbience && this.ambienceNode?.key !== this.wantAmbience) { const k = this.wantAmbience; this.ambienceNode = null; this.wantAmbience = null; this.setAmbience(k); }
    this.emit();
  }
}

/** Browser wiring. Only imported by the app, never by tests. */
export function browserDeps(): AudioDeps {
  return {
    createContext: () => new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)() as unknown as ContextLike,
    fetchBytes: async url => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`audio ${r.status}`);
      return r.arrayBuffer();
    },
    now: () => performance.now(),
  };
}
