import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { COMPACT_MAX_PX, currentNode, pct, peekShown, planJourney, rememberShown, segmentKeyframes, snapshotKey } from './journey.ts';
import type { NodeId, SummaryLike, Trip } from './journey.ts';

export const TRAVEL_MS = 1000;
const COMPACT = `(max-width: ${COMPACT_MAX_PX}px)`;

export interface Journey {
  current: NodeId;
  trip: Trip | null;
  travelling: boolean;
  arrived: boolean;
  tokenRef: RefObject<HTMLDivElement | null>;
  /** Jump the token to its destination (any key or pointer press on the map). Never blocks the press itself. */
  finish: () => void;
}

/**
 * Decides once per mount whether to show a trip, from the real completed set and the in-memory "last shown" value.
 * StrictMode: the decision is a pure read in a state initialiser (run twice, same answer); the remember is an
 * idempotent effect; the animation is cancelled in cleanup and started again by the simulated remount.
 */
export function useJourney(completed: readonly string[], summary: SummaryLike | null, reduced: boolean): Journey {
  const key = snapshotKey(completed);
  const [trip] = useState(() => planJourney(peekShown(), completed, summary));
  const [arrived, setArrived] = useState(trip === null);
  // Moving only when there is a trip and motion is allowed; reduced motion (and the compact route below 1280 px) never moves.
  const [moving, setMoving] = useState(trip !== null && !reduced);
  const tokenRef = useRef<HTMLDivElement | null>(null);
  const anim = useRef<Animation | null>(null);

  useEffect(() => { rememberShown(key); }, [key]);

  useLayoutEffect(() => {
    if (!trip || arrived) return;
    const el = tokenRef.current;
    const compact = typeof window.matchMedia === 'function' && window.matchMedia(COMPACT).matches;
    if (reduced || compact || !el || typeof el.animate !== 'function') {
      // No motion: the token is already drawn at the destination. The arrival sentence is set just after the first
      // paint so the polite status region announces it (a change inside the first commit is not announced).
      setMoving(false);
      const id = window.setTimeout(() => setArrived(true), 60);
      return () => window.clearTimeout(id);
    }
    const a = el.animate(segmentKeyframes(trip.to, 12).map(p => pct(p)), { duration: TRAVEL_MS, easing: 'ease-in-out' });
    anim.current = a;
    a.onfinish = () => { setMoving(false); setArrived(true); };
    return () => { a.onfinish = null; a.cancel(); anim.current = null; };
  }, [trip, arrived, reduced]);

  const finish = useCallback(() => { anim.current?.finish(); }, []);
  return { current: currentNode(completed), trip, travelling: trip !== null && moving && !arrived, arrived, tokenRef, finish };
}
