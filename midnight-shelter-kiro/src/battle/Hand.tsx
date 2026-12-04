import type { Battle } from '../shared/engine/types.ts';
import { BALANCE } from '../shared/engine/balance.ts';
import { FactChips, MotifPlate, NameStars, RarityCorners } from './cards/CardParts.tsx';
import cardStyles from './cards/Card.module.css';
import { plural, riskOf, wordCount } from './format.ts';
import styles from './Hand.module.css';

/**
 * Three illustrated cards with every fact needed to choose: motif, rarity frame and stars, the exact incantation,
 * damage and heal, cast difficulty with the real letter and word counts, and the risk of a typo.
 * The choose instruction lives in the stage route line and the footer; a hidden heading names the region.
 */
export function Hand({ b, onChoose }: { b: Battle; onChoose: (n: number) => void }) {
  const a = b.sides.a;
  return (
    <div className={styles.hand} data-region="hand" key={a.handRound}>
      <p className="sr-only">Choose a spell: press 1, 2 or 3, or tap a card. Target: {b.config.names.b}.</p>
      <div className={styles.cards}>
        {a.hand.map((c, i) => {
          const letters = c.text.length;
          const full = c.effect === 'ward' && a.spirit >= BALANCE.maxSpirit;
          const heal = Math.min(c.heal, BALANCE.maxSpirit - a.spirit);
          return (
            <button key={c.id} type="button" className={cardStyles.card} onClick={() => onChoose(i + 1)} style={{ ['--i' as string]: i }}
              data-card={c.id} data-effect={c.effect} data-slot={i + 1} data-text={c.text} data-stars={c.stars} data-damage={c.power} data-heal={c.heal} data-full={full ? 'true' : 'false'}
              aria-label={`${i + 1}: ${c.name}, ${c.stars} stars, ${c.power} damage${c.heal > 0 ? `, heals ${heal}` : ''}. Type: ${c.text}`}>
              <RarityCorners stars={c.stars} />
              {c.effect === 'ward' ? <span className={`${cardStyles.ribbon} ${full ? cardStyles.ribbonFull : ''}`}>{full ? 'SPIRIT FULL' : 'WARD'}</span> : null}
              <MotifPlate cardId={c.id} name={c.name} />
              <span className={cardStyles.head}>
                <span className={cardStyles.keyRow}><kbd className={cardStyles.key}>{i + 1}</kbd><NameStars name={c.name} stars={c.stars} /></span>
              </span>
              <span className={cardStyles.text}>{c.text}</span>
              <FactChips damage={c.power} heal={c.heal} letters={letters} />
              <span className={cardStyles.facts}>
                {plural(letters, 'letter')}, {plural(wordCount(c.text), 'word')} · Risk {riskOf(letters)} · typo −{b.config.typoDamage}
                {c.effect === 'ward' ? <><br />{full ? 'Ward: Spirit is full, so the heal would be wasted.' : `Ward: heals ${heal} Spirit after you finish typing it.`}</> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
