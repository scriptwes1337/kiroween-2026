import { useEffect } from 'react';
import { chapterById } from '../content/index.ts';
import type { Screen } from '../app/flow.ts';
import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import { BossBody } from '../ui/Portraits.tsx';
import { playerActor, resultAudio } from '../cinematics/audioPlan.ts';
import styles from './Result.module.css';

type Spec = Extract<Screen, { name: 'result' }>;

export function Result({ spec }: { spec: Spec }) {
  const app = useApp();
  const c = chapterById(spec.chapter);
  const s = app.summary;
  const won = spec.outcome === 'won';
  const voice = app.wizard.voice;

  // Audio (v4 contract): after a finale (story first loss, story win, or a replay) the flow sets `audioHandled` and the
  // panel stays quiet, so the death cry and laugh never play twice. Otherwise (Practice, a repeated story loss) a win
  // plays its cue, and a loss plays the defeat cue, one death reaction and, only if it ends naturally, one boss laugh.
  // Leaving cancels both (cancelVoice cancels reactions and the pending callback); StrictMode's remount restarts once.
  useEffect(() => {
    const plan = resultAudio({ outcome: spec.outcome, audioHandled: spec.audioHandled === true });
    if (plan === 'none') return undefined;
    if (plan === 'win-cue') { app.audio.playCue(spec.chapter === 'devil' ? 'celebration' : 'victory'); return undefined; }
    app.audio.playCue('defeat');
    app.audio.reaction(playerActor(voice), 'death', () => { app.audio.reaction(c.boss, 'laugh'); });
    return () => app.audio.cancelVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lines = s ? [
    `Accuracy ${s.accuracy.toFixed(1)}%`,
    `${s.mistakes} typo${s.mistakes === 1 ? '' : 's'} · pace ${Math.round(s.wpm)} WPM`,
    `Your Spirit left: ${Math.round(s.spirit)} · ${s.foeName}'s Spirit left: ${Math.round(s.foeSpirit)} of ${s.foeMax}`,
  ] : [];
  return (
    <section className={styles.result} data-screen-name="result" data-outcome={spec.outcome} data-mode={spec.mode}>
      <BossBody className={styles.boss} boss={c.boss} panic={!won} name={c.bossName} />
      <div className={styles.copy}>
        <h1 className={styles.h1}>{won ? (spec.mode === 'story' ? (spec.chapter === 'devil' ? 'The First Contract burns.' : 'The lock breaks.') : 'Seal landed.') : 'Your Spirit is gone.'}</h1>
        <p className={styles.lead} data-result-story>{won
          ? (spec.mode === 'story' ? c.resultWin : `${c.bossName} is free of the curse for now.`)
          : [s?.reason, spec.mode === 'story' ? c.resultLoss : `${c.bossName} wins this round.`].filter(Boolean).join(' ')}</p>
        <ul className={styles.stats}>{lines.map(l => <li key={l}>{l}</li>)}</ul>
        <div className={styles.actions}>
          {won ? (
            <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'result-continue' }, a)} data-action="result-continue">Continue</Button>
          ) : (
            <>
              <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'retry' }, a)} data-action="retry">Retry chapter</Button>
              <Button onActivate={a => app.send({ type: 'replay-finale', kind: 'death', chapter: spec.chapter }, a)} data-action="replay-death">Replay the death</Button>
              {spec.mode === 'story' && spec.chapter === 'devil' ? <Button onActivate={a => app.send({ type: 'watch-defeat' }, a)} data-action="watch-defeat">Watch the town fall</Button> : null}
              <Button onActivate={a => app.send({ type: 'open', target: spec.mode === 'story' ? 'map' : 'practice' }, a)} data-action="result-leave">{spec.mode === 'story' ? 'Chapter map' : 'Practice setup'}</Button>
            </>
          )}
          <Button onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="result-title">Title</Button>
        </div>
      </div>
    </section>
  );
}
