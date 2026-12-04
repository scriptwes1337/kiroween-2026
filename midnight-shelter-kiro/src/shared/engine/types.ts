import type { ChapterId, SpellCard } from '../../content/index.ts';
import type { AttackSlot } from './balance.ts';

export type { ChapterId, SpellCard };
export type Side = 'a' | 'b';
export type Mode = 'story' | 'practice' | 'training' | 'duel';
export type CurseKind = 'ink' | 'bones' | 'swarm' | 'mirror' | 'storm';
export type ScriptItem = 'hand' | 'memory';

/** Battle-wide phase. Anything but `playing` freezes the gameplay clocks. */
/** v7: `powerup` (a rival's phase change is explained, frozen until confirm) and `ult-hit` (an enemy ultimate landed: its
 * film holds the clocks until confirm) freeze the gameplay clocks like `hint`. */
export type Phase = 'briefing' | 'playing' | 'hint' | 'cutin' | 'paused' | 'won' | 'lost' | 'powerup' | 'ult-hit';
/** What one side is doing. Curse and jinx are separate overlays on top of a stage. */
export type Stage = 'choose' | 'cast' | 'memory-ready' | 'memory-study' | 'memory-hidden' | 'final' | 'seal-flight' | 'done';

export type OpeningAttack = { kind: 'damage'; damage: number } | { kind: 'curse'; curse: CurseKind } | { kind: 'jinx' };

export interface Config {
  mode: Mode;
  chapter: ChapterId;
  seed: number;
  names: Record<Side, string>;
  /** `bot` side b is driven by virtual pacing inside step(); `human` side b takes intents. */
  rival: 'bot' | 'human';
  /** Rival virtual WPM (bot only). 0 means the bot never casts. */
  rivalWpm: number;
  /** v5: always 0 and ignored. The final seal has no accuracy requirement in any mode; kept for compatibility. */
  gate: number;
  typoDamage: number;
  curseFail: number;
  curseSeconds: number;
  castWords: number;
  rivalDamage: number;
  /** Rival Spirit at the start. Players always start with up to 100. */
  bossSpirit: number;
  highStars: readonly number[];
  attackPlan: readonly AttackSlot[];
  curses: readonly CurseKind[];
  script: readonly ScriptItem[];
  /** Training: Spirit never drops below 1 and nothing ends the battle by defeat. */
  nonfatal: boolean;
  /** v7 training (final-seal lesson only): the RIVAL's ward may break even though the training is nonfatal for the player. */
  rivalBreakable?: boolean;
  /** Story and practice charge Spirit for a peek; practice peeks are free. */
  peekCost: number;
  /** Show first-occurrence hints (frozen) for concepts not yet in `hintsSeen`. */
  hints: boolean;
  /** Duel: completed casts send curses/jinxes to the opponent; typos charge the opponent. */
  duel: boolean;
  pausable: boolean;
  startSpirit: number;
  startCharge: number;
  opening: readonly OpeningAttack[];
  /**
   * Combat v3: the rival's moves and Spirit phases. When absent (training, duel) a single generic move is built from
   * `castWords`, `rivalDamage` and `attackPlan`.
   */
  boss?: BossPlan;
}

// ---------------------------------------------------------------- combat v3: rival moves

