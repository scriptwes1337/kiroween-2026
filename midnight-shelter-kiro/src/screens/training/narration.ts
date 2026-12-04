// Tutorial narration (pure, unit-tested). Narration is the shipped MiniMax Design recording of Warden Rowan, played through
// app.audio.playVoice('v7:tutorial-<key>') (content/tutorial-narration.json lists the clips that exist; the files are
// public/v7/audio/tutorial-<key>.m4a). There is NO synthesized fallback: a missing clip is silent and the panel text stays
// complete. Only a lesson's entry and a few stable handoffs are played, never per-key curse prompts, never changing packet
// statuses, never a line every frame.
import narrationJson from '../../../content/tutorial-narration.json' with { type: 'json' };
import { TRAINING_STEPS } from '../../shared/engine/modes.ts';
import type { TrainingStep } from '../../shared/engine/modes.ts';
import type { Battle } from '../../shared/engine/types.ts';
import { isTimedLesson, opensFrozen } from './lessons.ts';

export interface Clip { text: string; seconds: number }
export interface ClipTable { clips: Readonly<Record<string, Clip>> }
/** Every clip key: the 14 lesson entries, then the handoffs. */
export const HANDOFF_CLIPS = ['typo-backspace', 'memory-hide', 'memory-peek', 'memory-type', 'final-seal'] as const;
/** Lesson 14's entry is the demonstration cue (boss-demo); the older boss cue told the player to cast and is never played. */
export const BOSS_DEMO_CLIP = 'boss-demo';
export const entryClip = (step: TrainingStep): string => (step === 'boss' ? BOSS_DEMO_CLIP : step);
export const CLIP_KEYS: readonly string[] = [...TRAINING_STEPS, ...HANDOFF_CLIPS, BOSS_DEMO_CLIP];
/** The clips actually delivered (an empty table is a valid, silent state while assets are being produced). */
export const CLIPS: ClipTable['clips'] = (narrationJson as unknown as ClipTable).clips;
export const hasClip = (key: string, clips: ClipTable['clips'] = CLIPS): boolean => Boolean(clips[key]);
/** The key app.audio.playVoice takes, and the shipped file it loads (/v7/audio/tutorial-<key>.m4a). */
export const clipVoiceKey = (key: string): string => `v7:tutorial-${key}`;
export const clipFile = (key: string): string => `v7/audio/tutorial-${key}.m4a`;
export const isTutorialVoice = (voice: string | null | undefined): boolean => Boolean(voice?.startsWith('v7:tutorial-'));

/** Panel text normalised for word counting: ticks, quotes and bullets dropped, spacing collapsed. */
export function narrationText(raw: string): string {
  return raw
    .replace(/\u2713/g, '')
    .replace(/Shift\+Enter/g, 'Shift plus Enter')
    .replace(/\u2190/g, 'left arrow').replace(/\u2191/g, 'up arrow').replace(/\u2192/g, 'right arrow').replace(/\u2193/g, 'down arrow')
    .replace(/[\u201c\u201d"]/g, '')
    .replace(/\u2022+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const wordCount = (s: string): number => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** How long a success stays up before the automatic advance: from its word count (about 300 ms a word), 3 s floor. */
export function readHoldMs(text: string, last: boolean): number {
  const ms = 1500 + wordCount(narrationText(text)) * 300;
  return Math.round(Math.max(last ? 6000 : 3000, Math.min(last ? 14000 : 8000, ms)));
}

export interface NarrationCtx { started: boolean; done: boolean; failed: boolean }
/** `clip` is the recording to play (a key of CLIP_KEYS); the caller plays it only if hasClip(clip). */
export interface Moment { id: string; clip: string }

/**
 * The stable moment to narrate now, or null. The id changes only at a milestone (lesson entry, a memory stage, the
 * typo Backspace handoff, the final seal), so the caller plays each id once. Timed curse drills are read only in their
 * frozen brief (before Start), never per key afterwards. Success and failure have no recording (the text is enough).
 */
export function narrationMoment(step: TrainingStep, b: Battle, c: NarrationCtx): Moment | null {
  const a = b.sides.a;
  if (c.failed || c.done) return null;
  if (!c.started) return { id: 'brief', clip: entryClip(step) };
  if (isTimedLesson(step) || step === 'boss') return null;   // timed drills and the demonstration are read only in their brief
  if (b.phase !== 'playing') return null;
  if (step === 'typo' && a.task?.wrong) return { id: 'typo-backspace', clip: 'typo-backspace' };
  if (step === 'memory') {
    // Reveal, then the study guidance (Enter hides it early), then one recall cue when the word first becomes hidden. Peek is optional
    // and never narrated: showing it again (or hiding it again) plays nothing new.
    if (a.stage === 'memory-ready') return { id: 'memory-ready', clip: 'memory' };
    if (a.stage === 'memory-study' && (a.memory?.peeks ?? 0) === 0) return { id: 'memory-study', clip: 'memory-hide' };
    if (a.stage === 'memory-hidden') return { id: 'memory-hidden', clip: 'memory-type' };
    return null;
  }
  if (step === 'final' && a.stage === 'final') return { id: 'final-seal', clip: 'final-seal' };
  if (a.stage === 'choose' && a.completedCasts === 0 && !a.task && !opensFrozen(step)) return { id: 'enter', clip: entryClip(step) };
  return null;
}
