import { useMemo, useEffect, useRef, useState } from 'react';
import { chapterById } from '../content/index.ts';
import type { Screen } from '../app/flow.ts';
import { useApp } from '../app/context.ts';
import type { BattleSummary } from '../app/context.ts';
import { BattleView } from '../battle/BattleView.tsx';
import { hintCopy } from '../battle/hints.ts';
import { useBattleScreen } from '../battle/useBattleScreen.ts';
import { accuracyOf, wpmOf } from '../shared/engine/battle.ts';
import { practiceConfig, storyConfig } from '../shared/engine/modes.ts';
import { Dialog, DialogButton } from '../ui/Dialog.tsx';
import { SealStrike } from '../cinematics/SealStrike.tsx';
import type { Battle } from '../shared/engine/types.ts';

type Spec = Extract<Screen, { name: 'battle' }>;

/** The short hold on the frozen battle between the winning seal's arrival and the finisher. */
export const SEAL_HOLD_MS = 650;

function summarize(b: Battle, spec: Spec, outcome: 'won' | 'lost'): BattleSummary {
  const last = [...b.events].reverse().find(e => e.kind === 'lost' || e.kind === 'won');
  return {
    chapter: spec.chapter, mode: spec.mode, outcome, accuracy: accuracyOf(b, 'a'), mistakes: b.sides.a.ledger.mistakes, wpm: wpmOf(b, 'a'),
    spirit: b.sides.a.spirit, foeSpirit: b.sides.b.spirit, foeMax: b.config.bossSpirit, foeName: b.config.names.b, reason: last?.text ?? '',
  };
}

/** `run` numbers each battle attempt (1, 2, ...) since page load. With `?seed=S` the battle seed is S + run - 1. */
export function BattleScreen({ spec, quitOpen, run }: { spec: Spec; quitOpen: boolean; run: number }) {
  const app = useApp();
  const chapter = chapterById(spec.chapter);
  const name = app.wizard.name.trim() || 'The Wayfarer';
  const makeConfig = useMemo(() => {
    const seed = app.seedBase !== null ? app.seedBase + run - 1 : (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) & 0x7fffffff;
    return () => (spec.mode === 'practice' ? practiceConfig(spec.chapter, seed, spec.wpm, name) : storyConfig(spec.chapter, seed, name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { b, actions, inputRef, localPause, setLocalPause, held } = useBattleScreen({ makeConfig, boss: chapter.boss, externalPause: quitOpen });

  // The end of a battle is reported to the flow exactly once, only from the engine's terminal phase. A story win by
  // the seal first shows a short "seal strikes" hold on the frozen battle (the engine is already terminal, so it
  // cannot change the result); a click or Enter ends the hold at once. StrictMode-safe: the timer is re-armed on a
  // re-run and `sent` marks the single report.
  const sent = useRef(false);
  const terminalPhase = b.phase === 'won' || b.phase === 'lost' ? b.phase : null;
  const sealWin = terminalPhase === 'won' && b.result?.reason === 'seal' && spec.mode === 'story';
  const [holding, setHolding] = useState(false);
  const report = useRef<() => void>(() => undefined);
  report.current = () => {
    if (sent.current || !terminalPhase) return;
    sent.current = true;
    setHolding(false);
    app.setSummary(summarize(b, spec, terminalPhase));
    app.send({ type: terminalPhase === 'won' ? 'battle-won' : 'battle-lost' }, { origin: 'system' });
  };
  useEffect(() => {
    if (!terminalPhase || sent.current) return;
    if (!sealWin) { report.current(); return; }
    setHolding(true);
    const id = window.setTimeout(() => report.current(), SEAL_HOLD_MS);
    const skip = (e: Event) => { if (e instanceof KeyboardEvent && (e.repeat || e.key !== 'Enter')) return; report.current(); };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => { window.clearTimeout(id); window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminalPhase]);

  const hint = b.phase === 'hint' && b.hint ? hintCopy(b.hint.id) : null;
  const showHint = hint !== null && !quitOpen && !app.settingsOpen;
  // One blocking overlay at a time: a pause request waits for the hint or the cut-in to finish, then shows.
  // During the Soulfire cut-in a pause holds the engine and the clip together (useBattleScreen `held`).
  const showPause = localPause && !showHint && !quitOpen && !app.settingsOpen && b.phase !== 'won' && b.phase !== 'lost';

  return (
    <>
      <BattleView b={b} look={app.wizard} boss={chapter.boss} actions={actions} typoAssist={app.settings.typoAssist} inputRef={inputRef} held={held} suspended={localPause || quitOpen || app.settingsOpen} />
      {holding ? <SealStrike boss={chapter.bossName} /> : null}
      {showHint && hint ? (
        <Dialog title={hint.title} tone="hint" id="hint" restoreTo={inputRef}>
          <p data-hint-text>{hint.text}</p>
          <p className="label">Time is frozen and typing is paused while you read. Nothing you press here counts as a typo.</p>
          <div className="dlg-actions">
            <DialogButton variant="primary" data-autofocus data-action="hint-ok" onActivate={() => actions.confirm()}>Got it (Enter)</DialogButton>
          </div>
        </Dialog>
      ) : null}
      {showPause ? (
        <Dialog title="Paused" id="pause" onEscape={() => setLocalPause(false)} restoreTo={inputRef}>
          <p>The clocks are stopped. Nothing is lost.</p>
          <div className="dlg-actions">
            <DialogButton variant="primary" data-autofocus onActivate={() => setLocalPause(false)} data-action="resume">Resume</DialogButton>
            <DialogButton onActivate={app.openSettings} data-action="pause-settings">Settings</DialogButton>
            <DialogButton variant="danger" onActivate={a => app.send({ type: 'quit-request' }, a)} data-action="leave">Leave battle</DialogButton>
          </div>
        </Dialog>
      ) : null}
      {quitOpen ? (
        <Dialog title="Leave this battle?" id="quit" onEscape={() => app.send({ type: 'quit-cancel' }, { origin: 'key' })} restoreTo={inputRef}>
          <p>Leaving records no win and no loss. This fight starts over next time.</p>
          <div className="dlg-actions">
            <DialogButton variant="primary" data-autofocus onActivate={a => app.send({ type: 'quit-cancel' }, a)} data-action="stay">Stay and fight</DialogButton>
            <DialogButton variant="danger" onActivate={a => app.send({ type: 'quit-confirm' }, a)} data-action="leave-confirm">Leave battle</DialogButton>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
