import { SPELLS } from '../../content/index.ts';
import type { SpellCard } from '../../content/index.ts';
import { nextRandom, shuffle } from '../rng.ts';

/**
 * Three distinct cards: a fast damage card (1-2 stars), a ward (healing) and a stronger damage card
 * (stars allowed by the chapter), in a seeded shuffled order. Cards of `exclude` (the previous hand) are
 * avoided while an alternative exists. Same (seed, salt, round, exclude) always gives the same hand.
 */
export function drawHand(seed: number, salt: number, round: number, highStars: readonly number[], exclude: readonly string[]): SpellCard[] {
  let st = (Math.trunc(seed) ^ Math.imul(salt + 1, 0x9e3779b1) ^ Math.imul(round + 1, 0x85ebca6b)) >>> 0;
  st = nextRandom(st)[1];
  const excluded = new Set(exclude);
  const pools: SpellCard[][] = [
    SPELLS.filter(c => c.effect === 'damage' && c.stars <= 2),
    SPELLS.filter(c => c.effect === 'ward'),
    SPELLS.filter(c => c.effect === 'damage' && highStars.includes(c.stars)),
  ];
  const chosen: SpellCard[] = [];
  for (const pool of pools) {
    const unused = pool.filter(c => !chosen.some(x => x.id === c.id));
    const fresh = unused.filter(c => !excluded.has(c.id));
    const usable = fresh.length > 0 ? fresh : unused;
    const [r, next] = nextRandom(st);
    st = next;
    chosen.push({ ...(usable[Math.floor(r * usable.length)] as SpellCard) });
  }
  return shuffle(chosen, st)[0];
}

/** Total typed characters and words for a card, used by the UI and by balance checks. */
export function cardSize(card: Pick<SpellCard, 'text'>): { chars: number; words: number } {
  return { chars: card.text.length, words: card.text.split(' ').filter(Boolean).length };
}
