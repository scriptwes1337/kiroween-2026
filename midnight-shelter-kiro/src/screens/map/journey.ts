// Journey map model: route geometry, node roles and the travel decision. Pure functions plus one in-memory value.
// Nothing here writes game progress or storage. Roles come only from the real progress (`completed`, `isUnlocked`,
// `nextChapter`); travel is shown only when the completed set grew since the map last showed it.
import { CHAPTERS, CHAPTER_IDS, chapterById } from '../../content/index.ts';
import type { ChapterId } from '../../content/index.ts';
import { isUnlocked, nextChapter } from '../../app/flow.ts';
import type { Progress } from '../../services/storage.ts';

export type NodeId = 'town' | ChapterId;
export type NodeRole = 'completed' | 'next' | 'open' | 'locked';
export interface Point { x: number; y: number }
export interface Trip { from: NodeId; to: ChapterId }
/** The only summary fields the map reads (the real `BattleSummary` from the battle screen). */
export interface SummaryLike { chapter: string; mode: 'story' | 'practice'; outcome: 'won' | 'lost' }

/** Board coordinate space (the SVG viewBox). The board keeps this aspect ratio, so HTML nodes and SVG art line up. */
export const BOARD = { w: 1000, h: 600 } as const;
export const ROUTE: readonly NodeId[] = ['town', ...CHAPTER_IDS];

/**
 * Node card centres. Cards are 232 x 128 px (town marker 140 x 58 px). At the smallest laptop board (876 x 526 px at
 * 1280x720, 0.876 px per unit) a card is about 265 x 146 units; the boxes below are checked not to overlap in tests.
 */
export const NODE_AT: Readonly<Record<NodeId, Point>> = {
  town: { x: 95, y: 555 },
  miso: { x: 240, y: 340 },
  rattle: { x: 460, y: 510 },
  moth: { x: 660, y: 288 },
  // Left of the painted clock tower (art x 895..985), over the quiet misty slopes, so the tower stays clear.
  devil: { x: 745, y: 95 },
};
/**
 * The painted journey map (root-generated, built-in image generation; 1600 x 960, the same 5:3 ratio as BOARD).
 * Read-only reference: this module never touches the file.
 */
export const MAP_ART_SRC = '/v5/scenes/journey-map.webp';
/**
 * Painted landmarks that cards must not cover on the laptop board, in board units, read by eye from the image
 * (approximate art composition, not geography): the archive (top left), the fair tent (left), the clock tower
 * (right) and the graveyard (bottom right).
 */
export const ART_LANDMARKS: Readonly<Record<'archive' | 'fair' | 'tower' | 'graveyard', { l: number; r: number; t: number; b: number }>> = {
  archive: { l: 30, r: 275, t: 5, b: 130 },
  fair: { l: 120, r: 345, t: 155, b: 262 },
  tower: { l: 895, r: 985, t: 75, b: 310 },
  graveyard: { l: 610, r: 945, t: 395, b: 560 },
};
/** Below this width the map uses the compact vertical route (no board, no token, no walk). */
export const COMPACT_MAX_PX = 1279;
/** Card size in px (the CSS uses the same numbers). */
export const CARD_PX = { w: 232, h: 128 } as const;
export const TOWN_PX = { w: 140, h: 58 } as const;
export const TOKEN_PX = 56;

/** Where the wizard token stands on the road next to each stop: clear of every card so it never covers text. */
export const REST_AT: Readonly<Record<NodeId, Point>> = {
  town: { x: 215, y: 520 },
  miso: { x: 412, y: 360 },
  rattle: { x: 632, y: 480 },
  moth: { x: 842, y: 290 },
  devil: { x: 930, y: 340 },
};

/** One quadratic road segment into each chapter, from the previous stop's rest point. */
export interface Segment { to: ChapterId; from: NodeId; p0: Point; c: Point; p1: Point }
const CONTROL: Readonly<Record<ChapterId, Point>> = {
  miso: { x: 330, y: 505 },
  rattle: { x: 540, y: 395 },
  moth: { x: 800, y: 455 },
  devil: { x: 900, y: 250 },
};
export const SEGMENTS: readonly Segment[] = CHAPTER_IDS.map((to, i) => {
  const from = ROUTE[i] as NodeId;
  return { to, from, p0: REST_AT[from], c: CONTROL[to], p1: REST_AT[to] };
});
export function segmentInto(to: ChapterId): Segment {
  const s = SEGMENTS.find(x => x.to === to);
  if (!s) throw new Error(`no road into ${to}`);
  return s;
}
export const segmentD = (s: Segment): string => `M${s.p0.x} ${s.p0.y} Q${s.c.x} ${s.c.y} ${s.p1.x} ${s.p1.y}`;

