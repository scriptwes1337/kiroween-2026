// Duel ending routing. Pure (unit-tested): a duel finale plays ONLY for a server-authoritative result that ended by a
// seal and has a winner. Never for opponent-left, idle, a closed room, a network failure or a draw.
export interface DuelEndLike { reason: string; winner: 'a' | 'b' | null; you: 'a' | 'b' }

export function duelFinaleKind(end: DuelEndLike | null | undefined): 'duel-won' | 'duel-lost' | null {
  if (!end || end.reason !== 'seal' || end.winner === null) return null;
  return end.winner === end.you ? 'duel-won' : 'duel-lost';
}
