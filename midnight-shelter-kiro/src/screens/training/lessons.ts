// v7 guided tutorial lessons (pure, unit-tested). One entry per TRAINING_STEPS id. Each lesson first explains with the
// engine frozen only where time would run while reading (the five timed curse drills, which have an explicit Start curse
// challenge button); every other lesson is playable at once. The REAL action is required; `done` and `failed` read engine state only.
import { SPELLS } from '../../content/index.ts';
import type { TrainingStep } from '../../shared/engine/modes.ts';
import type { Battle } from '../../shared/engine/types.ts';

/** What to highlight: keys the battle view maps to target elements (see BattleView.module.css). */
export type LessonFocus = 'hand' | 'long' | 'ward' | 'typing' | 'lane' | 'curse' | 'memory' | 'cast' | 'ultimate' | 'rival';
/** Top-level battle regions. Every region needed for the current action stays sharp; the rest is blurred. */
export type FocusRegion = 'hud' | 'stage' | 'primary' | 'typing';
/** `focus` is the lesson's main target (its first highlight); `lessonFocus` adapts it to the live stage. */
/** `ack` is the short acknowledgement carried into the next lesson's instruction. */
export interface Lesson { title: string; brief: string; task: string; done: string; ack: string; focus: LessonFocus; retry?: string }

/** Lesson 14's one task (and its recorded entry cue, boss-demo). */
export const BOSS_DEMO_TASK = 'Watch the Wayfarer cast a spell to stop Curtain Call before it reaches you.';