/** One rival move. Its windup is typed at the rival's real pace: `chars` characters at rivalWpm x 5 / 60 per second. */
export interface BossMove {
  id: string;
  name: string;
  kind: 'damage' | 'curse' | 'jinx';
  /** Characters the rival types before the move launches (the visible windup). */
  chars: number;
  /** Packet strength: damage for a damage move; status moves use the fixed status strength. */
  damage: number;
  /** Seconds the rival rests after launching (the player's opening). */
  recovery: number;
  /** A volley launches this many packets, `volleyGap` seconds apart. */
  volley?: number;
  volleyGap?: number;
}
export interface BossPhase {
  id: string;
  name: string;
  /** Active while rival Spirit is at or below this percent of its maximum (first phase is 100). */
  fromSpiritPct: number;
  /** Multiplies the typing rate of the windup. */
  tempo: number;
  /** Multiplies every recovery. */
  recoveryScale: number;
  pattern: readonly string[];
}
export interface BossPlan {
  moves: Readonly<Record<string, BossMove>>;
  phases: readonly BossPhase[];
  /** Seconds added to the rival's recovery when the player counters one of its packets. */
  staggerSeconds: number;
  /** Pending stagger is capped here, so counters open the rival but cannot freeze it forever. */
  staggerCap: number;
  /** Windup rate multiplier while the player defends an active curse (the rival slows, it never freezes). */
  defenceTempo: number;
  /** Move used when a status move is not allowed (the player is already busy). */
  fallback: string;
  /** v7: the rival's unique ultimate (story and practice rivals; the training boss lesson). */
  ultimate?: EnemyUltimateRule;
  /** v7: mean windup characters between the rival's own typing errors (0 or absent: it never errs). */
  errorEvery?: number;
}
export type UltimateEffect = 'ink' | 'siphon' | 'jinx' | 'drain' | 'none';
/** v7 enemy ultimate. Charge 0 in phase 1; the first phase change fills it; each ordinary launch adds `chargePerCast`. */
export interface EnemyUltimateRule {
  id: string;
  name: string;
  /** Windup characters, typed at the rival's real pace. */
  chars: number;
  /** Packet strength and damage. */
  damage: number;
  recovery: number;
  effect: UltimateEffect;
  /** Soulfire charge removed by 'drain'. */
  drain?: number;
  chargePerCast: number;
}
export type BotStep = 'windup' | 'recovery';
export interface BotState {
  phaseIndex: number;
  patternIndex: number;
  moveId: string;
  step: BotStep;
  /** Windup characters typed so far. */
  progress: number;
  /** Recovery seconds left (step `recovery`). */
  left: number;
  /** Pending stagger seconds (added before the next windup continues). */
  stagger: number;
  /** Volley packets still to launch and the time to the next one. */
  volleyLeft: number;
  volleyGapLeft: number;
  /** Rival characters typed in total (standard words = chars / 5). */
  chars: number;
  launches: number;
  /** v7: the ultimate has been unlocked by the first phase change. */
  ultUnlocked?: boolean;
  /** v7: the current windup is the ultimate. */
  ultWindup?: boolean;
  /** v7 typing errors: characters until the next error, seconds of correction left, and the error stream state. */
  errIn?: number;
  fixLeft?: number;
  errRng?: number;
  errors?: number;
}
export interface PaceLog { hits: number[]; misses: number[] }

export type PacketKind = 'damage' | 'curse' | 'jinx' | 'ultimate';
export interface Packet {
  id: number;
  from: Side;
  kind: PacketKind;
  damage: number;
  /** Lane position 0 (side a end) to 1 (side b end). */
  pos: number;
  curse?: CurseKind;
  finisher?: boolean;
  /** Card that launched it (player cards), its stars, or the rival move. */
  cardId?: string;
  stars?: number;
  moveId?: string;
  /** v7: an enemy ultimate packet. */
  enemyUltimate?: boolean;
}

export interface Ledger { attempts: number; correct: number; mistakes: number; words: number }

export interface Task {
  kind: 'cast' | 'memory' | 'final';
  cardId: string;
  name: string;
  /** Live text. A jinx may rewrite the unfinished word, so it can differ from `original`. */
  text: string;
  original: string;
  typed: string;
  wrong: string;
  stars: number;
  damage: number;
  heal: number;
  /** Words already launched as linked packets. */
  linked: number;
}

export interface JinxState {
  phase: 'telegraph';
  left: number;
  resisted: boolean;
  /** Deterministic replacement, known at telegraph start so the UI can show old to new. */
  original: string;
  replacement: string;
  wordIndex: number;
}
export interface JinxNote { original: string; replacement: string; wordIndex: number }

export interface CurseState {
  kind: CurseKind;
  phase: 'telegraph' | 'active';
  telegraphLeft: number;
  timeLeft: number;
  /** ink/mirror: the word to type (mirror is already reversed). */
  target: string;
  /** What the player is shown (mirror shows the unreversed word). */
  shown: string;
  typed: string;
  wrong: string;
  /** bones/storm: keys in order and the next index. */
  keys: string[];
  index: number;
  /** swarm: names to type and those already cleared. */
  names: string[];
  cleared: string[];
  restarts: number;
}

