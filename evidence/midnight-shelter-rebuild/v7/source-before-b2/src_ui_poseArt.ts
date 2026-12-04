// v6 caster pose art (pure, unit-tested). New additive files, one per actor and pose:
//   public/v6/poses/{ember,rowan,ash,morrow,clown,undertaker,revenant,devil}-{prepare,release}.webp
// A file is used ONLY once its status here is 'delivered' (the asset owner flips it after copying, hashing and recording
// provenance). Until then the renderers keep the existing idle image and show the pose through the stance and effects,
// and `data-pose-art="pending"` says so. Existing idle and stress images are never replaced.
export type PoseArtKind = 'prepare' | 'release';
export type PoseActor = 'ember' | 'rowan' | 'ash' | 'morrow' | 'clown' | 'undertaker' | 'revenant' | 'devil';
export type PoseArtStatus = 'pending' | 'delivered';

export const POSE_ACTORS: readonly PoseActor[] = ['ember', 'rowan', 'ash', 'morrow', 'clown', 'undertaker', 'revenant', 'devil'];

/** Delivery status of each of the 16 pose images. All pending: no v6 pose file exists in public/ yet. */
export const POSE_ART: Readonly<Record<PoseActor, Readonly<Record<PoseArtKind, PoseArtStatus>>>> = Object.fromEntries(
  POSE_ACTORS.map(a => [a, { prepare: 'pending', release: 'pending' }]),
) as Record<PoseActor, Record<PoseArtKind, PoseArtStatus>>;

export const poseArtPath = (actor: PoseActor, kind: PoseArtKind): string => `/v6/poses/${actor}-${kind}.webp`;

/** The pose image to show, or null to keep the existing idle image (pose not prepare/release, or art not delivered). */
export function poseArtFor(actor: string, pose: string, art: typeof POSE_ART = POSE_ART): string | null {
  if (pose !== 'prepare' && pose !== 'release') return null;
  const a = (POSE_ACTORS as readonly string[]).includes(actor) ? actor as PoseActor : null;
  return a && art[a][pose] === 'delivered' ? poseArtPath(a, pose) : null;
}

/** For `data-pose-art`: 'delivered', 'pending', or undefined when the pose needs no art. */
export function poseArtState(actor: string, pose: string, art: typeof POSE_ART = POSE_ART): PoseArtStatus | undefined {
  if (pose !== 'prepare' && pose !== 'release') return undefined;
  const a = (POSE_ACTORS as readonly string[]).includes(actor) ? actor as PoseActor : null;
  return a ? art[a][pose] : undefined;
}
