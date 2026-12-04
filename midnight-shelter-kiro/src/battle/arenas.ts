// v7 batch 4: empty battle arenas (pure data, unit-tested). The old /video/<boss>-intro.webp stills had the old enemy
// designs baked in, so a live canonical sprite stood in front of a second, different copy of the same enemy. These
// are object-removal edits of those frames (same architecture, nobody in them), hash-checked in
// evidence/midnight-shelter-rebuild/v7/arena-assets.sha256. The old files stay untouched and are still used by the
// story films' posters.
import type { ChapterContent } from '../content/index.ts';

export const ARENAS: Record<ChapterContent['boss'], string> = {
  clown: '/v7/arenas/clown.webp', undertaker: '/v7/arenas/undertaker.webp', revenant: '/v7/arenas/revenant.webp', devil: '/v7/arenas/devil.webp',
};
/** A private duel is between two Wayfarers: an empty library, never a story boss's lair with its owner in it. */
export const DUEL_ARENA = ARENAS.revenant;
