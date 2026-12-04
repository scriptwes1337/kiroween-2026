import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../app/context.ts';
import { GUARD_MS } from '../app/flow.ts';
import { OPENING_PASSAGES, OPENING_SOUND_HINT } from '../content/opening.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Opening.module.css';

const voiceKey = (stem: string): string => `v7:${stem}`;

/**
 * v7 Play game opening: three film passages. Each shows one silent generated film (played once, then it holds its
 * last frame, shown whole) and speaks one narration line in Warden Rowan's voice; the full line is always on screen.
 * Manual flow only: Enter or Next goes to the next passage (key repeat and the first 400 ms are ignored, so a held key
 * never skips unread text), Back or Left goes back, Space pauses film and narration, Esc or Skip leaves. Nothing
 * advances by itself. Narration needs Sound on; a plain note says so (no dialog). Reduced motion shows the poster.
 * Pausing stops the narration (it does not resume mid-line, like every story line); the words stay on screen.
 */
export function Opening({ replay }: { replay: boolean }) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [filmEnded, setFilmEnded] = useState(false);
  const [narration, setNarration] = useState<'idle' | 'playing' | 'done' | 'stopped'>('idle');
  const videoRef = useRef<HTMLVideoElement>(null);
  const shownAt = useRef(performance.now());
  const spoken = useRef(-1);
  const p = OPENING_PASSAGES[i] ?? OPENING_PASSAGES[0];
  const last = i >= OPENING_PASSAGES.length - 1;
  const soundOn = app.audioStatus.enabled;
  const still = app.reduced || Boolean(p && failed[p.id]);

  useEffect(() => { shownAt.current = performance.now(); setFilmEnded(false); setPaused(false); setNarration('idle'); spoken.current = -1; }, [i]);

  // One narration line per passage, started once (also when Sound is switched on during the passage).
  const audio = app.audio;
  useEffect(() => {
    if (!p || paused || !soundOn || spoken.current === i) return;
    spoken.current = i;
    setNarration('playing');
    audio.playVoice(voiceKey(p.narration), () => setNarration('done'));
  }, [i, p, paused, soundOn, audio]);
  useEffect(() => () => audio.cancelVoice(), [audio]);

  // The film plays once and then holds its last frame; resuming after the end never restarts it.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (paused) el.pause(); else if (!el.ended) void el.play().catch(() => undefined);
  }, [paused, still, i]);

  const guarded = useCallback((repeat: boolean) => repeat || performance.now() < Math.max(app.guardUntil, shownAt.current + GUARD_MS), [app.guardUntil]);
  const done = useCallback((origin: 'key' | 'pointer', repeat = false) => { audio.cancelVoice(); app.send({ type: 'opening-done' }, { origin, repeat }); }, [app, audio]);
  const go = useCallback((n: number) => { audio.cancelVoice(); setI(Math.max(0, Math.min(OPENING_PASSAGES.length - 1, n))); }, [audio]);
  const next = useCallback((origin: 'key' | 'pointer', repeat = false) => {
    if (origin === 'key' && guarded(repeat)) return;
    if (last) done(origin, repeat); else go(i + 1);
  }, [guarded, last, done, go, i]);
  const back = useCallback(() => { if (i > 0) go(i - 1); }, [go, i]);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const togglePause = useCallback(() => {
    const now = !pausedRef.current;
    setPaused(now);
    if (now) { audio.cancelVoice(); setNarration(n => (n === 'playing' ? 'stopped' : n)); }
  }, [audio]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.querySelector('dialog[open]')) return;
      const t = e.target as HTMLElement | null;
      const native = Boolean(t && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t.tagName));
      if (e.key === 'Enter' && !native) { e.preventDefault(); next('key', e.repeat); }
      else if (e.key === ' ' && !native) { e.preventDefault(); if (!e.repeat) togglePause(); }
      else if (e.key === 'Escape') { e.preventDefault(); if (!guarded(e.repeat)) done('key', e.repeat); }
      else if (e.key === 'ArrowLeft' && !native) { e.preventDefault(); if (!e.repeat) back(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, done, guarded, back, togglePause]);

  if (!p) return null;
  return (
    <section className={styles.opening} data-screen-name="opening" data-passage={p.id} data-line={i} data-lines={OPENING_PASSAGES.length}
      data-replay={replay ? 'true' : 'false'} data-paused={paused ? 'true' : 'false'} data-film-ended={filmEnded ? 'true' : 'false'} data-narration={narration}>
      <div className={styles.frame} data-region="frame">
        {still
          ? <img key={`still-${p.id}`} className={styles.film} src={p.film.poster} alt="" data-media="still" data-opening-media="film" />
          : <video key={p.id} ref={videoRef} className={styles.film} src={p.film.video} poster={p.film.poster} muted playsInline autoPlay preload="auto"
              onEnded={() => setFilmEnded(true)} onError={() => setFailed(f => ({ ...f, [p.id]: true }))} data-media="video" data-opening-media="film" data-video={p.film.video} />}
        {paused ? <p className={styles.pausedTag} data-paused-tag>Paused. Press Space to resume.</p> : null}
        {failed[p.id] && !app.reduced ? <p className={styles.label} data-still-label>The film could not be played; showing a still.</p> : null}
      </div>
      <div className={styles.dock} data-region="dock">
        <p className={styles.speaker} data-speaker>{p.speaker}</p>
        <p className={styles.text} data-opening-text>{p.text}</p>
        {!soundOn ? <p className={styles.hint} data-sound-hint>{OPENING_SOUND_HINT}</p> : null}
        <div className={styles.buttons}>
          <Button onActivate={back} disabled={i === 0} data-action="opening-back">Back</Button>
          <Button variant="primary" autoFocus onActivate={a => next(a.origin === 'key' ? 'key' : 'pointer', a.repeat)} data-action="opening-next">{last ? 'Begin (Enter)' : 'Next (Enter)'}</Button>
          <Button onActivate={togglePause} aria-pressed={paused} data-action="opening-pause">{paused ? 'Resume (Space)' : 'Pause (Space)'}</Button>
          <Button onActivate={a => done(a.origin === 'key' ? 'key' : 'pointer', a.repeat)} data-action="opening-skip">Skip (Esc)</Button>
        </div>
        <p className={styles.count}>{i + 1} of {OPENING_PASSAGES.length}</p>
      </div>
    </section>
  );
}
