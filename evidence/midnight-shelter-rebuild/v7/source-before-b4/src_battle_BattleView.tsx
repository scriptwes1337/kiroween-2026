import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { ChapterContent } from '../content/index.ts';
import type { Battle } from '../shared/engine/types.ts';
import type { Look } from '../services/storage.ts';
import type { Activation } from '../ui/Button.tsx';
import { useApp } from '../app/context.ts';
import { SEAL_VOICES } from '../cinematics/v7Media.ts';
import { CastPanel } from './CastPanel.tsx';
import { CursePanel } from './CursePanel.tsx';
import { Cutin } from './Cutin.tsx';
import { Hand } from './Hand.tsx';
import { Hud } from './Hud.tsx';
import { RivalHold } from './RivalHold.tsx';
import { MemoryPanel } from './MemoryPanel.tsx';
import { Stage } from './Stage.tsx';
import { TypingStrip } from './TypingStrip.tsx';
import { nextStrip } from './stripEvent.ts';
import type { Strip } from './stripEvent.ts';
import styles from './BattleView.module.css';

export interface BattleActions {
  choose: (n: number) => void; peek: (a?: Activation) => void; ultimate: (a?: Activation) => void; confirm: (a?: Activation) => void; curseKey: (k: string) => void;
}
interface Props {
  b: Battle; look: Look; boss: ChapterContent['boss']; actions: BattleActions; typoAssist: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Training: one instruction in place of the key footer. */
  instruction?: ReactNode;
  /** Training: what the instruction points at now (space-separated targets) and the regions that stay sharp. */
  focusTarget?: string;
  focusRegions?: string;
  /** A pause, quit or settings dialog is open: the power-up layer steps aside (one blocking layer at a time). */
  suspended?: boolean;
  /** Paused during the Soulfire cut-in (the engine is held; the clip stops with it). */
  held?: boolean;
}


const BACKDROP: Record<ChapterContent['boss'], string> = {
  clown: '/video/clown-intro.webp', undertaker: '/video/undertaker-intro.webp', revenant: '/video/revenant-intro.webp', devil: '/video/devil-intro.webp',
};

function footerHint(b: Battle, passive: boolean): string {
  const a = b.sides.a;
  if (a.curse) return a.curse.kind === 'bones' || a.curse.kind === 'storm' ? 'Press the keys shown, in order. Esc pauses.' : 'Type the word shown. Backspace fixes. Esc pauses.';
  switch (a.stage) {
    case 'choose': return '1 2 3 choose a spell · Shift+Enter Soulfire when full · Esc pause';
    case 'memory-ready': return 'Enter: start the memory ward · Esc pause';
    case 'memory-study': return 'Memorise the word. Enter hides it now · Esc pause';
    case 'memory-hidden': return b.config.peekCost > 0 ? `Type from memory · Enter peeks (costs ${b.config.peekCost} Spirit) · Backspace fixes · Esc pause` : 'Type from memory · Enter peeks (free) · Backspace fixes · Esc pause';
    case 'seal-flight': return 'The seal is flying. Esc pause';
    default: return passive ? '' : 'Type the spell · Space links words · Backspace fixes · Esc pause';
  }
}

export function BattleView({ b, look, boss, actions, typoAssist, inputRef, instruction, focusTarget, focusRegions, held = false, suspended = false }: Props) {
  const reducedMotion = useApp().reduced;
  const a = b.sides.a;
  const stripRef = useRef<Strip | null>(null);
  stripRef.current = nextStrip(stripRef.current, b.events, b.time);
  const shake = [...b.events].reverse().find(e => (e.kind === 'typo' || e.kind === 'curse-reset') && e.side === 'a');
  const shakeKey = shake && b.time - shake.at < 0.4 ? shake.id : 0;
  // Focus returns to the typing field on a stage change and when a power-up or film layer closes.
  const holding = b.phase === 'powerup' || b.phase === 'ult-hit';
  useEffect(() => { if (!holding) inputRef.current?.focus({ preventScroll: true }); }, [inputRef, a.stage, a.curse?.kind, holding]);

  let primary: ReactNode;
  if (a.curse) primary = <CursePanel b={b} onKey={actions.curseKey} />;
  else if (a.stage === 'memory-ready' || a.stage === 'memory-study' || a.stage === 'memory-hidden') primary = <MemoryPanel b={b} onReady={actions.confirm} onPeek={actions.peek} />;
  else if ((a.stage === 'cast' || a.stage === 'final') && a.task) primary = <CastPanel b={b} assist={typoAssist} />;
  else if (a.stage === 'choose') primary = <Hand b={b} onChoose={actions.choose} />;
  // v7: the spoken recitation's exact words, shown as its subtitle (complete with Sound off too).
  else primary = <div className={styles.flight} data-region="flight"><p>Your final seal is crossing the lane.</p>
    <p className={styles.sub} data-seal-caption>You speak the seal: “{SEAL_VOICES[b.config.chapter].text}”</p>
    <p className={styles.sub}>If it is countered, you cast it again. If it arrives, the contract breaks.</p></div>;

  const foot = footerHint(b, Boolean(instruction));
  return (
    <div className={styles.battle} data-battle data-phase={b.phase} data-stage={a.stage} data-focus-target={focusTarget} data-focus-regions={focusTarget ? focusRegions : undefined} style={{ ['--footer' as string]: instruction ? '52px' : '28px' }}>
      <Hud b={b} look={look} boss={boss} onUltimate={actions.ultimate} />
      <Stage b={b} look={look} boss={boss} backdrop={BACKDROP[boss]} />
      <section className={styles.primary} data-region="primary">{primary}</section>
      {holding ? <div className={styles.holdWrap}><RivalHold b={b} reduced={reducedMotion} paused={held || suspended} onContinue={actions.confirm} /></div> : null}
      {b.phase === 'cutin' ? <div className={styles.cutinWrap}><Cutin look={look} name={b.config.names.a} left={b.cutin?.left} paused={held} reduced={reducedMotion} /></div> : null}
      <TypingStrip b={b} strip={stripRef.current} inputRef={inputRef} shakeKey={shakeKey} />
      <footer className={styles.footer} data-region="footer">{instruction ? <div className={styles.instruction} data-instruction>{instruction}</div> : <span>{foot}</span>}</footer>
    </div>
  );
}
