// Journey map model (src/screens/map/journey.ts): pure functions, no DOM. Covers the V5 map requirements that can be
// checked without a browser: route roles from real progress, trip only on new progress, StrictMode-safe decision,
// deterministic road geometry inside the board, and card/token boxes that do not overlap at the laptop board sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTER_IDS } from '../src/content/index.ts';
import type { ChapterId } from '../src/content/index.ts';
import { defaultProfile } from '../src/services/storage.ts';
import type { Progress } from '../src/services/storage.ts';
import {
  ART_LANDMARKS, BOARD, CARD_PX, NODE_AT, REST_AT, ROUTE, SEGMENTS, TOKEN_PX, TOWN_PX, arrivalText, currentNode, freedNames, nodeRole,
  peekShown, planJourney, rememberShown, restText, segmentKeyframes, snapshotKey, stillLocked,
} from '../src/screens/map/journey.ts';
import type { NodeId, SummaryLike } from '../src/screens/map/journey.ts';

const prog = (completed: ChapterId[]): Progress => Object.freeze({ ...defaultProfile().progress, completed: Object.freeze([...completed]) as ChapterId[] });
const win = (chapter: string): SummaryLike => Object.freeze({ chapter, mode: 'story', outcome: 'won' });
const prefix = (n: number): ChapterId[] => CHAPTER_IDS.slice(0, n) as ChapterId[];

test('roles come from real progress for every prefix state: completed, next, then locked', () => {
  const expected: Record<number, string[]> = {
    0: ['next', 'locked', 'locked', 'locked'],
    1: ['completed', 'next', 'locked', 'locked'],
    2: ['completed', 'completed', 'next', 'locked'],
    3: ['completed', 'completed', 'completed', 'next'],
    4: ['completed', 'completed', 'completed', 'completed'],
  };
  for (let n = 0; n <= 4; n++) {
    const p = prog(prefix(n));
    assert.deepEqual(CHAPTER_IDS.map(c => nodeRole(p, c)), expected[n], `after ${n} wins`);
    assert.equal(currentNode(p.completed), n === 0 ? 'town' : CHAPTER_IDS[n - 1]);
  }
});

test('the wizard stands at the furthest won stop, and plain text names the real residents and bosses', () => {
  assert.equal(currentNode([]), 'town');
  assert.equal(currentNode(['rattle', 'miso']), 'rattle');
  assert.deepEqual(freedNames(['miso', 'rattle']), ['Elias', 'Tomas']);
  assert.deepEqual(freedNames(prefix(4)), ['Elias', 'Tomas', 'Mara']);
  assert.deepEqual(stillLocked(prog(['miso'])), ['The Black Veil', 'The Devil']);
  assert.equal(arrivalText('miso', 'rattle'), 'Elias is free. Next destination: The Pallbearer.');
  assert.equal(arrivalText('devil', null), 'The First Contract is burned. Every road stays open.');
  assert.equal(restText('town', 'miso'), 'You are at Kiro Town. Next destination: Grinwick.');
  assert.match(restText('devil', null), /Every chapter is won/);
});

test('no new progress means no trip: revisit, replayed won chapter, reset or shrink', () => {
  assert.equal(planJourney('miso', ['miso'], null), null, 'revisit');
  assert.equal(planJourney('miso,rattle', ['miso', 'rattle'], win('miso')), null, 'replayed won chapter (summary is a story win, set unchanged)');
  assert.equal(planJourney('miso,rattle', ['miso'], null), null, 'shrink');
  assert.equal(planJourney('miso', [], null), null, 'reset to nothing');
  assert.equal(planJourney('', [], win('miso')), null, 'nothing won');
});

test('new real progress plays exactly one trip from the previous stop into the newly won stop', () => {
  assert.deepEqual(planJourney('', ['miso'], null), { from: 'town', to: 'miso' });
  assert.deepEqual(planJourney('miso', ['miso', 'rattle'], null), { from: 'miso', to: 'rattle' });
  assert.deepEqual(planJourney('miso,rattle', prefix(3), null), { from: 'rattle', to: 'moth' });
  // The Devil win goes to the credits; the next map visit shows the walk to the clock tower once.
  assert.deepEqual(planJourney('miso,rattle,moth', prefix(4), null), { from: 'moth', to: 'devil' });
  assert.equal(planJourney('miso,rattle,moth,devil', prefix(4), null), null);
  // Never a walk to a stop that is not won: the target is always in `completed`.
  for (let n = 1; n <= 4; n++) {
    const t = planJourney(snapshotKey(prefix(n - 1)), prefix(n), null);
    assert.ok(t && prefix(n).includes(t.to) && !prefix(n - 1).includes(t.to));
  }
});

test('first map mount of a session: only a real story win of the newest won chapter travels', () => {
  assert.deepEqual(planJourney(null, ['miso', 'rattle'], win('rattle')), { from: 'miso', to: 'rattle' });
  assert.equal(planJourney(null, ['miso', 'rattle'], null), null, 'after a reload the summary is null: still map');
  assert.equal(planJourney(null, ['miso', 'rattle'], { chapter: 'rattle', mode: 'practice', outcome: 'won' }), null, 'practice');
  assert.equal(planJourney(null, ['miso', 'rattle'], { chapter: 'rattle', mode: 'story', outcome: 'lost' }), null, 'loss');
  assert.equal(planJourney(null, ['miso', 'rattle'], win('miso')), null, 'an older chapter is not the newest stop');
  assert.equal(planJourney(null, ['miso'], win('moth')), null, 'summary chapter not won');
});

