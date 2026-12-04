// Typed access to the frozen authored content (content/*.json). Data only; no baseline code.
import spellsJson from '../../content/spells.json' with { type: 'json' };
import chaptersJson from '../../content/chapters.json' with { type: 'json' };
import storyJson from '../../content/story.json' with { type: 'json' };
import voicesJson from '../../content/voices.json' with { type: 'json' };
import videosJson from '../../content/videos.json' with { type: 'json' };
import creditsJson from '../../content/credits.json' with { type: 'json' };
import snapshotJson from '../../content/snapshot.json' with { type: 'json' };

export type ChapterId = 'miso' | 'rattle' | 'moth' | 'devil';
export const CHAPTER_IDS: readonly ChapterId[] = ['miso', 'rattle', 'moth', 'devil'];

export interface SpellCard {
  id: string; name: string; text: string; stars: 1 | 2 | 3 | 4 | 5;
  effect: 'damage' | 'ward'; power: number; heal: number;
}
export interface ChapterContent {
  id: ChapterId; index: number; boss: 'clown' | 'undertaker' | 'revenant' | 'devil';
  bossName: string; title: string; person: string; role: string; before: string; bargain: string; rescue: string;
  memoryWord: string; interruptWord: string; finalSeal: string; runeChain: string[];
  art: { normal: string; panic: string };
  passage: { title: string; author: string; year: number; url: string; passage: string };
  introScene: string; releaseScene: string;
  /** v3 story text (content/chapters.json), read by the map, briefing and result screens. */
  mapSubtitle: string; objective: string; resultWin: string; resultLoss: string; newHere: string;
}
export interface StoryLine { speaker: string; text: string; voice?: string; note?: string }
export interface StoryScene { title: string; chapter: string; video: string; lines: StoryLine[] }
export interface VideoEntry { key: string; mp4: string; poster: string }
export interface CreditSection { id: string; heading: string; text: string }

export const SPELLS = spellsJson as readonly SpellCard[];
export const CHAPTERS = chaptersJson as readonly ChapterContent[];
export const STORY_SCENES = storyJson.scenes as Record<string, StoryScene>;
export const SPEAKER_NAMES = storyJson.speakers as Record<string, string>;
export const VOICE_KEYS = voicesJson.keys as readonly string[];
export const VOICE_FILES = voicesJson.files as readonly string[];
export const VIDEOS = videosJson as readonly VideoEntry[];
export const CREDITS = creditsJson as { title: string; tagline: string; sections: CreditSection[] };
export const SNAPSHOT = snapshotJson;

export function chapterById(id: ChapterId): ChapterContent {
  const c = CHAPTERS.find(x => x.id === id);
  if (!c) throw new Error(`unknown chapter ${String(id)}`);
  return c;
}
