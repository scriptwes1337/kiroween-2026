import { nextRandom, shuffle } from '../rng.ts';
import { currentWordIndex } from './typing.ts';
import type { Task } from './types.ts';

const FALLBACK = ['grave', 'ember', 'hollow', 'veil', 'thorn', 'raven', 'cinder', 'wisp'];

/** Deterministic replacement: shuffled letters of the original (never equal to it, never empty). */
export function jinxReplacement(word: string, rng: number): [string, number] {
  const letters = word.split('');
  let st = rng;
  for (let attempt = 0; attempt < 4 && letters.length > 1; attempt++) {
    const [shuffled, next] = shuffle(letters, st);
    st = next;
    const candidate = shuffled.join('');
    if (candidate !== word) return [candidate, st];
  }
  // One-letter words and words made of one repeated letter cannot be shuffled into something new.
  const [r, next] = nextRandom(st);
  const pick = FALLBACK.filter(w => w !== word);
  return [pick[Math.floor(r * pick.length)] as string, next];
}

export interface JinxTarget { wordIndex: number; original: string }

/** The word a jinx would hit: the unfinished word at the typing cursor. */
export function jinxTarget(task: Task): JinxTarget {
  const words = task.text.split(' ');
  const wordIndex = currentWordIndex(task.text, task.typed);
  return { wordIndex, original: words[wordIndex] as string };
}

/** Memory words and the final seal are never rewritten; they resist. */
export function isProtected(task: Task | null): boolean {
  return task !== null && (task.kind === 'memory' || task.kind === 'final');
}

/**
 * Rewrites only the unfinished word. Characters already committed in earlier words stay typed; the partial
 * input of the jinxed word and any pending wrong characters are cleared. Ledger counters are not touched here.
 */
export function rewriteUnfinished(task: Task, wordIndex: number, replacement: string): Task {
  const words = task.text.split(' ');
  const start = words.slice(0, wordIndex).reduce((n, w) => n + w.length + 1, 0);
  words[wordIndex] = replacement;
  return { ...task, text: words.join(' '), typed: task.typed.slice(0, start), wrong: '' };
}
