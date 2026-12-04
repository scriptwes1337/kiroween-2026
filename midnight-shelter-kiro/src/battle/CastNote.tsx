import styles from './CastNote.module.css';

/**
 * v6 caster state label: "Preparing" / "Released" and the spell, for one actor. Visual only (aria-hidden): the event
 * strip stays the single announced live region. v7 batch 4: it sits in its own RESERVED row of the actor column, between
 * the chip and the figure, so it never covers the face or the art and never wraps a long spell over several lines
 * (two fixed lines, the spell ellipsised with the full name in its title). The row is always present, so the figure
 * does not jump when a label appears.
 */
export function CastNote({ side, caption }: { side: 'a' | 'b'; caption: { kind: 'prepare' | 'release'; spell: string; id: string } | null }) {
  if (!caption) return <p className={styles.slot} aria-hidden="true" data-cast-slot={side} />;
  return (
    <p key={caption.id} className={`${styles.slot} ${styles.note} ${caption.kind === 'release' ? styles.release : styles.prepare}`} aria-hidden="true"
      data-cast-slot={side} data-cast-note={side} data-cast-kind={caption.kind} data-cast-spell={caption.spell} title={caption.spell}>
      <span className={styles.verb}>{caption.kind === 'release' ? 'Released' : 'Preparing'}</span>
      <span className={styles.spell}>{caption.spell}</span>
    </p>
  );
}
