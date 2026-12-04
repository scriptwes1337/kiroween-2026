import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useApp } from '../app/context.ts';
import { HERO_NAME } from '../app/hero.ts';
import { BattleView } from '../battle/BattleView.tsx';
import { useBattleScreen } from '../battle/useBattleScreen.ts';
import { trainingConfig, TRAINING_STEPS } from '../shared/engine/modes.ts';
import type { TrainingStep } from '../shared/engine/modes.ts';
import { Button } from '../ui/Button.tsx';
import { Dialog, DIALOG_GUARD_MS, DialogButton } from '../ui/Dialog.tsx';
import { LESSONS, lessonDone, lessonDoneText, lessonFailed, lessonFocus } from './training/lessons.ts';

/**
 * v7 guided tutorial: one real-engine lesson per TRAINING_STEPS entry (the count comes from that list).
 * 1. Brief: the lesson is explained with the engine frozen; Start (Enter or click) begins it.
 * 2. Practice: the real action is required (no button can fake it). v7 batch 3: the highlight follows the live stage
 *    (lessonFocus): every target and region needed for the current action stays sharp, only the rest is blurred.
 * 3. Done: Continue (Enter, after a short guard, or click). Nothing advances by itself. A failed attempt offers Retry.
 * Skip step and Skip training stay available.
 */
export function TrainingScreen({ step }: { step: number }) {
  const [attempt, setAttempt] = useState(0);
  return <LessonRun key={`${step}:${attempt}`} step={step} onRetry={() => setAttempt(n => n + 1)} />;
}

function LessonRun({ step, onRetry }: { step: number; onRetry: () => void }) {
  const app = useApp();
  const key = TRAINING_STEPS[Math.min(step, TRAINING_STEPS.length - 1)] as TrainingStep;
  const lesson = LESSONS[key];
  const makeConfig = useMemo(() => {
    const seed = (app.seedBase ?? 7000) + step;
    return () => trainingConfig(key, seed, HERO_NAME);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const state = useRef({ started, done, failed });
  state.current = { started, done, failed };
  /** When the current phase began: keys pressed just before it (finishing a spell, Start) must not also act on it. */
  const phaseAt = useRef(performance.now());
  const keyGuarded = (repeat: boolean): boolean => repeat || performance.now() < Math.max(app.guardUntil, phaseAt.current + DIALOG_GUARD_MS);
  const interceptKey = useMemo(() => (e: KeyboardEvent): boolean => {
    if (e.key !== 'Enter' || e.shiftKey) return false;
    const s = state.current;
    if (!s.started) { e.preventDefault(); if (!keyGuarded(e.repeat)) start(); return true; }
    if (s.done) { e.preventDefault(); if (!keyGuarded(e.repeat)) app.send({ type: 'training-next' }, { origin: 'key', repeat: e.repeat }); return true; }
    if (s.failed) { e.preventDefault(); if (!keyGuarded(e.repeat)) onRetry(); return true; }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.guardUntil]);
  // Start never types or confirms anything in the battle; focus moves to the typing field (no focus left on a removed button).
  const start = (): void => { phaseAt.current = performance.now(); setStarted(true); requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true })); };
  // The engine is frozen while the lesson is explained (and while its result is read).
  const { b, actions, inputRef, localPause, setLocalPause, held } = useBattleScreen({ makeConfig, boss: 'clown', interceptKey, externalPause: !started || done || failed });
  useEffect(() => {
    if (!started || done || failed) return;
    if (lessonDone(key, b)) { phaseAt.current = performance.now(); setDone(true); }
    else if (lessonFailed(key, b)) { phaseAt.current = performance.now(); setFailed(true); }
  }, [b, key, started, done, failed]);

  const last = step + 1 >= TRAINING_STEPS.length;
  const text = !started ? lesson.brief : done ? lessonDoneText(key, b) : failed ? lesson.retry ?? 'Try again.' : lesson.task;
  const focus = started && !done && !failed ? lessonFocus(key, b) : null;
  const instruction: ReactNode = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
      <p style={{ flex: 1, fontSize: 20, lineHeight: '24px' }} data-lesson={key} data-lesson-phase={!started ? 'brief' : done ? 'done' : failed ? 'failed' : 'practice'} data-done={done ? 'true' : 'false'}>
        <b style={{ color: 'var(--gold)' }}>Lesson {step + 1} of {TRAINING_STEPS.length} · {lesson.title}.</b> {text}
      </p>
      {!started ? <Button variant="primary" autoFocus onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; start(); }} data-action="lesson-start">Start (Enter)</Button>
        : done ? <Button variant="primary" onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; app.send({ type: 'training-next' }, a); }} data-action="training-next">{last ? 'Finish: to the map (Enter)' : 'Continue (Enter)'}</Button>
        : failed ? <Button variant="primary" onActivate={() => onRetry()} data-action="lesson-retry">Retry (Enter)</Button>
        : <Button onActivate={a => app.send({ type: 'training-next' }, a)} data-action="skip-step">Skip step</Button>}
      <Button onActivate={a => app.send({ type: 'training-skip' }, a)} data-action="skip-training">Skip training</Button>
    </div>
  );
  return (
    <>
      <BattleView b={b} look={app.wizard} boss="clown" actions={actions} typoAssist={app.settings.typoAssist || key === 'typo'} inputRef={inputRef} instruction={instruction}
        focusTarget={focus ? focus.targets.join(' ') : undefined} focusRegions={focus?.regions.join(' ')} held={held} suspended={localPause || app.settingsOpen} />
      {/* A pause is shown even during the Soulfire cut-in (the engine, clip and sound are held together, as in a battle). */}
      {localPause && !app.settingsOpen ? (
        <Dialog title="Training paused" id="pause" onEscape={() => setLocalPause(false)} restoreTo={inputRef}>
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
