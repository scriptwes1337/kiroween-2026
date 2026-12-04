// Card identity: every one of the 30 spell cards maps to an engraved motif and an accent ink. Pure data, so the
// mapping is unit-tested (stable ids, full coverage). Drawn by Motif.tsx; written fresh for this app (code art).
export type MotifId =
  | 'hex' | 'wisp' | 'candle' | 'lantern' | 'note' | 'fang' | 'grave' | 'bone' | 'seal' | 'halo' | 'star' | 'hand'
  | 'knot' | 'scroll' | 'book' | 'chalice';

export const MOTIF_IDS: readonly MotifId[] = ['hex', 'wisp', 'candle', 'lantern', 'note', 'fang', 'grave', 'bone', 'seal', 'halo', 'star', 'hand', 'knot', 'scroll', 'book', 'chalice'];

export const CARD_MOTIF: Readonly<Record<string, MotifId>> = {
  'hex-bolt': 'hex', 'omen-flash': 'hex',
  'wraith-spark': 'wisp', 'shade-sting': 'wisp', 'phantom-crypt': 'wisp', 'inexorable-revenant': 'wisp',
  'crypt-flicker': 'candle', 'ashen-candle': 'candle', 'black-candle': 'candle', 'candle-shroud': 'candle',
  'hollow-lantern': 'lantern', 'lantern-ward': 'lantern', 'vigil-lamp': 'lantern',
  'dirge-note': 'note', 'ghoul-nip': 'fang',
  'unquiet-grave': 'grave', 'banish-unquiet': 'grave', 'sepulchral-bolt': 'grave', 'sepulchral-apparition': 'grave',
  'whispering-bone': 'bone', 'shatter-seal': 'seal',
  'hallowed-ward': 'halo', 'sanctum-light': 'halo',
  'phantasmagorical-fall': 'star', 'necromantic-rise': 'hand',
  'chthonic-unravel': 'knot', 'chthonic-sepulchre': 'knot',
  'spectral-covenant': 'scroll', 'excommunication': 'book', 'transubstantiation': 'chalice',
};

/** Accent ink per motif. All are light enough to read as strokes on the dark plate (no text is drawn in them). */
export const MOTIF_ACCENT: Readonly<Record<MotifId, string>> = {
  // Muted, worn inks (candle amber, tarnished gold, ash, verdigris, dried blood, ashen lilac); no saturated hues.
  hex: '#b3a2c8', wisp: '#b4c2bd', candle: '#e8a54b', lantern: '#d4b06a', note: '#bfb0d6', fang: '#c4806f', grave: '#b5afa2',
  bone: '#e2d6bc', seal: '#c78a5c', halo: '#8cc7b0', star: '#d9bd7c', hand: '#9fb38c', knot: '#ad98bb', scroll: '#d6c299',
  book: '#c59a86', chalice: '#cfae6e',
};

const KEYWORDS: ReadonlyArray<[RegExp, MotifId]> = [
  [/candle|flicker|ash/, 'candle'], [/lantern|lamp/, 'lantern'], [/grave|sepulch|tomb|crypt/, 'grave'], [/bone/, 'bone'],
  [/seal/, 'seal'], [/wraith|shade|phantom|revenant|spectr/, 'wisp'], [/hallow|sanct|light/, 'halo'], [/ward/, 'halo'],
];

/** The motif for a card id. Unknown ids (e.g. a duel snapshot from a newer server) still get a stable motif. */
export function motifOf(cardId: string): MotifId {
  const known = CARD_MOTIF[cardId];
  if (known) return known;
  for (const [re, m] of KEYWORDS) if (re.test(cardId)) return m;
  return MOTIF_IDS[hash(cardId) % MOTIF_IDS.length] as MotifId;
}

/** Small deterministic string hash (FNV-1a, 32 bit). */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** Four rune-tick angles that make two cards with the same motif look different. Stable per id. */
export function ornamentAngles(cardId: string): number[] {
  const h = hash(cardId);
  return [0, 1, 2, 3].map(i => ((h >>> (i * 8)) & 0xff) / 255 * 80 + i * 90 - 40);
}

/** Cast difficulty in pips (1..5) from the real length of the incantation. The counts are shown next to it. */
export function difficultyPips(letters: number): 1 | 2 | 3 | 4 | 5 {
  if (letters <= 6) return 1;
  if (letters <= 14) return 2;
  if (letters <= 27) return 3;
  if (letters <= 44) return 4;
  return 5;
}

/** Visual tier of a packet from its strength, for lane tokens when the packet has no card id. */
export function tierOfDamage(damage: number): 1 | 2 | 3 | 4 | 5 {
  if (damage >= 48) return 5;
  if (damage >= 32) return 4;
  if (damage >= 20) return 3;
  if (damage >= 12) return 2;
  return 1;
}
