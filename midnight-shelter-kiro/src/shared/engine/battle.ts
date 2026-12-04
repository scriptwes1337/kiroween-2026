// Pure battle core shared by Story, Practice, Training and server-authoritative Duels.
// No DOM, no timers, no Date, no Math.random. The only clock is the `dt` passed to step();
// the only randomness is the seeded state stored in the battle.
import { chapterById } from '../../content/index.ts';
import type { SpellCard } from '../../content/index.ts';
import { nextRandom, seedToState } from '../rng.ts';
import { BALANCE, ENEMY_ULT_COST, ENEMY_ULT_FILM_SECONDS, charsPerSecond } from './balance.ts';
import { createCurse, resolveCurseKey, CURSE_KINDS } from './curses.ts';
import { isProtected, jinxReplacement, jinxTarget, rewriteUnfinished } from './jinx.ts';
import { advanceLane } from './lane.ts';
import { drawMemoryWord, MEMORY_HISTORY, memoryExposure } from './memory.ts';
import { drawHand } from './spells.ts';
import { accuracy, typeKey } from './typing.ts';
import { other } from './types.ts';
import type { Battle, BossMove, BossPlan, BotState, Config, CurseKind, EnemyUltimateRule, EventKind, GameEvent, Intent, Packet, PacketKind, Side, SideState, Task } from './types.ts';

// ---------------------------------------------------------------- creation

function newSide(control: 'human' | 'bot', spirit: number, charge: number, ready: boolean): SideState {
  return {
    control, spirit, charge, stage: 'done', task: null, hand: [], handRound: 0, previousHandIds: [], scriptIndex: 0,
    ledger: { attempts: 0, correct: 0, mistakes: 0, words: 0 }, panicLeft: 0, curse: null, jinx: null, jinxQueued: false,
    jinxNote: null, grace: 0, memory: null, pressure: 0, nextCastAt: 0, planIndex: 0, completedCasts: 0, wardBroken: false,
    ready, activeSeconds: 0, bot: null, sealPacketId: null, pace: { hits: [], misses: [] },
  };
}

/** Creates a battle in the `briefing` phase. Nothing runs until both humans send `confirm`. */
export function createBattle(config: Config, hintsSeen: readonly string[] = []): Battle {
  const cfg: Config = { ...config };
  const wpm = Number.isFinite(cfg.rivalWpm) ? cfg.rivalWpm : 0;
  if (cfg.mode === 'practice') cfg.rivalWpm = Math.min(BALANCE.practiceWpm.max, Math.max(BALANCE.practiceWpm.min, Math.round(wpm)));
  else cfg.rivalWpm = Math.max(0, wpm);
  const b: Battle = {
    config: cfg, time: 0, phase: 'briefing', resumePhase: null, rng: seedToState(cfg.seed ^ 0x5bd1e995),
    sides: {
      a: newSide('human', cfg.startSpirit, cfg.startCharge, false),
      b: newSide(cfg.rival === 'bot' ? 'bot' : 'human', cfg.bossSpirit, 0, cfg.rival === 'bot'),
    },
    lane: [], packetSerial: 0, events: [], eventSerial: 0, hint: null, hintsSeen: [...hintsSeen], cutin: null, result: null,
  };
  b.sides.b.nextCastAt = cfg.castWords;
  if (b.sides.b.control === 'bot') {
    const plan = planOf(cfg);
    const first = plan.phases[0]?.pattern[0] ?? plan.fallback;
    b.sides.b.bot = { phaseIndex: 0, patternIndex: 0, moveId: first, step: 'windup', progress: 0, left: 0, stagger: 0, volleyLeft: 0, volleyGapLeft: 0, chars: 0, launches: 0 };
    // v7: seeded rival typing errors (own stream, so curses and draws are unchanged). Never before the first launch.
    if (plan.errorEvery && plan.errorEvery > 0) {
      const st = b.sides.b.bot;
      st.errRng = seedToState(cfg.seed ^ 0x2545f491);
      st.errors = 0;
      st.fixLeft = 0;
      st.errIn = (plan.moves[first]?.chars ?? 0) + errorInterval(plan, st);
    }
  }
  return b;
}

// ---------------------------------------------------------------- helpers (mutate a draft)

const name = (b: Battle, side: Side): string => b.config.names[side];

/** v7: characters until the rival's next typing error, from its own seeded stream (x0.75 to x1.25 of the mean). */
function errorInterval(plan: BossPlan, st: BotState): number {
  const [r, next] = nextRandom(st.errRng ?? 1);
  st.errRng = next;
  return (plan.errorEvery ?? 0) * (0.75 + 0.5 * r);
}
/** The ultimate as a windup move (typed at the rival's real pace like any other move). */
const ultMove = (u: EnemyUltimateRule): BossMove => ({ id: u.id, name: u.name, kind: 'damage', chars: u.chars, damage: u.damage, recovery: u.recovery });
/** The move the rival is winding up or recovering from (its ultimate while `ultWindup`). */
function currentMove(plan: BossPlan, st: BotState): BossMove | undefined {
  if (st.ultWindup && plan.ultimate) return ultMove(plan.ultimate);
  return plan.moves[st.moveId] ?? plan.moves[plan.fallback];
}

/** Plain words for an ultimate's extra effect (shown in the windup notice, the power-up and the hit). */
export function ultEffectText(u: EnemyUltimateRule): string {
  switch (u.effect) {
    case 'ink': return 'and an ink curse (unless you are already cursed or defending)';
    case 'siphon': return 'and it heals its caster by the Spirit it takes';
    case 'jinx': return 'and a word jinx on your current or next word (a memory ward or the final seal resists it for 4 Spirit)';
    case 'drain': return `and it drains ${u.drain ?? 0} of your Soulfire charge`;
    default: return 'and no other effect';
  }
}

type EventExtra = Partial<Pick<GameEvent, 'side' | 'target' | 'amount' | 'packetId' | 'cardId' | 'otherPacketId' | 'pos' | 'removed' | 'spell'>>;

/** v6: one 'prepare' event when a side begins a spell. Never per key, per frame or per render (callers are state transitions). */
function prepare(b: Battle, side: Side, spell: string, cardId?: string): void {
  addEvent(b, 'prepare', `${name(b, side)} prepares ${spell}.`, { side, target: other(side), spell, ...(cardId ? { cardId } : {}) });
}
function addEvent(b: Battle, kind: EventKind, text: string, extra: EventExtra = {}): void {
  b.events.push({ id: ++b.eventSerial, at: b.time, kind, text, ...extra });
  if (b.events.length > BALANCE.maxEvents) b.events.splice(0, b.events.length - BALANCE.maxEvents);
}

function rand(b: Battle): number {
  const [v, next] = nextRandom(b.rng);
  b.rng = next;
  return v;
}

function terminal(b: Battle): boolean { return b.phase === 'won' || b.phase === 'lost'; }

function lockedStage(b: Battle, side: Side): boolean {
  const st = b.sides[side].stage;
  return st === 'memory-ready' || st === 'memory-study';
}

function requestHint(b: Battle, id: string): void {
  if (!b.config.hints || b.phase !== 'playing' || b.hintsSeen.includes(id)) return;
  b.hintsSeen.push(id);
  b.hint = { id };
  b.phase = 'hint';
  addEvent(b, 'hint', `New: ${id}. Read it, then press Enter.`);
}

function makeTask(kind: Task['kind'], card: Pick<SpellCard, 'id' | 'name' | 'text' | 'stars' | 'power' | 'heal'>): Task {
  return { kind, cardId: card.id, name: card.name, text: card.text, original: card.text, typed: '', wrong: '', stars: card.stars, damage: card.power, heal: card.heal, linked: 0 };
}

