// Every number the rules depend on. Values from the requirements; new choices are explained here.
import type { ChapterId } from '../../content/index.ts';
import type { BossMove, BossPlan, EnemyUltimateRule } from './types.ts';

export const BALANCE = {
  maxSpirit: 100,
  /** Seconds for a packet to cross the whole lane. */
  laneSeconds: 2.8,
  /** Rival attack pressure (in words) added by every wrong player input. */
  assistWords: 0.4,
  /** Duel: ultimate charge the opponent gains for each wrong input (no virtual rival in a duel). */
  duelAssistCharge: 4,
  /** Seconds the typist (and a hit actor) shows the panic portrait, in active time. */
  panicSeconds: 1.0,
  /** Base damage by star rating (1..5) for damage cards. */
  starPower: [6, 12, 20, 32, 48] as readonly number[],
  wardHeal: 8,
  ultimate: { cost: 100, damage: 25, /** Equals the prepared ultimate clip (v4 manifest, 3.0 s). */ cutinSeconds: 3.0, gainDamageCast: 12, gainWardCast: 10, gainCurseBroken: 20 },
  /** Safe stop before any curse or jinx becomes active. */
  telegraphSeconds: 1.0,
  /** After a curse or jinx resolves, the rival will not launch another for this long. */
  graceSeconds: 3,
  memory: { firstRevealSeconds: 3, peekRevealSeconds: 2, peekCostStory: 4 },
  /** A jinx cannot rewrite a memory word or the final seal; it deals at most this much instead. */
  jinxResistDamage: 4,
  /** Wrong characters that can be pending at once; extra input is ignored (and not charged). */
  maxWrong: 8,
  /**
   * Strength of packets that carry no Spirit damage. In a clash every packet loses the smaller of the two
   * strengths, so a curse, a jinx or a final seal is countered by a spell of equal or greater strength.
   * The final seal is deliberately fragile so it has to be cast when the lane is clear.
   */
  statusStrength: { curse: 6, jinx: 6, finisher: 5 },
  /** A completed memory word launches a packet of this damage and charges the ultimate. */
  memoryDamage: 12,
  memoryCharge: 10,
  /** Wrong input during a defence costs this much Spirit (normal typos use the chapter value). */
  curseTypoDamage: 1,
  subStepSeconds: 0.05,
  /** One step() call never advances more than this, so a backgrounded tab cannot skip a battle. */
  maxDtPerCall: 1,
  maxEvents: 24,
  maxPackets: 32,
  /** Practice rival pace bounds. */
  practiceWpm: { min: 10, max: 150 },
  /** Ultimate charge for training steps etc. */
  characterWord: 5,
} as const;

export type AttackSlot = 'damage' | 'curse' | 'jinx';

export interface ChapterBalance {
  /** Rival virtual speed in five-character words per minute (the real number, not a display value). */
  wpm: number;
  /** v5: always 0. The final seal accuracy requirement was removed; field kept for compatibility. */
  gate: number;
  typoDamage: number;
  curseFail: number;
  /** Seconds of an active defence challenge. */
  curseSeconds: number;
  /** Rival words of progress between launches. */
  castWords: number;
  /** Damage of a normal rival packet. */
  rivalDamage: number;
  /** Rival Spirit. A rebuild choice: bosses get more Spirit as the chapters get harder. */
  bossSpirit: number;
  /** Stars allowed for the strong slot of a hand. */
  highStars: readonly number[];
  attackPlan: readonly AttackSlot[];
  curses: readonly ('ink' | 'bones' | 'swarm' | 'mirror' | 'storm')[];
}

