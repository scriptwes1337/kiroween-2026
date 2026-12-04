// Memory ward words and exposure (v5). Pure data and a seeded draw; no DOM, clock or Math.random.
// Each rival has its own Gothic word bank. Words get longer and harder with each rival, and the word is shown for
// less time. The first draw of a battle is seeded too (not always the chapter's authored word, which is in its bank).
import { nextRandom, seedToState } from '../rng.ts';
import type { ChapterId, Mode } from './types.ts';

/** Lowercase ASCII letters only, no spaces. Real words, chapter-themed, progressively longer and more complex. */
export const MEMORY_BANKS: Readonly<Record<ChapterId, readonly string[]>> = {
  // Grinwick, the carnival: short, common words (5-7 letters).
  miso: [
    'lantern', 'candle', 'ribbon', 'puppet', 'ticket', 'circus', 'sawdust', 'giggle', 'clowns', 'masks', 'jester',
    'trumpet', 'balloon', 'popcorn', 'goblin', 'shadow', 'spooky', 'haunted', 'creepy', 'cackle', 'painted', 'whistle',
  ],
  // The Pallbearer, the graveyard (5-8 letters).
  rattle: [
    'roads', 'coffin', 'shovel', 'shroud', 'hearse', 'casket', 'epitaph', 'mourner', 'tolling', 'cemetery', 'funeral',
    'burial', 'corpse', 'wreath', 'gravel', 'skeleton', 'ossuary', 'sexton', 'requiem', 'spectre', 'embalmer', 'catacomb',
  ],
  // The Black Veil, the library (6-10 letters).
  moth: [
    'ledger', 'vellum', 'inkwell', 'archive', 'lectern', 'parchment', 'catalogue', 'whisperer', 'manuscript', 'grimoire',
    'candlewax', 'bookbinder', 'forbidden', 'shadowed', 'librarian', 'palimpsest', 'spellbook', 'lamplight', 'inkblot',
    'nightshade', 'mourning', 'cobwebs',
  ],
  // The Devil, the clock tower (8-12 letters).
  devil: [
    'midnight', 'covenant', 'brimstone', 'sacrament', 'perdition', 'signature', 'reckoning', 'hellfire', 'pendulum',
    'sepulchre', 'damnation', 'infernal', 'pandemonium', 'apocalypse', 'malediction', 'blasphemy', 'possession',
    'pentagram', 'sulphurous', 'unhallowed', 'condemnation', 'clockwork', 'incantation', 'purgatory',
  ],
};

export interface MemoryExposure {
  /** Seconds the word is shown after the player presses Enter (free). */
  reveal: number;
  /** Seconds a Peek shows it again (Story charges peekCost; Practice is free). */
  peek: number;
}
/** Fixed, shorter for harder rivals. No per-letter floor: harder rivals really show the word for less time. */
export const MEMORY_EXPOSURE: Readonly<Record<ChapterId, MemoryExposure>> = {
  miso: { reveal: 3.0, peek: 2.0 },
  rattle: { reveal: 2.6, peek: 1.7 },
  moth: { reveal: 2.2, peek: 1.5 },
  devil: { reveal: 1.8, peek: 1.2 },
};
/**
 * Training only: long enough to read and hear the guidance before the word hides (the recorded cue is about 5 s). Story,
 * Practice and Duel keep the per-rival exposure above, exactly. Enter still hides the word at once.
 */
export const TRAINING_MEMORY_EXPOSURE: MemoryExposure = { reveal: 6, peek: 3 };
/** The single source for the memory notice, the reveal and the peek. `mode` only matters for Training. */
export const memoryExposure = (chapter: ChapterId, mode?: Mode): MemoryExposure => (mode === 'training' ? TRAINING_MEMORY_EXPOSURE : MEMORY_EXPOSURE[chapter]);

/** How many previous words a new draw avoids. */
export const MEMORY_HISTORY = 2;
const SALT: Record<ChapterId, number> = { miso: 0x1b873593, rattle: 0x2c1b3c6d, moth: 0x297a2d39, devil: 0x5bd1e995 };

/**
 * Seeded memory word for one memory stage. Deterministic for (seed, chapter, round, history). Words among the
 * last MEMORY_HISTORY of `history` are excluded; every bank has far more words than that, so it never runs out.
 */
export function drawMemoryWord(seed: number, chapter: ChapterId, round: number, history: readonly string[]): string {
  const bank = MEMORY_BANKS[chapter];
  const recent = new Set(history.slice(-MEMORY_HISTORY));
  const usable = bank.filter(w => !recent.has(w));
  const pool = usable.length > 0 ? usable : bank;
  let st = seedToState((Math.trunc(seed) ^ SALT[chapter] ^ Math.imul(round + 1, 0x85ebca6b)) >>> 0);
  st = nextRandom(st)[1];
  const [r] = nextRandom(st);
  return pool[Math.floor(r * pool.length)] as string;
}
