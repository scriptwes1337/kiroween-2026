import styles from './Meter.module.css';

interface Props {
  value: number; max: number; label: string; tone?: 'spirit' | 'foe' | 'ult' | 'cast'; showNumber?: boolean; suffix?: string;
  /** Optional: id of the event that changed the value. Each new id plays one 400 ms pulse (red for loss, teal for gain). */
  pulseKey?: number;
  /** Optional: the change to print next to the bar ("−12", "+8"). Shown only with a pulseKey. */
  delta?: number;
  /** Optional visible text in place of "label value/max"; `label` stays the accessible name. */
  text?: string;
}

/**
 * A labelled bar. The number is always printed, so the bar is never the only carrier. On a loss a pale trailing
 * segment shrinks after a short delay so the size of the hit reads; reduced motion keeps a static outline and the
 * printed change only.
 */
export function Meter({ value, max, label, tone = 'spirit', showNumber = true, suffix = '', pulseKey, delta, text }: Props) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const pulse = pulseKey !== undefined && delta !== undefined && delta !== 0;
  const gain = (delta ?? 0) > 0;
  return (
    <div className={styles.meter} data-tone={tone} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}
      data-pulse={pulse ? (gain ? 'gain' : 'loss') : undefined}>
      <div className={styles.bar}>
        <div className={styles.trail} style={{ width: `${pct}%` }} />
        <div className={styles.fill} style={{ width: `${pct}%` }} />
        {pulse ? <span key={pulseKey} className={`${styles.flash} ${gain ? styles.gain : styles.loss}`} aria-hidden="true" /> : null}
        <span className={styles.text}>{text ?? `${label}${showNumber ? ` ${Math.round(value)}${suffix || `/${max}`}` : ''}`}</span>
      </div>
      {pulse ? <span key={`c${pulseKey}`} className={`${styles.delta} ${gain ? styles.gainText : styles.lossText}`} data-delta={delta}>{gain ? '+' : '−'}{Math.abs(delta ?? 0)}</span> : null}
    </div>
  );
}
