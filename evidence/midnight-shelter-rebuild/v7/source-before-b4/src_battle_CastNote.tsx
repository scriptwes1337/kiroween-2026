import styles from './CastNote.module.css';

/**
 * v6 non-blocking caster pop-up over one actor: "Preparing: <spell>" while the spell is typed or wound up, then
 * "Released: <spell>" for the release window. Visual only (aria-hidden): the event strip stays the single announced
 * live region, so nothing is read twice. It sits over the actor's figure, never over the typing strip, cards or lane,
 * takes no focus and blocks no input. Keyed by event so it only re-mounts on a new prepare or release.
 */
export function CastNote({ side, caption }: { side: 'a' | 'b'; caption: { kind: 'prepare' | 'release'; spell: string; id: string } | null }) {
  if (!caption) return null;
  return (
    <p key={caption.id} className={`${styles.note} ${caption.kind === 'release' ? styles.release : styles.prepare}`} aria-hidden="true"
      data-cast-note={side} data-cast-kind={caption.kind} data-cast-spell={caption.spell}>
      <span className={styles.verb}>{caption.kind === 'release' ? 'Released' : 'Preparing'}</span> {caption.spell}
    </p>
  );
}
