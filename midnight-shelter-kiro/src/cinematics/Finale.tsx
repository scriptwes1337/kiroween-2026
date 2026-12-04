// The v4 finale screen: the finisher after a real winning seal, the player's death after a real loss, and the
// identity-neutral duel endings. One timeline drives the clip (when delivered), the authored layers and the captions.
// Skip (Enter/Esc, guarded 400 ms, no key repeat), pointer immediate, Space pauses everything, reduced motion shows
// a still and steps the same captions by hand. Nothing here advances the flow on a timer: the end waits for Continue.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Look } from '../services/storage.ts';
import { BOSS_ANCHORS } from '../ui/avatar/anchors.ts';
import { resolveAvatar } from '../ui/avatar/painted.ts';
import type { AvatarLook } from '../ui/avatar/painted.ts';
import { bossSrc } from '../ui/Portraits.tsx';
import { Button } from '../ui/Button.tsx';
import { WizardSvg } from '../ui/WizardSvg.tsx';
import { beatAt, stillOf, wantsVideo, withName } from './manifest.ts';
import type { BossId, FinaleSpec } from './manifest.ts';
import { finaleKey } from './keys.ts';
import styles from './Finale.module.css';

interface Props {
  spec: FinaleSpec;
  boss: BossId | null;
  /** The wizard drawn live over the clip: the player in story; in a duel, the DEFEATED wizard (rival or self). */
  look: Look;
  /** Accessible name and caption name of that wizard (duel captions use `{name}`). */
  subjectName?: string;
  /** Outcome from the player's perspective, from the real terminal result (story flow or the duel server). */
  outcome: 'won' | 'lost';
  /** Called once at mount (after a StrictMode remount too) to start this finale's own vocals; returns a canceller. */
  onVocals?: () => (() => void) | void;
  reduced: boolean;
  /** Flow guard: a key that opened this screen cannot also skip it. */
  guardUntil: number;
  onDone: (a: { origin: 'key' | 'pointer'; repeat: boolean }) => void;
  /** Effect cue (existing keys only). Called once per beat while playing. */
  onCue?: (key: string) => void;
  /** Pause or resume all audio with the timeline. */
  onPauseAudio?: (paused: boolean) => void;
}

// Stage geometry inside the 16:9 frame (viewBox 1600x900): the caster's side on the left (off-screen since v5), the boss on the right.
const WIZ = { x: 170, y: 250, h: 520 };
const BOSS = { x: 980, y: 150, h: 640 };

