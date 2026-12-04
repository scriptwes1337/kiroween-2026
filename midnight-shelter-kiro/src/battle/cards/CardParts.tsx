// Pieces shared by the hand and the casting panel: the motif plate, the rarity corners and the fact chips.
import { Stars } from '../../ui/Stars.tsx';
import { Motif } from './Motif.tsx';
import { difficultyPips, motifOf } from './motifs.ts';
import styles from './Card.module.css';

/** Filigree corner (gold and ember frames). One path, mirrored by CSS for the other corners. */
function Corner({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 22 L2 8 Q2 2 8 2 L22 2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M6 18 Q6 6 18 6" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="6" cy="6" r="2" fill="currentColor" />
    </svg>
  );
}

/** Rarity ornaments: studs for 3 stars, filigree for 4 and 5. Purely decorative; the stars are always printed too. */
export function RarityCorners({ stars }: { stars: number }) {
  if (stars < 3) return null;
  if (stars === 3) return <span className={styles.studs} aria-hidden="true"><i /><i /><i /><i /></span>;
  return (
    <span className={styles.filigree} aria-hidden="true">
      <Corner className={styles.tl} /><Corner className={styles.tr} /><Corner className={styles.bl} /><Corner className={styles.br} />
    </span>
  );
}

export function MotifPlate({ cardId, name, size = 'card' }: { cardId: string; name: string; size?: 'card' | 'cast' | 'phone' }) {
  return (
    <span className={`${styles.plate} ${size === 'cast' ? styles.plateCast : size === 'phone' ? styles.platePhone : styles.plateCard}`}>
      <Motif motif={motifOf(cardId)} cardId={cardId} className={styles.motif} title={`${name} motif`} />
    </span>
  );
}

export function NameStars({ name, stars }: { name: string; stars: number }) {
  return (
    <span className={styles.nameBlock}>
      <span className={styles.name}>{name}</span>
      <span className={styles.stars}><Stars n={stars} /></span>
    </span>
  );
}

/** Damage and heal chips (icons plus numbers, 18 px) and the cast difficulty pips with an accessible label. */
export function FactChips({ damage, heal, letters, healNote }: { damage: number; heal: number; letters: number; healNote?: string }) {
  const pips = difficultyPips(letters);
  return (
    <span className={styles.chips}>
      <span className={styles.dmg} title="Damage when it arrives"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14 L12 4 M10 2 L14 6 M4 10 L6 12 M14 14 L4 4 M6 2 L2 6 M12 10 L10 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg><span><span className="sr-only">Damage </span>{damage}<span className="sr-only">. </span></span></span>
      {heal > 0 ? <span className={styles.heal} title={healNote ?? 'Heals after you finish typing'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 L8 14 M2 8 L14 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg><span><span className="sr-only">Heal </span>{heal}<span className="sr-only">. </span></span></span> : null}
      <span className={styles.pips} role="img" aria-label={`Cast difficulty ${pips} of 5`} data-difficulty={pips}>
        {[1, 2, 3, 4, 5].map(n => <i key={n} className={n <= pips ? styles.pipOn : styles.pipOff} />)}
      </span>
    </span>
  );
}
