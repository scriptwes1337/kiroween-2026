// Cinematic manifest: the finisher (four bosses), the player's death, the Soulfire ultimate and the identity-neutral
// duel ending. Pure data (unit-tested). A clip with status 'pending' would not be requested at all.
// - v4 (/v4/video/): death, ultimate (MiniMax H3, composition cmp_a4d9432e2163; evidence/.../v4/finisher-assets.sha256).
//   The four v4 boss finisher films stay in public/ as unused files (still hash-checked).
// - v7 (/v7/video/): the four boss finishers now use films that show the Wayfarer AND the boss (MiniMax H3, composition
//   cmp_520eda94e4bc; native 6.583 s, 158 frames; evidence/.../v7/film-assets.sha256). The four enemy-ultimate films are
//   registered in ENEMY_ULTIMATES for batch 3 and are not played yet.
import type { ChapterId } from '../content/index.ts';
import { BALANCE } from '../shared/engine/balance.ts';

export type ClipStatus = 'pending' | 'delivered';
export type FinaleKind = 'finisher' | 'death' | 'duel-won' | 'duel-lost';
export type BeatId = 'cast' | 'seal' | 'circle' | 'beam' | 'shatter' | 'release' | 'slay' | 'falter' | 'claim' | 'ash' | 'title';

export interface ClipAsset {
  id: string;
  /** New v4 path, served from public/. Requested only when status is 'delivered'. */
  video: string;
  poster: string;
  /** Planned clip length in seconds; the timeline uses it. */
  duration: number;
  status: ClipStatus;
  /** Existing immutable still used while the clip is pending or if it fails to load (null: authored art only). */
  fallbackStill: string | null;
  /** Where the clip comes from (for evidence and credits). */
  provenance: string;
  /** SHA-256 of the delivered mp4 and webp (evidence/midnight-shelter-rebuild/v4/finisher-assets.sha256). */
  sha256?: { mp4: string; webp: string };
  /** v7: the film itself shows the whole action (caster, seal, impact), so no authored circle, beam or ash is drawn over it. */
  selfContained?: boolean;
}

export interface Beat {
  id: BeatId;
  /** Seconds from the start. */
  at: number;
  /** One caption line shown from this beat (the same lines are stepped by hand with reduced motion). */
  caption: string;
  /** One local brightness change (impact bloom on the boss only). Budget: <= 2 per finale, <= 3 per second. */
  flash?: boolean;
  /** Existing effect cue key (the audio service owns the files). New cue keys are requested, not guessed. */
  cue?: string;
}

export interface FinaleSpec {
  id: string;
  kind: FinaleKind;
  clip: ClipAsset | null;
  duration: number;
  beats: readonly Beat[];
  title: string;
  /** v5: a clip played BEFORE `clip` (the player's painted-preset seal-break film); `duration` and `beats` include it. */
  prefix?: ClipAsset;
}

export type BossId = 'clown' | 'undertaker' | 'revenant' | 'devil';
export const BOSS_OF: Record<ChapterId, BossId> = { miso: 'clown', rattle: 'undertaker', moth: 'revenant', devil: 'devil' };

const SHA: Record<string, { mp4: string; webp: string }> = {
  ultimate: { mp4: 'eac28a9ee7f08f5243b65b28b0038c1ba0a015b85b41187e08a1b348fc7323eb', webp: 'af9e46a60e71d9d9076f7bcc04935969a1c7e9e516d68d8f7d0290d9249a6276' },
  death: { mp4: '66a026d6de9ff4fc71f9c61c18451f9928c89154b34ea4704ddd4af08a356726', webp: 'ee362ed982d594bacf5f343f5ed51d42638004318922e0782a61f5c11243ec21' },
};

/** v7 finisher and enemy-ultimate film length: 158 frames at 24 fps (ffprobe, frame-counted), played at native speed. */
export const V7_CLIP_SECONDS = 158 / 24;

const V7_PROVENANCE = 'MiniMax H3 (Wayfarer + boss, reference-guided by ember.webp and the boss still; 1344x768, 24 fps, 158 frames, silent); lossless remux, native length';

const finisherClip = (boss: BossId, fallbackStill: string): ClipAsset => ({
  id: `finisher-${boss}`, video: `/v7/video/finisher-${boss}.mp4`, poster: `/v7/video/finisher-${boss}.webp`, duration: V7_CLIP_SECONDS,
  status: 'delivered', fallbackStill, provenance: V7_PROVENANCE, selfContained: true,
});

/** Existing nonverbal effect cue keys (confirmed by the audio owner). */
export const CUE = { seal: 'sfx/player-attack', charge: 'ultimate', beam: 'sfx/player-attack', shatter: 'counter', release: 'victory', devilBurn: 'sfx/devil-hit' } as const;