export function Finale({ spec, boss, look, subjectName = 'Your wizard', outcome, onVocals, reduced, guardUntil, onDone, onCue, onPauseAudio }: Props) {
  const [t, setT] = useState(0);
  const [paused, setPaused] = useState(false);
  const [step, setStep] = useState(0); // reduced motion: caption index stepped by hand
  // Failure is per clip (the seal-break prefix and the main clip can each fall back to their own still).
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});
  const videoRef = useRef<HTMLVideoElement>(null);
  const mountedAt = useRef(performance.now());
  const ended = reduced ? step >= spec.beats.length - 1 : t >= spec.duration;
  const beat = reduced ? Math.min(step, spec.beats.length - 1) : beatAt(spec, t);
  const current = spec.beats[beat];
  // v5 segments: an optional prefix (the player's preset seal-break film, its own `duration` seconds), then the main clip.
  const P = spec.prefix ? spec.prefix.duration : 0;
  const inPrefix = Boolean(spec.prefix) && (reduced ? beat === 0 : t < P);
  const active = inPrefix ? spec.prefix ?? null : spec.clip;
  const local = inPrefix ? t : Math.max(0, t - P);
  const failed = Boolean(active && failedIds[active.id]);
  const setFailed = useCallback(() => { if (active) setFailedIds(f => ({ ...f, [active.id]: true })); }, [active]);
  const state = useRef({ paused: false, t: 0, local: 0 });
  state.current = { paused, t, local };
  const video = wantsVideo(active, reduced, failed);

  // Timeline: one rAF loop; elapsed time only accumulates while not paused (and never with reduced motion).
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!state.current.paused) setT(x => Math.min(spec.duration, x + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, spec.duration]);

  // The clip follows the timeline (pause together; resync if it drifts or loads late). A refused play() other than
  // the expected AbortError (pause/unmount) switches to the poster with an honest label; the timeline goes on.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused || ended) { v.pause(); return; }
    void v.play().catch((e: unknown) => { if ((e as { name?: string })?.name !== 'AbortError') setFailed(); });
  }, [paused, ended, video, active?.id, setFailed]);
  useEffect(() => {
    const v = videoRef.current;
    if (v && Math.abs(v.currentTime - local) > 0.25 && Number.isFinite(v.duration)) v.currentTime = Math.min(local, v.duration);
  }, [local]);
  const onMeta = () => { const v = videoRef.current; if (v) v.currentTime = Math.min(state.current.local, Number.isFinite(v.duration) ? v.duration : state.current.local); };

  // This finale's own vocals (story death, duel endings): started once per mount; StrictMode's cleanup cancels the
  // first sequence before the remount starts it again, so it never plays twice.
  const vocals = useRef(onVocals);
  vocals.current = onVocals;
  useEffect(() => { const cancel = vocals.current?.(); return () => { if (typeof cancel === 'function') cancel(); }; }, []);

  // One cue per beat, only while it plays (not when paused, never with reduced motion's manual steps).
  const cued = useRef(-1);
  useEffect(() => {
    if (reduced || paused || beat === cued.current) return;
    cued.current = beat;
    const k = spec.beats[beat]?.cue;
    if (k) onCue?.(k);
  }, [beat, paused, reduced, spec.beats, onCue]);

  const togglePause = useCallback(() => {
    const next = !state.current.paused;
    setPaused(next);
    onPauseAudio?.(next);
  }, [onPauseAudio]);
  useEffect(() => () => onPauseAudio?.(false), [onPauseAudio]);

  const finish = useCallback((origin: 'key' | 'pointer', repeat: boolean) => onDone({ origin, repeat }), [onDone]);
  const nextStep = useCallback(() => setStep(s => Math.min(spec.beats.length - 1, s + 1)), [spec.beats.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const k = finaleKey({ key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, isComposing: e.isComposing, target: e.target }, { now: performance.now(), guardUntil, mountedAt: mountedAt.current, reduced, ended });
      if (!k) return;
      e.preventDefault();
      if (k === 'pause') togglePause();
      else if (k === 'step') nextStep();
      else if (k === 'done') finish('key', e.repeat);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guardUntil, reduced, ended, togglePause, nextStep, finish]);

  // v5: no live wizard is composited into the film any more (a drawn avatar over a photoreal clip was a mismatch, and a
  // painted preset is already shown by its own seal-break film). The beam therefore enters from the frame's left edge,
  // where the caster stands off-screen, and the wizard appears in a separate framed portrait in the dock.
  const av = resolveAvatar(look as AvatarLook);
  const bossA = boss ? BOSS_ANCHORS[boss] : { hand: { x: 0.2, y: 0.4 }, chest: { x: 0.5, y: 0.35 } };
  const bossW = BOSS.h * (683 / 1024);
  const from = { x: 0, y: WIZ.y + WIZ.h * 0.3 };
  const to = { x: BOSS.x + bossA.chest.x * bossW, y: BOSS.y + bossA.chest.y * BOSS.h };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const phase = current?.id ?? 'seal';
  const reached = (id: string) => spec.beats.findIndex(x => x.id === id) <= beat && spec.beats.some(x => x.id === id);
  const shattered = reached('shatter') || reached('claim');
  // The drawn wizard is the defeated one in a death or duel ending (panic), the caster in a finisher.
  const wizPose = spec.kind === 'finisher' ? (phase === 'beam' || phase === 'cast' ? 'cast' : 'idle') : 'panic';
  const still = !video ? (failed ? (active?.fallbackStill ?? stillOf(active)) : stillOf(active)) : null;
  const caption = withName(current?.caption ?? '', subjectName);
  const mediaStatus = !active ? 'authored' : failed ? 'failed' : active.status;
  // v7: a self-contained film (it shows the caster, the seal and the impact) gets no authored circle, beam, bloom or ash.
  const overlays = !(video && active?.selfContained);
  const flash = overlays && !reduced && current?.flash && t - (current?.at ?? 0) < 0.2;

  return (
    <section className={styles.finale} data-screen-name="finale" data-finale-kind={spec.kind} data-finale-id={spec.id} data-beat={phase} data-outcome={outcome}
      data-paused={paused ? 'true' : 'false'} data-ended={ended ? 'true' : 'false'} data-media={video ? 'video' : 'still'} data-media-status={mediaStatus}
      data-elapsed={t.toFixed(1)} data-segment={inPrefix ? 'seal-film' : 'main'} data-avatar-mode={av.mode}>
      <div className={`${styles.frame} ${styles[spec.kind] ?? ''}`} data-region="frame">
        {video && active
          ? <video key={active.id} ref={videoRef} className={styles.media} src={active.video} poster={active.poster} muted playsInline preload="auto" autoPlay onError={setFailed} onLoadedMetadata={onMeta} data-media="video" data-clip={active.id} />
          : still ? <img className={styles.media} src={still} alt="" data-media="still" /> : <span className={styles.void} aria-hidden="true" />}
        {/* Authored layers (code art). With a delivered clip they stay light: circle, beam, ashes, the live wizard. */}
        {boss && !video && spec.kind === 'finisher' && !reduced && !inPrefix
          ? <img className={`${styles.boss} ${shattered ? styles.bossGone : ''}`} src={bossSrc(boss, true)} alt=""
              style={{ left: pct(BOSS.x, 1600), top: pct(BOSS.y, 900), height: pct(BOSS.h, 900) }} data-layer="boss" />
          : null}
        <svg className={styles.overlay} viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
          {reached('circle') && !inPrefix && overlays ? (
            <g className={styles.circle} transform={`translate(${to.x} ${BOSS.y + BOSS.h * 0.92})`} data-layer="circle">
              <ellipse rx="300" ry="64" fill="none" stroke="#d4b06a" strokeWidth="4" strokeDasharray="22 12" />
              <ellipse rx="236" ry="48" fill="none" stroke="#e8a54b" strokeWidth="2" />
              {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0 -64 L6 -50 L-6 -50 Z" fill="#d4b06a" transform={`scale(1 0.22) rotate(${i * 30}) scale(1 4.5)`} />)}
            </g>
          ) : null}
          {phase === 'beam' && spec.kind === 'finisher' && overlays ? (
            <g data-layer="beam">
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#e8a54b" strokeWidth="14" strokeLinecap="round" opacity="0.35" />
              <line className={styles.beam} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#f1e6c8" strokeWidth="5" strokeLinecap="round" strokeDasharray="30 18" />
            </g>
          ) : null}
          {flash ? <circle cx={to.x} cy={to.y} r="120" fill="#e8a54b" opacity="0.35" data-layer="bloom" /> : null}
        </svg>
        {shattered && !reduced && !inPrefix && overlays ? (
          <span className={styles.ashes} style={{ left: pct(to.x, 1600), top: pct(to.y, 900) }} aria-hidden="true" data-layer="ashes">
            {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 20 + 7}deg`, ['--d' as string]: `${0.5 + (i % 5) / 8}`, animationDelay: `${(i % 6) * 0.12}s` } as CSSProperties} />)}
          </span>
        ) : null}
        {/* The drawn soul shape stands in only on the authored fallback still; a delivered poster is the clip's own release
            frame and already shows it, so the shape would be a duplicate artefact. */}
        {(reached('release') || reached('ash') || (spec.kind !== 'finisher' && reached('claim'))) && !video && still !== spec.clip?.poster ? <span className={`${styles.soul} ${spec.kind === 'death' ? styles.soulClaimed : ''}`} style={{ left: pct(to.x - 40, 1600) }} aria-hidden="true" data-layer="soul" /> : null}
        <span className={styles.barTop} aria-hidden="true" /><span className={styles.barBottom} aria-hidden="true" />
        <p className={styles.caption} role="status" aria-live="polite" data-caption>{caption}</p>
        {ended ? <p className={styles.title} data-finale-title>{spec.title}</p> : null}
        {!video && active ? <p className={styles.label} data-still-label>{active.status === 'pending' ? 'Still-image finale: the video is not delivered yet.' : failed ? 'Still image with authored effects: the video could not be played.' : reduced ? 'Still image (reduced motion).' : ''}</p> : null}
        {paused ? <p className={styles.pausedTag}>Paused. Press Space to resume.</p> : null}
      </div>
      <div className={styles.dock} data-region="dock">
        {/* The wizard, in its own frame beside the film: the player (story) or the defeated wizard (death, duel). */}
        <span className={`${styles.wizFrame} ${spec.kind === 'death' && reached('ash') ? styles.ashen : ''}`} data-layer="wizard-frame">
          <WizardSvg className={styles.wizFrameArt} look={look} view="bust" pose={wizPose} panic={wizPose === 'panic'} title={subjectName} />
        </span>
        <span className={styles.wizName} data-wizard-name>{subjectName}</span>
        <span className={styles.count}>{beat + 1} of {spec.beats.length}</span>
        {reduced && !ended ? <Button onActivate={nextStep} data-action="finale-next">Next (Enter)</Button> : null}
        {!reduced ? <Button onActivate={togglePause} aria-pressed={paused} data-action="finale-pause">{paused ? 'Resume (Space)' : 'Pause (Space)'}</Button> : null}
        <Button variant="primary" onActivate={a => finish(a.origin, a.repeat)} data-action={ended ? 'finale-continue' : 'finale-skip'}>
          {ended ? 'Continue (Enter)' : reduced ? 'Skip (Esc)' : 'Skip (Enter or Esc)'}
        </Button>
      </div>
    </section>
  );
}
