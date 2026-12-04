import { useCallback, useEffect } from 'react';
import { useApp } from '../app/context.ts';
import type { Look } from '../services/storage.ts';
import { Finale } from './Finale.tsx';
import { DUEL_LOST, DUEL_WON } from './manifest.ts';
import { playerActor } from './audioPlan.ts';

interface Props {
  kind: 'duel-won' | 'duel-lost';
  /** The DEFEATED wizard, drawn live over the neutral soul-claim clip: the rival when you won, yourself when you lost. */
  defeated: { look: Look; name: string };
  onDone: () => void;
}

/**
 * Identity-neutral duel ending over the same soul-claim clip from both sides. No story characters, no rescue, no Devil.
 * Shown once per server result; it does not touch the match (already over) and Skip returns to the plain result.
 * Vocals: only the local player's own voice is known, so the loser hears their own death reaction; the opponent's
 * voice is not in the duel payload, so no opponent laugh or cry is played (never the wrong side's voice).
 * v7: a winner's own seal recitation (started at launch) may still be speaking; Skip/Continue stops it.
 */
export function DuelFinaleView({ kind, defeated, onDone }: Props) {
  const app = useApp();
  const audio = app.audio;
  useEffect(() => { audio.setCinematicDuck(true); return () => { audio.setCinematicDuck(false); audio.cancelCues(); audio.cancelVoice(); }; }, [audio]);
  const onVocals = useCallback(() => {
    if (kind !== 'duel-lost') return undefined;
    audio.reaction(playerActor(app.wizard.voice), 'death');
    return () => audio.cancelVoice();
  }, [audio, kind, app.wizard.voice]);
  const onPauseAudio = useCallback((p: boolean) => { if (p) audio.pause(); else audio.resume(); }, [audio]);
  return (
    <Finale spec={kind === 'duel-won' ? DUEL_WON : DUEL_LOST} boss={null} look={defeated.look} subjectName={defeated.name}
      outcome={kind === 'duel-won' ? 'won' : 'lost'} onVocals={onVocals} reduced={app.reduced} guardUntil={0}
      onDone={() => { audio.cancelCues(); audio.cancelVoice(); audio.cancelSeal(); audio.setCinematicDuck(false); onDone(); }} onPauseAudio={onPauseAudio} />
  );
}
