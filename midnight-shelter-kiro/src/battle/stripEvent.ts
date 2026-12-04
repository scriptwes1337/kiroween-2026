// Chooses the one line the event strip shows. Urgent events are never replaced by minor ones within 1.5 s of
// battle time, so a burst of minor notices cannot hide a hit, a curse or a counter.
import type { EventKind, GameEvent } from '../shared/engine/types.ts';
import { hintCopy } from './hints.ts';

const URGENT: ReadonlySet<EventKind> = new Set<EventKind>([
  'impact', 'counter', 'curse', 'curse-broken', 'curse-failed', 'jinx', 'jinx-applied', 'jinx-resisted', 'ward-break', 'final-failed', 'final-countered', 'ultimate', 'won', 'lost', 'hint', 'final',
  'enemy-ultimate', 'enemy-ultimate-countered', 'enemy-ultimate-hit', 'powerup', 'memory',
]);

/** Outcomes a same-instant first-time hint must not hide (the hint has its own dialog). */
const OUTCOME: ReadonlySet<EventKind> = new Set<EventKind>(['counter', 'enemy-ultimate-countered', 'enemy-ultimate-hit', 'impact']);

/** Events that already name the spell a same-side, same-instant 'prepare' announces. */
const NAMES_SPELL: ReadonlySet<EventKind> = new Set<EventKind>(['choose', 'final', 'memory', 'enemy-ultimate']);

/**
 * v7 batch 3: a 'prepare' is announced (low priority) only when nothing at the same instant from the same side already
 * names it: the rival's windups and nothing else in practice. "X chooses Y", "the final seal is open" and the memory
 * notice already say it, so the player's own choose + prepare is never read twice.
 */
export function announcesPrepare(events: readonly GameEvent[], i: number): boolean {
  const ev = events[i];
  if (!ev || ev.kind !== 'prepare') return false;
  return !events.some(e => e !== ev && e.side === ev.side && Math.abs(e.at - ev.at) < 1e-9 && NAMES_SPELL.has(e.kind));
}
const prepareText = (ev: GameEvent): string => ev.text.replace(/^(.+?) prepares (.+)\.$/, '$1 prepares $2.');
export const URGENT_HOLD_SECONDS = 1.5;
export const isUrgent = (k: EventKind): boolean => URGENT.has(k);

export interface Strip { id: number; text: string; urgent: boolean; at: number }

const LAUNCH = /^(.+) casts (\d+) damage at (.+)\. It lands in ([\d.]+) seconds\.$/;
const FINISH = /^(.+) finishes (.+)\.$/;
const HEAL = /^(.+) heals (\d+) Spirit\.$/;

/**
 * A finished card produces three engine events at the same instant (launch, finish, heal). The strip shows them
 * as one line that names caster, spell, damage, target and the pending arrival, e.g.
 * "Wayfarer casts Omen Flash: 6 damage at Grinwick. It lands in 2.8 seconds. Heals 8 Spirit."
 * Returns the combined text and the id of the last event it consumed.
 */
export function combineCast(events: readonly GameEvent[], i: number): { text: string; lastId: number } | null {
  const launch = events[i];
  const m = launch && launch.kind === 'launch' ? LAUNCH.exec(launch.text) : null;
  if (!launch || !m) return null;
  const fin = events[i + 1];
  const f = fin && fin.kind === 'cast' && fin.side === launch.side && fin.at === launch.at ? FINISH.exec(fin.text) : null;
  if (!fin || !f) return null;
  let text = `${m[1]} casts ${f[2]}: ${m[2]} damage at ${m[3]}. It lands in ${m[4]} seconds.`;
  let lastId = fin.id;
  const heal = events[i + 2];
  const h = heal && heal.kind === 'heal' && heal.side === launch.side && heal.at === launch.at ? HEAL.exec(heal.text) : null;
  if (heal && h) { text += Number(h[2]) > 0 ? ` Heals ${h[2]} Spirit.` : ' Spirit was already full.'; lastId = heal.id; }
  return { text, lastId };
}

/** True when an outcome event happened at the same instant as events[i], before it. */
function sameInstantOutcome(events: readonly GameEvent[], i: number): boolean {
  const at = (events[i] as GameEvent).at;
  for (let j = i - 1; j >= 0; j--) {
    const e = events[j] as GameEvent;
    if (Math.abs(e.at - at) >= 1e-9) break;
    if (OUTCOME.has(e.kind)) return true;
  }
  return false;
}

export function nextStrip(current: Strip | null, events: readonly GameEvent[], time: number): Strip | null {
  let shown = current;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i] as GameEvent;
    if (shown && ev.id <= shown.id) continue;
    // v6/v7: 'prepare' also shows in the caster pop-up (aria-hidden). It is announced here once, as a minor event,
    // only when no same-instant event already names it (announcesPrepare); an urgent notice is never replaced by it.
    if (ev.kind === 'prepare') {
      if (!announcesPrepare(events, i)) continue;
      if (shown && shown.urgent && time - shown.at < URGENT_HOLD_SECONDS) continue;
      shown = { id: ev.id, text: prepareText(ev), urgent: false, at: ev.at };
      continue;
    }
    const urgent = isUrgent(ev.kind);
    // v7 batch 4: a first-time hint opens its own dialog with the full text; its strip line must not wipe out the
    // outcome it was triggered by at the same instant (e.g. "You counter Curtain Call. It does nothing.").
    // Release fix: any outcome at the same instant counts, not only the event just before the hint (a counter of an
    // enemy ultimate is followed by the rival's 'stagger' event before the hint).
    if (ev.kind === 'hint' && shown && shown.urgent && Math.abs(shown.at - ev.at) < 1e-9 && sameInstantOutcome(events, i)) continue;
    const combined = combineCast(events, i);
    if (shown && shown.urgent && !urgent && time - shown.at < URGENT_HOLD_SECONDS) continue;
    if (combined) {
      shown = { id: combined.lastId, text: combined.text, urgent, at: ev.at };
      while (i + 1 < events.length && (events[i + 1] as GameEvent).id <= combined.lastId) i++;
      continue;
    }
    shown = { id: ev.id, text: riderText(ev), urgent, at: ev.at };
  }
  return shown;
}

/** Engine event text is mostly rider-facing already; hint events carry an internal id, so they get the hint's title. */
export function riderText(ev: GameEvent): string {
  if (ev.kind === 'hint') {
    const id = /^New: (.+?)\. Read it/.exec(ev.text)?.[1] ?? '';
    return `New: ${hintCopy(id).title}.`;
  }
  return ev.text;
}
