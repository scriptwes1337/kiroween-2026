import { useCallback, useEffect } from 'react';
import type { Screen } from '../app/flow.ts';
import { useApp } from '../app/context.ts';
import { Finale } from './Finale.tsx';
import { BOSS_OF, finaleSpec } from './manifest.ts';
import { playerActor } from './audioPlan.ts';
import { filmFor, withSealPrefix } from './wizardFilms.ts';

type Spec = Extract<Screen, { name: 'finale' }>;

/**
 * Story finale wrapper. Audio contract:
 * - music keeps playing under a cinematic duck (setCinematicDuck), cleared on done, skip, exit and unmount;
 * - beat cues use the existing effect keys; Skip and exit call cancelCues();
 * - the death finale owns the vocals: the wizard's death cry, then (only if the cry ended naturally) the boss laugh.
 *   Skip or exit cancels both (cancelVoice cancels reactions and the pending callback), so no late laugh;
 * - the result panel after a finale is told `audioHandled` by the flow and stays quiet.
 */
export function FinaleScreen({ spec }: { spec: Spec }) {
  const app = useApp();
  // v5: a painted-preset player's story finisher opens with that preset's own seal-break film (3 s), then the boss
  // finisher (8 s). A custom (drawn) wizard keeps the identity-neutral finisher and appears in the framed dock portrait.
  const fs = spec.kind === 'finisher' ? withSealPrefix(finaleSpec(spec.kind, spec.chapter), filmFor(app.wizard, 'seal')) : finaleSpec(spec.kind, spec.chapter);
  const boss = BOSS_OF[spec.chapter];
  const audio = app.audio;
  useEffect(() => { audio.setCinematicDuck(true); return () => { audio.setCinematicDuck(false); audio.cancelCues(); audio.cancelVoice(); }; }, [audio]);
  const onCue = useCallback((k: string) => { if (app.audioStatus.enabled) audio.playCue(k); }, [audio, app.audioStatus.enabled]);
  const onPauseAudio = useCallback((p: boolean) => { if (p) audio.pause(); else audio.resume(); }, [audio]);
  const me = playerActor(app.wizard.voice);
  const onVocals = useCallback(() => {
    if (spec.kind !== 'death') return undefined;
    audio.reaction(me, 'death', () => { audio.reaction(boss, 'laugh'); });
    return () => audio.cancelVoice();
  }, [audio, me, boss, spec.kind]);
  return (
    <Finale spec={fs} boss={spec.kind === 'finisher' ? boss : null} look={app.wizard} subjectName={app.wizard.name.trim() || 'Your wizard'}
      outcome={spec.kind === 'finisher' ? 'won' : 'lost'} onVocals={onVocals} reduced={app.reduced} guardUntil={app.guardUntil}
      onDone={a => { audio.cancelCues(); audio.cancelVoice(); audio.setCinematicDuck(false); app.send({ type: 'finale-done' }, a); }} onCue={onCue} onPauseAudio={onPauseAudio} />
  );
}
