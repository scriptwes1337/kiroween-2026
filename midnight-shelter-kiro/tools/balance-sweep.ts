// Balance sweep with the SOFTWARE CONTROLLER (tests/controller.ts). Prints how often a controller of each speed
// wins or loses a chapter over eight fixed seeds. This describes the engine's balance, not human ability.
// Usage: node --experimental-strip-types tools/balance-sweep.ts <miso|rattle|moth|devil> [overrides-json] [wpm,wpm,...]
// Example: node --experimental-strip-types tools/balance-sweep.ts devil '{"bossSpirit":200}' 40,60,90,120
import { storyConfig } from '../src/shared/engine/modes.ts';
import type { ChapterId, Config } from '../src/shared/engine/types.ts';
import { DEFAULT_SKILL, play } from '../tests/controller.ts';
import { begin } from '../tests/helpers.ts';

const chapter = (process.argv[2] ?? 'miso') as ChapterId;
const overrides = JSON.parse(process.argv[3] ?? '{}') as Partial<Config>;
const speeds = (process.argv[4] ?? '10,20,40,60,90,120').split(',').map(Number);
const accuracy = Number(process.env.ACC ?? 0.99);
const N = 8;

for (const wpm of speeds) {
  let wins = 0, losses = 0, seconds = 0;
  for (let seed = 1; seed <= N; seed++) {
    const cfg: Config = { ...storyConfig(chapter, seed * 31), ...overrides };
    const r = play(begin(cfg, { hints: true }), { ...DEFAULT_SKILL, wpm, accuracy, seed }, 400, 0.025);
    if (r.battle.phase === 'won') { wins++; seconds += r.seconds; } else if (r.battle.phase === 'lost') losses++;
  }
  console.log(`${chapter} ${JSON.stringify(overrides)} controller ${wpm} WPM accuracy ${accuracy}: won ${wins}/${N}, lost ${losses}/${N}, mean win time ${wins ? Math.round(seconds / wins) + 's' : '-'}`);
}
