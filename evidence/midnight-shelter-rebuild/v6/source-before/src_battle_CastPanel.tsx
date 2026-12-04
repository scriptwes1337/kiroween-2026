import type { Battle } from '../shared/engine/types.ts';
import { Stars } from '../ui/Stars.tsx';
import { FactChips } from './cards/CardParts.tsx';
import { Motif } from './cards/Motif.tsx';
import { SealTick } from './cards/Sigils.tsx';
import { motifOf } from './cards/motifs.ts';
import cardStyles from './cards/Card.module.css';
import { Incantation } from './Incantation.tsx';
import { plural, seconds, wordCount } from './format.ts';
import styles from './CastPanel.module.css';

interface Props { b: Battle; assist: boolean }

/** The chosen spell: SELECTED label, target, exact text and what finishing it does. */
export function CastPanel({ b, assist }: Props) {
  const a = b.sides.a;
  const t = a.task;
  if (!t) return null;
  const final = t.kind === 'final';
  const jinx = a.jinx;
  const applied = [...b.events].reverse().find(e => e.kind === 'jinx-applied' && e.target === 'a');
  const recentJinx = applied !== undefined && b.time - applied.at < 2;
  // The chosen card turns over into this panel. Keyed by the card and the hand round, so each choice plays the
  // hand-off once; it is decoration only (the engine already accepts typing). Slot -> horizontal origin of the turn.
  const slot = a.hand.findIndex(c => c.id === t.cardId);
  const fromX = slot < 0 ? 0 : (slot - 1) * 30;
  const motif = final ? 'seal' : motifOf(t.cardId);
  return (
    <div className={styles.cast} data-region="cast" data-final={final ? 'true' : undefined} data-stars={t.stars}>
      <div key={`${t.cardId}:${a.handRound}`} className={styles.handoff} style={{ ['--from-x' as string]: `${fromX}%` }} data-handoff={t.cardId}>
        <div className={styles.meta}>
          <span className={`${styles.plate} ${cardStyles.plate} ${cardStyles.plateCast}`} data-stars={t.stars}>
            <Motif motif={motif} cardId={t.cardId} className={cardStyles.motif} title={`${t.name} motif`} />
          </span>
          <span className={styles.titleBlock}>
            <span className={styles.titleRow}>
              <span className={styles.selected}>{final ? 'FINAL SEAL' : <><SealTick /> SELECTED</>}</span>
              <span className={styles.name}>{t.name}</span>
              {!final ? <span className={styles.stars}><Stars n={t.stars} /></span> : null}
            </span>
            <span className={styles.facts}>
              {final ? 'It must arrive and your accuracy must pass.' : `${plural(t.text.length, 'letter')}, ${plural(wordCount(t.text), 'word')}${t.heal > 0 ? ` · heals ${t.heal} Spirit when finished` : ' · hits on arrival'}`}
            </span>
          </span>
          {!final ? <span className={styles.chips}><FactChips damage={t.damage} heal={t.heal} letters={t.text.length} /></span> : null}
        </div>
      {jinx ? (
        <div className={styles.jinx} role="group" aria-label="Word jinx" data-jinx>
          <span className={styles.jinxTitle}>WORD JINX</span>
          <span className={styles.jinxBody}>
            {jinx.resisted
              ? `The ${t.kind === 'final' ? 'final seal' : 'memory ward'} resists. It costs a little Spirit instead.`
              : <><b data-jinx-old>{jinx.original}</b> → <b data-jinx-new>{jinx.replacement}</b>. Your unfinished word is cleared.</>}
          </span>
          <span className={styles.jinxTimer}>in {seconds(jinx.left)}</span>
        </div>
      ) : a.jinxNote && a.task ? (
        recentJinx
          ? <div className={styles.jinx} data-jinx-note><span className={styles.jinxTitle}>WORD JINX</span><span className={styles.jinxBody}><b>{a.jinxNote.original}</b> → <b>{a.jinxNote.replacement}</b>. Type the new word.</span></div>
          : <p className={styles.note} data-jinx-note>Word changed: {a.jinxNote.original} → {a.jinxNote.replacement}</p>
      ) : null}
        <div className={styles.text}><Incantation task={t} assist={assist} /></div>
      </div>
    </div>
  );
}
