// One sentence per first-occurrence hint. Each is shown once, as a blocking card, with the engine clock frozen.
export interface HintCopy { title: string; text: string }

export const HINTS: Record<string, HintCopy> = {
  memory: { title: 'Memory ward', text: 'Press Enter when ready, memorise the word while it shows, then type it from memory.' },
  'curse:ink': { title: 'Ink curse', text: 'Type the cleansing word before the timer runs out; every typo costs Spirit.' },
  'curse:bones': { title: 'Bone curse', text: 'Press J, K, L in the order shown; a wrong key sends you back to the first one.' },
  'curse:swarm': { title: 'Ghost swarm', text: 'Type any ghost name; it clears on its last letter, with no Space needed.' },
  'curse:mirror': { title: 'Mirror curse', text: 'Type the shown word backwards, last letter first.' },
  'curse:storm': { title: 'Storm curse', text: 'Press the arrow keys in the order shown; a wrong key starts again.' },
  jinx: { title: 'Word jinx', text: 'A jinx rewrites the unfinished word you are typing, and memory words and the final seal resist it.' },
  final: { title: 'Final seal', text: 'The ward is broken, so type the seal and let it arrive; if it is countered, cast it again.' },
  counter: { title: 'Spells clash', text: 'Spells that meet in mid-air cancel each other, and the stronger one carries on weakened.' },
};

export function hintCopy(id: string): HintCopy {
  return HINTS[id] ?? { title: 'New', text: 'Something new appears. Press Enter to continue.' };
}
