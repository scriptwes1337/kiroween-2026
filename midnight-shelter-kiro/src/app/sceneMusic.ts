import type { Screen } from './flow.ts';
import { chapterById } from '../content/index.ts';

/** Music for a screen. Battles use the boss score; story scenes use the menu theme with ambience. */
export function musicFor(s: Screen): { music: string | null; ambience: string | null } {
  switch (s.name) {
    case 'battle': return { music: chapterById(s.chapter).boss, ambience: null };
    case 'quit': return musicFor(s.back);
    case 'cinematic': return { music: s.scene === 'defeat' ? null : 'menu', ambience: 'ambience' };
    case 'training': return { music: 'menu', ambience: null };
    case 'result': return { music: 'menu', ambience: null };
    // The finale keeps the chapter's score under the cinematic duck (FinaleScreen holds setCinematicDuck).
    case 'finale': return { music: chapterById(s.chapter).boss, ambience: null };
    default: return { music: 'menu', ambience: 'ambience' };
  }
}
