// Combat v3 Devil sweep (controller behaviour, not human data). Outcome classes: WON, DEAD, CENSORED (600 s, alive).
import { play, DEFAULT_SKILL } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/tests/controller.ts';
import { begin } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/tests/helpers.ts';
import { storyConfig } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/modes.ts';
import { accuracyOf, effectivePace } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/src/shared/engine/battle.ts';
const mean = (xs: number[]) => xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : NaN;
const f = (n: number, d = 1) => Number.isFinite(n) ? n.toFixed(d) : '-';
const STRATS = {
  strong: { pick: 'strong' as const, healBelow: 45 },
  medium: { pick: 'medium' as const, healBelow: 45 },
  counter: { pick: 'short' as const, healBelow: 60 },  // fast counter-or-ward: shortest attacks, wards below 60 Spirit
};
function one(wpm: number, acc: number, seed: number, strat: keyof typeof STRATS) {
  const seen = new Set<number>();
  const m = { dealt: 0, landed: 0, casts: 0, rivalLaunch: 0, counters: 0, rivalCancelled: 0, soulfire: 0, windup: 0, recovery: 0, stagger: 0, playTime: 0, pace: [] as number[] };
  let last = 0; let next = 10;
  const r = play(begin(storyConfig('devil', seed * 31), { hints: false }), { ...DEFAULT_SKILL, wpm, accuracy: acc, seed, ...STRATS[strat] }, 600, 1 / 60, (b, t) => {
    const dt = t - last; last = t;
    for (const e of b.events) {
      if (seen.has(e.id)) continue; seen.add(e.id);
      if (e.kind === 'impact' && e.side === 'a') m.dealt += e.amount ?? 0;
      if (e.kind === 'impact' && e.side === 'b') m.landed += e.amount ?? 0;
      if (e.kind === 'launch' && e.side === 'a' && e.cardId && e.cardId !== 'final-seal') m.casts++;
      if (e.kind === 'launch' && e.side === 'b') m.rivalLaunch++;
      if (e.kind === 'counter') m.counters++;
      if (e.kind === 'stagger') m.rivalCancelled++;
      if (e.kind === 'ultimate' && e.side === 'a' && /^SOULFIRE/.test(e.text)) m.soulfire++;
    }
    if (b.phase !== 'playing') return;
    m.playTime += dt;
    const st = b.sides.b.bot;
    if (st && !b.sides.b.wardBroken) { if (st.stagger > 0) m.stagger += dt; else if (st.step === 'windup') m.windup += dt; else m.recovery += dt; }
    if (t >= next) { next += 10; m.pace.push(effectivePace(b, 'a').wpm); }
  });
  const b = r.battle;
  const cls = b.phase === 'won' ? 'WON' : b.phase === 'lost' ? 'DEAD' : 'CENSORED';
  return { cls, secs: r.seconds, acc: accuracyOf(b, 'a'), chars: b.sides.b.bot?.chars ?? 0, m };
}
const wpms = (process.argv[2] ?? '60,61,90,120').split(',').map(Number);
const acc = Number(process.argv[3] ?? 0.98);
const n = Number(process.argv[4] ?? 16);
console.log(`Devil, key accuracy ${acc}, ${n} seeds per cell, reaction 0.6 s, tactical counters on, ultimate on, exact key timing, 1/60 s frames`);
console.log('strategy wpm | WON DEAD CENSORED | mean s won/dead | eff. pace median | your dps dealt | rival dps landed | casts | rival launches | counters | rival packets cancelled (stagger) | Soulfire | rival chars/s while typing | rival time windup/recovery/stagger % | final accuracy');
for (const strat of Object.keys(STRATS) as (keyof typeof STRATS)[]) for (const wpm of wpms) {
  const rs = Array.from({ length: n }, (_, i) => one(wpm, acc, i + 1, strat));
  const c = (k: string) => rs.filter(r => r.cls === k).length;
  const pace = rs.flatMap(r => r.m.pace).sort((a, b) => a - b);
  const med = pace.length ? pace[Math.floor(pace.length / 2)] as number : NaN;
  const tot = (k: 'windup' | 'recovery' | 'stagger') => mean(rs.map(r => r.m[k]));
  const all = tot('windup') + tot('recovery') + tot('stagger');
  console.log(`${strat.padEnd(7)} ${String(wpm).padStart(3)} | ${c('WON')} ${c('DEAD')} ${c('CENSORED')} | ${f(mean(rs.filter(r => r.cls === 'WON').map(r => r.secs)), 0)}/${f(mean(rs.filter(r => r.cls === 'DEAD').map(r => r.secs)), 0)} | ${f(med)} | ${f(mean(rs.map(r => r.m.dealt / r.m.playTime)), 2)} | ${f(mean(rs.map(r => r.m.landed / r.m.playTime)), 2)} | ${f(mean(rs.map(r => r.m.casts)))} | ${f(mean(rs.map(r => r.m.rivalLaunch)))} | ${f(mean(rs.map(r => r.m.counters)))} | ${f(mean(rs.map(r => r.m.rivalCancelled)))} | ${f(mean(rs.map(r => r.m.soulfire)))} | ${f(mean(rs.map(r => r.chars / Math.max(1e-9, r.m.windup))), 2)} | ${f(100 * tot('windup') / all, 0)}/${f(100 * tot('recovery') / all, 0)}/${f(100 * tot('stagger') / all, 0)} | ${f(mean(rs.map(r => r.acc)))}`);
}
