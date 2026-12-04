import type { Battle } from '../shared/engine/types.ts';
import { memoryExposure } from '../shared/engine/memory.ts';
import { Button } from '../ui/Button.tsx';
import { seconds } from './format.ts';
import styles from './MemoryPanel.module.css';

const Lock = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" className={styles.lock}>
    <rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor" />
    {open ? <path d="M8 11 V7 a4 4 0 0 1 8 0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" transform="translate(4 -2) rotate(14 12 7)" />
      : <path d="M8 11 V7 a4 4 0 0 1 8 0 V11" fill="none" stroke="currentColor" strokeWidth="2.4" />}
  </svg>
);

/** Memory ward in three unmistakable states: ready, LOCKED while studying, UNLOCKED while typing from memory. */
export function MemoryPanel({ b, onReady, onPeek }: { b: Battle; onReady: () => void; onPeek: () => void }) {
  const a = b.sides.a;
  const m = a.memory;
  const t = a.task;
  if (!m || !t) return null;
  const cost = b.config.peekCost;
  // v5: the reveal and Peek times are the engine's per-rival exposure (shorter against harder rivals; Training uses its own longer 6 s and 3 s), never a fixed 3 s.
  const exp = memoryExposure(b.config.chapter, b.config.mode);
  const secs = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} second${n === 1 ? '' : 's'}`;
  if (a.stage === 'memory-ready') {
    return (
      <div className={styles.memory} data-region="memory" data-memory="ready">
        <p className={styles.title}>MEMORY WARD</p>
        <p className={styles.lead} data-memory-reveal={exp.reveal}>Memorise the word before you type: press Enter when ready, it shows for up to {secs(exp.reveal)} (press Enter again to hide it sooner), then hides. While it is hidden, Enter peeks for {secs(exp.peek)}{cost > 0 ? ` (costs ${cost} Spirit)` : ''}.</p>
        <Button variant="primary" onActivate={onReady} data-action="memory-ready">I am ready (Enter)</Button>
      </div>
    );
  }
  if (a.stage === 'memory-study') {
    return (
      <div className={`${styles.memory} ${styles.locked}`} data-region="memory" data-memory="locked">
        <p className={styles.title}><Lock open={false} /> LOCKED. Memorise it.</p>
        <p className={styles.word} data-memory-word={m.word}>{m.word}</p>
        <p className={styles.lead} data-memory-hide-hint>Typing unlocks in {seconds(m.studyLeft)}, or press Enter to hide it now and start typing.</p>
      </div>
    );
  }
  const slots = [...m.word].map((_, i) => t.typed[i] ?? '_');
  return (
    <div className={`${styles.memory} ${styles.unlocked}`} data-region="memory" data-memory="unlocked" data-typed={t.typed} data-wrong={t.wrong}>
      <p className={styles.title}><Lock open /> UNLOCKED. Type it from memory.</p>
      <p className={styles.word} data-memory-slots aria-label={`${t.typed.length} of ${m.word.length} letters typed`}>
        {slots.map((c, i) => <span key={i} className={c === '_' ? styles.blank : styles.got}>{c}</span>)}
        {t.wrong ? <span className={styles.bad}>{t.wrong}</span> : null}
      </p>
      {a.jinx
        ? <p className={styles.jinx} data-jinx>WORD JINX: the memory ward resists. It costs a little Spirit instead.</p>
        : <Button onActivate={onPeek} data-action="peek" data-memory-peek={exp.peek}>Peek (Enter, {secs(exp.peek)}): {cost > 0 ? `costs ${cost} Spirit` : 'free in practice'}</Button>}
    </div>
  );
}
