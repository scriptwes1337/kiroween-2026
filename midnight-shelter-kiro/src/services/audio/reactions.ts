// v4 nonverbal reactions (cries, laughs, exertion, pain) for the two player voices and the four bosses, plus the v4 story
// voice paths. Pure data and helpers: no audio, no DOM. The controller plays them; the director decides when.
//
// Media are generated separately. Until a take exists its load fails and the reaction is skipped (the SFX still plays);
// a reaction never falls back to a spoken line.

export const REACTION_ACTORS = ['player-ember', 'player-ash', 'clown', 'undertaker', 'revenant', 'devil'] as const;
export type ReactionActor = typeof REACTION_ACTORS[number];
export const REACTION_KINDS = ['cast', 'hurt', 'laugh', 'ultimate', 'death'] as const;
export type ReactionKind = typeof REACTION_KINDS[number];

/** Planned real takes per actor: 3 cast, 2 hurt, 2 laugh, 1 ultimate, 1 death = 9, so 54 in total. */
export const REACTION_TAKES: Record<ReactionKind, number> = { cast: 3, hurt: 2, laugh: 2, ultimate: 1, death: 1 };

/** Higher wins. Pain, ultimate and death pre-empt a cast; a cast pre-empts a laugh. Equal priority never stacks. */
export const REACTION_PRIORITY: Record<ReactionKind, number> = { death: 3, ultimate: 3, hurt: 3, cast: 2, laugh: 1 };

/** Sparse battle cooldowns per actor and kind (ms). Explicit calls (Result screen) pass no cooldown. */
export const REACTION_COOLDOWN_MS: Record<ReactionKind, number> = { cast: 6000, hurt: 2500, laugh: 9000, ultimate: 0, death: 0 };

const pad = (n: number): string => String(n).padStart(2, '0');
export const reactionFile = (actor: ReactionActor, kind: ReactionKind, take: number): string => `${actor}-${kind}-${pad(take)}`;
export const reactionUrl = (actor: ReactionActor, kind: ReactionKind, take: number): string => `/audio/reactions-v4/${reactionFile(actor, kind, take)}.m4a`;

/** Every planned reaction file (54), in a stable order. */
export const REACTION_FILES: readonly string[] = REACTION_ACTORS.flatMap(a => REACTION_KINDS.flatMap(k => Array.from({ length: REACTION_TAKES[k] }, (_, i) => reactionFile(a, k, i + 1))));

/** Director intent key for a reaction, carried in the existing `bark` action so current consumers need no change. */
export const reactionKey = (actor: ReactionActor, kind: ReactionKind): string => `nv:${actor}:${kind}`;
export function parseReactionKey(key: string): { actor: ReactionActor; kind: ReactionKind } | null {
  const m = /^nv:([a-z-]+):([a-z]+)$/.exec(key);
  if (!m) return null;
  const actor = m[1] as ReactionActor; const kind = m[2] as ReactionKind;
  return (REACTION_ACTORS as readonly string[]).includes(actor) && (REACTION_KINDS as readonly string[]).includes(kind) ? { actor, kind } : null;
}

/** Picks a take 1..count, never the same as `last` when there is a choice (anti-repeat). `rand` returns [0, 1). */
export function pickTake(count: number, last: number | undefined, rand: () => number): number {
  if (count <= 1) return 1;
  const options = Array.from({ length: count }, (_, i) => i + 1).filter(n => n !== last);
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))] ?? 1;
}

/** v4 story voices keep their baseline keys; the files live in a new folder. */
export const storyVoiceUrl = (key: string): string => `/audio/voices-v4/${key}.m4a`;
