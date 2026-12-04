import { BOSS_PLANS, CHAPTER_BALANCE, BALANCE } from './balance.ts';
import type { ChapterId, Config, CurseKind, OpeningAttack, ScriptItem, Side } from './types.ts';

const STORY_SCRIPT: readonly ScriptItem[] = ['hand', 'hand', 'memory', 'hand', 'hand'];
const DEFAULT_NAMES: Record<ChapterId, string> = { miso: 'Grinwick', rattle: 'The Pallbearer', moth: 'The Black Veil', devil: 'The Devil' };

function base(chapter: ChapterId, seed: number, playerName: string): Config {
  const c = CHAPTER_BALANCE[chapter];
  return {
    mode: 'story', chapter, seed, names: { a: playerName, b: DEFAULT_NAMES[chapter] }, rival: 'bot', rivalWpm: c.wpm,
    gate: c.gate, typoDamage: c.typoDamage, curseFail: c.curseFail, curseSeconds: c.curseSeconds, castWords: c.castWords,
    rivalDamage: c.rivalDamage, bossSpirit: c.bossSpirit, highStars: c.highStars, attackPlan: c.attackPlan, curses: c.curses, script: STORY_SCRIPT,
    nonfatal: false, peekCost: BALANCE.memory.peekCostStory, hints: true, duel: false, pausable: true,
    startSpirit: BALANCE.maxSpirit, startCharge: 0, opening: [], boss: BOSS_PLANS[chapter],
  };
}

/** Story: real rival pace, no overall timer, no seal accuracy gate (v5). */
export function storyConfig(chapter: ChapterId, seed: number, playerName = 'The Wayfarer'): Config {
  return base(chapter, seed, playerName);
}

/** Practice: any boss, pace 10-150 WPM, real damage and defeat, no accuracy gate, free peeks. */
export function practiceConfig(chapter: ChapterId, seed: number, wpm: number, playerName = 'The Wayfarer'): Config {
  return { ...base(chapter, seed, playerName), mode: 'practice', rivalWpm: wpm, gate: 0, peekCost: 0 };
}

export type TrainingStep = 'cast' | 'typo' | 'heal' | 'curse' | 'memory' | 'ultimate';
export const TRAINING_STEPS: readonly TrainingStep[] = ['cast', 'typo', 'heal', 'curse', 'memory', 'ultimate'];

/** Training Hall: the same engine, but nonfatal and with a quiet rival. Never used for Story or Practice. */
export function trainingConfig(step: TrainingStep, seed: number, playerName = 'The Wayfarer'): Config {
  const { boss: _boss, ...plain } = base('miso', seed, playerName);
  void _boss;
  const cfg: Config = { ...plain, mode: 'training', nonfatal: true, hints: false, gate: 0, peekCost: 0, rivalWpm: 0, script: ['hand'], bossSpirit: BALANCE.maxSpirit };
  const opening: OpeningAttack[] = [];
  switch (step) {
    case 'typo': return { ...cfg, rivalWpm: 12, castWords: 6, rivalDamage: 3, attackPlan: ['damage'] };
    case 'heal': return { ...cfg, startSpirit: 60 };
    case 'curse': opening.push({ kind: 'curse', curse: 'ink' as CurseKind }); return { ...cfg, opening };
    case 'memory': return { ...cfg, script: ['memory'] };
    case 'ultimate': return { ...cfg, startCharge: BALANCE.ultimate.cost };
    default: return cfg;
  }
}

/** Duel: two humans, shared rules, no seal accuracy gate (v5), no virtual rival. */
export function duelConfig(seed: number, names: Record<Side, string>): Config {
  const { boss: _boss, ...plain } = base('devil', seed, names.a);
  void _boss;
  return {
    ...plain, mode: 'duel', names, rival: 'human', rivalWpm: 0, gate: 0, typoDamage: 2, curseFail: 8,
    curseSeconds: 9, castWords: 6, rivalDamage: 0, bossSpirit: BALANCE.maxSpirit, highStars: [3, 4, 5], attackPlan: ['damage'], curses: ['ink', 'bones', 'swarm', 'mirror', 'storm'],
    script: ['hand'], nonfatal: false, peekCost: 0, hints: false, duel: true, pausable: false,
  };
}
