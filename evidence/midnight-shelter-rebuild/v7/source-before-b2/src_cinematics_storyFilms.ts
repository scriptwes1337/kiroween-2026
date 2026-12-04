// v6 story films (pure, unit-tested): the player's painted preset inside each of the ten story cutscenes.
// Planned files: /v6/story/{preset}-{scene}.mp4 and .webp (4 presets x 10 scenes = 40). A file is requested ONLY once its
// status below is 'delivered' (root flips it after the file exists and the final manifest is verified). Until then, and for
// a custom (drawn) wizard, the scene keeps its existing v4/v5 clip, so production never references an absent path.
//
// Identity honesty: the film is chosen by the explicit painted preset only (avatarMode + portrait). Nothing is inferred from
// name, pronouns, voice or look. A film can only show one of the four painted wizards, so a custom wizard never gets one.
import { PAINTED_IDS, resolveAvatar } from '../ui/avatar/painted.ts';
import type { AvatarLook, PaintedPortraitId } from '../ui/avatar/painted.ts';

export const STORY_FILM_SCENES = [
  'story-intro', 'miso-intro', 'miso-release', 'rattle-intro', 'rattle-release',
  'moth-intro', 'moth-release', 'devil-intro', 'victory', 'defeat',
] as const;
export type StoryFilmScene = typeof STORY_FILM_SCENES[number];
export type StoryFilmStatus = 'pending' | 'delivered';
export type StoryFilmKey = `${PaintedPortraitId}-${StoryFilmScene}`;
export type StoryFilmTable = Readonly<Record<string, StoryFilmStatus>>;

export const storyFilmKey = (preset: PaintedPortraitId, scene: StoryFilmScene): StoryFilmKey => `${preset}-${scene}`;
export const storyFilmPaths = (preset: PaintedPortraitId, scene: StoryFilmScene) => ({
  mp4: `/v6/story/${preset}-${scene}.mp4`, poster: `/v6/story/${preset}-${scene}.webp`,
});

/** All 40 planned films. Every entry is pending: no public/v6/story file exists in this tree yet. */
export const STORY_FILM_STATUS: StoryFilmTable = Object.fromEntries(
  PAINTED_IDS.flatMap(p => STORY_FILM_SCENES.map(s => [storyFilmKey(p, s), 'pending' as StoryFilmStatus])),
);

export type StoryFilmChoice =
  | { kind: 'preset'; preset: PaintedPortraitId; scene: StoryFilmScene; mp4: string; poster: string; once: true; holdLastFrame: true }
  | { kind: 'legacy'; reason: 'custom' | 'pending' | 'unknown-scene' };

const isScene = (s: string): s is StoryFilmScene => (STORY_FILM_SCENES as readonly string[]).includes(s);

/** The player's film for this scene, or the reason the existing clip is used. `table` is injectable for tests. */
export function resolveStoryFilm(look: AvatarLook, scene: string, table: StoryFilmTable = STORY_FILM_STATUS): StoryFilmChoice {
  if (!isScene(scene)) return { kind: 'legacy', reason: 'unknown-scene' };
  const av = resolveAvatar(look);
  if (av.mode !== 'painted') return { kind: 'legacy', reason: 'custom' };
  const preset = av.portrait.id;
  if (table[storyFilmKey(preset, scene)] !== 'delivered') return { kind: 'legacy', reason: 'pending' };
  return { kind: 'preset', preset, scene, ...storyFilmPaths(preset, scene), once: true, holdLastFrame: true };
}

/** Plain note shown for a custom wizard (the only case where the player would otherwise expect to see themselves). */
export const CUSTOM_FILM_NOTE = 'Your custom wizard is not in this film, which shows the neutral Wayfarer. Your own portrait stands beside it.';
