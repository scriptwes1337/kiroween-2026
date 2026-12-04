// V4 cinematic manifest: the finisher (four bosses), the player's death, the Soulfire ultimate and the identity-neutral
// duel ending. Pure data (unit-tested). Clips live ONLY under /v4/video/ (new paths; the 101 original and the v3 files
// are never touched). The six clips and posters are DELIVERED (MiniMax H3, project p_411d7fb9039494767da791b0,
// composition cmp_a4d9432e2163); hashes are in evidence/midnight-shelter-rebuild/v4/finisher-assets.sha256 and the
// prompts and task ids in finisher-assets.json. A clip with status 'pending' would not be requested at all.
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

const MINIMAX = 'MiniMax H3 (1344x768, 24 fps, silent, reference-guided by the original boss still); delivered, lossless remux';

const SHA: Record<string, { mp4: string; webp: string }> = {
  clown: { mp4: 'ada8d6fa8614db331d4df34c2a27d8991728a2c0fede1f492c5cf4ed8b22e03e', webp: '9de10e28321d25f50d91307e627c44317bae5f5ec94013c8b3f8498900b805ce' },
  undertaker: { mp4: 'fa8b4452868ba69c6ccc8eb1acb7dfe6eb2091b476da54abeae9777797e823cf', webp: '8669516b18f46317dbca52f5490ffb7c9f59f1b0cec34870cabf92f2ecc26bd0' },
  revenant: { mp4: '3e82122d3c9681c66db32560837fc0995a6018f43a009badb236da7f741edf91', webp: '2f02d975d7d8c68aa7aee02a162cdb7c9c41a6226695106cc8d1a9e4717be2eb' },
  devil: { mp4: '2fd16eab9510dc98f45c3e594d1d8843faf0244ee873f39d772478ecf1417767', webp: 'e30dc93fac7ce7a82b4c36ca9609ec3cbdb94bf7612b8e286f5bdd659a56a1ee' },
  ultimate: { mp4: 'eac28a9ee7f08f5243b65b28b0038c1ba0a015b85b41187e08a1b348fc7323eb', webp: 'af9e46a60e71d9d9076f7bcc04935969a1c7e9e516d68d8f7d0290d9249a6276' },
  death: { mp4: '66a026d6de9ff4fc71f9c61c18451f9928c89154b34ea4704ddd4af08a356726', webp: 'ee362ed982d594bacf5f343f5ed51d42638004318922e0782a61f5c11243ec21' },
};

const finisherClip = (boss: BossId, fallbackStill: string): ClipAsset => ({
  id: `finisher-${boss}`, video: `/v4/video/${boss}.mp4`, poster: `/v4/video/${boss}.webp`, duration: 8,
  status: 'delivered', fallbackStill, provenance: MINIMAX, sha256: SHA[boss],
});

/** Existing nonverbal effect cue keys (confirmed by the audio owner). */
export const CUE = { seal: 'sfx/player-attack', charge: 'ultimate', beam: 'sfx/player-attack', shatter: 'counter', release: 'victory', devilBurn: 'sfx/devil-hit' } as const;

/** Shared finisher timeline (seconds). The boss variant changes the clip, the release line and the title. */
function finisherBeats(release: string, devil: boolean): Beat[] {
  return [
    { id: 'seal', at: 0, caption: 'The final seal strikes home.', flash: true, cue: CUE.seal },
    { id: 'circle', at: 0.8, caption: 'An occult circle closes around the cursed shell.', cue: CUE.charge },
    { id: 'beam', at: 2.2, caption: 'Soulfire pours through your staff.', cue: CUE.beam },
    { id: 'shatter', at: 3.8, caption: devil ? 'The horned form splits to the bone and burns.' : 'The possessed shell cracks and shatters into ash.', flash: true, cue: devil ? CUE.devilBurn : CUE.shatter },
    { id: devil ? 'slay' : 'release', at: 5.4, caption: release, cue: devil ? undefined : CUE.release },
    { id: 'title', at: 7.2, caption: devil ? 'The first contract burns with its maker.' : 'A soul walks free.' },
  ];
}

export const FINISHERS: Record<BossId, FinaleSpec> = {
  clown: { id: 'finisher-clown', kind: 'finisher', clip: finisherClip('clown', '/video/clown-release.webp'), duration: 8,
    beats: finisherBeats('The paint falls away. Elias breathes again.', false), title: 'CONTRACT BROKEN' },
  undertaker: { id: 'finisher-undertaker', kind: 'finisher', clip: finisherClip('undertaker', '/video/undertaker-release.webp'), duration: 8,
    beats: finisherBeats('The bell is silent. Tomas walks home.', false), title: 'CONTRACT BROKEN' },
  revenant: { id: 'finisher-revenant', kind: 'finisher', clip: finisherClip('revenant', '/video/revenant-release.webp'), duration: 8,
    beats: finisherBeats('The ledger burns. Mara and the names are free.', false), title: 'CONTRACT BROKEN' },
  devil: { id: 'finisher-devil', kind: 'finisher', clip: finisherClip('devil', '/video/town-dawn.webp'), duration: 8,
    beats: finisherBeats('Embers drift up the tower. No soul remains to redeem; grey dawn breaks.', true), title: 'THE FIRST CONTRACT ENDS' },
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
