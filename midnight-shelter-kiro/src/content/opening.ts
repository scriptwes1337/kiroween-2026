// v7 Play game opening: three generated film passages, each with one narration line in Warden Rowan's voice.
// The text of each passage IS the narration script, word for word (the voice was generated from exactly this line);
// it is shown in full as the subtitle. Films: /v7/video/opening-{1,2,3}.mp4 (15.083 s each, silent). Narration:
// /v7/audio/opening-{1,2,3}.m4a (19.7, 21.2 and 19.2 s). Both are hash-checked (evidence/midnight-shelter-rebuild/v7/).
import { OPENING_FILMS } from '../cinematics/v7Media.ts';
import type { V7Film } from '../cinematics/v7Media.ts';

export interface OpeningPassage {
  id: string;
  film: V7Film;
  /** Voice stem under /v7/audio/ (one narration line per passage). */
  narration: string;
  /** Narration length in seconds (native, untrimmed). */
  narrationSeconds: number;
  /** Speaker shown above the subtitle. */
  speaker: string;
  /** The exact narration script. */
  text: string;
}

const passage = (n: 1 | 2 | 3, narrationSeconds: number, text: string): OpeningPassage =>
  ({ id: `opening-${n}`, film: OPENING_FILMS[n - 1] as V7Film, narration: `opening-${n}`, narrationSeconds, speaker: 'Warden Rowan', text });

export const OPENING_PASSAGES: readonly OpeningPassage[] = [
  passage(1, 19.7, 'Seven nights... no dawn. In Kiro Town, mercy became a bargain. A father, a performer, a keeper of names... each signed to save another. The Devil kept every promise... and every soul.'),
  passage(2, 21.2, 'Elias... the jester. Tomas... the bearer of the last bell. Mara... the keeper of forbidden names. They were our neighbours. Now their grief guards the First Contract.'),
  passage(3, 19.2, 'Wayfarer... you were called to break what steel cannot. Name the lost. Unmake their chains. Climb the tower... and deny the Devil his final signature. Bring dawn home.'),
];

/** Shown while Sound is off: the narration needs it, the subtitles do not. */
export const OPENING_SOUND_HINT = 'Narration plays with Sound on (top bar). The full words are always shown below.';
