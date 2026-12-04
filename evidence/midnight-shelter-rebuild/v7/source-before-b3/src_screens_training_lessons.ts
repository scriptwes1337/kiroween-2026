// v7 guided tutorial lessons (pure, unit-tested). One entry per TRAINING_STEPS id. Each lesson first explains with the
// engine frozen (the player presses Start), then needs the REAL action; `done` and `failed` read engine state only.
import { SPELLS } from '../../content/index.ts';
import type { TrainingStep } from '../../shared/engine/modes.ts';
import type { Battle } from '../../shared/engine/types.ts';

/** What to highlight: a key the battle view maps to a target element and its top-level region. */
export type LessonFocus = 'hand' | 'long' | 'ward' | 'typing' | 'lane' | 'curse' | 'memory' | 'cast' | 'ultimate' | 'hud';
export interface Lesson { title: string; brief: string; task: string; done: string; focus: LessonFocus; retry?: string; conceptOnly?: boolean }

export const LESSONS: Readonly<Record<TrainingStep, Lesson>> = {
  cast: { title: 'Cast a spell', focus: 'hand', brief: 'Your spells are cards. Each card shows the exact words to type.',
    task: 'Press 1, 2 or 3 (or tap a card), then type its words exactly.', done: 'Spell cast. It crosses the lane and only hurts when it arrives.' },
  typo: { title: 'Typos cost you', focus: 'typing', brief: 'A wrong key costs you Spirit and helps the rival wind up faster. A wrong letter stays red until you Backspace it.',
    task: 'Choose a card, press one wrong key on purpose, Backspace it, then finish the spell.', done: 'You paid for a typo and fixed it. Accuracy is shown as a score; there is no accuracy gate.' },
  heal: { title: 'Attack or heal', focus: 'ward', brief: 'A Ward card heals you, but only once you finish typing it.',
    task: 'Choose the card marked WARD and finish it.', done: 'Healed. Wards hit softer, so heal when you need it.' },
  long: { title: 'Words, phrases, passages', focus: 'long', brief: 'More stars mean longer text: a word, a phrase, or a whole passage. Longer spells hit much harder but take longer and risk more typos.',
    task: 'Choose a card with 3 or more stars and finish it.', done: 'A heavy spell. Pick short or long by how much time the rival gives you.' },
  counter: { title: 'Spells clash', focus: 'lane', brief: 'Spells fly through the lane. When yours meets a rival spell in mid-air, the weaker one breaks and the stronger carries on, weakened.',
    task: 'Choose a card and finish it while a rival spell is in the lane, so they meet.', done: 'A clash. Timing a spell can stop damage before it lands.' },
  curse: { title: 'Curses (1 of 5): ink', focus: 'curse', brief: 'A curse interrupts your spell. Its timer runs; breaking it in time charges Soulfire, failing it costs Spirit.',
    task: 'Type the cleansing word shown before the timer runs out.', done: 'Ink curse broken.', retry: 'The curse won. Try it again.' },
  'curse-bones': { title: 'Curses (2 of 5): bones', focus: 'curse', brief: 'Bones: press J, K and L in the order shown. A wrong key sends you back to the first one.',
    task: 'Press the keys shown, in order (or tap the pads).', done: 'Bone curse broken.', retry: 'The curse won. Try it again.' },
  'curse-swarm': { title: 'Curses (3 of 5): ghost swarm', focus: 'curse', brief: 'Ghosts: type any ghost name. A ghost clears on its last letter, no Space needed.',
    task: 'Clear every ghost before the timer runs out.', done: 'Swarm cleared.', retry: 'The curse won. Try it again.' },
  'curse-mirror': { title: 'Curses (4 of 5): mirror', focus: 'curse', brief: 'Mirror: type the word backwards, last letter first.',
    task: 'Type the shown word backwards.', done: 'Mirror curse broken.', retry: 'The curse won. Try it again.' },
  'curse-storm': { title: 'Curses (5 of 5): storm', focus: 'curse', brief: 'Storm: press the arrow keys in the order shown. A wrong key starts the order again.',
    task: 'Press the arrows shown, in order (or tap them).', done: 'Storm curse broken.', retry: 'The curse won. Try it again.' },
  memory: { title: 'Memory ward', focus: 'memory', brief: 'A memory ward shows a word, then hides it. You type it from memory. Harder rivals show it for less time.',
    task: 'Press Enter to see the word, press Enter again to hide it early, press Enter once more to peek (free here), then type it.',
    done: 'Well remembered. In the story a peek costs Spirit.', retry: 'Try again: hide the word early with Enter, peek once with Enter, then type it.' },
  final: { title: 'The final seal', focus: 'cast', brief: 'Break the rival\'s ward (0 Spirit) and the final seal opens. Type it exactly; it wins when it arrives. There is no accuracy gate, and you can keep casting while it flies.',
    task: 'Finish any spell to break the ward, then type the final seal and let it land.', done: 'The seal landed. The contract breaks.' },
  ultimate: { title: 'Soulfire', focus: 'ultimate', brief: 'Casting and breaking curses charge Soulfire. When it is full, it clears every incoming spell and curse, then sends a wave.',
    task: 'Your Soulfire is full. Press Shift+Enter or tap Soulfire.', done: 'Soulfire clears the lane, then its wave can still be countered.' },
  boss: { title: 'Phases and strong moves', focus: 'hud', conceptOnly: true,
    brief: 'Story rivals change as they weaken: a phase banner appears (for example "Phase 2 of 3") and they speed up and change their attacks. The Rival casting meter always names the move being wound up, so you can see a strong one coming and answer it with a spell or Soulfire.',
    task: 'Watch the highlighted Rival casting meter name the move it is winding up, then continue.', done: 'You are ready. The map is next.' },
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
    case 'memory': return a.completedCasts >= 1 && memoryPracticed(b);
    case 'final': return has(b, e => e.kind === 'won');
    case 'ultimate': return a.charge < 100 && b.phase === 'playing';
    case 'boss': return true;
  }
  return false;
}

const memoryPracticed = (b: Battle): boolean => has(b, e => e.kind === 'memory' && /hid the word early/.test(e.text)) && has(b, e => e.kind === 'peek' && /^Peek: the word shows/.test(e.text));

/** The attempt cannot succeed any more and must be retried (a failed curse; a memory word typed without practising). */
export function lessonFailed(step: TrainingStep, b: Battle): boolean {
  if (step.startsWith('curse')) return has(b, e => e.kind === 'curse-failed') && !has(b, e => e.kind === 'curse-broken');
  if (step === 'memory') return b.sides.a.completedCasts >= 1 && !memoryPracticed(b);
  return false;
}