interface LaunchExtra { curse?: CurseKind; finisher?: boolean; cardId?: string; stars?: number; moveId?: string; spell?: string; enemyUltimate?: boolean }
/** Puts a packet in the lane. Returns its id, or 0 when the lane is full (protected packets always launch). */
function launch(b: Battle, from: Side, kind: PacketKind, damage: number, extra: LaunchExtra = {}): number {
  const protectedPacket = kind === 'ultimate' || extra.finisher === true;
  if (b.lane.length >= BALANCE.maxPackets && !protectedPacket) return 0;
  const p: Packet = { id: ++b.packetSerial, from, kind, damage, pos: from === 'a' ? 0 : 1 };
  if (extra.curse) p.curse = extra.curse;
  if (extra.finisher) p.finisher = true;
  if (extra.cardId) p.cardId = extra.cardId;
  if (extra.stars !== undefined) p.stars = extra.stars;
  if (extra.moveId) p.moveId = extra.moveId;
  b.lane.push(p);
  const moveName = extra.enemyUltimate ? extra.spell : extra.moveId ? planOf(b.config).moves[extra.moveId]?.name : undefined;
  const label = kind === 'curse' ? `${extra.curse} curse` : kind === 'jinx' ? 'a word jinx' : extra.finisher ? 'the final seal' : extra.enemyUltimate ? `ultimate, ${damage} damage` : kind === 'ultimate' ? 'Soulfire Convergence' : `${damage} damage`;
  if (extra.enemyUltimate) p.enemyUltimate = true;
  addEvent(b, 'launch', `${name(b, from)} casts ${moveName ? `${moveName} (${label})` : label} at ${name(b, other(from))}. It lands in ${BALANCE.laneSeconds} seconds.`,
    { side: from, target: other(from), amount: damage, packetId: p.id, ...(p.cardId ? { cardId: p.cardId } : {}), ...((extra.spell ?? moveName) ? { spell: extra.spell ?? moveName } : kind === 'ultimate' ? { spell: 'Soulfire Convergence' } : {}) });
  return p.id;
}

function lose(b: Battle): void {
  const sA = b.sides.a;
  if (b.config.rival !== 'bot' || b.config.nonfatal || terminal(b) || sA.spirit > 0) return;
  if (b.ultHit) return; // v7: a lethal enemy ultimate shows its film first; closing it ends the battle (closeUltHit)
  b.phase = 'lost';
  b.result = { winner: 'b', reason: 'spirit' };
  addEvent(b, 'lost', `${name(b, 'a')} has no Spirit left.`, { side: 'b', target: 'a' });
}

/**
 * DUEL RULE (kept from before combat v3): a duel side whose OWN ward is broken (Spirit 0) may not begin, finish or
 * cast new ordinary spells, status spells or an ultimate. It may still defend a curse already on it, its packets
 * already in flight keep flying, and it casts (and recasts) the final seal once the opponent's ward is broken too.
 * Story and Practice are unaffected. A LIVING caster whose own seal is in flight is not locked (normal hand).
 */
function ordinaryLocked(b: Battle, side: Side): boolean {
  return b.config.duel && b.sides[side].wardBroken;
}

/** The moment a duel side's own ward breaks: an unfinished ordinary card fizzles; the side waits (`done`) or casts the seal if both are broken. */
function lockBrokenSide(b: Battle, side: Side): void {
  const s = b.sides[side];
  if (s.stage === 'final' || s.sealPacketId) return; // a seal being typed or flying is left alone
  const fizzled = s.task !== null;
  s.task = null;
  s.hand = [];
  s.jinx = null; // no word left to rewrite; a queued jinx stays queued
  if (fizzled) addEvent(b, 'cast', `${name(b, side)}'s unfinished spell fizzles: a broken ward cannot cast.`, { side });
  if (b.sides[other(side)].wardBroken) beginFinal(b, side);
  else s.stage = 'done';
}

function breakWard(b: Battle, side: Side): void {
  const s = b.sides[side];
  if (s.wardBroken || s.spirit > 0) return;
  s.wardBroken = true;
  addEvent(b, 'ward-break', `${name(b, side)}'s ward breaks. ${name(b, other(side))} can cast the final seal.`, { side: other(side), target: side });
  if (b.config.duel) lockBrokenSide(b, side);
  const opp = b.sides[other(side)];
  if (opp.control === 'human' && !opp.sealPacketId && (opp.stage === 'choose' || opp.stage === 'done' || opp.stage === 'memory-ready' || opp.stage === 'memory-study' || opp.stage === 'memory-hidden')) beginFinal(b, other(side));
}

/** Spirit loss with the nonfatal floor for training. Returns the Spirit actually removed. */
function hurt(b: Battle, side: Side, amount: number): number {
  const s = b.sides[side];
  const floor = b.config.nonfatal && !(side === 'b' && b.config.rivalBreakable) ? 1 : 0;
  const before = s.spirit;
  s.spirit = Math.max(floor, s.spirit - amount);
  const lost = before - s.spirit;
  if (lost > 0) s.panicLeft = BALANCE.panicSeconds;
  breakWard(b, side);
  if (side === 'a') lose(b);
  return lost;
}

/** Every wrong playable input: ledger, Spirit, panic and help for the opponent. */
function penalize(b: Battle, side: Side, damage: number, text: string): void {
  const s = b.sides[side];
  s.ledger.attempts++;
  s.ledger.mistakes++;
  s.panicLeft = BALANCE.panicSeconds;
  const opp = b.sides[other(side)];
  if (opp.control === 'bot') botAssist(b, BALANCE.assistWords * BALANCE.characterWord);
  else opp.charge = Math.min(BALANCE.ultimate.cost, opp.charge + BALANCE.duelAssistCharge);
  const lost = hurt(b, side, damage);
  addEvent(b, 'typo', text, { side, target: side, amount: lost });
}

function gainCharge(b: Battle, side: Side, amount: number): void {
  const s = b.sides[side];
  s.charge = Math.min(BALANCE.ultimate.cost, s.charge + amount);
}

// ---------------------------------------------------------------- stages

function beginHand(b: Battle, side: Side): void {
  const s = b.sides[side];
  const prev = s.hand.map(c => c.id);
  const salt = chapterById(b.config.chapter).index * 2 + (side === 'b' ? 1 : 0);
  s.hand = drawHand(b.config.seed, salt, s.handRound, b.config.highStars, prev);
  s.previousHandIds = prev;
  s.handRound++;
  s.stage = 'choose';
  s.task = null;
}

function beginFinal(b: Battle, side: Side): void {
  const s = b.sides[side];
  const seal = chapterById(b.config.chapter).finalSeal;
  s.task = makeTask('final', { id: 'final-seal', name: 'Final seal', text: seal, stars: 5, power: 0, heal: 0 });
  s.stage = 'final';
  s.hand = [];
  s.memory = null;
  addEvent(b, 'final', `${name(b, side)}: the final seal is open. Type it, then it must arrive.`, { side });
  prepare(b, side, 'Final seal', 'final-seal');
  requestHint(b, 'final');
  tryStartJinx(b, side);
}

function nextStage(b: Battle, side: Side): void {
  const s = b.sides[side];
  s.task = null;
  if (b.sides[other(side)].wardBroken && !s.sealPacketId) { beginFinal(b, side); return; }
  // A broken duel side whose seal flies has nothing else to cast: it waits.
  if (ordinaryLocked(b, side)) { s.hand = []; s.stage = 'done'; return; }
  // While the seal flies the caster keeps an ordinary hand (no memory ward, whose study would stop the world).
  if (b.sides[other(side)].wardBroken) { beginHand(b, side); return; }
  const script = b.config.script;
  const item = script[s.scriptIndex % script.length] ?? 'hand';
  s.scriptIndex++;
  if (item === 'memory' && !b.config.duel) {
    // v5: a seeded word from the rival's bank (not always the authored word), avoiding the last two used.
    const history = s.memoryHistory ?? [];
    const word = drawMemoryWord(b.config.seed + (side === 'b' ? 7919 : 0), b.config.chapter, history.length, history);
    s.memoryHistory = [...history, word].slice(-MEMORY_HISTORY);
    s.memory = { word, studyLeft: 0, peeks: 0 };
    s.task = makeTask('memory', { id: 'memory-ward', name: 'Memory ward', text: word, stars: 3, power: BALANCE.memoryDamage, heal: 0 });
    s.stage = 'memory-ready';
    s.hand = [];
    addEvent(b, 'memory', `Memory ward. Press Enter when ready. The word shows for ${memoryExposure(b.config.chapter, b.config.mode).reveal} seconds, then hides.`, { side });
    requestHint(b, 'memory');
    return;
  }
  beginHand(b, side);
}

