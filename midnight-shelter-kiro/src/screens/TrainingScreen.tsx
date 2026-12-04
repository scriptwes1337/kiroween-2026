import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useApp } from '../app/context.ts';
import { HERO_NAME } from '../app/hero.ts';
import { BattleView } from '../battle/BattleView.tsx';
import { useBattleScreen } from '../battle/useBattleScreen.ts';
import { trainingConfig, TRAINING_STEPS } from '../shared/engine/modes.ts';
import type { TrainingStep } from '../shared/engine/modes.ts';
import { Button } from '../ui/Button.tsx';
import styles from './TrainingScreen.module.css';
import { clipVoiceKey, entryClip, hasClip, isTutorialVoice, narrationMoment, readHoldMs } from './training/narration.ts';
import { DEMO_LABEL, bossDemoNext, freshDemo } from './training/bossDemo.ts';
import type { DemoStep } from './training/bossDemo.ts';
import { Dialog, DIALOG_GUARD_MS, DialogButton } from '../ui/Dialog.tsx';
import { LESSONS, opensFrozen, lessonDone, lessonDoneText, lessonFailed, lessonExample, lessonFocus, lessonTask, typoDemoKeys } from './training/lessons.ts';

/** The previous lesson's acknowledgement stays this long beside the next action, even if the player acts at once. */
export const ACK_MS = 6500;

/**
 * v7 guided tutorial: one real-engine lesson per TRAINING_STEPS entry (the count comes from that list).
 * - Every lesson except the five timed curse drills is playable the moment it opens: the instruction names the first
 *   action (click a card or press 1, 2 or 3) and follows what the player really does.
 * - The five timed curse drills open frozen with a labelled "Start curse challenge" button, so time never runs while reading.
 *   Lesson 14 opens frozen behind "Watch demonstration": the Wayfarer then plays the real encounter (training/bossDemo.ts).
 * - A real success is acknowledged, then the next lesson opens once, automatically (the map after the last). The timer
 *   is cancelled by a pause, Settings, leaving, or Skip, and starts over after a resume.
 * - A failure stops with the hint and "Try again"; nothing retries by itself. Enter is not lesson navigation: buttons
 *   keep their native keyboard activation, and Enter/Shift+Enter keep their battle meaning.
 */
export function TrainingScreen({ step }: { step: number }) {
  const [attempt, setAttempt] = useState(0);
  const [carry, setCarry] = useState<{ to: number; text: string } | null>(null);
  const carried = carry?.to === step ? carry.text : null;
  return <LessonRun key={`${step}:${attempt}`} step={step} carried={carried} onCarry={text => setCarry({ to: step + 1, text })} onRetry={() => { setCarry(null); setAttempt(n => n + 1); }} />;
}

