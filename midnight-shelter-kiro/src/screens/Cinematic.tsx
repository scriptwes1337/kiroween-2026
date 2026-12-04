import { useCallback, useEffect, useRef, useState } from 'react';
import { SPEAKER_NAMES, STORY_SCENES, VIDEOS, CHAPTERS } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import { GUARD_MS } from '../app/flow.ts';
import { CINEMATIC_BACK } from '../app/events.ts';
import { resolveVoice } from '../services/audio/director.ts';
import { Button } from '../ui/Button.tsx';
import { BossFace, CrestSvg, NpcFace, WardenSvg, WizardFace } from '../ui/Portraits.tsx';
import { npcFor } from '../ui/npc.ts';
import { storyFilmFor } from '../cinematics/v7Media.ts';
import styles from './Cinematic.module.css';

/** Where each clip is framed inside the wide frame. Cover crop, never stretched. */
const FOCUS: Record<string, string> = {
  'town-night': '50% 55%', 'town-dawn': '50% 60%', 'soul-taken': '50% 45%',
  'clown-intro': '50% 30%', 'clown-release': '50% 30%', 'undertaker-intro': '50% 30%', 'undertaker-release': '50% 30%',
  'revenant-intro': '50% 30%', 'revenant-release': '50% 30%', 'devil-intro': '50% 30%',
};

/**
 * v5 staged stills, for a scene that still uses its OLD clip only (v7: an Ember story film is never replaced: the
 * victory film plays from line 1 and holds its last frame). From a given line on, the scene shows a painted still. The dawn reunion
 * (/v5/scenes/dawn-reunion.webp: Rowan, Elias, Tomas with Nell, Mara) illustrates the victory narration and the
 * warden's last line. It is shown whole (contain, never cropped): Rowan stands at the far right edge of the painting.
 * The voiced text and the narrator copy are unchanged; the clip still plays for the Devil's line before it.
 */
const STAGED: Record<string, { fromLine: number; src: string; label: string }> = {
  victory: { fromLine: 1, src: '/v5/scenes/dawn-reunion.webp', label: 'Dawn in the square: Rowan, Elias, Tomas and Nell, and Mara.' },
};

function isNativeControl(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(el.tagName) || el.isContentEditable;
}

function Portrait({ scene, speaker, className }: { scene: string; speaker: string; className?: string }) {
  const app = useApp();
  if (speaker === 'player') return <WizardFace className={className} look={app.wizard} />;
  // v5: Warden Rowan's painted portrait (the drawn SVG is the fallback), and the freed people in their own release scenes.
  const npc = npcFor(scene, speaker);
  if (npc) return <NpcFace className={className} npc={npc} fallback={speaker === 'warden' ? <WardenSvg className={className} /> : <CrestSvg className={className} />} />;
  if (speaker === 'warden') return <WardenSvg className={className} />;
  const boss = CHAPTERS.find(c => c.boss === speaker);
  if (boss) return <BossFace className={className} boss={boss.boss} name={SPEAKER_NAMES[speaker] ?? speaker} />;
  return <CrestSvg className={className} />;
}

/**
 * Ten silent videos, one line at a time, dialogue dock at the exact bottom. Text never depends on video or audio.
 * v7: a scene with a delivered Ember story film (all ten) plays that film once, whole
 * (contain, never cropped) and holds its last frame. The scene title, chapter and note sit in a header row ABOVE the
 * art, so they never cover a face.
 */