function startGame(b: Battle): void {
  b.phase = 'playing';
  addEvent(b, 'start', `${name(b, 'a')} against ${name(b, 'b')}. Choose a spell card.`);
  for (const side of ['a', 'b'] as const) if (b.sides[side].control === 'human') nextStage(b, side);
  // v6: the rival's first windup starts with the battle.
  const bot0 = b.sides.b.bot;
  if (bot0 && b.sides.b.control === 'bot' && b.config.rivalWpm > 0) prepareMove(b, planOf(b.config), bot0);
  for (const op of b.config.opening) {
    if (op.kind === 'damage') launch(b, 'b', 'damage', op.damage);
    else if (op.kind === 'curse') launch(b, 'b', 'curse', BALANCE.statusStrength.curse, { curse: op.curse });
    else launch(b, 'b', 'jinx', BALANCE.statusStrength.jinx);
  }
}

function completeTask(b: Battle, side: Side): void {
  const s = b.sides[side];
  const task = s.task;
  if (!task) return;
  if (task.kind !== 'final' && ordinaryLocked(b, side)) { lockBrokenSide(b, side); return; } // defensive: never launches
  s.ledger.words++;
  if (task.kind === 'final') {
    // Combat v3: the seal flies as data; the caster gets an ordinary hand at once and keeps playing.
    s.sealPacketId = launch(b, side, 'damage', BALANCE.statusStrength.finisher, { finisher: true, cardId: 'final-seal', spell: 'Final seal' });
    nextStage(b, side);
    return;
  }
  launch(b, side, 'damage', task.damage, { cardId: task.cardId, stars: task.stars, spell: task.name });
  addEvent(b, 'cast', `${name(b, side)} finishes ${task.name}.`, { side });
  if (task.kind === 'memory') {
    gainCharge(b, side, BALANCE.memoryCharge);
    s.memory = null;
  } else if (task.heal > 0) {
    gainCharge(b, side, BALANCE.ultimate.gainWardCast);
    if (s.spirit > 0) {
      const healed = Math.min(task.heal, BALANCE.maxSpirit - s.spirit);
      s.spirit += healed;
      addEvent(b, 'heal', healed > 0 ? `${name(b, side)} heals ${healed} Spirit.` : `${name(b, side)} is already at full Spirit.`, { side, amount: healed });
    }
  } else {
    gainCharge(b, side, BALANCE.ultimate.gainDamageCast);
  }
  s.completedCasts++;
  if (b.config.duel) duelAttack(b, side);
  nextStage(b, side);
}

/** Duel only: every third completed cast sends a curse and every fourth a jinx at the opponent. */
function duelAttack(b: Battle, side: Side): void {
  const s = b.sides[side];
  const foe = b.sides[other(side)];
  if (foe.curse || foe.jinx || foe.jinxQueued || foe.grace > 0 || b.lane.some(p => p.from === side && (p.kind === 'curse' || p.kind === 'jinx'))) return;
  if (s.completedCasts % 4 === 0) launch(b, side, 'jinx', BALANCE.statusStrength.jinx);
  else if (s.completedCasts % 3 === 0) launch(b, side, 'curse', BALANCE.statusStrength.curse, { curse: CURSE_KINDS[(s.completedCasts / 3 - 1) % CURSE_KINDS.length] as CurseKind });
}

/** The seal must be cast again: at once if the side is choosing, otherwise right after its current task. */
function queueFinal(b: Battle, side: Side): void {
  const s = b.sides[side];
  s.sealPacketId = null;
  if (!b.sides[other(side)].wardBroken) return;
  if (s.stage === 'choose' || s.stage === 'done' || s.stage === 'seal-flight') beginFinal(b, side);
}

function finisherLost(b: Battle, owner: Side, packetId: number, why: 'countered' | 'cleared'): void {
  const s = b.sides[owner];
  if (!s.sealPacketId || s.sealPacketId !== packetId) return;
  addEvent(b, 'final-countered', `${name(b, owner)}'s final seal was ${why}. Cast it again.`, { side: owner, packetId });
  queueFinal(b, owner);
}

// ---------------------------------------------------------------- curses and jinx

function startCurse(b: Battle, side: Side, kind: CurseKind): void {
  const s = b.sides[side];
  if (s.curse) return;
  const cfg = b.config;
  const [curse, rng] = createCurse(kind, cfg.curseSeconds, b.rng);
  b.rng = rng;
  s.curse = curse;
  addEvent(b, 'curse', `${name(b, other(side))}'s ${kind} curse reaches ${name(b, side)}. Defend in 1 second.`, { side: other(side), target: side });
  requestHint(b, `curse:${kind}`);
}

function endCurse(b: Battle, side: Side): void {
  const s = b.sides[side];
  s.curse = null;
  s.grace = BALANCE.graceSeconds;
  tryStartJinx(b, side);
}

function jinxPossible(b: Battle, side: Side): boolean {
  const s = b.sides[side];
  if (!s.jinxQueued || s.curse || s.jinx || !s.task) return false;
  return s.stage === 'cast' || s.stage === 'memory-hidden' || s.stage === 'final';
}

function tryStartJinx(b: Battle, side: Side): void {
  if (!jinxPossible(b, side)) return;
  const s = b.sides[side];
  const task = s.task as Task;
  s.jinxQueued = false;
  const resisted = isProtected(task);
  let original = '';
  let replacement = '';
  let wordIndex = 0;
  if (!resisted) {
    const t = jinxTarget(task);
    original = t.original;
    wordIndex = t.wordIndex;
    const [rep, rng] = jinxReplacement(original, b.rng);
    b.rng = rng;
    replacement = rep;
  }
  s.jinx = { phase: 'telegraph', left: BALANCE.telegraphSeconds, resisted, original, replacement, wordIndex };
  addEvent(b, 'jinx', resisted
    ? `WORD JINX: ${name(b, side)}'s ${task.kind === 'final' ? 'final seal' : 'memory ward'} resists it.`
    : `WORD JINX: ${original} becomes ${replacement}. Your unfinished word will change.`, { side: other(side), target: side });
  requestHint(b, 'jinx');
}

function applyJinx(b: Battle, side: Side): void {
  const s = b.sides[side];
  const j = s.jinx;
  if (!j) return;
  s.jinx = null;
  s.grace = BALANCE.graceSeconds;
  if (j.resisted || !s.task) {
    const lost = hurt(b, side, BALANCE.jinxResistDamage);
    addEvent(b, 'jinx-resisted', `The ward resists the jinx. ${name(b, side)} loses ${lost} Spirit.`, { side: other(side), target: side, amount: lost });
    return;
  }
  s.task = rewriteUnfinished(s.task, j.wordIndex, j.replacement);
  s.jinxNote = { original: j.original, replacement: j.replacement, wordIndex: j.wordIndex };
  addEvent(b, 'jinx-applied', `${j.original} became ${j.replacement}. Keep typing.`, { side: other(side), target: side });
}

