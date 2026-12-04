import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useApp } from '../app/context.ts';
import { BattleView } from '../battle/BattleView.tsx';
import { useBattleScreen } from '../battle/useBattleScreen.ts';
import { trainingConfig, TRAINING_STEPS } from '../shared/engine/modes.ts';
import type { TrainingStep } from '../shared/engine/modes.ts';
import type { Battle } from '../shared/engine/types.ts';
import { Button } from '../ui/Button.tsx';
import { Dialog, DIALOG_GUARD_MS, DialogButton } from '../ui/Dialog.tsx';

interface Lesson { lesson: number; title: string; text: string; done: string; focus: string }
const LESSONS: Record<TrainingStep, Lesson> = {
  cast: { lesson: 1, title: 'Cast a spell', text: 'Press 1, 2 or 3 to choose a card, then type its text exactly.', done: 'Spell cast. It crosses the lane and lands when it arrives.', focus: 'hand' },
  typo: { lesson: 2, title: 'Typos hurt', text: 'Press a wrong key on purpose, then Backspace and finish. A typo costs Spirit and speeds the rival up.', done: 'That is the cost of a typo. Fix it, then finish the spell.', focus: 'typing' },
  heal: { lesson: 3, title: 'Attack or heal', text: 'Choose the card marked Ward and finish it. A ward heals only when you finish typing it.', done: 'Healed. A ward does less damage, so heal when you need it.', focus: 'ward' },
  curse: { lesson: 4, title: 'Break a curse', text: 'A curse is coming. Type the cleansing word before its timer runs out.', done: 'Curse broken. Breaking curses also charges Soulfire.', focus: 'curse' },
  memory: { lesson: 5, title: 'Memory ward (part 1 of 2)', text: 'Press Enter, memorise the word while it shows, then type it from memory.', done: 'Well remembered. Peeking at the word costs Spirit in the story.', focus: 'memory' },
  ultimate: { lesson: 5, title: 'Soulfire (part 2 of 2)', text: 'Your Soulfire is full. Press Shift+Enter or tap Soulfire.', done: 'Soulfire clears incoming magic and any curse, then sends a wave.', focus: 'ultimate' },
};

function isDone(step: TrainingStep, b: Battle): boolean {
  const a = b.sides.a;
  switch (step) {
    case 'cast': return a.completedCasts >= 1;
    case 'typo': return a.ledger.mistakes >= 1 && a.completedCasts >= 1;
    case 'heal': return b.events.some(e => e.kind === 'heal' && e.side === 'a' && (e.amount ?? 0) > 0);
    case 'curse': return b.events.some(e => e.kind === 'curse-broken');
    case 'memory': return a.completedCasts >= 1;
    case 'ultimate': return a.charge < 100 && b.phase === 'playing';
  }
}

/** One real-engine lesson in the nonfatal training mode. One sentence, one highlighted target, always skippable. */
export function TrainingScreen({ step }: { step: number }) {
  const app = useApp();
  const key = TRAINING_STEPS[Math.min(step, TRAINING_STEPS.length - 1)] as TrainingStep;
  const lesson = LESSONS[key];
  const name = app.wizard.name.trim() || 'The Wayfarer';
  const makeConfig = useMemo(() => {
    const seed = (app.seedBase ?? 7000) + step;
    return () => trainingConfig(key, seed, name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);
  doneRef.current = done;
  /** When the lesson finished. Keys pressed while finishing the spell must not also skip the lesson's closing line. */
  const doneAt = useRef(0);
  const keyGuarded = (repeat: boolean): boolean => repeat || performance.now() < Math.max(app.guardUntil, doneAt.current + DIALOG_GUARD_MS);
  const interceptKey = useMemo(() => (e: KeyboardEvent): boolean => {
    if (e.key === 'Enter' && doneRef.current && !e.shiftKey) {
      e.preventDefault();
      if (!keyGuarded(e.repeat)) app.send({ type: 'training-next' }, { origin: 'key', repeat: e.repeat });
      return true;
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.guardUntil]);
  const { b, actions, inputRef, localPause, setLocalPause, held } = useBattleScreen({ makeConfig, boss: 'clown', interceptKey });
  useEffect(() => { if (!done && isDone(key, b)) { doneAt.current = performance.now(); setDone(true); } }, [b, key, done]);

  const last = step + 1 >= TRAINING_STEPS.length;
  const instruction: ReactNode = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
      <p style={{ flex: 1, fontSize: 20, lineHeight: '24px' }} data-lesson={key} data-done={done ? 'true' : 'false'}>
        <b style={{ color: 'var(--gold)' }}>Lesson {lesson.lesson} of 5 · {lesson.title}.</b> {done ? lesson.done : lesson.text}
      </p>
      {done ? <Button variant="primary" onActivate={a => { if (a.origin === 'key' && keyGuarded(a.repeat)) return; app.send({ type: 'training-next' }, a); }} data-action="training-next">{last ? 'Finish training' : 'Continue (Enter)'}</Button>
        : <Button onActivate={a => app.send({ type: 'training-next' }, a)} data-action="skip-step">Skip step</Button>}
      <Button onActivate={a => app.send({ type: 'training-skip' }, a)} data-action="skip-training">Skip training</Button>
    </div>
  );
  return (
    <>
      <BattleView b={b} look={app.wizard} boss="clown" actions={actions} typoAssist={app.settings.typoAssist || key === 'typo'} inputRef={inputRef} instruction={instruction} focusTarget={done ? undefined : lesson.focus} held={held} />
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