export function Cinematic({ scene }: { scene: string }) {
  const app = useApp();
  const sc = STORY_SCENES[scene];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stagedFailed, setStagedFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const state = useRef({ i: 0, paused: false });
  state.current = { i, paused };
  const ember = storyFilmFor(scene);
  const entry = sc ? VIDEOS.find(v => v.key === sc.video) : undefined;
  const lines = sc?.lines ?? [];
  const line = lines[i];
  const last = i >= lines.length - 1;
  const stillOnly = app.reduced || failed || (!ember && !entry);

  // One voice line per dialogue line. A new line, pause, skip or leaving cancels the previous one.
  useEffect(() => {
    if (!line || paused) return;
    const key = resolveVoice(line.voice, app.wizard.voice);
    if (key) app.audio.playVoice(key); else app.audio.cancelVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, scene]);
  useEffect(() => () => app.audio.cancelVoice(), [app.audio]);
  // Focus lives on the dialogue dock, also after the Settings dialog closes (so Enter means Next, not Settings again).
  useEffect(() => {
    if (app.settingsOpen) return;
    const id = requestAnimationFrame(() => dockRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [app.settingsOpen]);

  const v = videoRef.current;
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    // v7: the clip plays once and then holds its last frame; resuming after the end never restarts it.
    if (paused) el.pause(); else if (!el.ended) void el.play().catch(() => undefined);
  }, [paused, stillOnly]);
  void v;

  const guarded = useCallback((repeat: boolean): boolean => repeat || performance.now() < app.guardUntil, [app.guardUntil]);

  const finish = useCallback((origin: 'key' | 'pointer', repeat = false) => {
    app.audio.cancelVoice();
    app.send({ type: 'next' }, { origin, repeat });
  }, [app]);
  // A key that advances one line also starts the guard, so a fast double Enter cannot skip a line unread.
  const lineAt = useRef(0);
  const next = useCallback((origin: 'key' | 'pointer', repeat = false) => {
    if (origin === 'key' && (repeat || performance.now() < Math.max(app.guardUntil, lineAt.current + GUARD_MS))) return;
    lineAt.current = performance.now();
    if (state.current.paused) setPaused(false);
    if (state.current.i >= lines.length - 1) { finish(origin, repeat); return; }
    setI(n => n + 1);
  }, [finish, lines.length, app.guardUntil]);
  const back = useCallback(() => { setPaused(false); setI(n => Math.max(0, n - 1)); }, []);
  const togglePause = useCallback(() => {
    const now = !state.current.paused;
    setPaused(now);
    if (now) app.audio.cancelVoice();
  }, [app.audio]);
  const skip = useCallback((origin: 'key' | 'pointer', repeat = false) => { app.audio.cancelVoice(); app.send({ type: 'skip' }, { origin, repeat }); }, [app]);

  useEffect(() => {
    const onBack = () => back();
    window.addEventListener(CINEMATIC_BACK, onBack);
    return () => window.removeEventListener(CINEMATIC_BACK, onBack);
  }, [back]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.querySelector('dialog[open]')) return;
      const native = isNativeControl(e.target);
      if (e.key === 'Enter' && !native) { e.preventDefault(); next('key', e.repeat); }
      else if (e.key === ' ' && !native) { e.preventDefault(); if (!e.repeat) togglePause(); }
      else if (e.key === 'Escape') { e.preventDefault(); if (!guarded(e.repeat)) skip('key', e.repeat); }
      else if (e.key === 'ArrowLeft' && !native) { e.preventDefault(); if (!e.repeat) back(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guarded, next, skip, back, togglePause]);

  if (!sc || !line) return null;
  const speaker = npcFor(scene, line.speaker)?.name ?? SPEAKER_NAMES[line.speaker] ?? line.speaker;
  const poster = ember ? ember.poster : entry ? `/${entry.poster}` : '';
  const src = ember ? ember.video : `/${entry?.mp4}`;
  // An Ember film is shown whole; an old clip keeps its framed cover crop.
  const fit = ember ? { objectFit: 'contain' as const } : { objectPosition: FOCUS[sc.video] ?? '50% 40%' };
  const staged = !ember && !stagedFailed && STAGED[scene] && i >= STAGED[scene].fromLine ? STAGED[scene] : null;
  return (
    <section className={styles.cine} data-screen-name="cinematic" data-scene={scene} data-line={i} data-lines={lines.length} data-paused={paused ? 'true' : 'false'} data-film={ember ? 'ember' : 'legacy'}>
      <header className={styles.head} data-region="scene-head">
        <div className={styles.titleCard}>
          <p className={styles.sceneTitle}>{sc.title}</p>
          <p className="label">{sc.chapter}{app.reduced ? ' · still image (reduced motion)' : failed ? ' · video unavailable, showing still' : ''}</p>
        </div>
        {line.note ? <p className={styles.note} data-note>{line.note}</p> : null}
      </header>
      <div className={`${styles.frame} ${ember ? styles.filmFrame : ''}`} data-region="frame">
        {staged
          ? <img className={`${styles.media} ${styles.staged}`} src={staged.src} alt={staged.label} data-media="staged" data-staged={staged.src} onError={() => setStagedFailed(true)} />
          : stillOnly
          ? <img className={styles.media} src={poster} alt="" style={fit} data-media="still" />
          : <video ref={videoRef} className={styles.media} src={src} poster={poster} muted playsInline autoPlay preload="metadata" style={fit}
              onError={() => setFailed(true)} data-media="video" data-video={src} />}
        {paused ? <p className={styles.pausedTag} data-paused-tag>Paused. Press Space to resume.</p> : null}
      </div>
      <div className={styles.dock} data-region="dock" ref={dockRef} tabIndex={-1} aria-label="Dialogue">
        <Portrait scene={scene} speaker={line.speaker} className={styles.portrait} />
        <div className={styles.say}>
          <p className={styles.speaker} data-speaker>{line.speaker === 'player' ? app.wizard.name || 'The Wayfarer' : speaker}</p>
          <p className={styles.line} data-line-text>{line.text}</p>
        </div>
        <div className={styles.buttons}>
          <Button onActivate={back} disabled={i === 0} data-action="cine-back">Back</Button>
          <Button variant="primary" onActivate={a => next(a.origin, a.repeat)} data-action="cine-next">{last ? 'Continue (Enter)' : 'Next (Enter)'}</Button>
          <Button onActivate={togglePause} aria-pressed={paused} data-action="cine-pause">{paused ? 'Resume (Space)' : 'Pause (Space)'}</Button>
          <Button onActivate={a => skip(a.origin, a.repeat)} data-action="cine-skip">Skip scene (Esc)</Button>
        </div>
        <p className={styles.count}>Line {i + 1} of {lines.length}</p>
      </div>
    </section>
  );
}