function curseKey(b: Battle, side: Side, key: string): boolean {
  const s = b.sides[side];
  const c = s.curse;
  if (!c || c.phase !== 'active') return false;
  const r = resolveCurseKey(c, key);
  if (r.result === 'ignored') return false;
  s.curse = r.curse;
  if (r.result === 'repaired') return true;
  if (r.result === 'wrong' || r.result === 'reset') {
    logPace(b, side, false);
    penalize(b, side, BALANCE.curseTypoDamage, r.result === 'reset' ? 'Wrong key. START AGAIN from the first key.' : 'Wrong key. Fix it.');
    if (r.result === 'reset') addEvent(b, 'curse-reset', 'START AGAIN. The order restarted.', { side });
    return true;
  }
  s.ledger.attempts++;
  s.ledger.correct++;
  logPace(b, side, true);
  if (r.result === 'broken') {
    addEvent(b, 'curse-broken', `${name(b, side)} breaks the ${c.kind} curse.`, { side, amount: BALANCE.ultimate.gainCurseBroken });
    gainCharge(b, side, BALANCE.ultimate.gainCurseBroken);
    endCurse(b, side);
  }
  return true;
}

// ---------------------------------------------------------------- typing

function typeInto(b: Battle, side: Side, key: string): boolean {
  const s = b.sides[side];
  const task = s.task;
  if (!task) return false;
  if (s.stage !== 'cast' && s.stage !== 'memory-hidden' && s.stage !== 'final') return false;
  if (task.kind !== 'final' && ordinaryLocked(b, side)) return false;
  const r = typeKey(task.text, { typed: task.typed, wrong: task.wrong }, key);
  if (r.result === 'ignored') return false;
  task.typed = r.buf.typed;
  task.wrong = r.buf.wrong;
  if (r.result === 'repaired') return true;
  if (r.result === 'wrong') {
    logPace(b, side, false);
    penalize(b, side, b.config.typoDamage, key === ' ' ? 'Space too early. Backspace, then finish the word.' : `Wrong key "${key}". Backspace to fix it.`);
    return true;
  }
  s.ledger.attempts++;
  s.ledger.correct++;
  logPace(b, side, true);
  if (r.complete) { completeTask(b, side); return true; }
  // A committed Space finishes a word. Only the finished card launches a spell, so the lane stays readable.
  if (key === ' ' && task.kind === 'cast') { s.ledger.words++; task.linked++; }
  return true;
}

// ---------------------------------------------------------------- lane arrival

function arrive(b: Battle, p: Packet, target: Side): void {
  if (terminal(b)) return;
  const owner = p.from;
  if (p.finisher) {
    const sender = b.sides[owner];
    if (sender.sealPacketId !== p.id) return;
    // v5: no accuracy requirement for the seal in any mode (config.gate is ignored). Its exact text still had to be
    // typed, and every wrong key on the way cost Spirit and helped the opponent.
    sender.sealPacketId = null;
    b.ultHit = null; // a seal landing in the same step wins; no enemy-ultimate film is shown
    b.phase = 'won';
    b.result = { winner: owner, reason: 'seal' };
    addEvent(b, 'won', `${name(b, owner)}'s final seal arrives. The contract breaks.`, { side: owner, target });
    return;
  }
  if (p.enemyUltimate && target === 'a') { ultimateLands(b, p); return; }
  if (p.kind === 'curse') { startCurse(b, target, p.curse ?? 'ink'); return; }
  if (p.kind === 'jinx') { b.sides[target].jinxQueued = true; tryStartJinx(b, target); return; }
  const lost = hurt(b, target, p.damage);
  addEvent(b, 'impact', lost > 0
    ? `${name(b, owner)}'s spell lands on ${name(b, target)}: -${lost} Spirit.`
    : `${name(b, owner)}'s spell reaches ${name(b, target)} and does no damage.`, { side: owner, target, amount: lost, packetId: p.id, ...(p.cardId ? { cardId: p.cardId } : {}) });
}

/**
 * v7: an enemy ultimate really arrived (with whatever strength survived the lane). Its damage and extra effect apply
 * once, here; then its hit film holds the clocks (`ult-hit`) until confirm. A lethal hit defers the loss until then.
 */
function ultimateLands(b: Battle, p: Packet): void {
  const rule = planOf(b.config).ultimate;
  const a = b.sides.a;
  const rival = b.sides.b;
  const ultName = rule?.name ?? 'Ultimate';
  b.ultHit = { moveId: p.moveId ?? '', name: ultName, left: ENEMY_ULT_FILM_SECONDS, seconds: ENEMY_ULT_FILM_SECONDS, damage: 0, effect: '', lethal: false };
  b.phase = 'ult-hit'; // set first: no hint can open on top of the film
  const lost = hurt(b, 'a', p.damage);
  let effect = '';
  switch (rule?.effect) {
    case 'ink':
      if (!a.curse && !a.jinx) { startCurse(b, 'a', 'ink'); effect = 'An ink curse takes hold.'; }
      else effect = 'You were already defending, so no ink curse.';
      break;
    case 'siphon': {
      const healed = rival.wardBroken ? 0 : Math.min(lost, b.config.bossSpirit - rival.spirit);
      rival.spirit += healed;
      effect = healed > 0 ? `${name(b, 'b')} heals ${healed} Spirit.` : `${name(b, 'b')} heals nothing.`;
      if (healed > 0) addEvent(b, 'heal', `${name(b, 'b')} heals ${healed} Spirit.`, { side: 'b', amount: healed });
      break;
    }
    case 'jinx':
      a.jinxQueued = true;
      tryStartJinx(b, 'a');
      effect = 'A word jinx is on your current or next word.';
      break;
    case 'drain': {
      const drained = Math.min(a.charge, rule.drain ?? 0);
      a.charge -= drained;
      effect = `Your Soulfire loses ${drained} charge.`;
      break;
    }
    default: break;
  }
  const lethal = a.spirit <= 0 && !b.config.nonfatal && b.config.rival === 'bot';
  b.ultHit = { ...b.ultHit, damage: lost, effect, lethal };
  addEvent(b, 'impact', `${ultName} lands on ${name(b, 'a')}: -${lost} Spirit.`, { side: 'b', target: 'a', amount: lost, packetId: p.id });
  addEvent(b, 'enemy-ultimate-hit', `${ultName} hits ${name(b, 'a')}: -${lost} Spirit. ${effect}${lethal ? ' Your Spirit is gone.' : ''}`.trim(), { side: 'b', target: 'a', amount: lost, packetId: p.id, spell: ultName });
}

/** v7: the hit film was closed (Continue/Skip). Clocks resume, or a lethal hit now ends the battle. */
function closeUltHit(b: Battle): void {
  const hit = b.ultHit;
  b.ultHit = null;
  b.phase = 'playing';
  void hit;
  lose(b); // a lethal hit (or another hit in the same step) ends the battle now; otherwise nothing happens
}

// ---------------------------------------------------------------- stepping

// ---------------------------------------------------------------- combat v3: the rival

/** The rival's plan: the chapter plan, or a single generic move built from the legacy fields (training). */
export function planOf(cfg: Config): BossPlan {
  if (cfg.boss) return cfg.boss;
  const chars = Math.max(1, cfg.castWords * BALANCE.characterWord);
  const moves: Record<string, BossMove> = {
    damage: { id: 'damage', name: 'Strike', kind: 'damage', chars, damage: cfg.rivalDamage, recovery: 0 },
    curse: { id: 'curse', name: 'Curse', kind: 'curse', chars, damage: BALANCE.statusStrength.curse, recovery: 0 },
    jinx: { id: 'jinx', name: 'Jinx', kind: 'jinx', chars, damage: BALANCE.statusStrength.jinx, recovery: 0 },
  };
  return { moves, phases: [{ id: 'main', name: 'Main', fromSpiritPct: 100, tempo: 1, recoveryScale: 1, pattern: cfg.attackPlan.length ? cfg.attackPlan : ['damage'] }], staggerSeconds: 0, staggerCap: 0, defenceTempo: 0.5, fallback: 'damage' };
}