/**
 * v7 finisher timeline (seconds), matched to what every v7 finisher film shows (checked frame by frame on the contact
 * sheets in evidence/midnight-shelter-rebuild/v7/contact-sheets/finisher-*.jpg): a seal rune ignites between the
 * Wayfarer and the boss (0 to about 2.3 s), the staff drives the seal into the boss's chest (about 2.4 s), the boss
 * falls or its chains break (about 3.6 s), and the film closes on the Wayfarer lowering the staff (about 4.8 s).
 * Captions say only that; nobody is beheaded or burned to the bone, and the freed person is not shown here.
 */
function finisherBeats(who: string, strike: string, fall: string, devil: boolean): Beat[] {
  return [
    { id: 'seal', at: 0, caption: `You raise your staff. The seal rune ignites between you and ${who}.`, cue: CUE.charge },
    { id: 'shatter', at: 2.4, caption: strike, flash: true, cue: devil ? CUE.devilBurn : CUE.shatter },
    { id: devil ? 'slay' : 'release', at: 3.6, caption: fall, cue: devil ? undefined : CUE.release },
    { id: 'title', at: 4.8, caption: devil ? 'You lower your staff. The First Contract is broken.' : 'You lower your staff. The contract is broken.' },
  ];
}

export const FINISHERS: Record<BossId, FinaleSpec> = {
  clown: { id: 'finisher-clown', kind: 'finisher', clip: finisherClip('clown', '/video/clown-release.webp'), duration: V7_CLIP_SECONDS,
    beats: finisherBeats('Grinwick', 'The seal strikes Grinwick\'s chest and the binding bursts.', 'Grinwick falls as the curse burns away.', false), title: 'CONTRACT BROKEN' },
  undertaker: { id: 'finisher-undertaker', kind: 'finisher', clip: finisherClip('undertaker', '/video/undertaker-release.webp'), duration: V7_CLIP_SECONDS,
    beats: finisherBeats('the Pallbearer', 'The seal strikes the Pallbearer\'s chest and his bindings snap.', 'The Pallbearer sinks to the floor as the curse burns away.', false), title: 'CONTRACT BROKEN' },
  revenant: { id: 'finisher-revenant', kind: 'finisher', clip: finisherClip('revenant', '/video/revenant-release.webp'), duration: V7_CLIP_SECONDS,
    beats: finisherBeats('the Black Veil', 'The seal strikes the Black Veil and her chains shatter.', 'The broken chains fall away into sparks.', false), title: 'CONTRACT BROKEN' },
  devil: { id: 'finisher-devil', kind: 'finisher', clip: finisherClip('devil', '/video/town-dawn.webp'), duration: V7_CLIP_SECONDS,
    beats: finisherBeats('the Devil', 'The seal strikes the Devil\'s chest in a burst of fire.', 'The Devil collapses as his bindings break.', true), title: 'THE FIRST CONTRACT ENDS' },
};

/**
 * v7 enemy ultimates (batch 3). Registered only: nothing plays them yet. Each film shows the boss's unique ultimate
 * hitting the Wayfarer, so it may play ONLY when a real, uncountered enemy-ultimate packet lands on the player.
 * Captions describe what the film shows (contact sheets v7/contact-sheets/ultimate-*.jpg).
 */
export interface EnemyUltimate { boss: BossId; name: string; clip: ClipAsset; caption: string; playsOn: 'uncountered-ultimate-impact'; wired: false }
const ultimateClip = (boss: BossId): ClipAsset => ({
  id: `ultimate-${boss}`, video: `/v7/video/ultimate-${boss}.mp4`, poster: `/v7/video/ultimate-${boss}.webp`, duration: V7_CLIP_SECONDS,
  status: 'delivered', fallbackStill: null, provenance: V7_PROVENANCE, selfContained: true,
});
export const ENEMY_ULTIMATES: Readonly<Record<BossId, EnemyUltimate>> = {
  clown: { boss: 'clown', name: 'Curtain Call', clip: ultimateClip('clown'), caption: 'Spectral marionette ribbons bind you and throw you to one knee.', playsOn: 'uncountered-ultimate-impact', wired: false },
  undertaker: { boss: 'undertaker', name: 'Last Bell', clip: ultimateClip('undertaker'), caption: 'A ghostly bell shockwave hurls you onto the stone steps.', playsOn: 'uncountered-ultimate-impact', wired: false },
  revenant: { boss: 'revenant', name: 'Mourning Choir', clip: ultimateClip('revenant'), caption: 'Ledger pages and mourning shadows batter you down behind a failing ward.', playsOn: 'uncountered-ultimate-impact', wired: false },
  devil: { boss: 'devil', name: 'Contract Eclipse', clip: ultimateClip('devil'), caption: 'Burning contract chains force you to your knees.', playsOn: 'uncountered-ultimate-impact', wired: false },
};

