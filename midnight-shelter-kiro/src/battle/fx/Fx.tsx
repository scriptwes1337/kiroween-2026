// Local, event-keyed effects. Each mounts with the id of the event that caused it, plays once (160-600 ms) and is
// removed by its owner after FX_WINDOW. No full-screen layers. Reduced motion: no particles or movement, the
// static outline/number remains (see fx.module.css).
import type { CSSProperties } from 'react';
import styles from './fx.module.css';

type Tone = 'gold' | 'blood' | 'teal' | 'violet' | 'ember';

/** Radial sparks or shards. Callers key it by the event id so each event plays it once. `count` <= 12. Angles are fixed per index, so it is deterministic. */
export function Burst({ id, tone, count = 8, size = 48, kind = 'spark', style }: { id: number; tone: Tone; count?: number; size?: number; kind?: 'spark' | 'shard'; style?: CSSProperties }) {
  const n = Math.min(12, count);
  return (
    <span className={`${styles.burst} ${styles[tone] ?? ''} ${styles[kind] ?? ''}`} style={{ ['--size' as string]: `${size}px`, ...style }} aria-hidden="true" data-fx={kind} data-fx-id={id}>
      {Array.from({ length: n }, (_, i) => <i key={i} style={{ ['--a' as string]: `${(360 / n) * i + (kind === 'shard' ? 13 : 0)}deg`, ['--d' as string]: `${0.6 + ((i * 37) % 5) / 10}` }} />)}
    </span>
  );
}

/** The staff streak: a thin bright line drawn from the caster toward the lane. */
export function Streak({ id, tone, style }: { id: number; tone: Tone; style?: CSSProperties }) {
  return <span className={`${styles.streak} ${styles[tone] ?? ''}`} style={style} aria-hidden="true" data-fx="streak" data-fx-id={id} />;
}

/** The clash mark: an eight-ray star at the meeting point with the label. */
export function ClashMark({ id, pos, removed }: { id: number; pos: number; removed?: number }) {
  return (
    <span className={styles.clash} style={{ ['--pos' as string]: pos }} aria-hidden="true" data-fx="clash" data-fx-id={id}>
      <svg viewBox="0 0 48 48"><path d="M24 2 L27 19 L44 8 L31 22 L46 26 L30 28 L40 44 L25 31 L20 46 L19 30 L4 40 L16 26 L2 20 L18 19 L8 6 L22 17 Z" /></svg>
      <b>{removed !== undefined && removed > 0 ? `CLASH −${removed}` : 'CLASH'}</b>
    </span>
  );
}