/** Point at t (0..1) on a segment. */
export function pointOn(s: Segment, t: number): Point {
  const u = 1 - t;
  return { x: u * u * s.p0.x + 2 * u * t * s.c.x + t * t * s.p1.x, y: u * u * s.p0.y + 2 * u * t * s.c.y + t * t * s.p1.y };
}
/** Evenly spaced points (in t) along the road into `to`, endpoints included. Deterministic. */
export function segmentKeyframes(to: ChapterId, n = 12): Point[] {
  const s = segmentInto(to);
  const count = Math.max(2, Math.floor(n));
  return Array.from({ length: count }, (_, i) => {
    const p = pointOn(s, i / (count - 1));
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
  });
}
/** Board units to CSS percentages of the board. */
export const pct = (p: Point): { left: string; top: string } => ({ left: `${(p.x / BOARD.w) * 100}%`, top: `${(p.y / BOARD.h) * 100}%` });

// ---- Roles from the real progress ----

const order = (completed: readonly string[]): ChapterId[] => CHAPTER_IDS.filter(c => completed.includes(c));
/** Stable key of a completed set (route order), used to compare what the map last showed. */
export const snapshotKey = (completed: readonly string[]): string => order(completed).join(',');
const parseKey = (key: string): ChapterId[] => (key ? order(key.split(',')) : []);
const newest = (list: readonly ChapterId[]): NodeId => (list.length ? (list[list.length - 1] as ChapterId) : 'town');
/** Where the wizard stands: the furthest won stop on the route, or Kiro Town before any win. */
export const currentNode = (completed: readonly string[]): NodeId => newest(order(completed));
export const previousNode = (c: ChapterId): NodeId => ROUTE[ROUTE.indexOf(c) - 1] as NodeId;

export function nodeRole(progress: Progress, c: ChapterId): NodeRole {
  if (progress.completed.includes(c)) return 'completed';
  if (!isUnlocked(progress, c)) return 'locked';
  return nextChapter(progress) === c ? 'next' : 'open';
}

/**
 * Should this map mount show a short trip, and from where to where?
 * - `shown` is what the map last displayed this session (null before the first map mount, and after a reload).
 * - Unchanged or shrunk set (revisit, replayed win, reset): no trip.
 * - Grown set: one trip into the newest won stop, starting at the stop the map last showed when that is the stop just
 *   before it. If more than one stop is new (no real path does this), only the final road is travelled, from its start.
 * - First mount (shown null): a trip only for a real Story win in the summary whose chapter is now won and is the
 *   newest won stop. Any other summary (practice, loss, none) shows the map still.
 */
export function planJourney(shown: string | null, completed: readonly string[], summary: SummaryLike | null): Trip | null {
  const now = order(completed);
  const to = now[now.length - 1];
  if (!to) return null;
  if (shown === null) {
    if (!summary || summary.mode !== 'story' || summary.outcome !== 'won' || summary.chapter !== to) return null;
    return { from: previousNode(to), to };
  }
  const before = parseKey(shown);
  if (before.length >= now.length || !before.every(c => now.includes(c)) || before.includes(to)) return null;
  return { from: previousNode(to), to };
}

// ---- The one in-memory value (UI only, never stored) ----

let shownKey: string | null = null;
/** What the map last displayed in this page session, or null. Read in a state initialiser (pure, StrictMode safe). */
export const peekShown = (): string | null => shownKey;
/** Record what the map displays. Idempotent; called from an effect, never during render. */
export function rememberShown(key: string): void { shownKey = key; }

// ---- Plain words (from the real content) ----

const firstName = (c: ChapterId): string => chapterById(c).person.split(' ')[0] ?? chapterById(c).person;
export const chapterNumber = (c: ChapterId): number => CHAPTER_IDS.indexOf(c) + 1;
export function placeName(n: NodeId): string {
  if (n === 'town') return 'Kiro Town';
  if (n === 'devil') return 'The clock tower. The First Contract is burned.';
  return `${chapterById(n).bossName}'s lock, broken`;
}
export function freedNames(completed: readonly string[]): string[] {
  return order(completed).filter(c => c !== 'devil').map(firstName);
}
export function stillLocked(progress: Progress): string[] {
  return CHAPTER_IDS.filter(c => nodeRole(progress, c) === 'locked').map(c => chapterById(c).bossName);
}
export function arrivalText(to: ChapterId, next: ChapterId | null): string {
  if (to === 'devil') return 'The First Contract is burned. Every road stays open.';
  const then = next ? ` Next destination: ${chapterById(next).bossName}.` : '';
  return `${firstName(to)} is free.${then}`;
}
export function travelText(trip: Trip): string {
  return `On the road from ${trip.from === 'town' ? 'Kiro Town' : chapterById(trip.from).bossName} to ${chapterById(trip.to).bossName}.`;
}
export function restText(current: NodeId, next: ChapterId | null): string {
  if (!next) return 'Every chapter is won. Replay any of them; it does not change your progress.';
  return `You are at ${placeName(current)}. Next destination: ${chapterById(next).bossName}.`;
}
export const CHAPTER_TOTAL = CHAPTERS.length;