export const LESSONS: Readonly<Record<TrainingStep, Lesson>> = {
  cast: { title: 'Cast a spell', focus: 'hand', brief: 'Your spells are cards. Each card shows the exact words to type.',
    task: 'Click a spell card or press 1, 2, or 3.', done: 'Spell cast. It crosses the lane and only hurts when it arrives.', ack: 'Spell cast.' },
  typo: { title: 'Typos cost you', focus: 'typing', brief: 'A wrong key costs you Spirit and helps the rival wind up faster. A wrong letter stays red until you Backspace it.',
    task: 'Choose a card, watch the example typo, press Backspace, then finish the spell.', done: 'You paid for a typo and fixed it. Accuracy is shown as a score; there is no accuracy gate.', ack: 'Typo paid and fixed.' },
  heal: { title: 'Attack or heal', focus: 'ward', brief: 'A Ward card heals you, but only once you finish typing it.',
    task: 'Choose the card marked WARD and finish it.', done: 'Healed. Wards hit softer, so heal when you need it.', ack: 'Healed.' },
  long: { title: 'Words, phrases, passages', focus: 'long', brief: 'More stars mean longer text: a word, a phrase, or a whole passage. Longer spells hit much harder but take longer and risk more typos.',
    task: 'Choose a card with 3 or more stars and finish it.', done: 'A heavy spell. Pick short or long by how much time the rival gives you.', ack: 'Heavy spell cast.' },
  counter: { title: 'Spells clash', focus: 'lane', brief: 'Spells fly through the lane. When yours meets a rival spell in mid-air, the weaker one breaks and the stronger carries on, weakened.',
    task: 'Choose a card and finish it while a rival spell is in the lane, so they meet.', done: 'A clash. Timing a spell can stop damage before it lands.', ack: 'Clash made.' },
  curse: { title: 'Curses (1 of 5): ink', focus: 'curse', brief: 'A curse interrupts your spell. Its timer runs; breaking it in time charges Soulfire, failing it costs Spirit.',
    task: 'Type the cleansing word shown before the timer runs out.', done: 'Ink curse broken.', ack: 'Ink curse broken.', retry: 'The timer ran out before the word was finished. Type the shown word exactly, a little faster, then try again.' },
  'curse-bones': { title: 'Curses (2 of 5): bones', focus: 'curse', brief: 'Bones: press J, K and L in the order shown. A wrong key sends you back to the first one.',
    task: 'Press the keys shown, in order (or tap the pads).', done: 'Bone curse broken.', ack: 'Bone curse broken.', retry: 'The timer ran out. Press J, K and L in the order shown; a wrong key restarts the order. Try again.' },
  'curse-swarm': { title: 'Curses (3 of 5): ghost swarm', focus: 'curse', brief: 'Ghosts: type any ghost name. A ghost clears on its last letter, no Space needed.',
    task: 'Clear every ghost before the timer runs out.', done: 'Swarm cleared.', ack: 'Swarm cleared.', retry: 'Ghosts were left when time ran out. Type each ghost name to its last letter, no Space needed. Try again.' },
  'curse-mirror': { title: 'Curses (4 of 5): mirror', focus: 'curse', brief: 'Mirror: type the word backwards, last letter first.',
    task: 'Type the shown word backwards.', done: 'Mirror curse broken.', ack: 'Mirror curse broken.', retry: 'The timer ran out. Type the word backwards, last letter first. Try again.' },
  'curse-storm': { title: 'Curses (5 of 5): storm', focus: 'curse', brief: 'Storm: press the arrow keys in the order shown. A wrong key starts the order again.',
    task: 'Press the arrows shown, in order (or tap them).', done: 'Storm curse broken.', ack: 'Storm curse broken.', retry: 'The timer ran out. Press the arrows in the order shown; a wrong arrow restarts the order. Try again.' },
  memory: { title: 'Memory ward', focus: 'memory', brief: 'A memory ward shows a word, then hides it. You type it from memory. Harder rivals show it for less time.',
    task: 'Press Enter to reveal the word. Once it hides, type it from memory. Peek (Enter) is optional.',
    done: 'Well remembered. In the story a peek costs Spirit.', ack: 'Well remembered.' },
  final: { title: 'The final seal', focus: 'cast', brief: 'Break the rival\'s ward (0 Spirit) and the final seal opens. Type it exactly; it wins when it arrives. There is no accuracy gate, and you can keep casting while it flies.',
    task: 'Finish any spell to break the ward, then type the final seal and let it land.', done: 'The seal landed. The contract breaks.', ack: 'Seal landed.' },
  ultimate: { title: 'Soulfire', focus: 'ultimate', brief: 'Casting and breaking curses charge Soulfire. When it is full, it clears every incoming spell and curse, then sends a wave.',
    task: 'Your Soulfire is full. Press Shift+Enter or tap Soulfire.', done: 'Soulfire clears the lane, then its wave can still be countered.', ack: 'Soulfire released.' },
  // v7 lesson 14 is a demonstration: the Wayfarer plays the real encounter (see training/bossDemo.ts); the player only watches.
  boss: { title: 'Power-ups and ultimates', focus: 'rival',
    brief: BOSS_DEMO_TASK,
    task: BOSS_DEMO_TASK,
    done: 'The demo spell stopped Curtain Call before it hit.', ack: 'Curtain Call stopped.',
    retry: 'This time Curtain Call reached you, so it was not stopped. Replay the demonstration to see the counterspell meet it.' },
};

const stars = (cardId: string | undefined): number => SPELLS.find(c => c.id === cardId)?.stars ?? 0;
const has = (b: Battle, pred: (e: Battle['events'][number]) => boolean) => b.events.some(pred);

/** The lesson's real action was done (engine state only). */
export function lessonDone(step: TrainingStep, b: Battle): boolean {
  const a = b.sides.a;
  switch (step) {
    case 'cast': return a.completedCasts >= 1;
    case 'typo': return a.ledger.mistakes >= 1 && a.completedCasts >= 1;
    case 'heal': return has(b, e => e.kind === 'heal' && e.side === 'a' && (e.amount ?? 0) > 0);
    case 'long': return has(b, e => e.kind === 'launch' && e.side === 'a' && stars(e.cardId) >= 3);
    case 'counter': return has(b, e => e.kind === 'counter');
    case 'curse': case 'curse-bones': case 'curse-swarm': case 'curse-mirror': case 'curse-storm': return has(b, e => e.kind === 'curse-broken');
    // A real, correctly recalled, completed cast: with the natural hide or an early hide, with or without a peek.
    case 'memory': return a.completedCasts >= 1;
    case 'final': return has(b, e => e.kind === 'won');
    case 'ultimate': return a.charge < 100 && b.phase === 'playing';
    // v7: a real counter or Soulfire clear of Curtain Call, or a real landed hit whose film was closed.
    // v7: only a genuine lane counter of Curtain Call; a landed hit is not a success (it offers a replay, see lessonFailed).
    case 'boss': return b.phase === 'playing' && has(b, e => e.kind === 'enemy-ultimate-countered') && !has(b, e => e.kind === 'enemy-ultimate-hit');
  }
  return false;
}

