import { BALANCE } from './balance.ts';

export interface TypeBuf { typed: string; wrong: string }
export type KeyResult = 'ignored' | 'correct' | 'wrong' | 'repaired';

/** Printable ASCII only. Anything else (modifiers, IME text, emoji) is not a playable input. */
export function isPlayable(key: string): boolean {
  return key.length === 1 && key.charCodeAt(0) >= 32 && key.charCodeAt(0) <= 126;
}

/**
 * One key against a target word or phrase. Rules:
 * - A wrong key is shown as pending wrong text and must be removed with Backspace before progress resumes.
 * - Further keys while wrong text is pending are also wrong (bounded by maxWrong; extra keys are ignored).
 * - A Space where a word has not started (start of text or right after a Space) is an empty boundary and is ignored.
 * - Backspace removes pending wrong text first, then correct text of the current word only
 *   (it cannot undo a committed Space). It never touches the typing ledger.
 * - The final correct character completes the text with no Space needed.
 */
export function typeKey(target: string, buf: TypeBuf, key: string): { buf: TypeBuf; result: KeyResult; complete: boolean } {
  const same = { buf, result: 'ignored' as KeyResult, complete: false };
  if (key === 'Backspace') {
    if (buf.wrong.length > 0) return { buf: { typed: buf.typed, wrong: buf.wrong.slice(0, -1) }, result: 'repaired', complete: false };
    if (buf.typed.length > 0 && !buf.typed.endsWith(' ') && buf.typed !== target) {
      return { buf: { typed: buf.typed.slice(0, -1), wrong: '' }, result: 'repaired', complete: false };
    }
    return same;
  }
  if (!isPlayable(key)) return same;
  if (buf.typed === target) return same;
  if (buf.wrong.length > 0) {
    if (buf.wrong.length >= BALANCE.maxWrong) return same;
    return { buf: { typed: buf.typed, wrong: buf.wrong + key }, result: 'wrong', complete: false };
  }
  const expected = target[buf.typed.length];
  if (key === expected) {
    const typed = buf.typed + key;
    return { buf: { typed, wrong: '' }, result: 'correct', complete: typed === target };
  }
  if (key === ' ' && (buf.typed === '' || buf.typed.endsWith(' '))) return same;
  return { buf: { typed: buf.typed, wrong: key }, result: 'wrong', complete: false };
}

export function accuracy(correct: number, attempts: number): number {
  return attempts <= 0 ? 100 : (correct / attempts) * 100;
}

export function wordsOf(text: string): string[] {
  return text.split(' ').filter(w => w.length > 0);
}

/** Index of the word holding the next expected character; a word that only lacks its Space counts as finished. */
export function currentWordIndex(text: string, typed: string): number {
  const words = text.split(' ');
  let pos = 0;
  for (let i = 0; i < words.length; i++) {
    const end = pos + (words[i] as string).length;
    if (typed.length < end) return i;
    if (typed.length === end) return Math.min(i + 1, words.length - 1);
    pos = end + 1;
  }
  return words.length - 1;
}
