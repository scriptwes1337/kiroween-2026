import type { Task } from '../shared/engine/types.ts';
import styles from './Incantation.module.css';

/** The exact text of the spell: typed part, wrong part (red), and what is left. Rendered from engine state. */
export function Incantation({ task, assist, size = 'large' }: { task: Task; assist: boolean; size?: 'large' | 'small' }) {
  const { text, typed, wrong } = task;
  const rest = text.slice(typed.length);
  const next = rest[0] ?? '';
  return (
    <p className={`${styles.text} ${size === 'small' ? styles.small : ''}`} data-text={text} data-typed={typed} data-wrong={wrong} aria-label={`Type: ${text}`}>
      <span className={styles.typed}>{typed}</span>
      {wrong ? <span className={styles.wrong}>{wrong}</span> : null}
      {next ? <span className={`${styles.next} ${wrong ? styles.dim : ''}`}>{next === ' ' ? '\u2423' : next}</span> : null}
      <span className={styles.rest}>{rest.slice(1)}</span>
      {wrong && assist ? <span className={styles.assist}> ← Backspace</span> : null}
    </p>
  );
}
