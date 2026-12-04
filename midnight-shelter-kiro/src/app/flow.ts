// App flow: a pure reducer over screens. Every transition is explicit (a labelled control or Enter on the single
// primary control). Nothing here uses timers. Keyboard transitions start a short guard so a held or repeated key
// cannot leak into the next screen; mouse and touch events are never guarded.
import { CHAPTERS, CHAPTER_IDS, chapterById } from '../content/index.ts';
import type { ChapterId } from '../content/index.ts';
import type { Progress } from '../services/storage.ts';
import { TRAINING_STEPS } from '../shared/engine/modes.ts';

export const GUARD_MS = 400;

export type Screen =
  | { name: 'title' }
  /** v7: the Play game opening (story premise, the hero, the enemy roll call). Seen once; `opening` in seenScenes. */
  | { name: 'opening'; replay: boolean }
  | { name: 'wizard'; after: 'story' | 'back' }
  | { name: 'cinematic'; scene: string; next: Screen; replay: boolean }
  | { name: 'training'; step: number }
  | { name: 'map' }
  | { name: 'briefing'; chapter: ChapterId }
  | { name: 'battle'; chapter: ChapterId; mode: 'story' | 'practice'; wpm: number }
  | { name: 'quit'; back: Screen }
  /** `audioHandled`: a finale already played this ending's cues and vocals, so the result panel stays quiet. */
  | { name: 'result'; chapter: ChapterId; mode: 'story' | 'practice'; wpm: number; outcome: 'won' | 'lost'; audioHandled?: boolean }
  | { name: 'practice' }
  | { name: 'duel' }
  | { name: 'gallery' }
  | { name: 'credits' }
  /** v4: the finisher after a real winning seal (story) or the death after a real loss (story); `next` is the result. */
  | { name: 'finale'; kind: 'finisher' | 'death'; chapter: ChapterId; mode: 'story' | 'practice'; next: Screen; replay: boolean };

export interface FlowState { screen: Screen; progress: Progress; guardUntil: number }

export type Origin = 'key' | 'pointer' | 'system';
export type FlowEvent = { origin: Origin; at: number; repeat?: boolean } & (
  | { type: 'begin-story' } | { type: 'continue' } | { type: 'open'; target: 'practice' | 'duel' | 'wizard' | 'gallery' | 'credits' | 'title' | 'map' }
  | { type: 'wizard-done' } | { type: 'next' } | { type: 'skip' }
  | { type: 'training-next' } | { type: 'training-skip' }
  | { type: 'select-chapter'; chapter: ChapterId } | { type: 'start-battle' }
  | { type: 'start-practice'; chapter: ChapterId; wpm: number }
  | { type: 'battle-won' } | { type: 'battle-lost' } | { type: 'retry' } | { type: 'result-continue' }
  | { type: 'quit-request' } | { type: 'quit-confirm' } | { type: 'quit-cancel' }
  | { type: 'replay-scene'; scene: string } | { type: 'watch-defeat' }
  | { type: 'opening-done' }
  | { type: 'finale-done' } | { type: 'replay-finale'; kind: 'finisher' | 'death'; chapter: ChapterId }
);

export function initialFlow(progress: Progress): FlowState {
  return { screen: { name: 'title' }, progress, guardUntil: 0 };
}

export function isUnlocked(progress: Progress, chapter: ChapterId): boolean {
  const i = CHAPTER_IDS.indexOf(chapter);
  return i === 0 || progress.completed.includes(CHAPTER_IDS[i - 1] as ChapterId);
}

/** The chapter the Continue button should point at: the first one not yet won. */
export function nextChapter(progress: Progress): ChapterId | null {
  return CHAPTER_IDS.find(c => !progress.completed.includes(c)) ?? null;
}

function enterChapter(progress: Progress, chapter: ChapterId): Screen {
  const intro = chapterById(chapter).introScene;
  if (progress.seenScenes.includes(intro)) return { name: 'briefing', chapter };
  return { name: 'cinematic', scene: intro, next: { name: 'briefing', chapter }, replay: false };
}

/** v7 Play game: the opening (once), the story intro conversation (once), the tutorial (until done), then the map. */
export const OPENING_SEEN = 'opening';
function startStory(progress: Progress): Screen {
  if (!progress.seenScenes.includes(OPENING_SEEN)) return { name: 'opening', replay: false };
  return afterOpening(progress);
}
function afterOpening(progress: Progress): Screen {
  if (!progress.seenScenes.includes('story-intro')) {
    return { name: 'cinematic', scene: 'story-intro', next: afterPrologue(progress), replay: false };
  }
  return afterPrologue(progress);
}

