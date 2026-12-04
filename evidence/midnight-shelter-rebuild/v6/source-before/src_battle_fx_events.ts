// Which engine events drive which local effect. Pure (unit-tested): each effect is keyed by its event id, so it
// plays once per event and restarts for the next one. Only existing engine fields are used.
import type { Battle, GameEvent, Packet, Side } from '../../shared/engine/types.ts';
import type { WizardPose } from '../../ui/avatar/painted.ts';

/** How long (engine seconds) an effect stays mounted after its event. Animations are shorter than this. */
export const FX_WINDOW = 0.7;

export function latest(b: Battle, pred: (e: GameEvent) => boolean, window = FX_WINDOW): GameEvent | undefined {
  for (let i = b.events.length - 1; i >= 0; i--) {
    const e = b.events[i] as GameEvent;
    if (b.time - e.at > window) return undefined;
    if (pred(e)) return e;
  }
  return undefined;
}

/** A spell (or curse, jinx, seal, ultimate) leaving `side`. */
export const launchOf = (b: Battle, side: Side) => latest(b, e => e.kind === 'launch' && e.side === side, 0.4);
/** Damage that landed on `side` (never a zero or "safe" impact). */
export const impactOn = (b: Battle, side: Side) => latest(b, e => e.kind === 'impact' && e.target === side && (e.amount ?? 0) > 0);
/** A heal on `side` that actually restored Spirit. */
export const healOn = (b: Battle, side: Side) => latest(b, e => e.kind === 'heal' && e.side === side && (e.amount ?? 0) > 0);

/** Any Spirit change on `side` for the health bar pulse: losses (hits, typos, failed curses, peeks, resisted jinx) and heals. */
export function spiritChange(b: Battle, side: Side): { id: number; delta: number } | null {
  const ev = latest(b, e => (e.amount ?? 0) > 0 && (
    (e.kind === 'impact' && e.target === side)
    || (e.kind === 'typo' && e.target === side)
    || (e.kind === 'curse-failed' && e.target === side)
    || (e.kind === 'jinx-resisted' && e.target === side)
    || (e.kind === 'peek' && e.side === side && /-\d+ Spirit/.test(e.text))
    || (e.kind === 'heal' && e.side === side)
  ));
  if (!ev) return null;
  return { id: ev.id, delta: ev.kind === 'heal' ? (ev.amount ?? 0) : -(ev.amount ?? 0) };
}

/**
 * Where two packets met. The engine's clash event carries no position yet, so the lane remembers the previous
 * frame's packets and takes the closest opposing pair that changed: the meeting point is between them.
 * Returns a lane position 0..1, or 0.5 when it cannot tell.
 */
export function clashPoint(before: readonly Packet[], after: readonly Packet[]): number {
  const now = new Map(after.map(p => [p.id, p]));
  const changed = before.filter(p => { const q = now.get(p.id); return !q || q.damage !== p.damage; });
  let best: { gap: number; pos: number } | null = null;
  for (const x of changed) {
    if (x.from !== 'a') continue;
    for (const y of changed) {
      if (y.from !== 'b') continue;
      const gap = y.pos - x.pos;
      if (gap < -0.05) continue;
      const pos = (x.pos + y.pos) / 2;
      if (!best || Math.abs(gap) < best.gap) best = { gap: Math.abs(gap), pos };
    }
  }
  return best ? Math.max(0, Math.min(1, best.pos)) : 0.5;
}

/**
 * The wizard's pose from engine state: panic (a typo or a hit, the engine's 1 s panic timer) wins over casting;
 * a hit that landed in the last second is 'hit'; a launch in the last half second is 'cast'.
 */
export function wizardPose(b: Battle): WizardPose {
  const a = b.sides.a;
  if (a.panicLeft > 0) return impactOn(b, 'a') || latest(b, e => e.kind === 'impact' && e.target === 'a' && (e.amount ?? 0) > 0, 1) ? 'hit' : 'panic';
  return latest(b, e => e.kind === 'launch' && e.side === 'a', 0.5) ? 'cast' : 'idle';
}

