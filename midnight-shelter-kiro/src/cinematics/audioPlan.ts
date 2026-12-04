// Which reaction actor speaks, and when a result panel may play ending audio. Pure (unit-tested).
import type { ReactionActor } from '../services/audio/reactions.ts';

export const playerActor = (voice: 'ember' | 'ash'): ReactionActor => (voice === 'ash' ? 'player-ash' : 'player-ember');

/**
 * Result panel audio. A finale that already ran (or was skipped) handled the ending: nothing more. Otherwise
 * (Practice, a repeated story loss) a win plays its cue and a loss plays one brief death reaction then one laugh.
 */
export function resultAudio(o: { outcome: 'won' | 'lost'; audioHandled: boolean }): 'none' | 'win-cue' | 'death-then-laugh' {
  if (o.audioHandled) return 'none';
  return o.outcome === 'won' ? 'win-cue' : 'death-then-laugh';
}