/** After the prologue: the tutorial until it is done, then always the map (never straight into an enemy). */
function afterPrologue(progress: Progress): Screen {
  if (!progress.trainingDone) return { name: 'training', step: 0 };
  return { name: 'map' };
}

const add = (list: string[], id: string): string[] => (list.includes(id) ? list : [...list, id]);

/**
 * Pure transition. Returns the same object when the event is dropped or illegal for the current screen.
 * `after` documents what each event does; tests walk every screen.
 */
export function reduceFlow(state: FlowState, ev: FlowEvent): FlowState {
  if (ev.origin === 'key' && (ev.repeat || ev.at < state.guardUntil)) return state;
  const sc = state.screen;
  const go = (screen: Screen, progress: Progress = state.progress): FlowState => ({
    screen, progress, guardUntil: ev.origin === 'pointer' ? state.guardUntil : ev.at + GUARD_MS,
  });
  const p = state.progress;

  switch (ev.type) {
    case 'begin-story':
      // v7: no character creation. Play game resumes wherever the story stands (progress is never reset).
      if (sc.name !== 'title') return state;
      return go(startStory(p));
    case 'continue':
      if (sc.name !== 'title' && sc.name !== 'map') return state;
      return go(startStory(p));
    case 'opening-done': {
      if (sc.name !== 'opening') return state;
      if (sc.replay) return go({ name: 'gallery' });
      const progress = { ...p, seenScenes: add(p.seenScenes, OPENING_SEEN) };
      return go(afterOpening(progress), progress);
    }
    case 'open':
      if (sc.name === 'battle' || sc.name === 'cinematic' || sc.name === 'quit' || sc.name === 'finale' || sc.name === 'opening') return state;
      if (ev.target === 'title') return go({ name: 'title' });
      if (ev.target === 'map') return go({ name: 'map' });
      // v7: the hero is fixed; the old wizard editor is unreachable.
      if (ev.target === 'wizard') return state;
      return go({ name: ev.target });
    case 'wizard-done':
      return state;
    case 'next':
    case 'skip': {
      if (sc.name !== 'cinematic') return state;
      const progress = sc.replay ? p : { ...p, seenScenes: add(p.seenScenes, sc.scene) };
      return go(sc.next, progress);
    }
    case 'training-next':
      if (sc.name !== 'training') return state;
      return sc.step + 1 >= TRAINING_STEPS.length ? finishTraining(state, go) : go({ name: 'training', step: sc.step + 1 });
    case 'training-skip':
      if (sc.name !== 'training') return state;
      return finishTraining(state, go);
    case 'select-chapter':
      if (sc.name !== 'map' || !isUnlocked(p, ev.chapter)) return state;
      return go(enterChapter(p, ev.chapter));
    case 'start-battle':
      if (sc.name !== 'briefing') return state;
      return go({ name: 'battle', chapter: sc.chapter, mode: 'story', wpm: 0 });
    case 'start-practice':
      if (sc.name !== 'practice') return state;
      return go({ name: 'battle', chapter: ev.chapter, mode: 'practice', wpm: ev.wpm });
    case 'battle-won': {
      if (sc.name !== 'battle') return state;
      const progress = sc.mode === 'story' && !p.completed.includes(sc.chapter)
        ? { ...p, completed: CHAPTER_IDS.filter(c => c === sc.chapter || p.completed.includes(c)) } : p;
      const result: Screen = { name: 'result', chapter: sc.chapter, mode: sc.mode, wpm: sc.wpm, outcome: 'won' };
      // v4: a story win plays the finisher once, then the result. Progress is recorded here, before the finisher,
      // so closing the tab during it keeps the win. Practice goes straight to the result (fast).
      if (sc.mode === 'story') return go({ name: 'finale', kind: 'finisher', chapter: sc.chapter, mode: 'story', next: result, replay: false }, progress);
      return go(result, progress);
    }
    case 'battle-lost': {
      if (sc.name !== 'battle') return state;
      const result: Screen = { name: 'result', chapter: sc.chapter, mode: sc.mode, wpm: sc.wpm, outcome: 'lost' };
      // v4: the FIRST real story loss of each chapter plays the death finale automatically (then the result panel;
      // Retry goes straight to the briefing). The flag lives in progress.seenScenes as `finale-death-<chapter>`, so it
      // persists with the profile. Later losses of that chapter go straight to the result, which offers "Replay the
      // death". It replaces the automatic soul-taken scene for the Devil; "Watch the town fall" stays optional.
      // Practice always goes straight to the result.
      const flag = deathFlag(sc.chapter);
      // v7 batch 3: the FIRST Devil story loss plays the complete defeat scene (the corrected Ember film: the soul claim,
      // the cursed Wayfarer rising, the march into town) instead of the generic death finale, then the result with its
      // ending audio already handled (the scene voices the cry; the result does not replay a death grunt or laugh).
      if (sc.mode === 'story' && sc.chapter === 'devil' && !p.seenScenes.includes(flag)) {
        return go({ name: 'cinematic', scene: 'defeat', next: { ...result, audioHandled: true }, replay: false }, { ...p, seenScenes: add(add(p.seenScenes, flag), 'defeat') });
      }
      if (sc.mode === 'story' && !p.seenScenes.includes(flag)) {
        return go({ name: 'finale', kind: 'death', chapter: sc.chapter, mode: 'story', next: result, replay: false }, { ...p, seenScenes: add(p.seenScenes, flag) });
      }
      return go(result);
    }
    case 'watch-defeat':
      if (sc.name !== 'result' || sc.outcome !== 'lost' || sc.chapter !== 'devil' || sc.mode !== 'story') return state;
      return go({ name: 'cinematic', scene: 'defeat', next: sc, replay: true });
    case 'retry':
      // Retry goes straight to the briefing (story) or battle (practice). It never replays a cinematic.
      if (sc.name !== 'result' || sc.outcome !== 'lost') return state;
      return sc.mode === 'story' ? go({ name: 'briefing', chapter: sc.chapter }) : go({ name: 'battle', chapter: sc.chapter, mode: 'practice', wpm: sc.wpm });
    case 'result-continue':
      if (sc.name !== 'result' || sc.outcome !== 'won') return state;
      return go(sc.mode === 'story' ? releaseScreen(sc.chapter, p) : { name: 'practice' });
    case 'quit-request':
      if (sc.name !== 'battle') return state;
      return go({ name: 'quit', back: sc });
    case 'quit-cancel':
      if (sc.name !== 'quit') return state;
      return go(sc.back);
    case 'quit-confirm': {
      if (sc.name !== 'quit') return state;
      const from = sc.back.name === 'battle' ? sc.back.mode : 'story';
      return go(from === 'practice' ? { name: 'practice' } : { name: 'map' });
    }
    case 'finale-done':
      if (sc.name !== 'finale') return state;
      // The finale played the ending's audio (or it was skipped): the result panel must not play it again.
      return go(sc.next.name === 'result' ? { ...sc.next, audioHandled: true } : sc.next);
    case 'replay-finale':
      // Optional replays (never part of a required path): from the gallery or a result panel; nothing is recorded.
      if (sc.name !== 'gallery' && sc.name !== 'result') return state;
      return go({ name: 'finale', kind: ev.kind, chapter: ev.chapter, mode: sc.name === 'result' ? sc.mode : 'story', next: sc, replay: true });
    case 'replay-scene':
      if (sc.name !== 'gallery' && sc.name !== 'map') return state;
      if (ev.scene === OPENING_SEEN) return go({ name: 'opening', replay: true });
      return go({ name: 'cinematic', scene: ev.scene, next: sc, replay: true });
    default:
      return state;
  }
}

/** Progress flag (in seenScenes) set by the first real story loss of a chapter. */
export const deathFlag = (chapter: ChapterId): string => `finale-death-${chapter}`;

function finishTraining(state: FlowState, go: (s: Screen, p?: Progress) => FlowState): FlowState {
  // v7: the tutorial always ends on the map, with the next level highlighted; the player picks the node.
  const progress = { ...state.progress, trainingDone: true };
  return go({ name: 'map' }, progress);
}

/**
 * Where a won battle goes when the player presses Continue on the result panel: the release scene, then the map
 * (after the Devil, the credits). Returned as a screen so the UI can send it through `next`.
 */
export function releaseScreen(chapter: ChapterId, progress: Progress): Screen {
  const scene = chapterById(chapter).releaseScene;
  const after: Screen = chapter === 'devil' ? { name: 'credits' } : { name: 'map' };
  return progress.seenScenes.includes(scene) ? after : { name: 'cinematic', scene, next: after, replay: false };
}

export const CHAPTER_COUNT = CHAPTERS.length;
