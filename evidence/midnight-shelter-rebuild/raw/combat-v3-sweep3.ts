// Combat v3 sweep with the fixed controller (exact key timing, 1/60 s frames). Controller behaviour, not human data.
import { play, DEFAULT_SKILL } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/tests/controller.ts';
import { begin } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/tests/helpers.ts';
import { storyConfig } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/modes.ts';
import { accuracyOf, effectivePace } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/battle.ts';
type C = 'miso' | 'rattle' | 'moth' | 'devil';
const mean = (xs: number[]) => xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : NaN;
const f = (n: number, d = 1) => Number.isFinite(n) ? n.toFixed(d) : '-';
export function one(chapter: C, wpm: number, acc: number, seed: number, pick: 'strong' | 'medium' | 'short', reaction = 0.6, tactical = true) {
  const seen = new Set<number>();
  const m = { landed: 0, launched: 0, stagger: 0, phases: 0, clash: 0, paceSamples: [] as number[], finalFailed: 0 };
  let next = 10;
  const r = play(begin(storyConfig(chapter, seed * 31), { hints: false }), { ...DEFAULT_SKILL, wpm, accuracy: acc, seed, pick, reaction, tactical }, 600, 1 / 60, (b, t) => {
    for (const e of b.events) {
      if (seen.has(e.id)) continue; seen.add(e.id);
      if (e.kind === 'launch' && e.side === 'b' && e.amount && e.amount > 6) m.launched += e.amount;
      if (e.kind === 'impact' && e.side === 'b') m.landed += e.amount ?? 0;
      if (e.kind === 'stagger') m.stagger++;
      if (e.kind === 'phase') m.phases++;
      if (e.kind === 'counter') m.clash++;
      if (e.kind === 'final-failed') m.finalFailed++;
    }
    if (t >= next && b.phase === 'playing') { next += 10; m.paceSamples.push(effectivePace(b, 'a').wpm); }
  });
  const b = r.battle;
  return { won: b.phase === 'won', secs: r.seconds, acc: accuracyOf(b, 'a'), spirit: b.sides.a.spirit, boss: b.sides.b.spirit, m };
}
if (process.argv[2]) {
  const chapter = process.argv[2] as C;
  const n = Number(process.argv[3] ?? 8);
  const wpms = (process.argv[4] ?? '45,60,61,75,90,120').split(',').map(Number);
  const accs = (process.argv[5] ?? '0.95,0.97,0.98,0.99').split(',').map(Number);
  const picks = (process.argv[6] ?? 'strong').split(',') as ('strong' | 'medium' | 'short')[];
  console.log(`chapter ${chapter} seeds ${n} (controller: reaction 0.6 s, tactical counters, ultimate on, heal below 45, exact key timing, frame 1/60 s)`);
  console.log('pick   wpm  acc  | wins | mean s (wins) | mean s (all) | effective pace (median of 10 s samples) | rival dmg launched/landed | counters | staggers | phases | final failed | end Spirit you/rival');
  for (const pick of picks) for (const wpm of wpms) for (const acc of accs) {
    const rs = Array.from({ length: n }, (_, i) => one(chapter, wpm, acc, i + 1, pick));
    const w = rs.filter(r => r.won);
    const pace = rs.flatMap(r => r.m.paceSamples).sort((a, b) => a - b);
    const med = pace.length ? pace[Math.floor(pace.length / 2)] as number : NaN;
    console.log(`${pick.padEnd(6)} ${String(wpm).padStart(3)} ${acc.toFixed(2)} | ${w.length}/${n} | ${f(mean(w.map(r => r.secs)), 0)} | ${f(mean(rs.map(r => r.secs)), 0)} | ${f(med)} | ${f(mean(rs.map(r => r.m.launched)), 0)}/${f(mean(rs.map(r => r.m.landed)), 0)} | ${f(mean(rs.map(r => r.m.clash)))} | ${f(mean(rs.map(r => r.m.stagger)))} | ${f(mean(rs.map(r => r.m.phases)))} | ${f(mean(rs.map(r => r.m.finalFailed)))} | ${f(mean(rs.map(r => r.spirit)), 0)}/${f(mean(rs.map(r => r.boss)), 0)}`);
  }
}
