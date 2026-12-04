// v7 batch 3: the two blocking layers that hold a story battle: a rival's phase power-up and a landed enemy ultimate.
// Both freeze the engine (phases `powerup` and `ult-hit`); neither ever closes itself. Continue/Skip sends `confirm`
// (Enter after the 400 ms guard in useBattleScreen; pointer at once). All information is text, so reduced motion,
// pause and a failed video lose nothing.
import { useEffect, useRef, useState } from 'react';
import { BOSS_OF, ENEMY_ULTIMATES } from '../cinematics/manifest.ts';
import type { BossId } from '../cinematics/manifest.ts';
import { currentPowerup } from '../shared/engine/battle.ts';
import type { Battle } from '../shared/engine/types.ts';
import { Button } from '../ui/Button.tsx';
import type { Activation } from '../ui/Button.tsx';
import { bossSrc } from '../ui/Portraits.tsx';
import { seconds } from './format.ts';
import styles from './RivalHold.module.css';

interface Props { b: Battle; reduced: boolean; paused: boolean; onContinue: (a?: Activation) => void }

/** The power-up: the canonical enemy still with a Kiro-authored glow and rings (CSS), one title and the real changes. */
function Powerup({ b, reduced, onContinue }: Omit<Props, 'paused'>) {
  const facts = currentPowerup(b);
  const boss: BossId = BOSS_OF[b.config.chapter];
  const btn = useRef<HTMLDivElement>(null);
  useEffect(() => { btn.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  if (!facts) return null;
  return (
    <div className={`${styles.hold} ${styles.powerup}`} role="dialog" aria-modal="true" aria-labelledby="powerup-title" data-hold="powerup" data-reduced={reduced ? 'true' : 'false'}>
      <span className={styles.figureWrap} aria-hidden="true">
        {!reduced ? <span className={styles.rings} /> : null}
        <img className={`${styles.figure} ${reduced ? '' : styles.surge}`} src={bossSrc(boss, false)} alt="" />
      </span>
      <div className={styles.copy}>
        <p className={styles.kicker}>POWER-UP</p>
        <h2 id="powerup-title" className={styles.title}>{facts.title}</h2>
        <ul className={styles.facts} data-powerup-facts>{facts.lines.map(l => <li key={l}>{l}</li>)}</ul>
        <p className={styles.meta}>The battle is frozen while you read.</p>
        <div ref={btn}><Button variant="primary" onActivate={onContinue} data-action="powerup-continue">Continue (Enter)</Button></div>
      </div>
    </div>
  );
}

/** The landed enemy ultimate: its real film (native length), what it did, Skip or Continue. */
function UltHit({ b, reduced, paused, onContinue }: Props) {
  const hit = b.ultHit;
  const boss: BossId = BOSS_OF[b.config.chapter];
  const ult = ENEMY_ULTIMATES[boss];
  const [failed, setFailed] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  const btn = useRef<HTMLDivElement>(null);
  useEffect(() => { btn.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  const ended = (hit?.left ?? 0) <= 0;
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    // The film plays to its own last frame and holds it (it never loops); only a pause stops it early. The engine's
    // countdown (ended) only changes the button label: a film that started a little late still reaches its end.
    if (paused) el.pause(); else if (!el.ended) void el.play().catch(() => undefined);
  }, [paused]);
  if (!hit) return null;
  const video = !reduced && !failed;
  return (
    <div className={`${styles.hold} ${styles.hit}`} role="dialog" aria-modal="true" aria-labelledby="ulthit-title" data-hold="ult-hit" data-ult={ult.clip.id}
      data-media={video ? 'video' : 'still'} data-lethal={hit.lethal ? 'true' : 'false'} data-paused={paused ? 'true' : 'false'}>
      {video
        ? <video ref={v} className={styles.film} src={ult.clip.video} poster={ult.clip.poster} muted playsInline autoPlay preload="auto" onError={() => setFailed(true)} data-video={ult.clip.video} />
        : <img className={styles.film} src={ult.clip.poster} alt="" data-media="still" />}
      <div className={styles.hitCopy}>
        <h2 id="ulthit-title" className={styles.hitTitle}>{hit.name} lands</h2>
        <p className={styles.caption} data-ult-caption>{ult.caption}</p>
        <p className={styles.result} data-ult-result>-{hit.damage} Spirit. {hit.effect}{hit.lethal ? ' Your Spirit is gone.' : ''}</p>
        <p className={styles.meta}>
          {paused ? 'Paused.' : ended ? 'The battle is frozen until you continue.' : `Film: ${seconds(hit.left)} left. The battle is frozen.`}
          {failed ? ' The film could not be played; showing a still.' : reduced ? ' Still image (reduced motion).' : ''}
        </p>
        <div ref={btn}><Button variant="primary" onActivate={onContinue} data-action="ult-hit-continue">{hit.lethal ? 'Continue to the result (Enter)' : ended ? 'Continue (Enter)' : 'Skip (Enter)'}</Button></div>
      </div>
    </div>
  );
}

export function RivalHold(props: Props) {
  if (props.b.phase === 'powerup') return props.paused ? null : <Powerup b={props.b} reduced={props.reduced} onContinue={props.onContinue} />;
  if (props.b.phase === 'ult-hit') return <UltHit {...props} />;
  return null;
}
