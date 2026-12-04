// v7 batch 2 media registry (pure, unit-tested). Every path below exists in public/ and is hash-checked by
// scripts/verify-media.mjs (evidence/midnight-shelter-rebuild/v7/{film,story-film,voice,pose}-assets.sha256).
// Films are lossless remuxes of the MiniMax H3 sources: H.264 1344x768 (1.75:1), 24 fps, silent, native length.
// Voices are AAC encodes of the Seed Audio 1.0 WAV sources at their native length (nothing trimmed).
// Provenance per file: evidence/midnight-shelter-rebuild/v7/raw/ingest-b2-record.json.
import type { ChapterId } from '../content/index.ts';

export type V7Status = 'delivered' | 'withheld';

/** Native frame of every v7 film (width / height). Shown whole (contain), never cropped. */
export const V7_FILM_ASPECT = 1344 / 768;

export interface V7Film {
  id: string;
  video: string;
  poster: string;
  /** Native length in seconds (ffprobe; frame-counted at 24 fps). */
  seconds: number;
  frames: number;
}

const film = (dir: string, id: string, frames: number): V7Film =>
  ({ id, video: `/v7/${dir}/${id}.mp4`, poster: `/v7/${dir}/${id}.webp`, seconds: frames / 24, frames });

// ---------------------------------------------------------------- story films (the fixed Ember hero)

export const STORY_FILM_SCENES = [
  'story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'rattle-release',
  'moth-intro', 'moth-release', 'devil-intro', 'victory', 'defeat',
] as const;
export type StoryFilmScene = typeof STORY_FILM_SCENES[number];

export interface StoryFilmEntry { status: V7Status; film: V7Film | null; note: string }

const FRAMES: Record<StoryFilmScene, number> = {
  'story-intro': 158, 'miso-intro': 158, 'miso-release': 124, 'rattle-intro': 158, 'rattle-release': 124,
  'moth-intro': 158, 'moth-release': 124, 'devil-intro': 158, victory: 192, defeat: 362,
};

/**
 * The ten generated Ember story films, all delivered. The first defeat film (ver_df4980117eed) was withheld because its
 * closing tableau shows the Black Veil twice; the shipped defeat film is its replacement (ver_6b8b9591a48c, 15.083 s:
 * the soul claim, the three enemies re-formed beside the Wayfarer, then the town). `withheld` stays a valid status so
 * a future film that fails identity QC can be held back while its scene keeps the old clip.
 */
export const STORY_FILMS: Readonly<Record<StoryFilmScene, StoryFilmEntry>> = Object.fromEntries(STORY_FILM_SCENES.map(s => [s,
  { status: 'delivered', film: film('story', `ember-${s}`, FRAMES[s]), note: 'Ember story film, plays once and holds its last frame.' },
])) as Record<StoryFilmScene, StoryFilmEntry>;

/** The delivered Ember film for a story scene, or null (unknown scene or withheld film: the scene keeps its old clip). */
export function storyFilmFor(scene: string): V7Film | null {
  const e = (STORY_FILMS as Record<string, StoryFilmEntry | undefined>)[scene];
  return e && e.status === 'delivered' ? e.film : null;
}

// ---------------------------------------------------------------- opening films

export const OPENING_FILMS: readonly V7Film[] = [1, 2, 3].map(n => film('video', `opening-${n}`, 362));

// ---------------------------------------------------------------- voices (/v7/audio/<stem>.m4a)

export const v7AudioUrl = (stem: string): string => `/v7/audio/${stem}.m4a`;

export interface SealVoice { stem: string; text: string; seconds: number }

/** The four final-seal recitations (Ember voice), one per chapter. `text` equals the chapter's finalSeal exactly. */
export const SEAL_VOICES: Readonly<Record<ChapterId, SealVoice>> = {
  miso: { stem: 'seal-miso', text: 'Elias, your name is your own.', seconds: 5.0 },
  rattle: { stem: 'seal-rattle', text: 'Tomas, your family is waiting.', seconds: 4.68 },
  moth: { stem: 'seal-moth', text: 'Mara, no promise can own your soul.', seconds: 5.68 },
  devil: { stem: 'seal-devil', text: 'By this name, the last seal breaks.', seconds: 5.3 },
};
