import styles from './SealStrike.module.css';

/** Local, non-blocking hold over the frozen battle: letterbox bars close in and the seal sigil burns once. */
export function SealStrike({ boss }: { boss: string }) {
  return (
    <div className={styles.hold} data-seal-strike aria-live="polite">
      <span className={styles.barTop} aria-hidden="true" /><span className={styles.barBottom} aria-hidden="true" />
      <svg className={styles.sigil} viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="#d4b06a" strokeWidth="4" strokeDasharray="14 8" />
        <path d="M60 14 L72 48 L106 48 L78 68 L88 102 L60 82 L32 102 L42 68 L14 48 L48 48 Z" fill="none" stroke="#e8a54b" strokeWidth="3" />
      </svg>
      <p className={styles.text}>The seal strikes {boss}.</p>
    </div>
  );
}
