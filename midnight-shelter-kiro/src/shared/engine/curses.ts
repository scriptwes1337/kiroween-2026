import { BALANCE } from './balance.ts';
import { nextRandom, shuffle } from '../rng.ts';
import { isPlayable, typeKey } from './typing.ts';
import type { CurseKind, CurseState } from './types.ts';

const WORDS = ['ghost', 'bone', 'moon', 'howl', 'mist', 'claw', 'crypt', 'tomb', 'skull', 'spirit', 'lantern', 'shadow', 'wraith', 'coffin', 'phantom', 'graveyard'];
/** Distinct first letters make swarm names unambiguous without a Space. */
const SWARM_POOL = ['ghost', 'bone', 'moon', 'howl', 'mist', 'claw', 'tomb', 'skull', 'wraith', 'lantern', 'shadow', 'coffin'];
export const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'] as const;
export const BONE_KEYS = ['j', 'k', 'l'] as const;
export const CURSE_KINDS: readonly CurseKind[] = ['ink', 'bones', 'swarm', 'mirror', 'storm'];

export interface CurseTitle { title: string; instruction: string }
export const CURSE_TEXT: Record<CurseKind, CurseTitle> = {
  ink: { title: 'INK CURSE', instruction: 'Type the cleansing word.' },
  bones: { title: 'BONE CURSE', instruction: 'Press J, K, L in the order shown.' },
  swarm: { title: 'GHOST SWARM', instruction: 'Type any ghost name. It clears on its last letter.' },
  mirror: { title: 'MIRROR CURSE', instruction: 'Type the word backwards.' },
  storm: { title: 'STORM CURSE', instruction: 'Press the arrow keys in the order shown.' },
};

/** Builds a defence challenge. Returns the curse and the next rng state. Deterministic for the same rng state. */
export function createCurse(kind: CurseKind, seconds: number, rng: number): [CurseState, number] {
  let st = rng;
  const base: CurseState = {
    kind, phase: 'telegraph', telegraphLeft: BALANCE.telegraphSeconds, timeLeft: seconds,
    target: '', shown: '', typed: '', wrong: '', keys: [], index: 0, names: [], cleared: [], restarts: 0,
  };
  if (kind === 'ink' || kind === 'mirror') {
    const pool = kind === 'mirror' ? WORDS.filter(w => w.split('').reverse().join('') !== w) : WORDS;
    const [r, next] = nextRandom(st); st = next;
    const word = pool[Math.floor(r * pool.length)] as string;
    return [{ ...base, shown: word, target: kind === 'mirror' ? word.split('').reverse().join('') : word }, st];
  }
  if (kind === 'bones' || kind === 'storm') {
    const len = kind === 'bones' ? 6 : 5;
    const keys: string[] = [];
    for (let i = 0; i < len; i++) {
      const [r, next] = nextRandom(st); st = next;
      const set = kind === 'bones' ? BONE_KEYS : ARROWS;
      keys.push(set[Math.floor(r * set.length)] as string);
    }
    return [{ ...base, keys, shown: keys.join(' ') }, st];
  }
  const [shuffled, next] = shuffle(SWARM_POOL, st); st = next;
  const names: string[] = [];
  for (const w of shuffled) {
    if (names.some(n => n[0] === w[0])) continue;
    names.push(w);
    if (names.length === 3) break;
  }
  return [{ ...base, names, shown: names.join(' ') }, st];
}

export type CurseResult = 'ignored' | 'progress' | 'wrong' | 'repaired' | 'reset' | 'broken';

/** Resolves one key against an ACTIVE curse. Pure; the caller charges Spirit for 'wrong' and 'reset'. */
export function resolveCurseKey(c: CurseState, key: string): { curse: CurseState; result: CurseResult } {
  const ignored = { curse: c, result: 'ignored' as CurseResult };
  if (c.phase !== 'active') return ignored;
  if (c.kind === 'ink' || c.kind === 'mirror') {
    const r = typeKey(c.target, { typed: c.typed, wrong: c.wrong }, key);
    if (r.result === 'ignored') return ignored;
    const curse = { ...c, typed: r.buf.typed, wrong: r.buf.wrong };
    return { curse, result: r.complete ? 'broken' : r.result === 'correct' ? 'progress' : r.result };
  }
  if (c.kind === 'bones' || c.kind === 'storm') {
    const accepted = c.kind === 'bones' ? (BONE_KEYS as readonly string[]).includes(key.toLowerCase()) : (ARROWS as readonly string[]).includes(key);
    if (!accepted) return ignored;
    const given = c.kind === 'bones' ? key.toLowerCase() : key;
    if (given !== c.keys[c.index]) return { curse: { ...c, index: 0, restarts: c.restarts + 1 }, result: 'reset' };
    const index = c.index + 1;
    return { curse: { ...c, index }, result: index >= c.keys.length ? 'broken' : 'progress' };
  }
  // swarm
  if (key === 'Backspace') {
    if (!c.typed) return ignored;
    return { curse: { ...c, typed: c.typed.slice(0, -1) }, result: 'repaired' };
  }
  if (!isPlayable(key) || key === ' ') return ignored;
  const remaining = c.names.filter(n => !c.cleared.includes(n));
  const typed = c.typed + key;
  const hit = remaining.find(n => n.startsWith(typed));
  if (!hit) return { curse: c, result: 'wrong' };
  if (hit === typed) {
    const cleared = [...c.cleared, hit];
    const done = cleared.length >= c.names.length;
    return { curse: { ...c, typed: '', cleared }, result: done ? 'broken' : 'progress' };
  }
  return { curse: { ...c, typed }, result: 'progress' };
}