function botRate(b: Battle, plan: BossPlan, st: BotState): number {
  const ph = plan.phases[st.phaseIndex];
  let rate = charsPerSecond(b.config.rivalWpm) * (ph?.tempo ?? 1);
  if (b.sides.a.curse?.phase === 'active') rate *= plan.defenceTempo;
  return rate;
}

/** Legacy mirror for the old HUD meter: `pressure` is the rival's typed standard words; the window to `nextCastAt` is the windup. */
function mirrorPressure(b: Battle, plan: BossPlan, st: BotState): void {
  const bot = b.sides.b;
  const move = currentMove(plan, st);
  const frac = st.step === 'windup' && move ? Math.min(1, st.progress / Math.max(1, move.chars)) : 0;
  bot.pressure = st.chars / BALANCE.characterWord;
  bot.nextCastAt = bot.pressure + b.config.castWords * (1 - frac);
}

/** v6: the rival begins a new windup (one 'prepare' per move; no effect on its pace or pattern). */
function prepareMove(b: Battle, plan: BossPlan, st: BotState): void {
  const move = currentMove(plan, st);
  if (!move || b.sides.b.wardBroken) return;
  prepare(b, 'b', move.name);
  const u = plan.ultimate;
  if (st.ultWindup && u) {
    const secs = botRate(b, plan, st) > 0 ? u.chars / botRate(b, plan, st) : 0;
    addEvent(b, 'enemy-ultimate', `${name(b, 'b')} begins ${u.name}! ${u.damage} damage ${ultEffectText(u)}, in about ${Math.round(secs)} s. Counter it with a spell of ${u.damage} or more, or clear it with Soulfire.`,
      { side: 'b', target: 'a', amount: u.damage, spell: u.name });
  }
}

function nextMove(plan: BossPlan, st: BotState, charge = 0): void {
  // v7: a full rival charge makes the ultimate the next move; the pattern position is kept for afterwards.
  if (plan.ultimate && st.ultUnlocked && charge >= ENEMY_ULT_COST) {
    st.ultWindup = true;
    st.moveId = plan.ultimate.id;
    st.step = 'windup';
    st.progress = 0;
    st.left = 0;
    return;
  }
  st.ultWindup = false;
  const ph = plan.phases[st.phaseIndex] ?? plan.phases[0];
  const pattern = ph?.pattern ?? [plan.fallback];
  st.patternIndex = (st.patternIndex + 1) % Math.max(1, pattern.length);
  st.moveId = pattern[st.patternIndex] ?? plan.fallback;
  st.step = 'windup';
  st.progress = 0;
  st.left = 0;
}

function updatePhase(b: Battle, plan: BossPlan, st: BotState): void {
  const pct = (b.sides.b.spirit / Math.max(1, b.config.bossSpirit)) * 100;
  let idx = st.phaseIndex;
  for (let i = st.phaseIndex + 1; i < plan.phases.length; i++) if (pct <= (plan.phases[i] as { fromSpiritPct: number }).fromSpiritPct) idx = i;
  if (idx === st.phaseIndex) return;
  const from = st.phaseIndex;
  st.phaseIndex = idx;
  st.patternIndex = -1; // the move being wound up finishes; the next one comes from the new pattern
  const ph = plan.phases[idx];
  addEvent(b, 'phase', `${name(b, 'b')}: ${ph?.name ?? 'a new phase'}. The attacks change.`, { side: 'b', target: 'a' });
  // v7: the first phase change unlocks the ultimate with a full charge.
  const unlocks = Boolean(plan.ultimate && !st.ultUnlocked);
  if (unlocks) { st.ultUnlocked = true; b.sides.b.charge = ENEMY_ULT_COST; }
  // v7: the power-up is explained with every clock frozen; only confirm resumes (no timer, never after the end).
  if (b.phase === 'playing') {
    b.phase = 'powerup';
    b.powerup = { from, to: idx };
    addEvent(b, 'powerup', `${name(b, 'b')} powers up: ${ph?.name ?? 'a new phase'}. Read the changes, then press Enter.`, { side: 'b', target: 'a' });
  }
}

function fireMove(b: Battle, plan: BossPlan, move: BossMove, st?: BotState): void {
  const u = plan.ultimate;
  if (u && st?.ultWindup && move.id === u.id) {
    b.sides.b.charge = Math.max(0, b.sides.b.charge - ENEMY_ULT_COST);
    launch(b, 'b', 'ultimate', u.damage, { moveId: u.id, enemyUltimate: true, spell: u.name });
    return;
  }
  if (u && st?.ultUnlocked) b.sides.b.charge = Math.min(ENEMY_ULT_COST, b.sides.b.charge + u.chargePerCast);
  const player = b.sides.a;
  const busy = player.curse || player.jinx || player.jinxQueued || player.grace > 0 || b.lane.some(p => p.from === 'b' && (p.kind === 'curse' || p.kind === 'jinx'));
  let m = move;
  if (m.kind !== 'damage' && busy) m = plan.moves[plan.fallback] ?? m; // never stack status attacks
  if (m.kind === 'curse') {
    const kinds = b.config.curses;
    launch(b, 'b', 'curse', BALANCE.statusStrength.curse, { curse: kinds[Math.floor(rand(b) * kinds.length)] ?? 'ink', moveId: m.id });
  } else if (m.kind === 'jinx') launch(b, 'b', 'jinx', BALANCE.statusStrength.jinx, { moveId: m.id });
  else launch(b, 'b', 'damage', m.damage, { moveId: m.id });
}

/** The rival types its current move's windup at its real pace, launches, recovers, and moves on to the next move. */
function botTick(b: Battle, h: number): void {
  const bot = b.sides.b;
  const st = bot.bot;
  if (!st || bot.control !== 'bot' || bot.wardBroken || b.config.rivalWpm <= 0) return;
  const plan = planOf(b.config);
  updatePhase(b, plan, st);
  if (b.phase !== 'playing') return; // a power-up froze the battle at this instant
  const ph = plan.phases[st.phaseIndex];
  let t = h;
  if (st.volleyLeft > 0) {
    st.volleyGapLeft -= h;
    if (st.volleyGapLeft <= 1e-9) {
      const m = plan.moves[st.moveId];
      if (m) fireMove(b, plan, m, st);
      st.volleyLeft--;
      st.volleyGapLeft = m?.volleyGap ?? 0.5;
    }
  }
  if (st.stagger > 0) {
    const use = Math.min(st.stagger, t);
    st.stagger -= use;
    t -= use;
  }
  if (t > 0 && st.step === 'recovery') {
    const use = Math.min(st.left, t);
    st.left -= use;
    t -= use;
    if (st.left <= 1e-9 && st.volleyLeft <= 0) { nextMove(plan, st, bot.charge); prepareMove(b, plan, st); }
  }
  // v7: correcting a typing error (one wrong key and one Backspace at the raw rate): no windup progress meanwhile.
  if (t > 1e-12 && st.step === 'windup' && (st.fixLeft ?? 0) > 0) {
    const use = Math.min(st.fixLeft ?? 0, t);
    st.fixLeft = (st.fixLeft ?? 0) - use;
    t -= use;
  }
  if (t > 1e-12 && st.step === 'windup') {
    const move = currentMove(plan, st);
    if (move) {
      const rate = botRate(b, plan, st);
      let add = rate * t;
      const need = move.chars - st.progress;
      // v7: a seeded typing error before the launch character interrupts this windup.
      if (st.errIn !== undefined && plan.errorEvery && st.errIn < need && add >= st.errIn && rate > 0) {
        const typed = Math.max(0, st.errIn);
        st.progress += typed;
        st.chars += typed;
        const spent = typed / rate;
        st.errIn = errorInterval(plan, st);
        st.errors = (st.errors ?? 0) + 1;
        st.fixLeft = Math.max(0, 2 / rate - (t - spent));
        bot.panicLeft = BALANCE.panicSeconds;
        addEvent(b, 'typo', `${name(b, 'b')} fumbles a key and fixes it.`, { side: 'b', target: 'b', amount: 0 });
        add = 0;
      } else if (st.errIn !== undefined && plan.errorEvery) {
        st.errIn -= Math.min(add, need);
      }
      if (add > 0 && add >= need) {
        st.chars += Math.max(0, need);
        st.progress = move.chars;
        fireMove(b, plan, move, st);
        st.launches++;
        st.step = 'recovery';
        st.left = move.recovery * (ph?.recoveryScale ?? 1);
        st.progress = 0;
        st.volleyLeft = (move.volley ?? 1) - 1;
        st.volleyGapLeft = move.volleyGap ?? 0.5;
      } else if (add > 0) {
        st.progress += add;
        st.chars += add;
      }
    }
  }
  mirrorPressure(b, plan, st);
}