// Pace/typo/curse numbers are the requirement values (the 90/94/97/97 seal gate was removed in v5). Cadence, damage, windows and plans are new
// rebuild choices (tuned with the software-controller simulations in tests/simulation.test.ts).
export const CHAPTER_BALANCE: Record<ChapterId, ChapterBalance> = {
  miso: { wpm: 32, gate: 0, typoDamage: 1, curseFail: 6, curseSeconds: 10, castWords: 5, rivalDamage: 8, bossSpirit: 60, highStars: [3, 4],
    attackPlan: ['damage', 'damage', 'curse', 'damage', 'damage', 'curse'], curses: ['ink', 'bones'] },
  rattle: { wpm: 40, gate: 0, typoDamage: 2, curseFail: 8, curseSeconds: 9, castWords: 5, rivalDamage: 10, bossSpirit: 90, highStars: [3, 4, 5],
    attackPlan: ['damage', 'curse', 'damage', 'damage', 'curse', 'damage'], curses: ['ink', 'bones', 'swarm', 'mirror'] },
  moth: { wpm: 48, gate: 0, typoDamage: 2, curseFail: 10, curseSeconds: 8, castWords: 4, rivalDamage: 12, bossSpirit: 130, highStars: [4, 5],
    attackPlan: ['damage', 'curse', 'jinx', 'damage', 'curse', 'damage', 'jinx'], curses: ['mirror', 'swarm', 'storm', 'ink', 'bones'] },
  devil: { wpm: 120, gate: 0, typoDamage: 2, curseFail: 12, curseSeconds: 7, castWords: 5, rivalDamage: 12, bossSpirit: 220, highStars: [4, 5],
    attackPlan: ['damage', 'jinx', 'curse', 'damage', 'curse', 'jinx', 'damage', 'curse'], curses: ['bones', 'storm', 'swarm', 'mirror', 'ink'] },
};

// ---------------------------------------------------------------- combat v3: rival moves and phases
// Each move's windup is typed at the rival's real pace (rivalWpm x 5 characters a minute), so "120 WPM" is the
// same unit as the player's pace. Damage per windup character is about 0.6 to 0.7 for every rival; harder
// rivals are harder because they type faster, recover less and escalate by phase, not because they have more
// Spirit. Values are a tuning start (see evidence/midnight-shelter-rebuild/combat-v3-engine.md).

const mv = (id: string, name: string, kind: BossMove['kind'], chars: number, damage: number, recovery: number, volley?: number, volleyGap?: number): BossMove =>
  ({ id, name, kind, chars, damage, recovery, ...(volley ? { volley, volleyGap: volleyGap ?? 0.5 } : {}) });

