import { apply, createBattle, step, canLaunchOrdinary } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/battle.ts';
import { duelConfig } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/modes.ts';
import type { Battle, Side } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/types.ts';
function run(seed: number, bGapMs: number, bReactMs: number) {
  let b = createBattle(duelConfig(seed, { a: 'A', b: 'B' }));
  b = apply(apply(b, { side: 'a', t: 'confirm' }), { side: 'b', t: 'confirm' });
  let now = 0;
  const wait = (ms: number) => { let left = ms / 1000; while (left > 1e-9) { const h = Math.min(0.05, left); b = step(b, h); left -= h; } now += ms; };
  const key = (side: Side, k: string, gap: number) => { wait(gap); b = apply(b, { side, t: 'key', key: k }); };
  const hand = b.sides.a.hand;
  const idx = hand.reduce((best, c, i) => (c.power > (hand[best] as typeof c).power ? i : best), 0);
  b = apply(b, { side: 'a', t: 'choose', n: idx + 1 });
  // 49 errors in cycles of 8 wrong + 8 Backspace
  let errs = 0;
  while (errs < 49) { const n = Math.min(8, 49 - errs); for (let i = 0; i < n; i++) key('a', '#', 45); errs += n; for (let i = 0; i < n; i++) key('a', 'Backspace', 45); }
  const spiritBefore = b.sides.a.spirit;
  const text = (b.sides.a.task as { text: string }).text;
  for (const ch of text) key('a', ch, 45);
  const launchAt = now;
  const pkt = b.lane.find(p => p.from === 'a');
  wait(100); // client sees "choose"
  b = apply(b, { side: 'a', t: 'choose', n: 1 });
  key('a', '#', 30);
  const breakAt = now;
  const seal = b.sides.b.task?.text ?? '';
  const aState = { stage: b.sides.a.stage, wardBroken: b.sides.a.wardBroken, spirit: b.sides.a.spirit, hand: b.sides.a.hand.length, lane: b.lane.filter(p => p.from === 'a').length };
  wait(bReactMs);
  for (const ch of seal) key('b', ch, bGapMs);
  const sealLaunch = now;
  const evs: string[] = [];
  const seen = new Set<number>();
  let recastAt = -1, recastSealLaunch = -1;
  for (let i = 0; i < 200 && b.phase === 'playing'; i++) {
    wait(50);
    for (const e of b.events) if (!seen.has(e.id)) { seen.add(e.id); if (['counter', 'final-countered', 'impact', 'won', 'ward-break', 'final'].includes(e.kind)) evs.push(`${(e.at - 0).toFixed(2)} ${e.kind} ${e.text}`); }
    if (recastAt < 0 && b.sides.b.stage === 'final' && b.sides.b.task?.typed === '' && evs.some(x => x.includes('final-countered'))) {
      recastAt = now;
      if (!b.lane.some(p => p.from === 'a')) { for (const ch of seal) key('b', ch, bGapMs); recastSealLaunch = now; }
      else { /* wait for A packet */ }
    }
    if (recastAt > 0 && recastSealLaunch < 0 && !b.lane.some(p => p.from === 'a') && b.sides.b.stage === 'final') { for (const ch of seal) key('b', ch, bGapMs); recastSealLaunch = now; }
  }
  return { seed, text: text.length, power: pkt?.damage, spiritBefore, errs, aState, launchMs: launchAt, breakAfterLaunchMs: breakAt - launchAt, sealLaunchAfterLaunchMs: sealLaunch - launchAt, recastSealLaunch, phase: b.phase, winner: b.result?.winner, bSpirit: b.sides.b.spirit, evs };
}
for (const seed of [1, 7, 42, 99]) console.log(JSON.stringify(run(seed, 36, 150)));