/** The lesson's done text. Lesson 14 states the real outcome plainly. */
export function lessonDoneText(step: TrainingStep, _b: Battle): string {
  void _b;
  return LESSONS[step].done;
}

/**
 * v7 batch 3: what to highlight NOW, from the lesson and the live engine state. Every element needed for the current
 * action (the cards, the cast text, the typing echo and its input, the lane when timing matters, the HUD for Soulfire
 * and the rival meter) stays sharp; nothing the player must read or type is blurred.
 */
export function lessonFocus(step: TrainingStep, b: Battle): { targets: LessonFocus[]; regions: FocusRegion[] } {
  const a = b.sides.a;
  const typingNow = (a.stage === 'cast' || a.stage === 'final' || a.stage === 'memory-hidden') && Boolean(a.task);
  const casting: LessonFocus[] = ['cast', 'typing'];
  const pick = (choose: LessonFocus[]): LessonFocus[] => (a.stage === 'choose' ? choose : typingNow ? casting : ['typing']);
  switch (step) {
    case 'cast': case 'typo': return { targets: pick(['hand']), regions: ['primary', 'typing'] };
    case 'heal': return { targets: pick(['ward']), regions: ['primary', 'typing'] };
    case 'long': return { targets: pick(['long']), regions: ['primary', 'typing'] };
    case 'counter': return { targets: [...pick(['hand']), 'lane'], regions: ['primary', 'typing', 'stage'] };
    case 'curse': case 'curse-bones': case 'curse-swarm': case 'curse-mirror': case 'curse-storm':
      return { targets: a.curse ? ['curse', 'typing'] : ['lane'], regions: ['primary', 'typing', 'stage'] };
    case 'memory': return { targets: ['memory', 'typing'], regions: ['primary', 'typing'] };
    case 'final': return { targets: a.stage === 'choose' && !b.sides.b.wardBroken ? ['hand'] : typingNow ? casting : ['lane'], regions: ['primary', 'typing', 'stage', 'hud'] };
    case 'ultimate': return { targets: ['ultimate'], regions: ['hud', 'stage'] };
    case 'boss': return { targets: [...pick(['hand']), 'rival', 'lane'], regions: ['hud', 'stage', 'primary', 'typing'] };
  }
  return { targets: [], regions: ['hud', 'stage', 'primary', 'typing'] };
}

/** The attempt cannot succeed any more and must be retried (a failed curse). Memory never fails: any correct recall passes. */
export function lessonFailed(step: TrainingStep, b: Battle): boolean {
  if (step.startsWith('curse')) return has(b, e => e.kind === 'curse-failed') && !has(b, e => e.kind === 'curse-broken');
  // Lesson 14: Curtain Call landed (once its film was closed), so the demonstration did not stop it: offer a replay.
  if (step === 'boss') return b.phase === 'playing' && has(b, e => e.kind === 'enemy-ultimate-hit');
  return false;
}

/** The five timed curse drills keep an explicit Start curse challenge button: their clock never runs while the player reads. */
export const isTimedLesson = (step: TrainingStep): boolean => step.startsWith('curse');
/** Lessons that open frozen behind a button: the five timed drills and the lesson 14 demonstration. */
export const opensFrozen = (step: TrainingStep): boolean => isTimedLesson(step) || step === 'boss';

