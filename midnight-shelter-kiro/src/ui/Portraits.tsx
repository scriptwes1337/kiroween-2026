// Code-drawn portraits for non-customisable characters, plus cropped boss art from the preserved image files.
import type { ChapterContent } from '../content/index.ts';
import type { Look } from '../services/storage.ts';
import { WizardSvg } from './WizardSvg.tsx';
import type { WizardPose } from './avatar/painted.ts';
import type { NpcPortrait } from './npc.ts';
import { poseArtFor, poseArtState } from './poseArt.ts';
import { useState } from 'react';
import type { ReactNode } from 'react';

export function WardenSvg({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label="Warden Rowan">
      <title>Warden Rowan</title>
      <rect width="100" height="100" fill="#14201a" />
      <path d="M10 100 L18 74 Q50 62 82 74 L90 100Z" fill="#23372c" />
      <path d="M50 74 L50 100" stroke="#0f1a14" strokeWidth="2" />
      <circle cx="50" cy="44" r="19" fill="#d8b497" />
      <path d="M31 46 Q31 20 50 20 Q69 20 69 46 Q64 32 50 33 Q36 32 31 46Z" fill="#b9bcc2" />
      <path d="M34 52 Q36 78 50 82 Q64 78 66 52 Q60 66 50 66 Q40 66 34 52Z" fill="#c9ccd1" />
      <path d="M41 41 L47 40.5 M53 40.5 L59 41" stroke="#26201b" strokeWidth="2" strokeLinecap="round" />
      <circle cx="44" cy="45" r="1.8" fill="#26201b" /><circle cx="56" cy="45" r="1.8" fill="#26201b" />
      <path d="M44 58 Q50 60 56 58" fill="none" stroke="#6b4a3a" strokeWidth="1.6" strokeLinecap="round" />
      <g transform="translate(78 72)"><rect x="-4" y="-2" width="8" height="12" rx="2" fill="#e6b655" /><path d="M-3 -2 Q0 -9 3 -2" fill="none" stroke="#e6b655" strokeWidth="1.5" /><circle cx="0" cy="4" r="2" fill="#fff3c4" /></g>
    </svg>
  );
}

export function CrestSvg({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label="Kiro Town">
      <title>Kiro Town</title>
      <rect width="100" height="100" style={{ fill: 'var(--bg-2, #13110d)' }} />
      <path d="M50 12 L70 30 V86 H30 V30Z" strokeWidth="3" style={{ fill: 'var(--panel-2, #262118)', stroke: 'var(--gold, #d4b06a)' }} />
      <path d="M50 12 L70 30 H30Z" fill="#6d1f2a" />
      <circle cx="50" cy="52" r="9" fill="none" strokeWidth="3" style={{ stroke: 'var(--gold, #d4b06a)' }} />
      <path d="M50 52 L50 45 M50 52 L56 55" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: 'var(--gold, #d4b06a)' }} />
      <rect x="44" y="68" width="12" height="18" style={{ fill: 'var(--bg, #0b0a08)' }} />
    </svg>
  );
}

type Boss = ChapterContent['boss'];
/** Face centre of each boss as a fraction of the 683x1024 image, so a square crop shows the face and never the horns or hat only. */
const FACE: Record<Boss, { cx: number; cy: number; zoom: number }> = {
  clown: { cx: 0.36, cy: 0.17, zoom: 3.1 },
  undertaker: { cx: 0.40, cy: 0.17, zoom: 3.1 },
  revenant: { cx: 0.36, cy: 0.20, zoom: 3.1 },
  devil: { cx: 0.38, cy: 0.21, zoom: 3.1 },
};
const RATIO = 1024 / 683;

export function bossSrc(boss: Boss, panic: boolean): string { return `/assets/${boss}${panic ? '-stress' : ''}.webp`; }

/** Square head crop of a boss (HUD, dialogue dock, map). Deliberate crop with the face centred. */
export function BossFace({ boss, panic = false, name, className }: { boss: Boss; panic?: boolean; name: string; className?: string }) {
  const f = FACE[boss];
  const w = f.zoom * 100;
  return (
    <span className={className} role="img" aria-label={name} style={{ position: 'relative', display: 'block', overflow: 'hidden', background: 'var(--bg-2, #13110d)' }}>
      <img src={bossSrc(boss, panic)} alt="" draggable={false}
        style={{ position: 'absolute', width: `${w}%`, maxWidth: 'none', left: `${50 - f.cx * w}%`, top: `${50 - f.cy * RATIO * w}%` }} />
    </span>
  );
}

/**
 * Full-body boss, never stretched: contained with padding by its parent. v6: `pose` 'prepare' or 'release' uses the
 * delivered pose painting (public/v6/poses/<boss>-<pose>.webp) once its status is 'delivered'; panic keeps the stress
 * image; anything else (or a missing file) keeps the existing image.
 */
export function BossBody({ boss, panic = false, name, className, pose = 'idle' }: { boss: Boss; panic?: boolean; name: string; className?: string; pose?: string }) {
  const [poseFailed, setPoseFailed] = useState(false);
  const art = !panic && !poseFailed ? poseArtFor(boss, pose) : null;
  return <img key={art ?? 'base'} className={className} src={art ?? bossSrc(boss, panic)} alt={name} draggable={false} style={{ objectFit: 'contain' }}
    data-pose={panic ? 'panic' : pose} data-pose-art={panic ? undefined : poseArtState(boss, pose)} onError={art ? () => setPoseFailed(true) : undefined} />;
}

/** Head-and-shoulders wizard: the painted portrait's face crop in painted mode, the drawn bust otherwise. */
export function WizardFace({ look, panic, pose, className }: { look: Look; panic?: boolean; pose?: WizardPose; className?: string }) {
  return <WizardSvg className={className} look={look} view="bust" panic={panic} pose={pose} />;
}

/** Square head crop of a v5 NPC painting (dialogue dock). If the file cannot load, `fallback` is shown instead. */
export function NpcFace({ npc, className, fallback }: { npc: NpcPortrait; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed && fallback) return <>{fallback}</>;
  const w = npc.face.zoom * 100;
  const ratio = npc.height / npc.width;
  return (
    <span className={className} role="img" aria-label={npc.name} data-npc={npc.id} style={{ position: 'relative', display: 'block', overflow: 'hidden', background: 'var(--bg-2, #13110d)' }}>
      <img src={npc.src} alt="" draggable={false} onError={() => setFailed(true)}
        style={{ position: 'absolute', width: `${w}%`, maxWidth: 'none', left: `${50 - npc.face.x * w}%`, top: `${50 - npc.face.y * ratio * w}%` }} />
    </span>
  );
}
