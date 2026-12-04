import { useState } from 'react';
import type { ReactNode } from 'react';
import { usesStress } from './painted.ts';
import type { PaintedPortrait, WizardPose } from './painted.ts';
import styles from './PaintedWizard.module.css';
import { poseArtFor, poseArtState } from '../poseArt.ts';

interface Props {
  portrait: PaintedPortrait;
  view: 'full' | 'bust';
  pose: WizardPose;
  panic: boolean;
  flip: boolean;
  title: string;
  className?: string;
  /** Rendered instead if the portrait image cannot be loaded (the drawn wizard). */
  fallback: ReactNode;
}

/**
 * A painted wizard from a real image. The pixels are never recoloured or filtered. Panic and hits swap to the stress image
 * (falling back to the normal one until it exists); casting only adds a CSS reaction, it is not new art.
 */
export function PaintedWizard({ portrait, view, pose, panic, flip, title, className, fallback }: Props) {
  const [mainFailed, setMainFailed] = useState(false);
  const [stressFailed, setStressFailed] = useState(false);
  const [poseFailed, setPoseFailed] = useState(false);
  if (mainFailed) return <>{fallback}</>;
  const stress = usesStress(pose, panic) && !stressFailed;
  // v6: a delivered prepare/release painting replaces the idle one for the FULL figure only (the bust crop keeps the
  // idle face). Until it is delivered the idle image stays and the stance shows the pose.
  const poseSrc = !stress && view === 'full' && !poseFailed ? poseArtFor(portrait.id, pose) : null;
  const src = stress ? portrait.stressSrc : poseSrc ?? portrait.src;
  const onError = () => { if (stress) setStressFailed(true); else if (poseSrc) setPoseFailed(true); else setMainFailed(true); };
  const state = panic || pose === 'panic' ? 'panic' : pose;
  const common = { 'data-avatar': 'painted', 'data-portrait': portrait.id, 'data-pose': state, 'data-stress': stress ? 'true' : 'false', 'data-panic': panic ? 'true' : 'false', 'data-pose-art': stress ? undefined : poseArtState(portrait.id, pose) } as const;
  if (view === 'bust') {
    const f = portrait.face;
    const ratio = portrait.height / portrait.width;
    const w = f.zoom * 100;
    return (
      <span className={[styles.bust, className].filter(Boolean).join(' ')} role="img" aria-label={title} {...common}>
        <img key={src} src={src} alt="" draggable={false} onError={onError} className={styles.img}
          style={{ width: `${w}%`, left: `${50 - f.x * w}%`, top: `${50 - f.y * ratio * w}%`, transform: flip ? 'scaleX(-1)' : undefined }} />
      </span>
    );
  }
  return (
    <span className={[styles.full, className].filter(Boolean).join(' ')} role="img" aria-label={title} {...common}>
      <img key={src} src={src} alt="" draggable={false} onError={onError} className={styles.figure} style={flip ? { transform: 'scaleX(-1)' } : undefined} />
    </span>
  );
}