/** The action-first instruction of lesson 1 (and the first choice in several others). */
export const CHOOSE_PROMPT = 'Click a spell card or press 1, 2, or 3.';

const typeNow = (b: Battle): string => {
  const text = b.sides.a.task?.text ?? '';
  return text && text.length <= 60 ? `Now type \u201c${text}\u201d exactly.` : 'Now type the spell\u2019s words exactly as shown.';
};

/** The example the game types for the typo lesson: a short correct prefix, then one guaranteed wrong key. */
export function typoDemoKeys(text: string): { prefix: string; wrong: string } {
  // Never the whole text: the example must not be able to finish a cast (a one-character spell gets no prefix).
  const n = Math.min(3, Math.max(0, text.length - 1));
  const next = text[n] ?? '';
  return { prefix: text.slice(0, n), wrong: ['#', '@', '%'].find(c => c !== next) ?? '#' };
}

/**
 * A compact worked example of each mechanic: 2-3 short ordered beats, inputs first, then their effect. Static text shown
 * in the panel as "Example"; it never fakes an event and never shows the live memory word (a placeholder stands in).
 * The typo lesson has a live in-engine example instead (see TrainingScreen).
 */
export const EXAMPLES: Readonly<Record<TrainingStep, readonly string[]>> = {
  cast: ['Press 2: the middle card', 'Type its words', 'The spell launches'],
  typo: [],
  heal: ['Pick the WARD card', 'Type its words', 'Spirit goes up'],
  long: ['Pick a 3-star card', 'Type the longer phrase', 'A bigger hit'],
  counter: ['Your spell flies', 'It meets a rival spell', 'The weaker one breaks'],
  curse: ['Shown: ember', 'Type e, m, b, e, r', 'Curse broken'],
  'curse-bones': ['Shown: J K L', 'Press J, then K, then L', 'Curse broken'],
  'curse-swarm': ['Ghosts: moth, lamp', 'Type moth, then lamp', 'Swarm cleared'],
  'curse-mirror': ['Shown: ember', 'Type r, e, b, m, e', 'Curse broken'],
  'curse-storm': ['Shown: \u2190 \u2191 \u2192', 'Press Left, Up, Right', 'Curse broken'],
  memory: ['Enter: a word shows (\u2022\u2022\u2022\u2022\u2022 here)', 'Enter: it hides', 'Type it from memory'],
  final: ['The rival\u2019s ward breaks', 'Type the seal exactly', 'It lands and wins'],
  ultimate: ['Soulfire full: Shift+Enter', 'Incoming spells clear', 'A wave is sent'],
  boss: ['Curtain Call winds up', 'The Wayfarer types a 3-star spell', 'They meet in the lane'],
};

/** The example beats to show now ([] = none): before the lesson\u2019s first action (timed drills: in the frozen brief only). */
export function lessonExample(step: TrainingStep, b: Battle, started: boolean): readonly string[] {
  const a = b.sides.a;
  if (opensFrozen(step)) return started ? [] : EXAMPLES[step];
  if (step === 'typo') return [];
  if (step === 'memory') return a.stage === 'memory-ready' ? EXAMPLES[step] : [];
  return a.stage === 'choose' && a.completedCasts === 0 ? EXAMPLES[step] : [];
}

const KEY_NAME: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };

/** Live guidance for the curse drills: the exact next player action, from the live curse state. */
function curseTask(step: TrainingStep, b: Battle): string {
  const c = b.sides.a.curse;
  if (!c) return LESSONS[step].task;
  if (c.phase === 'telegraph') return 'The curse is winding up. Get ready; it starts in a moment.';
  switch (c.kind) {
    case 'ink': return c.wrong ? 'Wrong letter: press Backspace.' : `Type the word shown. Next letter: \u201c${c.target[c.typed.length] ?? ''}\u201d.`;
    case 'mirror': return c.wrong ? 'Wrong letter: press Backspace.' : `Type \u201c${c.shown}\u201d backwards. Next letter: \u201c${c.target[c.typed.length] ?? ''}\u201d.`;
    case 'bones': return `Press ${(c.keys[c.index] ?? '').toUpperCase()} next (${Math.min(c.index + 1, c.keys.length)} of ${c.keys.length}). A wrong key restarts the order.`;
    case 'storm': { const k = c.keys[c.index] ?? ''; return `Press the ${KEY_NAME[k] ?? k} arrow next (${Math.min(c.index + 1, c.keys.length)} of ${c.keys.length}).`; }
    case 'swarm': { const left = c.names.filter(n => !c.cleared.includes(n)); return left.length ? `Type a ghost name to its last letter, for example \u201c${left[0]}\u201d. ${left.length} left.` : LESSONS[step].task; }
  }
  return LESSONS[step].task;
}

