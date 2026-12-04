// The story voice keys that get v4 files: every voice key used by a story scene line, for both wizard voices (25 today).
// Derived from content/story.json, so it cannot drift from the frozen scene text.
import { STORY_SCENES } from '../../content/index.ts';

export const STORY_VOICE_KEYS: readonly string[] = [...new Set(Object.values(STORY_SCENES).flatMap(sc => sc.lines.flatMap(l => {
  const v = l.voice;
  if (!v) return [];
  return v.includes('{voice}') ? [v.replace('{voice}', 'ember'), v.replace('{voice}', 'ash')] : [v];
})))].sort();

const STORY = new Set(STORY_VOICE_KEYS);
export const isStoryVoice = (key: string): boolean => STORY.has(key);
