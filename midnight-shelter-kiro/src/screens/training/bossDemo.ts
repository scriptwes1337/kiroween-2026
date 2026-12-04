// Lesson 14 demonstration (pure, unit-tested). The Wayfarer plays the real training encounter by itself, through the same
// engine intents a player sends (choose, key, confirm): one strong spell weakens the echo, the real power-up notice is shown and
// read, then during the real Curtain Call windup it types a 3-star (or stronger) spell and presses its last key as the rival's
// own windup ends, so the two packets meet near the lane centre. Nothing is injected: whether Curtain Call is countered is
// decided by the engine's lane clash. The caller sends each returned intent and calls again after its tick.
import { botMoveView, enemyUltView } from '../../shared/engine/battle.ts';
import type { Battle, Intent } from '../../shared/engine/types.ts';

/** Wall-clock seconds the power-up notice stays up before the demonstration closes it (it is frozen meanwhile). */
export const DEMO_READ_SECONDS = 4;
/** Visible typing cadence (seconds per key); it speeds up only if Curtain Call would otherwise launch first. */
export const DEMO_KEY_SECONDS = 0.2;
/** The last key is pressed when the rival's windup has at most this long left (the packets then meet near the centre). */
export const DEMO_RELEASE_SECONDS = 0.08;

/** Late fallback: the held last letter is still released while Curtain Call is at least this far from the player (lane 0..1). */
export const DEMO_LATE_RELEASE_POS = 0.7;

export type DemoStep = 'weaken' | 'notice' | 'wait' | 'counter' | 'release' | 'clash' | 'over';
export interface DemoMemory { lastKeyAt: number; noticeAt: number | null }
export const freshDemo = (): DemoMemory => ({ lastKeyAt: -Infinity, noticeAt: null });

export const DEMO_LABEL: Readonly<Record<DemoStep, string>> = {
  weaken: 'Demonstration: the Wayfarer casts a strong spell to weaken the echo below 70%.',
  notice: 'Demonstration: the echo powers up. Read what changed.',
  wait: 'Demonstration: Curtain Call is unlocked. The Wayfarer waits for it to wind up.',
  counter: 'Demonstration: Curtain Call winds up. The Wayfarer types a 3-star counterspell.',
  release: 'Demonstration: the Wayfarer holds the last letter until Curtain Call launches.',
  clash: 'Demonstration: the counterspell meets Curtain Call in the lane.',
  over: 'Demonstration finished.',
};

/** Need of the counterspell: its damage (its lane strength) must be at least Curtain Call's. */
const ultDamage = (b: Battle): number => enemyUltView(b)?.damage ?? 14;

/**
 * One decision. `now` is seconds on any monotonic clock (wall clock in the app, simulated in tests). Returns the intent to
 * send now (or null) and the step to display.
 */
export function bossDemoNext(b: Battle, mem: DemoMemory, now: number): { intent: Intent | null; step: DemoStep } {
  const a = b.sides.a;
  const ult = enemyUltView(b);
  if (b.events.some(e => e.kind === 'enemy-ultimate-countered' || e.kind === 'enemy-ultimate-hit')) return { intent: null, step: 'over' };
  if (b.phase === 'powerup') {
    if (mem.noticeAt === null) mem.noticeAt = now;
    return now - mem.noticeAt >= DEMO_READ_SECONDS ? { intent: { side: 'a', t: 'confirm' }, step: 'notice' } : { intent: null, step: 'notice' };
  }
  if (b.phase !== 'playing') return { intent: null, step: ult?.unlocked ? 'clash' : 'weaken' };
  const ultInLane = b.lane.some(p => p.enemyUltimate);
  const keyReady = now - mem.lastKeyAt >= DEMO_KEY_SECONDS - 1e-9;
  const press = (key: string): { intent: Intent; step: DemoStep } => { mem.lastKeyAt = now; return { intent: { side: 'a', t: 'key', key }, step: 'counter' }; };

  // Before the power-up: weaken the echo with the strongest spell in hand.
  if (!ult?.unlocked) {
    if (a.stage === 'choose') {
      // One spell at a time: wait while it is still crossing (it powers the echo up when it lands).
      if (!keyReady || b.lane.some(p => p.from === 'a')) return { intent: null, step: 'weaken' };
      const best = a.hand.map((c, i) => ({ c, i })).filter(x => x.c.effect === 'damage').sort((x, y) => y.c.power - x.c.power)[0];
      if (!best) return { intent: null, step: 'weaken' };
      mem.lastKeyAt = now;
      return { intent: { side: 'a', t: 'choose', n: best.i + 1 }, step: 'weaken' };
    }
    const t = a.task;
    if (a.stage === 'cast' && t && keyReady) { const r = press(t.wrong ? 'Backspace' : (t.text[t.typed.length] ?? '')); return { ...r, step: 'weaken' }; }
    return { intent: null, step: 'weaken' };
  }

  // After the power-up: wait for the real windup, then type the counterspell and release it with Curtain Call.
  if (ultInLane) {
    // A coarse tick can miss the narrow release window: if Curtain Call has just launched (still near the rival's end) and only the
    // last letter is left, release it now through the engine; the spells still meet well inside the lane.
    const u = b.lane.find(p => p.enemyUltimate);
    const t = a.task;
    if (u && u.pos >= DEMO_LATE_RELEASE_POS && a.stage === 'cast' && t && !t.wrong && t.text.length - t.typed.length === 1) {
      mem.lastKeyAt = now;
      return { intent: { side: 'a', t: 'key', key: t.text[t.typed.length] ?? '' }, step: 'release' };
    }
    return { intent: null, step: 'clash' };
  }
  if (!ult.windup) return { intent: null, step: 'wait' };
  const view = botMoveView(b);
  const left = view?.ultimate ? view.secondsLeft : Infinity;
  if (a.stage === 'choose') {
    const pick = a.hand.map((c, i) => ({ c, i })).filter(x => x.c.effect === 'damage' && x.c.power >= ultDamage(b)).sort((x, y) => x.c.text.length - y.c.text.length)[0];
    if (!pick || !keyReady) return { intent: null, step: 'counter' };
    mem.lastKeyAt = now;
    return { intent: { side: 'a', t: 'choose', n: pick.i + 1 }, step: 'counter' };
  }
  const t = a.task;
  if (a.stage !== 'cast' || !t) return { intent: null, step: 'counter' };
  if (t.wrong) return keyReady ? press('Backspace') : { intent: null, step: 'counter' };
  const remaining = t.text.length - t.typed.length;
  const next = t.text[t.typed.length] ?? '';
  if (remaining <= 1) {
    // The last key launches the spell: hold it until the rival's windup is about to end.
    if (left <= DEMO_RELEASE_SECONDS) { mem.lastKeyAt = now; return { intent: { side: 'a', t: 'key', key: next }, step: 'release' }; }
    return { intent: null, step: 'release' };
  }
  // Keep a visible cadence, but always finish every letter but the last with a second to spare.
  const cadence = Math.max(0.06, Math.min(DEMO_KEY_SECONDS, (left - 1) / Math.max(1, remaining - 1)));
  return now - mem.lastKeyAt >= cadence - 1e-9 ? press(next) : { intent: null, step: 'counter' };
}
