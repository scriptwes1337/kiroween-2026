import { useEffect, useLayoutEffect, useRef } from 'react';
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
import { ARENAS } from './arenas.ts';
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
  /** Training: the one instruction panel, in flow directly below the HUD (there is no footer row then). */
  instruction?: ReactNode;
  /** Training: what the instruction points at now (space-separated targets) and the regions that stay sharp. */
  focusTarget?: string;
  focusRegions?: string;
  /** Training: a frozen timed brief keeps focus on its Start button; typing takes focus when this turns false. */
  holdFocus?: boolean;
  /** Training lesson 14: watch-only. Player input hints in the arena and typing strip become observation text. */
  observe?: boolean;
  /** A pause, quit or settings dialog is open: the power-up layer steps aside (one blocking layer at a time). */
  suspended?: boolean;
  /** Paused during the Soulfire cut-in (the engine is held; the clip stops with it). */
  held?: boolean;
}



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

export function BattleView({ b, look, boss, actions, typoAssist, inputRef, instruction, focusTarget, focusRegions, holdFocus = false, observe = false, held = false, suspended = false }: Props) {
  const reducedMotion = useApp().reduced;
  const a = b.sides.a;
  const stripRef = useRef<Strip | null>(null);
  stripRef.current = nextStrip(stripRef.current, b.events, b.time);
  const shake = [...b.events].reverse().find(e => (e.kind === 'typo' || e.kind === 'curse-reset') && e.side === 'a');
  const shakeKey = shake && b.time - shake.at < 0.4 ? shake.id : 0;
  // Focus returns to the typing field on a stage change and when a power-up or film layer closes.
  const holding = b.phase === 'powerup' || b.phase === 'ult-hit';
  useEffect(() => { if (!holding && !holdFocus) inputRef.current?.focus({ preventScroll: true }); }, [inputRef, a.stage, a.curse?.kind, holding, holdFocus]);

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
  const rootRef = useRef<HTMLDivElement>(null);
  const lessonRef = useRef<HTMLElement>(null);
  const hasLesson = Boolean(instruction);
  // On a phone the overlays are fixed to the viewport: keep them below the panel's live bottom edge.
  useLayoutEffect(() => {
    const root = rootRef.current; const el = lessonRef.current;
    if (!hasLesson || !root || !el) return;
    const update = () => root.style.setProperty('--lesson-bottom', `${Math.max(0, Math.round(el.getBoundingClientRect().bottom))}px`);
    update();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    window.addEventListener('resize', update); window.addEventListener('scroll', update, true);
    return () => { ro?.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [hasLesson]);
  return (
    <div ref={rootRef} className={`${styles.battle} ${hasLesson ? styles.training : ''}`} data-battle data-phase={b.phase} data-stage={a.stage} data-focus-target={focusTarget} data-focus-regions={focusTarget ? focusRegions : undefined} style={{ ['--footer' as string]: instruction ? '0px' : '28px' }}>
      <Hud b={b} look={look} boss={boss} onUltimate={actions.ultimate} />
      {instruction ? <section ref={lessonRef} className={styles.lessonRow} data-lesson-panel aria-label="Lesson instruction">{instruction}</section> : null}
      <Stage b={b} look={look} boss={boss} backdrop={ARENAS[boss]} observe={observe} />
      <section className={styles.primary} data-region="primary">{primary}</section>
      {holding ? <div className={styles.holdWrap}><RivalHold b={b} reduced={reducedMotion} paused={held || suspended} onContinue={actions.confirm} /></div> : null}
      {b.phase === 'cutin' ? <div className={styles.cutinWrap}><Cutin look={look} name={b.config.names.a} left={b.cutin?.left} paused={held} reduced={reducedMotion} /></div> : null}
      <TypingStrip b={b} strip={stripRef.current} inputRef={inputRef} shakeKey={shakeKey} observe={observe} />
      {instruction ? null : <footer className={styles.footer} data-region="footer"><span>{foot}</span></footer>}
    </div>
  );
}
