import { useEffect, useRef, useState } from 'react';
import type { Look } from '../services/storage.ts';
import { BALANCE } from '../shared/engine/balance.ts';
import { ULTIMATE, stillOf, wantsVideo } from '../cinematics/manifest.ts';
import { filmFor } from '../cinematics/wizardFilms.ts';
import type { AvatarLook } from '../ui/avatar/painted.ts';
import { WizardSvg } from '../ui/WizardSvg.tsx';
import { seconds } from './format.ts';
import styles from './Cutin.module.css';

interface Props {
  look: Look; name: string;
  /** Engine seconds left in the cut-in (BALANCE.ultimate.cutinSeconds total). The clip follows this clock. */
  left?: number;
  /** True while the player has paused during the cut-in (the engine is held; the clip stops too). */
  paused?: boolean;
  reduced?: boolean;
}

/**
 * The earned ultimate, shown for exactly the engine's cut-in freeze (3.0 s), in step with the engine clock.
 * v5: a painted-preset wizard gets that preset's own 3 s ultimate film (the film shows the identity, so no drawn figure
 * is added). A custom (drawn) wizard gets the identity-neutral v4 Soulfire clip and its own avatar in a separate framed
 * medallion beside the copy, never composited into the film. "Still image" swaps to the static card but cannot shorten
 * the freeze: the engine decides when play resumes.
 */
export function Cutin({ look, name, left, paused = false, reduced = false }: Props) {
  const [still, setStill] = useState(false);
  const [failed, setFailed] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  const total = BALANCE.ultimate.cutinSeconds;
  const own = filmFor(look as AvatarLook, 'ultimate');
  const clip = own ?? ULTIMATE;
  const elapsed = left === undefined ? 0 : Math.max(0, Math.min(total, total - left));
  const video = wantsVideo(clip, reduced || still, failed);
  // The engine clock owns the cut-in: the clip is seeked to the same elapsed time (also when it loads late), never
  // started from 0 or looped, and it unmounts the moment the engine leaves the cut-in. A refused play() other than the
  // expected AbortError switches to the poster with an honest label; the engine freeze is unaffected.
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (Math.abs(el.currentTime - elapsed) > 0.15) el.currentTime = elapsed;
    if (paused) el.pause();
    else void el.play().catch((e: unknown) => { if ((e as { name?: string })?.name !== 'AbortError') setFailed(true); });
  }, [elapsed, paused, video]);
  const onMeta = () => { const el = v.current; if (el) el.currentTime = Math.min(elapsed, Number.isFinite(el.duration) ? el.duration : elapsed); };
  const poster = !video ? stillOf(clip) : null;
  return (
    <div className={styles.cutin} data-region="cutin" role="presentation" data-media={video ? 'video' : 'still'} data-media-status={failed ? 'failed' : clip.status} data-cutin-film={clip.id}
      data-paused={paused ? 'true' : 'false'} data-cutin-left={left === undefined ? undefined : left.toFixed(1)}>
      {video ? <video key={clip.id} ref={v} className={styles.clip} src={clip.video} poster={clip.poster} muted playsInline preload="auto" onError={() => setFailed(true)} onLoadedMetadata={onMeta} />
        : poster ? <img className={styles.clip} src={poster} alt="" data-media="still" /> : null}
      {own ? <span className="sr-only">{name}</span> : <span className={styles.figure} data-cutin-frame>
        <svg className={styles.ring} viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="92" fill="none" stroke="#c9822f" strokeWidth="3" strokeDasharray="10 8" />
          <circle cx="100" cy="100" r="80" fill="#16100a" stroke="#d4b06a" strokeWidth="1.5" />
          {Array.from({ length: 12 }, (_, i) => <path key={i} d="M100 4 L104 18 L96 18 Z" fill="#d4b06a" transform={`rotate(${i * 30} 100 100)`} />)}
        </svg>
        <WizardSvg className={styles.portrait} look={look} view="full" pose="cast" title={name} />
      </span>}
      <div className={styles.copy}>
        <p className={styles.title}>SOULFIRE CONVERGENCE</p>
        <p className={styles.sub}>Soulfire clears every incoming spell and curse, then sends a {BALANCE.ultimate.damage}-damage wave that can still be countered.</p>
        <p className={styles.meta} data-cutin-status>
          {paused ? 'Paused.' : `Resolves in ${seconds(left ?? total)}.`}
          {clip.status === 'pending' ? ' Video not delivered yet: still image.' : failed ? ' Video could not be played: still image with authored effects.' : !video ? ' Still image.' : ''}
        </p>
        {clip.status === 'delivered' && !reduced && !still && !failed
          ? <button type="button" className={styles.stillBtn} onClick={() => setStill(true)} data-action="cutin-still">Show still image</button> : null}
      </div>
    </div>
  );
}
