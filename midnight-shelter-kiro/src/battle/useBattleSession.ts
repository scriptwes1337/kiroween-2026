// Owns one running battle: the engine state, one requestAnimationFrame loop with bounded steps, and intent dispatch.
// The UI reads `battle` and sends intents; it never edits engine state.
import { useCallback, useEffect, useRef, useState } from 'react';
import { apply, createBattle, step } from '../shared/engine/battle.ts';
import type { Battle, Config, Intent } from '../shared/engine/types.ts';

/** The longest real time one frame may feed the engine. A hidden tab therefore cannot fast-forward a battle. */
export const MAX_FRAME_SECONDS = 0.1;

type Strip<T> = T extends unknown ? Omit<T, 'side'> : never;
/** An intent from the player (side a is implied). */
export type PlayerIntent = Strip<Intent>;

export interface Session {
  battle: Battle;
  /** Apply a player intent (side a). Returns the new state. */
  send: (intent: PlayerIntent) => Battle;
}

/**
 * `hold` (optional): while it is true the loop does not advance the engine. Used to pause during the Soulfire cut-in,
 * which the engine itself does not pause: the cut-in timer and its clip stop together and resume with the time left.
 */
export function useBattleSession(makeConfig: () => Config, hintsSeen: readonly string[], onHints: (ids: string[]) => void, hold?: { current: boolean }): Session {
  const ref = useRef<Battle | null>(null);
  if (ref.current === null) {
    // The briefing was the Briefing screen (or the lesson card). The battle starts in play.
    ref.current = apply(createBattle(makeConfig(), hintsSeen), { side: 'a', t: 'confirm' });
  }
  const [battle, setBattle] = useState<Battle>(ref.current);
  const seen = useRef<string[]>([...hintsSeen]);
  const onHintsRef = useRef(onHints);
  onHintsRef.current = onHints;

  const commit = useCallback((next: Battle): Battle => {
    if (next === ref.current) return next;
    ref.current = next;
    setBattle(next);
    if (next.hintsSeen.length !== seen.current.length) {
      seen.current = [...next.hintsSeen];
      onHintsRef.current(seen.current);
    }
    return next;
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number): void => {
      const dt = Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - last) / 1000));
      last = now;
      const cur = ref.current;
      // v7: 'ult-hit' steps too (only its film clock runs; the battle stays frozen). The engine returns the same object once it ended.
      if (cur && (cur.phase === 'playing' || cur.phase === 'cutin' || cur.phase === 'ult-hit') && dt > 0 && !hold?.current) commit(step(cur, dt));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [commit]);

  const send = useCallback<Session['send']>(intent => {
    const cur = ref.current as Battle;
    return commit(apply(cur, { ...intent, side: 'a' } as Intent));
  }, [commit]);

  return { battle, send };
}