export interface SideState {
  control: 'human' | 'bot';
  spirit: number;
  charge: number;
  stage: Stage;
  task: Task | null;
  hand: SpellCard[];
  handRound: number;
  previousHandIds: string[];
  scriptIndex: number;
  ledger: Ledger;
  panicLeft: number;
  curse: CurseState | null;
  jinx: JinxState | null;
  jinxQueued: boolean;
  jinxNote: JinxNote | null;
  grace: number;
  /** Memory challenge bookkeeping. */
  memory: { word: string; studyLeft: number; peeks: number } | null;
  /** Bot pacing in rival words; humans do not use it. */
  pressure: number;
  nextCastAt: number;
  planIndex: number;
  completedCasts: number;
  wardBroken: boolean;
  ready: boolean;
  /** Time spent in a typing stage, for WPM. */
  activeSeconds: number;
  /** Combat v3: rival move state (bot side only). */
  bot?: BotState | null;
  /** Combat v3: id of this side's final seal while it flies; ordinary casting continues meanwhile. */
  sealPacketId?: number | null;
  /** v5: the last memory words this side was given (at most MEMORY_HISTORY), so a draw avoids them. */
  memoryHistory?: string[];
  /** Combat v3: battle times of recent correct and wrong keys, for effectivePace. */
  pace?: PaceLog;
  /** v7 duel view only: the server's derived pace aggregate (the client has no key log). effectivePace returns it. */
  paceView?: { wpm: number; accuracy: number; spanSeconds: number; keys: number };
}

export type EventKind =
  | 'start' | 'launch' | 'impact' | 'counter' | 'typo' | 'heal' | 'cast' | 'choose'
  | 'curse' | 'curse-reset' | 'curse-broken' | 'curse-failed'
  | 'jinx' | 'jinx-applied' | 'jinx-resisted'
  | 'memory' | 'peek' | 'ultimate' | 'ward-break' | 'final' | 'final-failed' | 'final-countered'
  | 'hint' | 'pause' | 'won' | 'lost' | 'stagger' | 'phase'
  /** v6: a side begins preparing a spell (card chosen, seal or memory typing begins, or a rival windup starts). Once per spell. */
  | 'prepare'
  /** v7: an enemy ultimate begins its windup, is countered or cleared, or lands (`enemy-ultimate-hit`). */
  | 'enemy-ultimate' | 'enemy-ultimate-countered' | 'enemy-ultimate-hit' | 'powerup';

export interface GameEvent {
  id: number;
  at: number;
  kind: EventKind;
  /** Who did it (sender) and who it hit (target), if any. */
  side?: Side;
  target?: Side;
  amount?: number;
  text: string;
  /** Combat v3 (optional): the packet concerned, the card that made it, the other packet of a counter,
   * the exact lane position 0..1 where a counter happened, and the strength removed from each packet. */
  packetId?: number;
  cardId?: string;
  otherPacketId?: number;
  pos?: number;
  removed?: number;
  /** v6 (optional): the spell's display name on 'prepare' and 'launch' events (public: it is already in the text). */
  spell?: string;
}

export interface HintState { id: string }

export interface Battle {
  config: Config;
  time: number;
  phase: Phase;
  resumePhase: Phase | null;
  rng: number;
  sides: Record<Side, SideState>;
  lane: Packet[];
  packetSerial: number;
  events: GameEvent[];
  eventSerial: number;
  hint: HintState | null;
  hintsSeen: string[];
  cutin: { side: Side; left: number } | null;
  /** v7: the phase change being explained (phase `powerup`). */
  powerup?: { from: number; to: number } | null;
  /** v7: the landed enemy ultimate whose film holds the clocks (phase `ult-hit`). `lethal`: the loss follows when it closes. */
  ultHit?: { moveId: string; name: string; left: number; seconds: number; damage: number; effect: string; lethal: boolean } | null;
  result: { winner: Side; reason: 'seal' | 'spirit' | 'forfeit' } | null;
}

export type Intent =
  | { side: Side; t: 'key'; key: string }
  | { side: Side; t: 'choose'; n: number }
  | { side: Side; t: 'confirm' }
  | { side: Side; t: 'peek' }
  | { side: Side; t: 'ultimate' }
  | { side: Side; t: 'pause' }
  | { side: Side; t: 'resume' };

export const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');