/**
 * v7 guided training: the instruction for the live stage, action first. It follows what the player has really done
 * (card chosen, typo repaired, memory word revealed, hidden, peeked, a rival spell in the lane), never a timer.
 * `demo` is true while the game itself is typing the typo example.
 */
export function lessonTask(step: TrainingStep, b: Battle, demo = false): string {
  const a = b.sides.a;
  const t = a.task;
  const slots = (pred: (c: Battle['sides']['a']['hand'][number]) => boolean): string => {
    const n = a.hand.flatMap((c, i) => (pred(c) ? [i + 1] : []));
    return n.length ? n.join(' or ') : '';
  };
  if (isTimedLesson(step)) return curseTask(step, b);
  if (step === 'boss') return BOSS_DEMO_TASK;
  if (step === 'memory') {
    const peeked = (a.memory?.peeks ?? 0) > 0;
    switch (a.stage) {
      case 'memory-ready': return 'Press Enter to reveal the word.';
      case 'memory-study': return peeked ? 'The peek is showing the word. Type it once it closes (Enter closes it now).'
        : 'Memorise it. Enter hides it now; otherwise it hides by itself.';
      case 'memory-hidden': return peeked ? 'Now type the word from memory.' : 'Now type the word from memory. Peek (Enter) is optional.';
      default: return LESSONS.memory.task;
    }
  }
  const rivalSpell = b.lane.some(p => p.from === 'b');
  if (step === 'ultimate') return a.charge >= 100 ? LESSONS.ultimate.task : 'Soulfire is released. Watch it clear the lane.';
  if (a.stage === 'choose') {
    switch (step) {
      case 'typo': return `${CHOOSE_PROMPT} Then watch the example.`;
      case 'heal': { const n = slots(c => c.effect === 'ward'); return n ? `Click the WARD card or press ${n}.` : CHOOSE_PROMPT; }
      case 'long': { const n = slots(c => c.stars >= 3); return n ? `Click a card with 3 or more stars or press ${n}.` : 'Click the card with the most stars.'; }
      case 'counter': return rivalSpell ? 'A rival spell is in the lane. Click a card or press 1, 2, or 3, and finish it so they meet.'
        : `${CHOOSE_PROMPT} Finish it while a rival spell is in the lane.`;
      case 'final': return b.sides.b.wardBroken ? 'The final seal is opening. Wait for it, then type it.' : `${CHOOSE_PROMPT} Any finished spell breaks the ward.`;
      default: return CHOOSE_PROMPT;
    }
  }
  if (a.stage === 'seal-flight') return 'The seal is flying. Let it land.';
  if (t && (a.stage === 'cast' || a.stage === 'final')) {
    if (step === 'typo') {
      if (demo) return 'Watch the example: the game types the first letters, then one wrong key.';
      if (t.wrong) return 'That red letter is a typo. Press Backspace to remove it.';
      if (a.ledger.mistakes === 0) return typeNow(b);
      return 'Fixed. Finish typing from the highlighted letter.';
    }
    if (a.stage === 'final') return 'Type the final seal exactly; it wins when it arrives.';
    if (step === 'counter' && rivalSpell) return 'Finish it now: your spell meets the rival spell in the lane.';
    return typeNow(b);
  }
  return LESSONS[step].task;
}
