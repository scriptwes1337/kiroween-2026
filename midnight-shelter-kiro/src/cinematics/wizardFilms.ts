// v5 player-wizard films (pure, unit-tested). Eight MiniMax clips, one ultimate and one seal-break per PAINTED preset,
// at /v5/video/<preset>-{ultimate|seal}.{mp4,webp}: final encode 1280x720, 24 fps, 72 frames, exactly 3.0 s, silent H.264
// (MiniMax sources were 1344x768, 107 frames, 4.4583 s; retimed and scaled, see wizard-video-assets.md; hashes in
// evidence/midnight-shelter-rebuild/v5/wizard-video-assets.sha256, checked by scripts/verify-media.mjs).
//
// Identity honesty: a baked film can only show one of the four painted presets. A custom (drawn) wizard never gets a
// film that claims its robe or hair: it keeps the identity-neutral v4 clip, and its own drawn avatar is shown in a
// separate frame beside the film (never composited into it).
import { BALANCE } from '../shared/engine/balance.ts';
import { PORTRAITS } from '../services/storage.ts';
import { resolveAvatar } from '../ui/avatar/painted.ts';
import type { AvatarLook } from '../ui/avatar/painted.ts';
import type { Beat, ClipAsset, FinaleSpec } from './manifest.ts';

export type WizardFilmKind = 'ultimate' | 'seal';
export type PresetId = typeof PORTRAITS[number];

/** The film length (frame-counted 72 frames at 24 fps). The ultimate one IS the engine cut-in freeze. */
export const WIZARD_FILM_SECONDS = 3.0;

const PROVENANCE = 'MiniMax (player preset wizard, reference-guided by the v3 painted portrait; source 1344x768, 4.4583 s, retimed and scaled to 1280x720, exactly 3.000 s, 72 frames, silent)';

export function wizardFilm(preset: PresetId, kind: WizardFilmKind): ClipAsset {
  return {
    id: `wizard-${preset}-${kind}`, video: `/v5/video/${preset}-${kind}.mp4`, poster: `/v5/video/${preset}-${kind}.webp`,
    duration: kind === 'ultimate' ? BALANCE.ultimate.cutinSeconds : WIZARD_FILM_SECONDS,
    status: 'delivered', fallbackStill: null, provenance: PROVENANCE,
  };
}

/**
 * The film for this player's look, or null for a custom (drawn) wizard. Uses only `avatarMode` and `portrait`, through
 * the same rule as every renderer (`resolveAvatar`: painted only with an explicit mode and a known preset).
 */
export function filmFor(look: AvatarLook, kind: WizardFilmKind): ClipAsset | null {
  const av = resolveAvatar(look);
  return av.mode === 'painted' ? wizardFilm(av.portrait.id as PresetId, kind) : null;
}

/** First beat of a finisher that opens with the player's own seal-break film. */
// The films show the wizard channelling and releasing the seal (not every film shows a ground strike), so the caption
// says only that.
export const SEAL_CAST_BEAT: Beat = { id: 'cast', at: 0, caption: 'You channel the final seal and release it.' };

/**
 * A finisher that opens with the player's seal-break film: the film's 3 s first, then the boss finisher with every
 * beat shifted by that length. Nothing else changes (title, outcome, captions, cues).
 * v7: the story no longer uses this. The v7 boss finisher films already show the Wayfarer casting the seal, so a
 * prefix would show the cast twice (FinaleScreen passes the finisher unchanged). Kept for the v5 film records/tests.
 */
export function withSealPrefix(spec: FinaleSpec, seal: ClipAsset | null): FinaleSpec {
  if (!seal || spec.kind !== 'finisher') return spec;
  const p = seal.duration;
  return { ...spec, prefix: seal, duration: p + spec.duration, beats: [SEAL_CAST_BEAT, ...spec.beats.map(b => ({ ...b, at: b.at + p }))] };
}
