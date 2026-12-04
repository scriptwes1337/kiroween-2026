// Voice-only room effects (v4). Real-time WebAudio on the voice bus: the dry signal is unchanged and always present; a
// low parallel "wet" send adds a short synthetic reverb tail. Assets are never processed, and there is no pitch or rate change.
// If the context cannot create a convolver, filter, delay or buffer (or anything throws), the line plays dry.

export type VoiceProfileId = 'player' | 'warden' | 'enemy';

export interface VoiceProfile {
  id: VoiceProfileId;
  /** Level of the parallel wet send (0..1). The dry path stays at 1. */
  wet: number;
  /** Pre-delay before the tail (s). */
  preDelay: number;
  /** Low-pass on the wet path only (Hz): lower = darker tail. */
  lowpassHz: number;
  /** Synthetic impulse response length (s) and exponential decay power (higher = faster fall). */
  irSeconds: number;
  decayPower: number;
}

/** Runtime profiles. Conservative wet levels because the source lines have variable headroom. */
export const VOICE_PROFILES: Record<VoiceProfileId, VoiceProfile> = {
  // Player (Ember, Ash): a short, low-wet chamber that keeps articulation clear.
  player: { id: 'player', wet: 0.12, preDelay: 0.008, lowpassHz: 6000, irSeconds: 0.6, decayPower: 3.2 },
  // Warden Rowan: restrained, slightly larger room.
  warden: { id: 'warden', wet: 0.1, preDelay: 0.012, lowpassHz: 5000, irSeconds: 0.8, decayPower: 3.0 },
  // Elias, Tomas, Mara, the Devil: a darker, longer tail, still conservative.
  enemy: { id: 'enemy', wet: 0.2, preDelay: 0.025, lowpassHz: 2800, irSeconds: 1.6, decayPower: 2.4 },
};

const ENEMIES = ['clown', 'undertaker', 'revenant', 'devil'];

/** Profile for a story voice key ('warden-curse', 'player-ash-defy', 'devil-taunt') or a reaction actor/file. */
export function voiceProfileFor(keyOrActor: string): VoiceProfile | null {
  const k = keyOrActor.replace(/^v:/, '');
  // v7 voices: the opening narration and the tutorial narration are Warden Rowan's voice, the final-seal recitations are the player's (Ember).
  if (k.startsWith('v7:opening-') || k.startsWith('v7:tutorial-')) return VOICE_PROFILES.warden;
  if (k.startsWith('v7:seal-')) return VOICE_PROFILES.player;
  if (k.startsWith('player-')) return VOICE_PROFILES.player;
  if (k.startsWith('warden')) return VOICE_PROFILES.warden;
  if (ENEMIES.some(e => k === e || k.startsWith(e + '-'))) return VOICE_PROFILES.enemy;
  return null;
}

// ---------------------------------------------------------------- minimal node interfaces (real WebAudio satisfies them)
export interface FxParam { value: number; setValueAtTime?(v: number, t: number): void; setTargetAtTime(v: number, t: number, tc: number): void }
export interface FxNode { connect(n: unknown): unknown; disconnect(): void }
export interface FxGain extends FxNode { gain: FxParam }
export interface FxBuffer { getChannelData(ch: number): Float32Array; duration?: number }
export interface FxContext {
  currentTime: number;
  sampleRate?: number;
  createGain(): FxGain;
  createConvolver?(): FxNode & { buffer: unknown; normalize?: boolean };
  createBiquadFilter?(): FxNode & { type: string; frequency: FxParam };
  createDelay?(max?: number): FxNode & { delayTime: FxParam };
  createBuffer?(channels: number, length: number, rate: number): FxBuffer;
}

/** Deterministic decaying noise impulse response (stereo), cached per context and profile. */
const irCache = new WeakMap<object, Map<VoiceProfileId, FxBuffer>>();
export function impulseFor(ctx: FxContext, p: VoiceProfile): FxBuffer | null {
  if (!ctx.createBuffer) return null;
  let m = irCache.get(ctx);
  if (!m) { m = new Map(); irCache.set(ctx, m); }
  const hit = m.get(p.id);
  if (hit) return hit;
  const rate = ctx.sampleRate ?? 44100;
  const len = Math.max(1, Math.round(p.irSeconds * rate));
  const buf = ctx.createBuffer(2, len, rate);
  let seed = 0x9e3779b9 ^ p.id.length * 2654435761;
  const rand = (): number => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296) * 2 - 1; };
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = rand() * Math.pow(1 - i / len, p.decayPower);
  }
  m.set(p.id, buf);
  return buf;
}

/** One line's wet chain. `kill()` cuts the tail now; `release()` lets it decay, then frees it. Both are idempotent. */
export interface VoiceFx { profile: VoiceProfileId; wetGain: FxGain; nodes: FxNode[]; dead: boolean; tailSeconds: number }

/**
 * Builds input -> [delay] -> low-pass -> convolver -> wet gain -> out, in parallel with the dry path (which the caller keeps).
 * Returns null (dry only) when the context lacks any needed node or anything throws.
 */
export function buildVoiceFx(ctx: FxContext, profile: VoiceProfile, input: FxNode, out: unknown): VoiceFx | null {
  try {
    if (!ctx.createConvolver || !ctx.createBiquadFilter || !ctx.createBuffer) return null;
    const ir = impulseFor(ctx, profile);
    if (!ir) return null;
    const send = ctx.createGain();
    send.gain.value = 1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = profile.lowpassHz;
    const conv = ctx.createConvolver();
    conv.normalize = true;
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = profile.wet;
    const nodes: FxNode[] = [send, lp, conv, wet];
    let head: FxNode = send;
    if (ctx.createDelay && profile.preDelay > 0) {
      const dl = ctx.createDelay(0.1);
      dl.delayTime.value = profile.preDelay;
      send.connect(dl); head = dl; nodes.splice(1, 0, dl);
    }
    head.connect(lp); lp.connect(conv); conv.connect(wet); wet.connect(out);
    input.connect(send);
    return { profile: profile.id, wetGain: wet, nodes, dead: false, tailSeconds: profile.preDelay + profile.irSeconds };
  } catch {
    return null;
  }
}

/** Cuts the tail immediately (cancel, mute, pause, sound off). */
export function killVoiceFx(fx: VoiceFx | null | undefined): void {
  if (!fx || fx.dead) return;
  fx.dead = true;
  fx.wetGain.gain.value = 0;
  for (const n of fx.nodes) { try { n.disconnect(); } catch { /* already disconnected */ } }
}
