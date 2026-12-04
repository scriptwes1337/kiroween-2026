// Keyboard rules of the finale screen. Pure, so they are unit-tested: a held or repeated key never skips, a key in the
// first 400 ms (or inside the flow guard) never skips, Space pauses, reduced motion steps captions with Enter.
export const FINALE_GUARD_MS = 400;

export interface KeyLike { key: string; repeat: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; isComposing?: boolean; target?: EventTarget | null }
export interface FinaleKeyCtx { now: number; guardUntil: number; mountedAt: number; reduced: boolean; ended: boolean }
export type FinaleAction = 'pause' | 'step' | 'done';

const isButton = (t: EventTarget | null | undefined): boolean => {
  const el = t as { tagName?: string } | null | undefined;
  return el?.tagName === 'BUTTON' || el?.tagName === 'A' || el?.tagName === 'INPUT' || el?.tagName === 'SELECT';
};

export function finaleKey(e: KeyLike, c: FinaleKeyCtx): FinaleAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
  // A focused button handles its own Enter and Space (one activation, guarded by the flow).
  if ((e.key === 'Enter' || e.key === ' ') && isButton(e.target)) return null;
  const guarded = e.repeat || c.now < c.guardUntil || c.now - c.mountedAt < FINALE_GUARD_MS;
  if (e.key === ' ') return e.repeat || c.reduced ? null : 'pause';
  if (e.key === 'Enter') return guarded ? null : c.reduced && !c.ended ? 'step' : 'done';
  if (e.key === 'Escape') return guarded ? null : 'done';
  return null;
}
