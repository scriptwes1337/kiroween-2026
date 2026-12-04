import type { Battle, CurseState } from '../shared/engine/types.ts';
import { CURSE_TEXT } from '../shared/engine/curses.ts';
import { Button } from '../ui/Button.tsx';
import { seconds } from './format.ts';
import { ShieldSigil, WispSigil } from './cards/Sigils.tsx';
import styles from './CursePanel.module.css';

const ARROW_GLYPH: Record<string, string> = { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' };
const glyph = (k: string): string => ARROW_GLYPH[k] ?? k.toUpperCase();

function Body({ c, onKey }: { c: CurseState; onKey: (k: string) => void }) {
  if (c.kind === 'ink' || c.kind === 'mirror') {
    const shown = c.kind === 'mirror' ? c.shown : c.target;
    return (
      <div className={styles.body}>
        <p className={styles.word} data-curse-word={shown}>{shown}</p>
        {c.kind === 'mirror' ? <p className={styles.sub}>Type it backwards: <span className={styles.typed}>{c.typed}</span><span className={styles.wrong}>{c.wrong}</span></p>
          : <p className={styles.sub}>Typed: <span className={styles.typed}>{c.typed}</span><span className={styles.wrong}>{c.wrong}</span></p>}
      </div>
    );
  }
  if (c.kind === 'swarm') {
    return (
      <div className={styles.body}>
        <ul className={styles.ghosts}>
          {c.names.map(n => (
            <li key={n} className={c.cleared.includes(n) ? styles.cleared : ''} data-ghost={n}>
              <WispSigil /> {!c.cleared.includes(n) && c.typed && n.startsWith(c.typed) ? <><span className={styles.typed}>{c.typed}</span>{n.slice(c.typed.length)}</> : n}{c.cleared.includes(n) ? ' ✔' : ''}
            </li>
          ))}
        </ul>
        <p className={styles.sub}>Typed: <span className={styles.typed}>{c.typed}</span><span className={styles.wrong}>{c.wrong}</span></p>
      </div>
    );
  }
  const pad = c.kind === 'bones' ? ['j', 'k', 'l'] : ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
  return (
    <div className={styles.body}>
      <p className={styles.caption}>Order</p>
      <ol className={styles.keys} data-curse-keys={c.keys.join(',')} data-index={c.index}>
        {c.keys.map((k, i) => <li key={i} className={`${styles.key} ${i < c.index ? styles.done : i === c.index ? styles.now : ''}`}>{glyph(k)}</li>)}
      </ol>
      <p className={styles.caption}>Or tap</p>
      <div className={styles.pad} role="group" aria-label="Touch keys">
        {pad.map(k => <Button key={k} className={styles.padBtn} onActivate={() => onKey(k)} aria-label={`Press ${glyph(k)}`} data-pad={k}>{glyph(k)}</Button>)}
      </div>
    </div>
  );
}

/** An active curse is gameplay: its timer runs and is shown. It is not a dialog. */
export function CursePanel({ b, onKey }: { b: Battle; onKey: (k: string) => void }) {
  const c = b.sides.a.curse;
  if (!c) return null;
  const text = CURSE_TEXT[c.kind];
  const telegraph = c.phase === 'telegraph';
  return (
    <div className={`${styles.curse} ${telegraph ? styles.tele : ''}`} data-region="curse" data-curse={c.kind} data-phase={c.phase} data-typed={c.typed} data-wrong={c.wrong} data-index={c.index}>
      <div className={styles.head}>
        <span className={styles.defend}><ShieldSigil /> DEFEND</span>
        <span className={styles.title}>{text.title}</span>
        <span className={styles.timer} data-curse-timer>{telegraph ? `Starts in ${seconds(c.telegraphLeft)}` : `${seconds(c.timeLeft)} left`}</span>
      </div>
      {telegraph
        ? <p className={styles.instruction}>Get ready. {text.instruction} The clock starts in a moment.</p>
        : <>
          <p className={styles.instruction}>{text.instruction}</p>
          {c.restarts > 0 ? <p key={c.restarts} className={styles.again} data-start-again={c.restarts}>START AGAIN</p> : null}
          <Body c={c} onKey={onKey} />
        </>}
    </div>
  );
}
