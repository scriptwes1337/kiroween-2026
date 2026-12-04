import type { RefObject } from 'react';
import type { Battle } from '../shared/engine/types.ts';
import { accuracyOf, effectivePace, sealInFlight } from '../shared/engine/battle.ts';
import type { Strip } from './stripEvent.ts';
import { percentDown } from './format.ts';
import styles from './TypingStrip.module.css';

function echoOf(b: Battle): { text: string; wrong: string; idle: string } {
  const a = b.sides.a;
  const c = a.curse;
  if (c && c.phase === 'active') {
    if (c.kind === 'bones' || c.kind === 'storm') return { text: `${c.index} of ${c.keys.length} keys`, wrong: '', idle: '' };
    return { text: c.typed, wrong: c.wrong, idle: 'Type the curse word.' };
  }
  const t = a.task;
  if ((a.stage === 'cast' || a.stage === 'final' || a.stage === 'memory-hidden') && t) {
    const word = t.typed.slice(t.typed.lastIndexOf(' ') + 1);
    return { text: word, wrong: t.wrong, idle: a.stage === 'memory-hidden' ? 'Type the word from memory.' : a.stage === 'final' ? 'Type the final seal.' : 'Type the spell.' };
  }
  if (a.stage === 'choose') return { text: '', wrong: '', idle: 'Press 1, 2 or 3 to choose a spell.' };
  if (a.stage === 'memory-ready') return { text: '', wrong: '', idle: 'Press Enter when you are ready.' };
  if (a.stage === 'memory-study') return { text: '', wrong: '', idle: 'Memorise the word. Enter hides it and starts typing.' };
  return { text: '', wrong: '', idle: sealInFlight(b, 'a') ? 'Your final seal is in flight.' : 'Wait for your next spell.' };
}

/** `observe`: a watch-only lesson. The letter echo stays; only the player input hints become observation text. */
interface Props { b: Battle; strip: Strip | null; inputRef: RefObject<HTMLInputElement | null>; shakeKey: number; observe?: boolean }

export function TypingStrip({ b, strip, inputRef, shakeKey, observe = false }: Props) {
  const raw = echoOf(b);
  const echo = observe ? { ...raw, idle: b.sides.a.stage === 'choose' ? 'Watch: the Wayfarer chooses a spell.' : raw.idle ? 'Watch: the Wayfarer types the spell.' : '' } : raw;
  // The engine's opening "Choose a spell card." prompt is for a player; in a watch-only lesson it would contradict the panel.
  const stripText = observe && strip && /Choose a spell card\.$/.test(strip.text) ? 'Watch the Wayfarer.' : strip?.text ?? 'Ready.';
  // A committed word (Space after a correct word) gives one short gold glint under the field.
  const t = b.sides.a.task;
  const wordKey = t && t.linked > 0 ? `w-${t.cardId}-${t.linked}` : null;
  // Red edge only for the player's own wrong input (recent, or still waiting for Backspace), never for being hit.
  const pending = Boolean(echo.wrong);
  const lastMine = [...b.events].reverse().find(e => (e.kind === 'typo' || e.kind === 'curse-reset') && e.side === 'a');
  const recent = lastMine && b.time - lastMine.at < 1 ? lastMine : undefined;
  const err = pending || Boolean(recent);
  const restart = [...b.events].reverse().find(e => e.kind === 'curse-reset' && e.side === 'a');
  const cue = restart && b.time - restart.at < 1 ? 'START AGAIN' : pending ? 'FIX THE WORD: Backspace' : recent ? 'WRONG KEY' : '';
  const acc = accuracyOf(b, 'a');
  // Pace is the engine's effective standard WPM over its recent window; accuracy is the lifetime score (informative only:
  // v5 removed the final-seal accuracy gate).
  const pace = effectivePace(b, 'a');
  const wpm = pace.wpm;
  const attempts = b.sides.a.ledger.attempts;
  return (
    <div className={styles.strip} data-region="typing">
      <p className={`${styles.event} ${strip?.urgent ? styles.urgent : ''}`} role="status" aria-live="polite" data-event-strip>{stripText}</p>
      <div className={styles.row}>
        <div className={`${styles.field} ${err ? styles.err : ''}`} data-error={err ? 'true' : 'false'}>
          <span key={`echo-${shakeKey}`} className={`${styles.echo} ${shakeKey ? styles.shake : ''}`} data-echo aria-hidden="true">
            {echo.text || echo.wrong ? <><span className={styles.good}>{echo.text}</span><span className={styles.bad}>{echo.wrong}</span><span className={styles.caret}>▍</span></> : <span className={styles.idle}>{echo.idle}</span>}
          </span>
          {wordKey ? <span key={wordKey} className={styles.commit} aria-hidden="true" data-word-commit={b.sides.a.task?.linked} /> : null}
          {cue ? <span key={`cue-${recent?.id ?? 'p'}`} className={styles.cue} data-typing-cue={cue}>{cue}</span> : null}
          <input ref={inputRef} className={styles.input} data-typing readOnly value="" aria-label={observe ? 'Typing field. Watch only: the Wayfarer types in this lesson.' : 'Typing field. Type the spell on a physical keyboard.'} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} inputMode="none"
            onBeforeInput={e => e.preventDefault()} onPaste={e => e.preventDefault()} onDrop={e => e.preventDefault()} onCut={e => e.preventDefault()} onChange={() => undefined} />
        </div>
        <p className={styles.stats} data-stats>
          Accuracy {attempts ? percentDown(acc) : '--'}<br />Pace {Math.round(wpm)} WPM (last {Math.round(pace.spanSeconds)}s)
        </p>
      </div>
      <p className={styles.phone}>{observe ? 'Watch only: the Wayfarer casts by itself. Pause and Skip still work.' : 'Typing needs a physical keyboard. Touch works for cards, curse keys, Peek, Soulfire and Pause.'}</p>
    </div>
  );
}