const STATUS = 6;
// v7 enemy ultimates and rival typing errors (see .kiro/specs/midnight-shelter-rebuild/v7-addendum.md, batch 3).
/** Rival charge needed (and consumed) for its ultimate; the first phase change fills it. */
export const ENEMY_ULT_COST = 100;
/** Hit film length the `ult-hit` hold counts down (158 frames at 24 fps, the delivered v7 films). */
export const ENEMY_ULT_FILM_SECONDS = 158 / 24;
export const ULTIMATES: Record<ChapterId, EnemyUltimateRule> = {
  miso: { id: 'curtain-call', name: 'Curtain Call', chars: 24, damage: 14, recovery: 2.0, effect: 'ink', chargePerCast: 20 },
  rattle: { id: 'last-bell', name: 'Last Bell', chars: 28, damage: 20, recovery: 2.0, effect: 'siphon', chargePerCast: 20 },
  moth: { id: 'mourning-choir', name: 'Mourning Choir', chars: 32, damage: 16, recovery: 1.8, effect: 'jinx', chargePerCast: 20 },
  devil: { id: 'contract-eclipse', name: 'Contract Eclipse', chars: 40, damage: 18, recovery: 1.5, effect: 'drain', drain: 50, chargePerCast: 20 },
};
/** Mean windup characters between a rival's own typing errors (harder rivals are more accurate). */
export const ERROR_EVERY: Record<ChapterId, number> = { miso: 70, rattle: 90, moth: 120, devil: 180 };
export const BOSS_PLANS: Record<ChapterId, BossPlan> = {
  miso: {
    moves: {
      pie: mv('pie', 'Custard Pie', 'damage', 12, 8, 1.0),
      giggle: mv('giggle', 'Giggling Hex', 'curse', 12, STATUS, 1.2),
      bigtop: mv('bigtop', 'Big Top Slam', 'damage', 24, 14, 1.4),
    },
    phases: [
      { id: 'act-1', name: 'The Show', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: ['pie', 'pie', 'giggle', 'pie', 'bigtop', 'giggle'] },
      { id: 'act-2', name: 'Encore', fromSpiritPct: 50, tempo: 1.1, recoveryScale: 0.85, pattern: ['pie', 'bigtop', 'giggle', 'pie', 'pie', 'giggle'] },
    ],
    staggerSeconds: 1.2, staggerCap: 2, defenceTempo: 0.5, fallback: 'pie', ultimate: ULTIMATES.miso, errorEvery: ERROR_EVERY.miso,
  },
  rattle: {
    moves: {
      shovel: mv('shovel', 'Grave Shovel', 'damage', 16, 10, 1.0),
      dirge: mv('dirge', 'Dirge', 'curse', 14, STATUS, 1.0),
      casket: mv('casket', 'Casket Lid', 'damage', 30, 18, 1.4),
    },
    phases: [
      { id: 'procession', name: 'Procession', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: ['shovel', 'dirge', 'shovel', 'shovel', 'casket', 'dirge'] },
      { id: 'burial', name: 'Burial', fromSpiritPct: 50, tempo: 1.1, recoveryScale: 0.8, pattern: ['shovel', 'casket', 'dirge', 'shovel', 'casket', 'dirge'] },
    ],
    staggerSeconds: 1.0, staggerCap: 2, defenceTempo: 0.5, fallback: 'shovel', ultimate: ULTIMATES.rattle, errorEvery: ERROR_EVERY.rattle,
  },
  moth: {
    moves: {
      veil: mv('veil', 'Veil Lash', 'damage', 18, 12, 0.9),
      swarm: mv('swarm', 'Moth Swarm', 'curse', 14, STATUS, 0.9),
      whisper: mv('whisper', 'Whisper', 'jinx', 14, STATUS, 0.9),
      shroud: mv('shroud', 'Shroud', 'damage', 30, 20, 1.2),
    },
    phases: [
      { id: 'mourning', name: 'Mourning', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: ['veil', 'swarm', 'whisper', 'veil', 'shroud', 'swarm', 'veil'] },
      { id: 'grief', name: 'Grief', fromSpiritPct: 45, tempo: 1.1, recoveryScale: 0.75, pattern: ['veil', 'shroud', 'whisper', 'veil', 'swarm', 'shroud'] },
    ],
    staggerSeconds: 1.0, staggerCap: 1.8, defenceTempo: 0.5, fallback: 'veil', ultimate: ULTIMATES.moth, errorEvery: ERROR_EVERY.moth,
  },
  devil: {
    moves: {
      brand: mv('brand', 'Brand', 'damage', 18, 12, 0.5),
      hex: mv('hex', 'Hex', 'curse', 14, STATUS, 0.6),
      jinx: mv('jinx', 'Silver Tongue', 'jinx', 14, STATUS, 0.6),
      hellfire: mv('hellfire', 'Hellfire', 'damage', 34, 22, 0.9),
      volley: mv('volley', 'Twin Brand', 'damage', 24, 10, 0.6, 2, 0.5),
    },
    phases: [
      { id: 'contract', name: 'The Contract', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: ['brand', 'brand', 'hex', 'brand', 'hellfire', 'brand', 'jinx'] },
      { id: 'inferno', name: 'Inferno', fromSpiritPct: 60, tempo: 1, recoveryScale: 0.7, pattern: ['brand', 'hellfire', 'hex', 'volley', 'brand', 'jinx'] },
      { id: 'last-rite', name: 'Last Rite', fromSpiritPct: 30, tempo: 1.15, recoveryScale: 0.5, pattern: ['volley', 'brand', 'hellfire', 'hex', 'volley', 'jinx'] },
    ],
    staggerSeconds: 0.8, staggerCap: 1.5, defenceTempo: 0.6, fallback: 'brand', ultimate: ULTIMATES.devil, errorEvery: ERROR_EVERY.devil,
  },
};

/** Rival typing rate in characters per second (standard five-character words). */
export const charsPerSecond = (wpm: number): number => (Math.max(0, wpm) * BALANCE.characterWord) / 60;

/** Damage per second of one phase if nothing is countered and every status move is counted as no damage. */
export function unopposedDps(plan: BossPlan, wpm: number, phaseIndex: number): number {
  const ph = plan.phases[phaseIndex];
  const rate = charsPerSecond(wpm) * (ph?.tempo ?? 1);
  if (!ph || rate <= 0) return 0;
  let dmg = 0;
  let secs = 0;
  for (const id of ph.pattern) {
    const m = plan.moves[id];
    if (!m) continue;
    const n = m.volley ?? 1;
    if (m.kind === 'damage') dmg += m.damage * n;
    secs += m.chars / rate + m.recovery * ph.recoveryScale + (n - 1) * (m.volleyGap ?? 0);
  }
  return secs > 0 ? dmg / secs : 0;
}