/** A player typo helps the rival: `chars` more windup (0.4 standard words = 2 characters by default). */
function botAssist(b: Battle, chars: number): void {
  const st = b.sides.b.bot;
  if (!st || b.sides.b.wardBroken || b.config.rivalWpm <= 0) return;
  const plan = planOf(b.config);
  if (st.step === 'windup') { st.progress += chars; st.chars += chars; }
  else { const rate = botRate(b, plan, st); if (rate > 0) st.left = Math.max(0, st.left - chars / rate); st.chars += chars; }
  mirrorPressure(b, plan, st);
}

/** A countered rival packet opens a short stagger (capped, so counters cannot freeze the rival forever). */
function botStagger(b: Battle, packet: Packet): void {
  const st = b.sides.b.bot;
  if (!st || packet.from !== 'b' || !packet.moveId || b.sides.b.control !== 'bot' || b.sides.b.wardBroken) return;
  const plan = planOf(b.config);
  if (plan.staggerSeconds <= 0) return;
  const before = st.stagger;
  st.stagger = Math.min(plan.staggerCap, st.stagger + plan.staggerSeconds);
  const added = st.stagger - before;
  if (added > 1e-9) addEvent(b, 'stagger', `${name(b, 'b')} staggers. An opening of ${added.toFixed(1)} s.`, { side: 'a', target: 'b', amount: Number(added.toFixed(2)), packetId: packet.id });
}

function finishCutin(b: Battle): void {
  const c = b.cutin;
  if (!c) return;
  const side = c.side;
  const foe = other(side);
  const removed = b.lane.filter(p => p.from === foe);
  b.lane = b.lane.filter(p => p.from !== foe);
  const s = b.sides[side];
  s.curse = null;
  s.jinx = null;
  s.jinxQueued = false;
  s.grace = BALANCE.graceSeconds;
  b.cutin = null;
  b.phase = 'playing';
  for (const p of removed) if (p.finisher) finisherLost(b, foe, p.id, 'cleared');
  addEvent(b, 'ultimate', `Soulfire Convergence clears ${removed.length} incoming spell${removed.length === 1 ? '' : 's'} and any curse. The wave is launched.`, { side, target: foe });
  // v7 batch 4: the named clear comes last, so the one-line strip shows it (both events are urgent at the same instant).
  for (const p of removed) if (p.enemyUltimate) addEvent(b, 'enemy-ultimate-countered', `Soulfire clears ${planOf(b.config).ultimate?.name ?? 'the ultimate'}. It does nothing.`, { side, target: foe, packetId: p.id });
  launch(b, side, 'ultimate', BALANCE.ultimate.damage);
}

function subStep(b: Battle, h: number): void {
  if (b.phase === 'ult-hit') { if (b.ultHit) b.ultHit.left = Math.max(0, b.ultHit.left - h); return; }
  if (b.phase === 'cutin') {
    if (b.cutin) { b.cutin.left -= h; if (b.cutin.left <= 1e-9) finishCutin(b); }
    return;
  }
  if (b.phase !== 'playing') return;
  b.time += h;
  const a = b.sides.a;
  const bb = b.sides.b;
  for (const s of [a, bb]) s.panicLeft = Math.max(0, s.panicLeft - h);
  // Telegraphs: a safe stop. Only the telegraph timers move.
  let telegraph = false;
  for (const side of ['a', 'b'] as const) {
    const s = b.sides[side];
    if (s.curse?.phase === 'telegraph') {
      telegraph = true;
      s.curse.telegraphLeft -= h;
      if (s.curse.telegraphLeft <= 1e-9) { s.curse.phase = 'active'; s.curse.telegraphLeft = 0; }
    } else if (s.jinx) {
      telegraph = true;
      s.jinx.left -= h;
      if (s.jinx.left <= 1e-9) applyJinx(b, side);
    }
  }
  if (telegraph) return;
  // The memory word is on screen: the locked player is not penalised for clocks they cannot act on.
  if (a.stage === 'memory-study' && a.memory) {
    a.memory.studyLeft -= h;
    if (a.memory.studyLeft <= 1e-9) { a.memory.studyLeft = 0; a.stage = 'memory-hidden'; addEvent(b, 'memory', 'The word is hidden. Type it from memory.', { side: 'a' }); prepare(b, 'a', 'Memory ward', 'memory-ward'); }
    return;
  }
  if (!b.config.duel && a.stage === 'memory-ready') return;
  for (const side of ['a', 'b'] as const) {
    const s = b.sides[side];
    s.grace = Math.max(0, s.grace - h);
    if (s.stage === 'cast' || s.stage === 'memory-hidden' || s.stage === 'final') s.activeSeconds += h;
    const c = s.curse;
    if (c && c.phase === 'active') {
      c.timeLeft -= h;
      if (c.timeLeft <= 1e-9) {
        const lost = hurt(b, side, b.config.curseFail);
        addEvent(b, 'curse-failed', `${name(b, side)} fails the ${c.kind} curse and loses ${lost} Spirit.`, { side: other(side), target: side, amount: lost });
        endCurse(b, side);
        if (terminal(b)) return;
      }
    }
  }
  const { packets, events } = advanceLane(b.lane, h);
  b.lane = packets;
  for (const ev of events) {
    if (ev.type === 'clash') {
      const left = ev.aLeft > 0 ? `${name(b, ev.a.from)}'s spell carries on with ${ev.aLeft}.` : ev.bLeft > 0 ? `${name(b, ev.b.from)}'s spell carries on with ${ev.bLeft}.` : 'Both vanish.';
      addEvent(b, 'counter', `${name(b, ev.a.from)}'s spell and ${name(b, ev.b.from)}'s spell collide in mid-air. ${left}`,
        { side: ev.a.from, target: ev.b.from, packetId: ev.a.id, otherPacketId: ev.b.id, pos: ev.pos, removed: ev.removed, ...(ev.a.cardId ? { cardId: ev.a.cardId } : {}) });
      if (ev.aLeft <= 0 && ev.a.finisher) finisherLost(b, ev.a.from, ev.a.id, 'countered');
      if (ev.bLeft <= 0 && ev.b.finisher) finisherLost(b, ev.b.from, ev.b.id, 'countered');
      if (ev.bLeft <= 0 && ev.b.enemyUltimate) addEvent(b, 'enemy-ultimate-countered', `${name(b, ev.a.from)} counters ${planOf(b.config).ultimate?.name ?? 'the ultimate'}. It does nothing.`, { side: 'a', target: 'b', packetId: ev.b.id });
      if (ev.bLeft <= 0) botStagger(b, ev.b);
      requestHint(b, 'counter');
    } else {
      arrive(b, ev.packet, ev.target);
      if (terminal(b)) return;
    }
  }
  if (b.phase === 'playing') botTick(b, h);
  for (const side of ['a', 'b'] as const) tryStartJinx(b, side);
}

