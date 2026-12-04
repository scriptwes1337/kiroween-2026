// v7 Play game opening: the story premise, the hero's role and the roll call of the enemies. Original writing (the mood
// is inspired by dark-fantasy game openings; no quoted lines). It is consistent with content/characters.json and
// content/story.json. Shown as a still storyboard of real canonical images until the generated opening film and its
// narration exist (OPENING_FILM.status 'pending': nothing is requested from that path).
export interface OpeningShot {
  id: string;
  /** Existing immutable still (one of the 101 originals or the 22 v3 additions). */
  still: string;
  /** 'scene' fills the frame; 'figure' is a character painting shown whole on the dark frame. */
  fit: 'scene' | 'figure';
  /** Name card for the roll call (enemies and the hero), or null for a scene. */
  name: string | null;
  role: string | null;
  text: string;
}

export const OPENING_SHOTS: readonly OpeningShot[] = [
  { id: 'town', still: '/video/town-night.webp', fit: 'scene', name: null, role: null,
    text: 'Kiro Town kept its lamps lit through every winter. Seven nights ago, the dawn did not come.' },
  { id: 'devil', still: '/assets/devil.webp', fit: 'figure', name: 'The Devil', role: 'Keeper of the First Contract',
    text: 'In the clock tower waits the Devil. He buys souls with promises of rescue, and he has never lost a bargain.' },
  { id: 'clown', still: '/assets/clown.webp', fit: 'figure', name: 'Grinwick', role: 'Elias, the Quill Clown',
    text: 'Elias made paper flowers for frightened children. He signed so they would never be afraid. Now a painted grin feeds on their fear.' },
  { id: 'undertaker', still: '/assets/undertaker.webp', fit: 'figure', name: 'The Pallbearer', role: 'Tomas, the gravedigger',
    text: 'Tomas stayed to bury the fever dead. He signed to bring his daughter home. Now he digs a grave across every road out of town.' },
  { id: 'revenant', still: '/assets/revenant.webp', fit: 'figure', name: 'The Black Veil', role: 'Mara, the librarian',
    text: 'Mara hid her neighbours between the library shelves. She signed so the fire would never reach them. Now their names are prisoners in her ledger.' },
  { id: 'hero', still: '/assets/wizard/ember.webp', fit: 'figure', name: 'The Wayfarer', role: 'The last wizard to answer',
    text: 'You are the Wayfarer, the last wizard to answer the Warden\'s call. Your spells are words, and every word must be typed true.' },
  { id: 'tower', still: '/video/devil-intro.webp', fit: 'scene', name: null, role: null,
    text: 'Break the three contracts. Free the three souls. Then climb the tower and burn the First Contract. No soul left behind.' },
];

/** The generated opening film and narration (batch 2). Pending: never requested until delivered and hashed. */
export const OPENING_FILM = { status: 'pending' as 'pending' | 'delivered', video: '/v7/video/opening.mp4', narration: '/v7/audio/opening-narration.m4a' };