function LessonRun({ step, carried, onCarry, onRetry }: { step: number; carried: string | null; onCarry: (text: string) => void; onRetry: () => void }) {
  const app = useApp();
  const key = TRAINING_STEPS[Math.min(step, TRAINING_STEPS.length - 1)] as TrainingStep;
  const lesson = LESSONS[key];
  /** Opens frozen behind a button: the timed curse drills (Start curse challenge) and the lesson 14 demonstration (Watch demonstration). */
  const frozenStart = opensFrozen(key);
  const makeConfig = useMemo(() => {
    const seed = (app.seedBase ?? 7000) + step;
    return () => trainingConfig(key, seed, HERO_NAME);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [started, setStarted] = useState(!frozenStart);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ackOn, setAckOn] = useState(carried !== null);
  const state = useRef({ started, done, failed });
  state.current = { started, done, failed };
  /** When the current phase began: a key held across the change (finishing a spell, a held digit) must not act on it. */
  const phaseAt = useRef(performance.now());
  const advanced = useRef(false);
  const demoRef = useRef(false);
  const startRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const goNextRef = useRef<() => void>(() => undefined);
  const keyGuardRef = useRef<(repeat: boolean) => boolean>(() => true);
  const keyGuarded = (repeat: boolean): boolean => repeat || performance.now() < Math.max(app.guardUntil, phaseAt.current + DIALOG_GUARD_MS);
  keyGuardRef.current = keyGuarded;
  // Keys the lesson screen consumes before the battle: everything while a result or a timed brief is showing (a key typed
  // for the last step cannot act on the next one), and the auto-repeat of a key held across a phase change. A first
  // genuine press (a card digit, the first letter) is never swallowed. Tab and Escape keep their normal meaning.
  const interceptKey = useMemo(() => (e: KeyboardEvent): boolean => {
    if (e.key === 'Escape' || e.key === 'Tab') return false;
    const s = state.current;
    // A finished lesson: a plain Enter (one press, not a repeat, after the 400 ms phase guard) goes to the next lesson, whatever has
    // focus (a focused button keeps its own native activation and never reaches here). Everything else is swallowed.
    if (s.done && e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!keyGuardRef.current(e.repeat)) goNextRef.current();
      return true;
    }
    if (s.done || s.failed || !s.started || demoRef.current) { e.preventDefault(); return true; }
    if (e.repeat && performance.now() < phaseAt.current + DIALOG_GUARD_MS) { e.preventDefault(); return true; }
    return false;
  }, []);
  // Start never types or confirms anything in the battle; focus moves to the typing field (no focus left on a removed button).
  const start = (): void => { if (lastClip.current) app.audio.cancelVoiceIf(clipVoiceKey(lastClip.current)); phaseAt.current = performance.now(); setStarted(true); requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true })); };
  // The engine is frozen while a timed drill is explained (and while a result or hint is read).
  const { b, send, actions, inputRef, localPause, setLocalPause, held } = useBattleScreen({ makeConfig, boss: 'clown', interceptKey, externalPause: !started || done || failed, audioLiveWhileFrozen: !started });
  const paused = localPause || app.settingsOpen;
  const bRef = useRef(b);
  bRef.current = b;

  // Typo lesson: after the player's card choice, the game itself types a short correct prefix and then one wrong key
  // through the real engine key intents, so the typo appears for real. Keys are swallowed only while that runs.
  const [demoDone, setDemoDone] = useState(false);
  const aNow = b.sides.a;
  const demoOn = key === 'typo' && started && !done && !failed && !demoDone && aNow.stage === 'cast' && Boolean(aNow.task) && aNow.ledger.mistakes === 0;
  demoRef.current = demoOn || (key === 'boss' && started && !done && !failed);
  useEffect(() => {
    if (!demoOn || paused) return;
    let id = 0;
    const cadence = app.reduced ? 160 : 520;
    const tick = (): void => {
      const cur = bRef.current; const a = cur.sides.a; const t = a.task;
      if (cur.phase !== 'playing' || !t) { id = window.setTimeout(tick, cadence); return; }
      if (a.ledger.mistakes > 0 || t.wrong) { setDemoDone(true); return; }
      const { prefix, wrong } = typoDemoKeys(t.text);
      if (t.typed.length < prefix.length) { send({ t: 'key', key: t.text[t.typed.length] as string }); id = window.setTimeout(tick, cadence); return; }
      send({ t: 'key', key: wrong });
      setDemoDone(true);
    };
    id = window.setTimeout(tick, app.reduced ? 200 : 700);
    return () => window.clearTimeout(id);
  }, [demoOn, paused, app.reduced, send]);

  useEffect(() => {
    if (!started || done || failed) return;
    if (lessonDone(key, b)) { phaseAt.current = performance.now(); setDone(true); }
    else if (lessonFailed(key, b)) { phaseAt.current = performance.now(); setFailed(true); }
  }, [b, key, started, done, failed]);

  // An immediately playable lesson takes keyboard focus on arrival, so the first letter has somewhere to go.
  useEffect(() => {
    if (frozenStart) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [frozenStart, inputRef]);

  // Lesson 14: the Wayfarer plays the real encounter through ordinary engine intents (training/bossDemo.ts) once the player
  // presses Watch demonstration. Player casting input is blocked meanwhile (keys and card clicks); Pause, Settings and Skip still
  // work, and a pause holds the demonstration exactly where it was (its notice-reading time counts only while it runs).
  const bossDemo = key === 'boss' && started && !done && !failed;
  const [demoStep, setDemoStep] = useState<DemoStep>('weaken');
  const demoMem = useRef(freshDemo());
  const demoClock = useRef({ total: 0, last: 0 });
  useEffect(() => {
    if (!bossDemo || paused) return;
    demoClock.current.last = performance.now();
    const id = window.setInterval(() => {
      const t = performance.now();
      demoClock.current.total += (t - demoClock.current.last) / 1000;
      demoClock.current.last = t;
      const r = bossDemoNext(bRef.current, demoMem.current, demoClock.current.total);
      setDemoStep(r.step);
      if (r.intent) { const { side: _s, ...rest } = r.intent; void _s; send(rest); }
    }, 40);
    return () => window.clearInterval(id);
  }, [bossDemo, paused, send]);
  // Choosing a card (by key or click) moves focus to the typing field once the stage leaves "choose".
  const stage = b.sides.a.stage;
  useEffect(() => {
    if (!started || done || failed || stage === 'choose' || b.phase !== 'playing' || document.querySelector('dialog[open]')) return;
    if (document.activeElement !== inputRef.current) inputRef.current?.focus({ preventScroll: true });
  }, [stage, started, done, failed, b.phase, inputRef]);

  // After a real success: one automatic advance after a hold derived from the text's word count (3 s floor, longer for the
  // last lesson). Paused/Settings (or leaving, via cleanup) cancels it; a resume starts over. "Next lesson" does it at once.
  const last = step + 1 >= TRAINING_STEPS.length;
  const doneText = done ? lessonDoneText(key, b) : '';
  const holdMs = done ? readHoldMs(doneText, last) : 0;
  const goNext = (): void => {
    if (advanced.current || paused) return;
    advanced.current = true;
    if (!last) onCarry(lesson.ack);
    app.send({ type: 'training-next' }, { origin: 'system' });
  };
  goNextRef.current = goNext;
  // On success focus moves to the large Next lesson button (its native Enter and click work too); a resume restores it there.
  useEffect(() => { if (done) nextRef.current?.focus({ preventScroll: true }); }, [done]);
  useEffect(() => {
    if (!done || paused) return;
    const id = window.setTimeout(goNext, holdMs);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, paused, holdMs]);
  // The carried acknowledgement stays for ACK_MS (about 6.5 s) even if the player acts at once; it never covers the action.
  useEffect(() => {
    if (!ackOn) return;
    const id = window.setTimeout(() => setAckOn(false), ACK_MS);
    return () => window.clearTimeout(id);
  }, [ackOn]);

  // While the demonstration plays, the player's cast controls do nothing (only Continue on a held notice or film stays real).
  const watchActions = useMemo(() => ({ ...actions, choose: () => undefined, curseKey: () => undefined, ultimate: () => undefined, peek: () => undefined }), [actions]);
  const phase = !started ? 'brief' : done ? 'done' : failed ? 'failed' : 'practice';
  const text = !started ? lesson.brief : done ? doneText : failed ? lesson.retry ?? 'Try again.' : lessonTask(key, b, demoOn);
  const example = done || failed ? [] : lessonExample(key, b, started);
  const focus = started && !done && !failed ? lessonFocus(key, b) : null;

  // Narration: the shipped MiniMax recording of the lesson's entry and a few stable handoffs, through the game's own voice
  // bus (app.audio.playVoice). No synthesized fallback: with no clip, no Sound or mute, the panel stays silent and complete.
  // Pause, Settings, Sound off and mute cancel it (the audio service does that); Start, retry, skip and leaving cancel it here.
  // A game voice, the final-seal recitation or a film is never interrupted: the cue waits for them.
  const st = app.audioStatus;
  const soundOn = st.enabled && !app.settings.muted;
  const gameBusy = Boolean((st.voice && !isTutorialVoice(st.voice)) || st.seal || st.reaction) || b.phase === 'cutin' || b.phase === 'powerup' || b.phase === 'ult-hit';
  const moment = narrationMoment(key, b, { started, done, failed });
  const playable = moment && hasClip(moment.clip) ? moment : null;
  const spokenId = useRef<string | null>(null);
  const lastClip = useRef<string | null>(null);
  useEffect(() => {
    if (!playable || !soundOn || paused || gameBusy || spokenId.current === playable.id) return;
    spokenId.current = playable.id; lastClip.current = playable.clip;
    app.audio.playVoice(clipVoiceKey(playable.clip));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playable?.id, soundOn, paused, gameBusy]);
  // Leaving (skip, retry, advance, unmount) cancels this lesson's own pending or playing cue, never another voice.
  const audioRef = useRef(app.audio);
  // The cleanup also forgets what was cued: under React StrictMode (dev) effects are torn down and set up again on mount, and
  // the re-run must be allowed to cue again after its pending clip was cancelled. A pause never runs this cleanup.
  useEffect(() => () => {
    if (lastClip.current) audioRef.current.cancelVoiceIf(clipVoiceKey(lastClip.current));
    spokenId.current = null;
  }, []);
  // Replay: the current stable cue (else the last one, else this lesson's entry). It plays the recording only: no Enter, and it
  // does not start the engine or a timed drill. A seal recitation is never cut off.
  const replayClip = playable?.clip ?? lastClip.current ?? entryClip(key);
  const canReplay = soundOn && !done && !failed && hasClip(replayClip);
  const replay = (): void => {
    if (!canReplay || st.seal || gameBusy || paused) return;
    lastClip.current = replayClip;
    app.audio.playVoice(clipVoiceKey(replayClip));
    // Focus goes back to where the player was: the typing field once started, the Start button in a frozen brief.
    if (started) inputRef.current?.focus({ preventScroll: true }); else startRef.current?.focus({ preventScroll: true });
  };
  const instruction: ReactNode = (
    // One panel, rendered by BattleView directly below the HUD: label (secondary), the current action (prominent),
    // then the controls (a second column on desktop, a row under the text on a phone).
    <div className={styles.panel} data-lesson-layout>
      <div className={styles.text} data-lesson={key} data-lesson-phase={phase} data-done={done ? 'true' : 'false'} data-lesson-demo={demoOn ? 'watch' : demoDone ? 'done' : 'none'} data-hold-ms={done ? holdMs : undefined}>
        <p className={styles.label}>Lesson {step + 1} of {TRAINING_STEPS.length} · {lesson.title}{!started ? (key === 'boss' ? ' · frozen until you press Watch demonstration' : ' · the timer is frozen until you start') : ''}
          {ackOn && carried && phase !== 'done' ? <span className={styles.ack} data-lesson-ack>{'\u2713 '}{carried}</span> : null}</p>
        <p className={styles.action} data-lesson-action>{done ? '\u2713 ' : ''}{text}</p>
        {bossDemo ? <p className={styles.example} data-lesson-demo-step={demoStep}><b>Demonstration:</b> {DEMO_LABEL[demoStep].replace(/^Demonstration: /, '')}</p> : null}
        {example.length ? (
          <div className={styles.example} data-lesson-example data-beats={example.length}><b>Example:</b>
            <ol className={styles.beats}>{example.map((beat, i) => <li key={i} className={styles.beat} style={{ ['--i' as string]: i }}>{beat}</li>)}</ol>
          </div>
        ) : null}
      </div>
      <div className={styles.controlGroup} data-lesson-controls>
      {canReplay ? <Button className={styles.replay} onActivate={replay} disabled={gameBusy || paused} aria-label="Replay instruction" title="Replay instruction" data-action="replay-narration">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </Button> : null}
      <div className={styles.controls}>
      {!started ? <Button ref={startRef} variant="primary" autoFocus onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; start(); }} data-action="lesson-start">{key === 'boss' ? 'Watch demonstration' : 'Start curse challenge'}</Button>
        : done ? <Button ref={nextRef} variant="primary" autoFocus className={styles.next} onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; goNext(); }} aria-label={`${last ? 'Return to map' : 'Next lesson'}, or press Enter`} data-action="training-next">
          <span className={styles.enterKey} aria-hidden="true">Enter</span> <span aria-hidden="true">{last ? 'Return to map' : 'Next lesson'}</span></Button>
        : failed ? <Button variant="primary" autoFocus onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; onRetry(); }} data-action="lesson-retry">{key === 'boss' ? 'Replay demonstration' : 'Try again'}</Button>
        : <Button onActivate={a => app.send({ type: 'training-next' }, a)} data-action="skip-step">Skip step</Button>}
      <Button onActivate={a => app.send({ type: 'training-skip' }, a)} data-action="skip-training">Skip training</Button>
      </div>
      </div>
    </div>
  );
  return (
    <>
      <BattleView b={b} look={app.wizard} boss="clown" actions={bossDemo ? watchActions : actions} typoAssist={app.settings.typoAssist || key === 'typo'} inputRef={inputRef} instruction={instruction}
        focusTarget={focus ? focus.targets.join(' ') : undefined} focusRegions={focus?.regions.join(' ')} holdFocus={!started} observe={key === 'boss'} held={held} suspended={paused} />
      {/* A pause is shown even during the Soulfire cut-in (the engine, clip and sound are held together, as in a battle). */}
      {localPause && !app.settingsOpen ? (
        <Dialog title="Training paused" id="pause" onEscape={() => setLocalPause(false)} restoreTo={done ? nextRef : started ? inputRef : undefined}>
          <p>Nothing here can be lost. Training never ends in defeat.</p>
          <div className="dlg-actions">
            <DialogButton variant="primary" data-autofocus onActivate={() => setLocalPause(false)} data-action="resume">Resume</DialogButton>
            <DialogButton onActivate={app.openSettings} data-action="pause-settings">Settings</DialogButton>
            <DialogButton onActivate={a => app.send({ type: 'training-skip' }, a)} data-action="skip-training-dialog">Skip training</DialogButton>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
