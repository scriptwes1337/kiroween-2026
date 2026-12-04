// v7: the ONE fixed protagonist. Every screen, film, duel and voice uses this hero; there is no customization.
// The painted Ember portrait (public/assets/wizard/ember*.webp, v3) with the Ember voice, named The Wayfarer.
import type { Wizard } from '../services/storage.ts';

export const HERO_NAME = 'The Wayfarer';

export const FIXED_HERO: Readonly<Wizard> = Object.freeze({
  name: HERO_NAME, pronouns: '', bio: '', voice: 'ember',
  skin: 'umber', hairStyle: 'curls', hairColor: 'black', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none',
  avatarMode: 'painted', portrait: 'ember',
});

/** Duel seat labels: the two players are the same hero, told apart only by seat. */
export const DUEL_SEAT_NAME = { host: 'East Wayfarer', guest: 'West Wayfarer' } as const; // within protocol NAME_MAX (20)
