// Seeded, stateless random numbers. The engine stores the 32-bit state in its own state object,
// so replaying the same intents with the same seed always gives the same battle.

/** Returns [value in [0,1), nextState]. mulberry32 step. */
export function nextRandom(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export function seedToState(seed: number): number {
  return Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
}

/** Deterministic shuffle that does not touch shared state: returns the shuffled copy and the next rng state. */
export function shuffle<T>(items: readonly T[], state: number): [T[], number] {
  const out = items.slice();
  let st = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [r, next] = nextRandom(st);
    st = next;
    const j = Math.floor(r * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return [out, st];
}