test('StrictMode: the decision is a pure read (same answer twice); remember is idempotent and ends the trip on revisit', () => {
  // This test file runs in its own process, so the in-memory value starts empty.
  assert.equal(peekShown(), null);
  const completed = Object.freeze(['miso']) as readonly string[];
  const a = planJourney(peekShown(), completed, win('miso'));
  const b = planJourney(peekShown(), completed, win('miso'));
  assert.deepEqual(a, { from: 'town', to: 'miso' });
  assert.deepEqual(b, a, 'double-invoked initialiser');
  rememberShown(snapshotKey(completed));
  rememberShown(snapshotKey(completed));
  assert.equal(peekShown(), 'miso');
  assert.equal(planJourney(peekShown(), completed, win('miso')), null, 'remount or revisit after the effect: no second walk');
  assert.deepEqual(planJourney(peekShown(), ['miso', 'rattle'], win('rattle')), { from: 'miso', to: 'rattle' });
});

test('nothing writes game progress: inputs are frozen and left unchanged', () => {
  const p = prog(prefix(2));
  const s = win('rattle');
  const before = JSON.stringify({ p, s });
  planJourney(null, p.completed, s); planJourney('miso', p.completed, s);
  CHAPTER_IDS.forEach(c => nodeRole(p, c)); freedNames(p.completed); stillLocked(p); currentNode(p.completed);
  assert.equal(JSON.stringify({ p, s }), before);
});

test('roads are deterministic, start at the previous stop and end at the new stop, and stay inside the board', () => {
  assert.equal(SEGMENTS.length, 4);
  const r = TOKEN_PX / 2 / 0.876; // token half-size in board units at the smallest laptop board
  for (const s of SEGMENTS) {
    const k = segmentKeyframes(s.to, 12);
    assert.deepEqual(segmentKeyframes(s.to, 12), k, 'deterministic');
    assert.equal(k.length, 12);
    assert.deepEqual(k[0], REST_AT[s.from]);
    assert.deepEqual(k[k.length - 1], REST_AT[s.to]);
    assert.equal(ROUTE.indexOf(s.from) + 1, ROUTE.indexOf(s.to), 'one road per step, in route order');
    for (const p of k) assert.ok(p.x - r >= 0 && p.x + r <= BOARD.w && p.y - r >= 0 && p.y + r <= BOARD.h, `${s.to} ${JSON.stringify(p)}`);
  }
});

type Box = { id: string; l: number; r: number; t: number; b: number };
const box = (id: string, c: { x: number; y: number }, wPx: number, hPx: number, scale: number): Box => {
  const w = wPx / scale / 2; const h = hPx / scale / 2;
  return { id, l: c.x - w, r: c.x + w, t: c.y - h, b: c.y + h };
};
const hit = (a: Box, b: Box) => Math.min(a.r, b.r) > Math.max(a.l, b.l) && Math.min(a.b, b.b) > Math.max(a.t, b.t);

test('desktop board (shown at 1280 px and wider; 876 px at 1280x720, 962 px at 1366x768): cards, town marker and resting token never overlap', () => {
  for (const widthPx of [876, 962]) {
    const scale = widthPx / BOARD.w;
    const cards = [box('town', NODE_AT.town, TOWN_PX.w, TOWN_PX.h, scale), ...CHAPTER_IDS.map(c => box(c, NODE_AT[c], CARD_PX.w, CARD_PX.h, scale))];
    for (const c of cards) assert.ok(c.l >= 0 && c.r <= BOARD.w && c.t >= 0 && c.b <= BOARD.h, `${c.id} inside the ${widthPx} px board`);
    for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) assert.ok(!hit(cards[i]!, cards[j]!), `${cards[i]!.id}/${cards[j]!.id} at ${widthPx}`);
    for (const n of ROUTE as NodeId[]) {
      const t = box(`token@${n}`, REST_AT[n], TOKEN_PX, TOKEN_PX, scale);
      assert.ok(t.l >= 0 && t.r <= BOARD.w && t.t >= 0 && t.b <= BOARD.h, `${t.id} inside`);
      for (const c of cards) assert.ok(!hit(t, c), `${t.id} clear of ${c.id} at ${widthPx}`);
    }
  }
});

test('desktop board: no card or the town marker covers the painted archive, fair tent, clock tower or graveyard', () => {
  for (const widthPx of [876, 962]) {
    const scale = widthPx / BOARD.w;
    const cards = [box('town', NODE_AT.town, TOWN_PX.w, TOWN_PX.h, scale), ...CHAPTER_IDS.map(c => box(c, NODE_AT[c], CARD_PX.w, CARD_PX.h, scale))];
    for (const [name, l] of Object.entries(ART_LANDMARKS)) {
      for (const c of cards) assert.ok(!hit(c, { id: name, ...l }), `${c.id} covers the ${name} at ${widthPx}`);
    }
  }
});