/** Advances the battle by `dt` seconds. Never more than maxDtPerCall; internally split into small sub-steps. */
export function step(b: Battle, dt: number): Battle {
  if (!Number.isFinite(dt) || dt <= 0) return b;
  if (b.phase !== 'playing' && b.phase !== 'cutin' && b.phase !== 'ult-hit') return b;
  if (b.phase === 'ult-hit' && (b.ultHit?.left ?? 0) <= 0) return b;
  const s = structuredClone(b);
  let remaining = Math.min(dt, BALANCE.maxDtPerCall);
  while (remaining > 1e-12 && (s.phase === 'playing' || s.phase === 'cutin' || s.phase === 'ult-hit')) {
    if (s.phase === 'ult-hit' && (s.ultHit?.left ?? 0) <= 0) break; // the film holds its last frame until confirm
    const h = Math.min(BALANCE.subStepSeconds, remaining);
    remaining -= h;
    subStep(s, h);
  }
  return s;
}

// ---------------------------------------------------------------- intents

/** Applies one player intent. Invalid or out-of-phase intents return the same object (a no-op). */
export function apply(b: Battle, intent: Intent): Battle {
  if (!intent || (intent.side !== 'a' && intent.side !== 'b')) return b;
  if (intent.side === 'b' && b.sides.b.control === 'bot') return b;
  if (terminal(b)) return b;
  const s = structuredClone(b);
  const changed = applyDraft(s, intent);
  return changed ? s : b;
}

function applyDraft(b: Battle, intent: Intent): boolean {
  const side = intent.side;
  const me = b.sides[side];
  switch (intent.t) {
    case 'pause':
      if (!b.config.pausable || (b.phase !== 'playing' && b.phase !== 'briefing')) return false;
      b.resumePhase = b.phase;
      b.phase = 'paused';
      addEvent(b, 'pause', 'Paused.');
      return true;
    case 'resume':
      if (b.phase !== 'paused') return false;
      b.phase = b.resumePhase ?? 'playing';
      b.resumePhase = null;
      return true;
    case 'confirm':
      return confirm(b, side);
    case 'choose': {
      if (b.phase !== 'playing' || me.stage !== 'choose' || me.curse || me.jinx || ordinaryLocked(b, side)) return false;
      const card = me.hand[intent.n - 1];
      if (!Number.isInteger(intent.n) || !card) return false;
      me.task = makeTask('cast', card);
      me.stage = 'cast';
      addEvent(b, 'choose', `${name(b, side)} chooses ${card.name} (${card.stars} star${card.stars === 1 ? '' : 's'}).`, { side });
      prepare(b, side, card.name, card.id);
      tryStartJinx(b, side);
      return true;
    }
    case 'peek':
      return peek(b, side);
    case 'ultimate': {
      if (b.phase !== 'playing' || me.charge < BALANCE.ultimate.cost || lockedStage(b, side) || me.stage === 'done' || ordinaryLocked(b, side)) return false;
      me.charge = 0;
      b.phase = 'cutin';
      b.cutin = { side, left: BALANCE.ultimate.cutinSeconds };
      addEvent(b, 'ultimate', 'SOULFIRE CONVERGENCE. Incoming magic and any curse will be cleared.', { side });
      return true;
    }
    case 'key': {
      if (typeof intent.key !== 'string' || b.phase !== 'playing') return false;
      if (me.curse) {
        if (me.curse.phase !== 'active') return false;
        return curseKey(b, side, intent.key);
      }
      if (me.jinx) return false;
      if (me.stage === 'cast' || me.stage === 'memory-hidden' || me.stage === 'final') {
        return typeInto(b, side, intent.key);
      }
      return false;
    }
    default:
      return false;
  }
}

function confirm(b: Battle, side: Side): boolean {
  const me = b.sides[side];
  if (b.phase === 'briefing') {
    if (me.ready) return false;
    me.ready = true;
    if (b.sides.a.ready && b.sides.b.ready) startGame(b);
    return true;
  }
  if (b.phase === 'hint') {
    b.hint = null;
    b.phase = 'playing';
    return true;
  }
  // v7: only the player closes a power-up notice or an enemy-ultimate film.
  if (b.phase === 'powerup' && side === 'a') { b.phase = 'playing'; b.powerup = null; return true; }
  if (b.phase === 'ult-hit' && side === 'a') { closeUltHit(b); return true; }
  if (b.phase !== 'playing') return false;
  if (me.stage === 'memory-ready' && me.memory && !me.curse) {
    me.stage = 'memory-study';
    me.memory.studyLeft = memoryExposure(b.config.chapter, b.config.mode).reveal;
    return true;
  }
  // v7: Enter during the reveal (or a peek) hides the word early and starts typing at once. The reveal time stays the
  // maximum; hiding early is the player's choice. One event and one prepare, as when the time runs out.
  if (me.stage === 'memory-study' && me.memory && !me.curse) {
    me.memory.studyLeft = 0;
    me.stage = 'memory-hidden';
    addEvent(b, 'memory', 'You hid the word early. Type it from memory.', { side });
    prepare(b, side, 'Memory ward', 'memory-ward');
    return true;
  }
  if (me.stage === 'memory-hidden') return peek(b, side);
  return false;
}

function peek(b: Battle, side: Side): boolean {
  const me = b.sides[side];
  if (b.phase !== 'playing' || me.stage !== 'memory-hidden' || !me.memory || me.curse || me.jinx) return false;
  const cost = b.config.peekCost;
  if (cost > 0 && me.spirit <= cost) {
    addEvent(b, 'peek', `Not enough Spirit to peek (costs ${cost}).`, { side });
    return true;
  }
  me.memory.peeks++;
  const shown = memoryExposure(b.config.chapter, b.config.mode).peek;
  me.memory.studyLeft = shown;
  me.stage = 'memory-study';
  if (cost > 0) hurt(b, side, cost);
  addEvent(b, 'peek', cost > 0 ? `Peek: the word shows for ${shown} seconds. -${cost} Spirit.` : `Peek: the word shows for ${shown} seconds (free in practice).`, { side, amount: cost });
  return true;
}

// ---------------------------------------------------------------- read-only selectors

/**
 * Can this side begin or finish ordinary spells, status spells or Soulfire? False once the battle has a result,
 * and false for a DUEL side whose own ward is broken (it may still defend a curse and cast or recast a valid final
 * seal when both wards are broken). True for a living caster whose own seal is in flight. Ignores stage.
 */
export function canLaunchOrdinary(b: Battle, side: Side): boolean {
  return !terminal(b) && !ordinaryLocked(b, side);
}

/** Seconds of battle time used by effectivePace. Paused time (pause, hints, cut-in, telegraphs) is not counted. */
export const PACE_WINDOW_SECONDS = 10;

function logPace(b: Battle, side: Side, ok: boolean): void {
  const s = b.sides[side];
  if (!s.pace) s.pace = { hits: [], misses: [] };
  const list = ok ? s.pace.hits : s.pace.misses;
  list.push(b.time);
  const from = b.time - PACE_WINDOW_SECONDS;
  for (const l of [s.pace.hits, s.pace.misses]) { let k = 0; while (k < l.length && (l[k] as number) < from) k++; if (k > 0) l.splice(0, k); if (l.length > 400) l.splice(0, l.length - 400); }
}

