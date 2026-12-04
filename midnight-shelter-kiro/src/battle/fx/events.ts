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

/** v6: how long (engine seconds, so frozen while paused) the release pose stays after a real launch. */
export const RELEASE_SECONDS = 0.85;

export type ActorPose = 'idle' | 'prepare' | 'release' | 'hit' | 'panic' | 'defend';

/**
 * v6 caster state for either side, from engine state and engine-timed events only (no clocks of its own):
 * 1. panic or hit (the engine's 1 s panic timer; 'hit' if real damage landed in the last second) wins;
 * 2. release: a packet launched by this side in the last RELEASE_SECONDS (a launch, never an impact);
 * 3. defend: answering a curse;
 * 4. prepare: a human side typing a spell, the seal or a hidden memory word; a rival winding up a move;
 * 5. otherwise idle. When panic ends, the underlying state (usually prepare) shows again on its own.
 */
export function actorPose(b: Battle, side: Side): ActorPose {
  const s = b.sides[side];
  if (s.panicLeft > 0) return latest(b, e => e.kind === 'impact' && e.target === side && (e.amount ?? 0) > 0, 1) ? 'hit' : 'panic';
  if (latest(b, e => e.kind === 'launch' && e.side === side, RELEASE_SECONDS)) return 'release';
  if (s.curse) return 'defend';
  if (s.control === 'bot') return s.bot && !s.wardBroken && s.bot.step === 'windup' && s.bot.stagger <= 0 && b.config.rivalWpm > 0 ? 'prepare' : 'idle';
  const typing = s.stage === 'cast' || s.stage === 'final' || s.stage === 'memory-hidden';
  // A duel opponent's view has its stage but not its task text: its last public 'prepare' event (not yet followed by a
  // launch) says it is preparing.
  return typing && (s.task || preparedSinceLaunch(b, side)) ? 'prepare' : 'idle';
}

function preparedSinceLaunch(b: Battle, side: Side): boolean {
  for (let i = b.events.length - 1; i >= 0; i--) {
    const e = b.events[i] as GameEvent;
    if (e.side !== side) continue;
    if (e.kind === 'prepare') return true;
    if (e.kind === 'launch' || e.kind === 'cast') return false;
  }
  return false;
}

/** The renderer pose for an actor state (defending shows the plain stance). */
export const poseOf = (p: ActorPose): WizardPose => (p === 'defend' ? 'idle' : p);

/** The wizard's (side a) renderer pose. Kept for callers of the v3 API. */
export function wizardPose(b: Battle): WizardPose { return poseOf(actorPose(b, 'a')); }

/**
 * v6 non-blocking caster pop-up text: "Preparing: <spell>" while preparing, "Released: <spell>" right after a launch.
 * The spell name comes from the engine event (`spell`), or the side's task / rival move while preparing. Null when
 * there is nothing to say (idle, panic, defend). Visual only: the event strip stays the single announced live region.
 */
export function castCaption(b: Battle, side: Side, rivalMoveName?: string | null): { kind: 'prepare' | 'release'; spell: string; id: string } | null {
  const pose = actorPose(b, side);
  if (pose === 'release') {
    const ev = latest(b, e => e.kind === 'launch' && e.side === side, RELEASE_SECONDS);
    return ev?.spell ? { kind: 'release', spell: ev.spell, id: `r${ev.id}` } : null;
  }
  if (pose !== 'prepare') return null;
  const s = b.sides[side];
  const prep = [...b.events].reverse().find(e => e.kind === 'prepare' && e.side === side);
  const spell = s.control === 'bot' ? rivalMoveName ?? prep?.spell : s.task?.name ?? prep?.spell;
  return spell ? { kind: 'prepare', spell, id: `p${prep?.id ?? spell}` } : null;
}

