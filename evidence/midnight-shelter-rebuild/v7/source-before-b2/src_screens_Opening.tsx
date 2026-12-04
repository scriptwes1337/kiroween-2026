import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../app/context.ts';
import { GUARD_MS } from '../app/flow.ts';
import { OPENING_FILM, OPENING_SHOTS } from '../content/opening.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Opening.module.css';

/**
 * v7 Play game opening: one narration card per shot (the premise, the hero's role, the enemy roll call) over real
 * canonical stills. Manual flow only: Enter or Next advances one card (key repeat and the first 400 ms of a card are
 * ignored, so a held key never skips unread text), Back goes back, Esc or Skip leaves. It never advances on a timer.
 * The generated film is pending (OPENING_FILM), and the label says this is a still storyboard.
 */
export function Opening({ replay }: { replay: boolean }) {
  const app = useApp();
  const [i, setI] = useState(0);
  const shownAt = useRef(performance.now());
  useEffect(() => { shownAt.current = performance.now(); }, [i]);
  const shot = OPENING_SHOTS[i] ?? OPENING_SHOTS[0];
  const last = i >= OPENING_SHOTS.length - 1;
  const guarded = useCallback((repeat: boolean) => repeat || performance.now() < Math.max(app.guardUntil, shownAt.current + GUARD_MS), [app.guardUntil]);
  const done = useCallback((origin: 'key' | 'pointer', repeat = false) => app.send({ type: 'opening-done' }, { origin, repeat }), [app]);
  const next = useCallback((origin: 'key' | 'pointer', repeat = false) => {
    if (origin === 'key' && guarded(repeat)) return;
    if (last) done(origin, repeat); else setI(x => x + 1);
  }, [guarded, last, done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.querySelector('dialog[open]')) return;
      const t = e.target as HTMLElement | null;
      const native = Boolean(t && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t.tagName));
      if (e.key === 'Enter' && !native) { e.preventDefault(); next('key', e.repeat); }
      else if (e.key === 'Escape') { e.preventDefault(); if (!guarded(e.repeat)) done('key', e.repeat); }
      else if (e.key === 'ArrowLeft' && !native) { e.preventDefault(); if (!e.repeat) setI(x => Math.max(0, x - 1)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, done, guarded]);
  if (!shot) return null;
  return (
    <section className={styles.opening} data-screen-name="opening" data-shot={shot.id} data-line={i} data-lines={OPENING_SHOTS.length} data-replay={replay ? 'true' : 'false'}>
      <div className={`${styles.frame} ${shot.fit === 'figure' ? styles.figureFrame : ''}`} data-region="frame">
        <img key={shot.id} className={shot.fit === 'figure' ? styles.figure : styles.scene} src={shot.still} alt={shot.name ?? ''} data-opening-still={shot.still} />
        {shot.name ? <p className={styles.card} data-rollcall={shot.id}><span className={styles.name}>{shot.name}</span><span className={styles.role}>{shot.role}</span></p> : null}
        <p className={styles.label} data-opening-media={OPENING_FILM.status === 'pending' ? 'storyboard' : 'film'}>Still storyboard (the opening film is not delivered yet).</p>
      </div>
      <div className={styles.dock} data-region="dock">
        <p className={styles.text} data-opening-text>{shot.text}</p>
        <div className={styles.buttons}>
          <Button onActivate={() => setI(x => Math.max(0, x - 1))} disabled={i === 0} data-action="opening-back">Back</Button>
          <Button variant="primary" autoFocus onActivate={a => next(a.origin === 'key' ? 'key' : 'pointer', a.repeat)} data-action="opening-next">{last ? 'Begin (Enter)' : 'Next (Enter)'}</Button>
          <Button onActivate={a => done(a.origin === 'key' ? 'key' : 'pointer', a.repeat)} data-action="opening-skip">Skip (Esc)</Button>
        </div>
        <p className={styles.count}>{i + 1} of {OPENING_SHOTS.length}</p>
      </div>
    </section>
  );
}
