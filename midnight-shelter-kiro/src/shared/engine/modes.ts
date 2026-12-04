import { BOSS_PLANS, CHAPTER_BALANCE, BALANCE, ULTIMATES } from './balance.ts';
import type { BossPlan, ChapterId, Config, CurseKind, OpeningAttack, ScriptItem, Side } from './types.ts';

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

/**
 * v7 guided tutorial, data-driven (the flow and the UI read the length from this list; no hard-coded count). Every step
 * is the real engine in the nonfatal training mode. 'curse' is the ink curse (kept as the v1 id); 'boss' explains the
 * real phase change and a rival's named strongest move, with a quiet rival.
 * v7 batch 3: 'boss' is real practice: a slow echo of Grinwick whose first phase change (at 70 % Spirit) shows the
 * real power-up and unlocks the real Curtain Call (14 damage and an ink curse), still nonfatal.
 */
export type TrainingStep = 'cast' | 'typo' | 'heal' | 'long' | 'counter' | 'curse' | 'curse-bones' | 'curse-swarm' | 'curse-mirror' | 'curse-storm'
  | 'memory' | 'final' | 'ultimate' | 'boss';
export const TRAINING_STEPS: readonly TrainingStep[] = ['cast', 'typo', 'heal', 'long', 'counter', 'curse', 'curse-bones', 'curse-swarm', 'curse-mirror', 'curse-storm',
  'memory', 'final', 'ultimate', 'boss'];

const CURSE_OF: Partial<Record<TrainingStep, CurseKind>> = { curse: 'ink', 'curse-bones': 'bones', 'curse-swarm': 'swarm', 'curse-mirror': 'mirror', 'curse-storm': 'storm' };

/** v7 boss lesson: two phases, one plain move, the real Curtain Call rule. No typing errors (no `errorEvery`). */
export const TRAINING_BOSS_PLAN: BossPlan = {
  moves: { strike: { id: 'strike', name: 'Practice Jab', kind: 'damage', chars: 10, damage: 4, recovery: 1.5 } },
  phases: [
    { id: 'rehearsal', name: 'Rehearsal', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: ['strike'] },
    { id: 'encore', name: 'Encore', fromSpiritPct: 70, tempo: 1, recoveryScale: 1, pattern: ['strike'] },
  ],
  staggerSeconds: 1, staggerCap: 2, defenceTempo: 0.5, fallback: 'strike', ultimate: ULTIMATES.miso,
};

/** Training Hall: the same engine, but nonfatal and with a quiet rival. Never used for Story or Practice. */
export function trainingConfig(step: TrainingStep, seed: number, playerName = 'The Wayfarer'): Config {
  const { boss: _boss, ...plain } = base('miso', seed, playerName);
  void _boss;
  const cfg: Config = { ...plain, mode: 'training', nonfatal: true, hints: false, gate: 0, peekCost: 0, rivalWpm: 0, script: ['hand'], bossSpirit: BALANCE.maxSpirit };
  const curse = CURSE_OF[step];
  if (curse) return { ...cfg, curses: [curse], opening: [{ kind: 'curse', curse } as OpeningAttack] };
  switch (step) {
    case 'typo': return { ...cfg, rivalWpm: 12, castWords: 6, rivalDamage: 3, attackPlan: ['damage'] };
    case 'boss': return { ...cfg, rivalWpm: 30, bossSpirit: 40, boss: TRAINING_BOSS_PLAN };
    case 'heal': return { ...cfg, startSpirit: 60 };
    // A slow, steady rival: a small spell every few seconds, so the player can time a clash.
    case 'counter': return { ...cfg, rivalWpm: 20, castWords: 2, rivalDamage: 3, attackPlan: ['damage'] };
    case 'memory': return { ...cfg, script: ['memory'] };
    // A rival with almost no Spirit: the first finished spell breaks its ward and opens the final seal.
    case 'final': return { ...cfg, bossSpirit: 6, rivalBreakable: true };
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