export interface PaceView {
  /** Standard words (5 characters) per minute of correct keys over the last PACE_WINDOW_SECONDS of battle time. */
  wpm: number;
  /** Correct keys over all keys in the same window, percent (100 when nothing was typed). */
  accuracy: number;
  /** Lifetime pace over time spent in typing stages only (the old `wpmOf`). */
  nominalWpm: number;
  /** Seconds the window really covers (shorter at the start of a battle). */
  spanSeconds: number;
  keys: number;
}
export function effectivePace(b: Battle, side: Side): PaceView {
  const s = b.sides[side];
  if (s.paceView) return { ...s.paceView, nominalWpm: wpmOf(b, side) }; // v7 duel view: the server's aggregate
  const from = b.time - PACE_WINDOW_SECONDS;
  const hits = (s.pace?.hits ?? []).filter(t => t > from).length;
  const misses = (s.pace?.misses ?? []).filter(t => t > from).length;
  const span = Math.min(PACE_WINDOW_SECONDS, b.time);
  return {
    wpm: span >= 1 ? hits / BALANCE.characterWord / (span / 60) : 0,
    accuracy: hits + misses > 0 ? (hits / (hits + misses)) * 100 : 100,
    nominalWpm: wpmOf(b, side),
    spanSeconds: span,
    keys: hits + misses,
  };
}

export interface BotMoveView {
  moveId: string; name: string; kind: BossMove['kind'];
  /** windup: typing the move; recovery: resting after it (the opening); stagger: knocked back by a counter. */
  step: 'windup' | 'recovery' | 'stagger';
  /** Characters typed so far and needed. */
  typed: number; chars: number;
  /** Seconds until the launch (windup, at the current rate) or until the next windup starts. */
  secondsLeft: number;
  damage: number; volley: number;
  phaseId: string; phaseName: string; phaseIndex: number; phaseCount: number;
  charsPerSecond: number;
  /** v7: this windup is the rival's ultimate; `fixing`: it is correcting a typing error. */
  ultimate?: boolean; fixing?: boolean;
}
/** What the rival is doing now, for the windup display. Null when there is no rival bot or it no longer attacks. */
export function botMoveView(b: Battle): BotMoveView | null {
  const bot = b.sides.b;
  const st = bot.bot;
  if (!st || bot.control !== 'bot' || bot.wardBroken || b.config.rivalWpm <= 0) return null;
  const plan = planOf(b.config);
  const move = currentMove(plan, st);
  const ph = plan.phases[st.phaseIndex];
  if (!move || !ph) return null;
  const rate = botRate(b, plan, st);
  const step = st.stagger > 0 ? 'stagger' : st.step;
  const secondsLeft = st.stagger + (st.step === 'windup' ? (rate > 0 ? Math.max(0, move.chars - st.progress) / rate : Infinity) : st.left);
  return {
    moveId: move.id, name: move.name, kind: move.kind, step, typed: st.step === 'windup' ? Math.min(move.chars, st.progress) : 0, chars: move.chars, secondsLeft,
    damage: move.kind === 'damage' ? move.damage : BALANCE.statusStrength.curse, volley: move.volley ?? 1,
    phaseId: ph.id, phaseName: ph.name, phaseIndex: st.phaseIndex, phaseCount: plan.phases.length, charsPerSecond: rate,
    ultimate: Boolean(st.ultWindup), fixing: (st.fixLeft ?? 0) > 0,
  };
}

export interface EnemyUltView { name: string; charge: number; cost: number; unlocked: boolean; damage: number; effect: string; windup: boolean }
/** v7: the rival's ultimate meter (null when the rival has none). Locked (charge 0) until its first phase change. */
export function enemyUltView(b: Battle): EnemyUltView | null {
  const u = planOf(b.config).ultimate;
  const st = b.sides.b.bot;
  if (!u || !st || b.sides.b.control !== 'bot' || b.config.rivalWpm <= 0) return null;
  return { name: u.name, charge: b.sides.b.charge, cost: ENEMY_ULT_COST, unlocked: Boolean(st.ultUnlocked), damage: u.damage, effect: ultEffectText(u), windup: Boolean(st.ultWindup) };
}

export interface PowerupFacts { title: string; lines: string[] }
/**
 * v7: what REALLY changes between two phases, from the plan only (tempo, recovery, move order, the ultimate unlock).
 * `wpm` is the rival's real base pace. Nothing is said that the plan does not do.
 */
export function powerupFacts(plan: BossPlan, from: number, to: number, wpm: number, rivalName: string, unlocksUltimate: boolean): PowerupFacts {
  const a = plan.phases[from];
  const z = plan.phases[to];
  if (!a || !z) return { title: `${rivalName} powers up`, lines: [] };
  const lines: string[] = [];
  const wa = Math.round(wpm * a.tempo);
  const wz = Math.round(wpm * z.tempo);
  lines.push(wz === wa ? `Typing speed unchanged: ${wz} WPM.` : `Types its windups at ${wz} WPM (was ${wa}).`);
  const r = z.recoveryScale / a.recoveryScale;
  if (Math.abs(r - 1) > 1e-9) lines.push(`Rests ${Math.round(Math.abs(1 - r) * 100)}% ${r < 1 ? 'shorter' : 'longer'} after each move.`);
  const names = z.pattern.map(id => plan.moves[id]?.name ?? id);
  lines.push(`New move order: ${names.join(', ')}.`);
  const u = plan.ultimate;
  if (u && unlocksUltimate) lines.push(`Unlocks ${u.name}: its charge is full now, so it comes after the current move. ${u.damage} damage ${ultEffectText(u)}. Counter it with a spell of ${u.damage} or more, or clear it with Soulfire.`);
  return { title: `${rivalName}: ${z.name}`, lines };
}

/** v7: facts for the power-up being shown now (phase `powerup`), or null. */
export function currentPowerup(b: Battle): PowerupFacts | null {
  if (b.phase !== 'powerup' || !b.powerup) return null;
  const plan = planOf(b.config);
  const unlocks = Boolean(plan.ultimate) && b.powerup.from === 0; // the first phase change unlocks it
  return powerupFacts(plan, b.powerup.from, b.powerup.to, b.config.rivalWpm, b.config.names.b, unlocks);
}

export interface LethalView { packetId: number; secondsLeft: number; damage: number; finisher: boolean }
/**
 * Advisory only (never a lock): the first incoming packet that would end this side, either the opponent's final
 * seal or the damage packet whose landing (with those before it) takes the last Spirit. Ignores possible counters.
 */
export function pendingLethal(b: Battle, side: Side): LethalView | null {
  if (terminal(b) || b.config.nonfatal) return null;
  const s = b.sides[side];
  const incoming = b.lane.filter(p => p.from !== side).sort((x, y) => secondsToArrive(x) - secondsToArrive(y) || x.id - y.id);
  let sum = 0;
  for (const p of incoming) {
    if (p.finisher) return { packetId: p.id, secondsLeft: secondsToArrive(p), damage: 0, finisher: true };
    if (p.kind !== 'damage' && p.kind !== 'ultimate') continue;
    sum += p.damage;
    if (s.spirit > 0 && sum >= s.spirit) return { packetId: p.id, secondsLeft: secondsToArrive(p), damage: sum, finisher: false };
  }
  return null;
}

/** This side's final seal while it flies (ordinary play continues meanwhile). */
export function sealInFlight(b: Battle, side: Side): { packetId: number; secondsLeft: number; pos: number } | null {
  const id = b.sides[side].sealPacketId;
  const p = id ? b.lane.find(x => x.id === id) : undefined;
  return p ? { packetId: p.id, secondsLeft: secondsToArrive(p), pos: p.pos } : null;
}

export function accuracyOf(b: Battle, side: Side): number {
  const l = b.sides[side].ledger;
  return accuracy(l.correct, l.attempts);
}

/** Words per minute over time spent actually typing (five-character words). */
export function wpmOf(b: Battle, side: Side): number {
  const s = b.sides[side];
  return s.activeSeconds > 0 ? s.ledger.correct / BALANCE.characterWord / (s.activeSeconds / 60) : 0;
}

/** Seconds until a packet lands, from its position. */
export function secondsToArrive(p: Packet): number {
  const dist = p.from === 'a' ? 1 - p.pos : p.pos;
  return dist * BALANCE.laneSeconds;
}
