// Turns raw keyboard events into engine intents. Pure: no DOM access, so it is unit-tested directly.
import type { Intent, Side, Stage } from '../shared/engine/types.ts';

export interface KeyLike {
  key: string; repeat: boolean; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; isComposing: boolean;
}
export interface InputContext { side: Side; stage: Stage; curseActive: boolean; }
export type Action = { kind: 'intent'; intent: Intent; preventDefault: boolean } | { kind: 'escape' };

const ARROWS = new Set(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']);

/**
 * Keyboard mapping for a battle. Returns null for anything that is not a playable or command key
 * (modifiers, function keys, IME composition, shortcut chords, auto-repeat of anything but Backspace).
 */
export function keyToAction(ev: KeyLike, ctx: InputContext): Action | null {
  if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return null;
  if (ev.repeat && ev.key !== 'Backspace') return null;
  const mk = (intent: Intent, preventDefault = true): Action => ({ kind: 'intent', intent, preventDefault });
  const { side } = ctx;
  if (ev.key === 'Escape') return { kind: 'escape' };
  if (ev.key === 'Enter') return ev.shiftKey ? mk({ side, t: 'ultimate' }) : mk({ side, t: 'confirm' });
  if (ctx.stage === 'choose' && !ctx.curseActive && (ev.key === '1' || ev.key === '2' || ev.key === '3')) return mk({ side, t: 'choose', n: Number(ev.key) });
  if (ev.key === 'Backspace' || ARROWS.has(ev.key)) return mk({ side, t: 'key', key: ev.key });
  if (ev.key.length === 1) return mk({ side, t: 'key', key: ev.key });
  return null;
}

/**
 * The typing field is driven by keydown only. These DOM events are always cancelled on it, so paste, drop,
 * cut, IME composition, dictation and autocorrect cannot change a typing task.
 */
export const BLOCKED_DOM_EVENTS = ['beforeinput', 'paste', 'drop', 'cut', 'compositionstart', 'compositionupdate'] as const;
