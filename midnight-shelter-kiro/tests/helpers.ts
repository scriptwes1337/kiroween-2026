// Test helpers. They only use the public engine API plus plain-data edits of a cloned state to set up scenarios.
import { SPELLS } from '../src/content/index.ts';
import type { SpellCard } from '../src/content/index.ts';
import { apply, createBattle, step } from '../src/shared/engine/battle.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import type { Battle, Config, CurseKind, Packet, PacketKind, Side } from '../src/shared/engine/types.ts';

export const card = (id: string): SpellCard => {
  const c = SPELLS.find(x => x.id === id);
  if (!c) throw new Error(`no card ${id}`);
  return { ...c };
};

/** Starts a battle past the briefing. Hints are off unless the test asks for them. */
export function begin(config: Config, opts: { hints?: boolean; seen?: string[] } = {}): Battle {
  let b = createBattle({ ...config, hints: opts.hints ?? false }, opts.seen ?? []);
  b = apply(b, { side: 'a', t: 'confirm' });
  if (b.sides.b.control === 'human') b = apply(b, { side: 'b', t: 'confirm' });
  return b;
}

/** Edit a clone of the state (setup only). */
export function edit(b: Battle, fn: (d: Battle) => void): Battle {
  const d = structuredClone(b);
  fn(d);
  return d;
}

export const setHand = (b: Battle, ids: string[], side: Side = 'a'): Battle => edit(b, d => { d.sides[side].hand = ids.map(card); });

export const press = (b: Battle, key: string, side: Side = 'a'): Battle => apply(b, { side, t: 'key', key });

export function typeText(b: Battle, text: string, side: Side = 'a'): Battle {
  let cur = b;
  for (const ch of text) cur = press(cur, ch, side);
  return cur;
}

export const choose = (b: Battle, n: number, side: Side = 'a'): Battle => apply(b, { side, t: 'choose', n });

/** Choose a specific card by putting it in slot 1 and casting it. */
export function cast(b: Battle, id: string, side: Side = 'a'): Battle {
  return choose(setHand(b, [id], side), 1, side);
}

export function run(b: Battle, seconds: number, dt = 0.05): Battle {
  let cur = b;
  let left = seconds;
  while (left > 1e-9 && (cur.phase === 'playing' || cur.phase === 'cutin')) {
    const h = Math.min(dt, left);
    cur = step(cur, h);
    left -= h;
  }
  return cur;
}

export function forcePacket(b: Battle, from: Side, kind: PacketKind, pos: number, extra: { damage?: number; curse?: CurseKind; finisher?: boolean } = {}): Battle {
  return edit(b, d => {
    const strength = extra.damage ?? (extra.finisher ? BALANCE.statusStrength.finisher : kind === 'curse' ? BALANCE.statusStrength.curse : kind === 'jinx' ? BALANCE.statusStrength.jinx : 0);
    const p: Packet = { id: ++d.packetSerial, from, kind, damage: strength, pos, ...(extra.curse ? { curse: extra.curse } : {}), ...(extra.finisher ? { finisher: true } : {}) };
    d.lane.push(p);
  });
}

/** Deliver a curse of `kind` to side a right now (puts it almost at the end of the lane). */
export function curseArrives(b: Battle, kind: CurseKind, side: Side = 'a'): Battle {
  const from: Side = side === 'a' ? 'b' : 'a';
  const pos = from === 'a' ? 0.995 : 0.005;
  return run(forcePacket(edit(b, d => { d.lane = d.lane.filter(p => p.from === from); }), from, 'curse', pos, { curse: kind }), 0.1);
}

/** Runs through a telegraph so the curse is active. */
export const activeCurse = (b: Battle, kind: CurseKind): Battle => run(curseArrives(b, kind), 1.1);

export const events = (b: Battle, kind: string) => b.events.filter(e => e.kind === kind);
export const stageOf = (b: Battle, side: Side = 'a') => b.sides[side].stage;
