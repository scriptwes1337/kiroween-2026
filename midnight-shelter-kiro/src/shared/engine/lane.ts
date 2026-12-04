import { BALANCE } from './balance.ts';
import type { Packet, Side } from './types.ts';

export const LANE_SPEED = 1 / BALANCE.laneSeconds;

export type LaneEvent =
  /** Two opposing packets met. `a` is the side-a packet, `b` the side-b one; `aLeft`/`bLeft` are what survives. */
  | { type: 'clash'; at: number; a: Packet; b: Packet; pos: number; aLeft: number; bLeft: number; removed: number }
  | { type: 'arrive'; at: number; packet: Packet; target: Side };

/** Packets from side a travel toward 1, from side b toward 0. */
export const direction = (p: Pick<Packet, 'from'>): 1 | -1 => (p.from === 'a' ? 1 : -1);

/**
 * Advances every packet by dt seconds and returns what happened, **sorted by time**.
 *
 * Clash rule: when two opposing packets meet, each loses the smaller of the two strengths (`damage`). A packet
 * with nothing left is countered and removed; equal packets both vanish; the stronger one carries on weakened.
 * Meeting time is computed in closed form from the gap, so a long dt cannot let packets tunnel through each
 * other, and packets that already crossed can never clash. An arrival happens only after the packet has covered
 * the whole lane and uses its surviving strength.
 */
export function advanceLane(packets: readonly Packet[], dt: number): { packets: Packet[]; events: LaneEvent[] } {
  const events: LaneEvent[] = [];
  if (!(dt > 0)) return { packets: packets.map(p => ({ ...p })), events };
  const live = new Map<number, Packet>(packets.map(p => [p.id, { ...p }]));
  type Candidate = { at: number; order: number; id: number; kind: 'arrive' | 'clash'; a?: number; b?: number };
  const candidates: Candidate[] = [];
  for (const p of packets) {
    const dist = direction(p) === 1 ? 1 - p.pos : p.pos;
    const t = dist / LANE_SPEED;
    if (t <= dt) candidates.push({ at: t, order: 1, id: p.id, kind: 'arrive' });
  }
  for (const u of packets.filter(p => p.from === 'a')) {
    for (const d of packets.filter(p => p.from === 'b')) {
      const gap = d.pos - u.pos;
      if (gap < 0) continue;
      const t = gap / (2 * LANE_SPEED);
      if (t <= dt) candidates.push({ at: t, order: 0, id: Math.min(u.id, d.id), kind: 'clash', a: u.id, b: d.id });
    }
  }
  candidates.sort((x, y) => x.at - y.at || x.order - y.order || x.id - y.id);
  const dead = new Set<number>();
  for (const c of candidates) {
    if (c.kind === 'clash') {
      const a = live.get(c.a as number) as Packet;
      const b = live.get(c.b as number) as Packet;
      if (dead.has(a.id) || dead.has(b.id)) continue;
      const lost = Math.min(a.damage, b.damage);
      if (lost <= 0) continue; // a packet with no strength cannot clash
      const before = { a: { ...a }, b: { ...b } };
      a.damage -= lost;
      b.damage -= lost;
      if (a.damage <= 0) dead.add(a.id);
      if (b.damage <= 0) dead.add(b.id);
      events.push({ type: 'clash', at: c.at, a: before.a, b: before.b, pos: clamp01(before.a.pos + LANE_SPEED * c.at), aLeft: a.damage, bLeft: b.damage, removed: lost });
    } else {
      const p = live.get(c.id) as Packet;
      if (dead.has(p.id)) continue;
      dead.add(p.id);
      events.push({ type: 'arrive', at: c.at, packet: { ...p }, target: p.from === 'a' ? 'b' : 'a' });
    }
  }
  const survivors = [...live.values()].filter(p => !dead.has(p.id)).map(p => ({ ...p, pos: clamp01(p.pos + direction(p) * LANE_SPEED * dt) }));
  return { packets: survivors, events };
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