/** The identity-neutral soul-claim clip, used for the story death and for both duel endings. */
const DEATH_CLIP: ClipAsset = { id: 'death', video: '/v4/video/death.mp4', poster: '/v4/video/death.webp', duration: 6, status: 'delivered',
  fallbackStill: '/video/soul-taken.webp', provenance: 'MiniMax H3 (identity-neutral ritual; source 6.583 s retimed to 6.000 s, 144 frames)', sha256: SHA.death };

/** Player death: a ritual soul-claim, identity-neutral (the live wizard is drawn over it). Real terminal loss only.
 * Its vocals (the defeated wizard's death cry, then the claimant's laugh) are played by the finale itself. */
export const DEATH: FinaleSpec = {
  id: 'death', kind: 'death',
  clip: DEATH_CLIP,
  duration: 6,
  beats: [
    { id: 'falter', at: 0, caption: 'Your Spirit gives out.' },
    { id: 'circle', at: 1.2, caption: 'The circle turns against you.' },
    { id: 'claim', at: 2.6, caption: 'A hand of ash closes on your soul.', flash: true },
    { id: 'ash', at: 4.0, caption: 'Your soul is claimed.' },
    { id: 'title', at: 5.0, caption: 'The contract holds. Try again from the briefing.' },
  ],
  title: 'SOUL CLAIMED',
};

/**
 * Duel endings: the same identity-neutral soul-claim clip from both sides, with the DEFEATED wizard drawn live over
 * it. No story characters, no rescue, no Devil. `{name}` is replaced by the defeated wizard's display name.
 * The winner sees the rival sealed; the loser sees their own soul claimed.
 */
export const DUEL_WON: FinaleSpec = {
  id: 'duel-won', kind: 'duel-won', clip: DEATH_CLIP, duration: 6,
  beats: [
    { id: 'seal', at: 0, caption: "Your seal breaks {name}'s ward.", flash: true },
    { id: 'circle', at: 1.2, caption: 'The circle closes around {name}.' },
    { id: 'claim', at: 2.6, caption: "{name}'s soul is drawn into the seal." },
    { id: 'title', at: 5.0, caption: 'The duel is yours.' },
  ],
  title: 'RIVAL SEALED',
};
export const DUEL_LOST: FinaleSpec = {
  id: 'duel-lost', kind: 'duel-lost', clip: DEATH_CLIP, duration: 6,
  beats: [
    { id: 'falter', at: 0, caption: "Your rival's seal breaks your ward." },
    { id: 'circle', at: 1.2, caption: 'The circle turns against you.' },
    { id: 'claim', at: 2.6, caption: 'A hand of ash closes on your soul.', flash: true },
    { id: 'title', at: 5.0, caption: 'The duel is lost.' },
  ],
  title: 'SOUL CLAIMED',
};

/** The Soulfire ultimate clip. Its length IS the engine cut-in freeze (BALANCE.ultimate.cutinSeconds). */
export const ULTIMATE: ClipAsset = {
  id: 'ultimate', video: '/v4/video/ultimate.mp4', poster: '/v4/video/ultimate.webp',
  duration: BALANCE.ultimate.cutinSeconds, status: 'delivered', fallbackStill: null,
  provenance: 'MiniMax H3 (no boss, no player; source 4.458 s retimed to exactly 3.000 s, 72 frames)', sha256: SHA.ultimate,
};
/** The delivered ultimate clip length (ffprobe, frame-counted). It must equal the engine cut-in. */
export const ULTIMATE_CLIP_SECONDS = 3.0;

/** Still to show when no video plays: the delivered poster, else the authored fallback. */
export function stillOf(clip: ClipAsset | null): string | null {
  if (!clip) return null;
  return clip.status === 'delivered' ? clip.poster : clip.fallbackStill;
}

/** Replace `{name}` placeholders (duel captions) with a display name. */
export const withName = (text: string, name: string): string => text.split('{name}').join(name);

export function finisherFor(chapter: ChapterId): FinaleSpec { return FINISHERS[BOSS_OF[chapter]]; }
export function finaleSpec(kind: FinaleKind, chapter: ChapterId): FinaleSpec {
  if (kind === 'finisher') return finisherFor(chapter);
  if (kind === 'death') return DEATH;
  return kind === 'duel-won' ? DUEL_WON : DUEL_LOST;
}

/** The beat showing at `t` seconds (the last one that has started). */
export function beatAt(spec: FinaleSpec, t: number): number {
  let i = 0;
  for (let k = 0; k < spec.beats.length; k++) if ((spec.beats[k] as Beat).at <= t + 1e-9) i = k;
  return i;
}

/** Whether a clip may be requested at all: delivered, motion allowed, and not already failed. */
export function wantsVideo(clip: ClipAsset | null, reduced: boolean, failed: boolean): boolean {
  return Boolean(clip && clip.status === 'delivered' && !reduced && !failed);
}
