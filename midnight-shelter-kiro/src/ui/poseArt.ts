// v6 caster pose art (pure, unit-tested). Additive files at public/v6/poses/<actor>-<prepare|release>.webp.
// A file is used ONLY when its status here is 'delivered'. v7 batch 2 delivered 10 of the 16 planned images: Ember (the
// fixed hero) and the four enemies, each prepare and release (683-684 x 1024 WebP, lossless alpha, the whole canvas
// scaled to the idle sprites' 1024 px height, never cropped; hashes in evidence/midnight-shelter-rebuild/v7/
// pose-assets.sha256). Rowan, Ash and Morrow are no longer playable, so their 6 images stay external and 'unused':
// no file exists for them and nothing requests one. Existing idle and stress images are never replaced.
export type PoseArtKind = 'prepare' | 'release';
export type PoseActor = 'ember' | 'rowan' | 'ash' | 'morrow' | 'clown' | 'undertaker' | 'revenant' | 'devil';
export type PoseArtStatus = 'pending' | 'delivered' | 'unused';

export const POSE_ACTORS: readonly PoseActor[] = ['ember', 'rowan', 'ash', 'morrow', 'clown', 'undertaker', 'revenant', 'devil'];

/** The actors whose two pose images are delivered (the fixed hero and the four enemies). */
export const DELIVERED_POSE_ACTORS: readonly PoseActor[] = ['ember', 'clown', 'undertaker', 'revenant', 'devil'];

/** Status of each planned pose image: 10 delivered, 6 unused (former wizard presets, not shipped). */
export const POSE_ART: Readonly<Record<PoseActor, Readonly<Record<PoseArtKind, PoseArtStatus>>>> = Object.fromEntries(
  POSE_ACTORS.map(a => {
    const st: PoseArtStatus = DELIVERED_POSE_ACTORS.includes(a) ? 'delivered' : 'unused';
    return [a, { prepare: st, release: st }];
  }),
) as Record<PoseActor, Record<PoseArtKind, PoseArtStatus>>;

export const poseArtPath = (actor: PoseActor, kind: PoseArtKind): string => `/v6/poses/${actor}-${kind}.webp`;

/** The pose image to show, or null to keep the existing idle image (pose not prepare/release, or art not delivered). */
export function poseArtFor(actor: string, pose: string, art: typeof POSE_ART = POSE_ART): string | null {
  if (pose !== 'prepare' && pose !== 'release') return null;
  const a = (POSE_ACTORS as readonly string[]).includes(actor) ? actor as PoseActor : null;
  return a && art[a][pose] === 'delivered' ? poseArtPath(a, pose) : null;
}

/** For `data-pose-art`: 'delivered', 'pending', 'unused', or undefined when the pose needs no art. */
export function poseArtState(actor: string, pose: string, art: typeof POSE_ART = POSE_ART): PoseArtStatus | undefined {
  if (pose !== 'prepare' && pose !== 'release') return undefined;
  const a = (POSE_ACTORS as readonly string[]).includes(actor) ? actor as PoseActor : null;
  return a ? art[a][pose] : undefined;
}
