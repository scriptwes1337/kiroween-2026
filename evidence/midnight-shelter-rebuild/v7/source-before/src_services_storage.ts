// The only module that reads or writes the saved profile. Everything loaded is validated; bad data falls back
// to defaults field by field. The profile never contains typed battle text.
import { CHAPTER_IDS } from '../content/index.ts';
import type { ChapterId } from '../content/index.ts';

export const STORAGE_KEY = 'midnightShelterKiro.profile.v1';

export const SKINS = ['porcelain', 'sand', 'bronze', 'umber', 'ebony', 'rose'] as const;
export const HAIR_STYLES = ['short', 'curls', 'braids', 'long', 'shaved'] as const;
export const HAIR_COLORS = ['black', 'brown', 'silver', 'copper', 'gold', 'violet'] as const;
export const HEIGHTS = ['short', 'average', 'tall'] as const;
export const BUILDS = ['slender', 'average', 'broad'] as const;
export const ROBES = ['oxblood', 'ink', 'bone', 'forest'] as const;
export const STAFFS = ['ember', 'moon', 'thorn'] as const;
export const GEARS = ['none', 'circlet', 'hood', 'pauldron'] as const;
export const VOICES = ['ember', 'ash'] as const;
/** v3: painted portrait (generated art, fixed outfit) or the customisable drawn wizard. */
export const AVATAR_MODES = ['painted', 'custom'] as const;
export const PORTRAITS = ['ember', 'rowan', 'ash', 'morrow'] as const;

type Pick1<T extends readonly string[]> = T[number];
export interface Look {
  skin: Pick1<typeof SKINS>; hairStyle: Pick1<typeof HAIR_STYLES>; hairColor: Pick1<typeof HAIR_COLORS>;
  height: Pick1<typeof HEIGHTS>; build: Pick1<typeof BUILDS>; robe: Pick1<typeof ROBES>;
  staff: Pick1<typeof STAFFS>; gear: Pick1<typeof GEARS>;
}
/** v3 avatar choice. Always present on the saved Wizard and in duel payloads; renderers read it through
 * src/ui/avatar/painted.ts (AvatarLook), which treats a missing mode as the drawn wizard. */
export interface AvatarChoice { avatarMode: Pick1<typeof AVATAR_MODES>; portrait: Pick1<typeof PORTRAITS> }
/** What a duel may send about the wizard: the eight base look enums plus the avatar choice. */
export type DuelLook = Look & AvatarChoice;
export interface Wizard extends Look, AvatarChoice {
  name: string;
  /** Local-only fictional text. Never sent anywhere. */
  pronouns: string;
  bio: string;
  voice: Pick1<typeof VOICES>;
}
export interface Settings {
  master: number; music: number; effects: number; voice: number;
  muted: boolean;
  reducedMotion: 'system' | 'on' | 'off';
  typoAssist: boolean;
}
export interface Progress {
  completed: ChapterId[];
  trainingDone: boolean;
  wizardSaved: boolean;
  seenScenes: string[];
  seenHints: string[];
}
export interface Profile { v: 1; wizard: Wizard; settings: Settings; progress: Progress }

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const NAME_MAX = 20;
export const PRONOUNS_MAX = 24;
export const BIO_MAX = 280;

export function defaultProfile(): Profile {
  return {
    v: 1,
    wizard: {
      name: 'Wayfarer', pronouns: '', bio: '', skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average',
      build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none', voice: 'ember',
      // A new wizard starts as the painted Ember portrait (v3); see validateProfile for older saves.
      avatarMode: 'painted', portrait: 'ember',
    },
    settings: { master: 70, music: 35, effects: 65, voice: 75, muted: false, reducedMotion: 'system', typoAssist: false },
    progress: { completed: [], trainingDone: false, wizardSaved: false, seenScenes: [], seenHints: [] },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function oneOf<T extends string>(list: readonly T[], v: unknown, fallback: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}
/** Plain text only: control characters removed, trimmed and bounded. Rendered as text, never as HTML. */
export function cleanText(v: unknown, max: number, fallback = ''): string {
  if (typeof v !== 'string') return fallback;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return t;
}
function level(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : fallback;
}
function idList(v: unknown, allowed: readonly string[] | null, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string' || x.length > 48 || out.includes(x)) continue;
    if (allowed && !allowed.includes(x)) continue;
    if (!allowed && !/^[a-z0-9:_-]+$/i.test(x)) continue;
    out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

/** Turns anything (including garbage) into a valid profile. */
export function validateProfile(raw: unknown): Profile {
  const d = defaultProfile();
  if (!isObj(raw)) return d;
  const w = isObj(raw.wizard) ? raw.wizard : {};
  const s = isObj(raw.settings) ? raw.settings : {};
  const p = isObj(raw.progress) ? raw.progress : {};
  return {
    v: 1,
    wizard: {
      name: cleanText(w.name, NAME_MAX, d.wizard.name) || d.wizard.name,
      pronouns: cleanText(w.pronouns, PRONOUNS_MAX),
      bio: cleanText(w.bio, BIO_MAX),
      skin: oneOf(SKINS, w.skin, d.wizard.skin), hairStyle: oneOf(HAIR_STYLES, w.hairStyle, d.wizard.hairStyle),
      hairColor: oneOf(HAIR_COLORS, w.hairColor, d.wizard.hairColor), height: oneOf(HEIGHTS, w.height, d.wizard.height),
      build: oneOf(BUILDS, w.build, d.wizard.build), robe: oneOf(ROBES, w.robe, d.wizard.robe),
      staff: oneOf(STAFFS, w.staff, d.wizard.staff), gear: oneOf(GEARS, w.gear, d.wizard.gear),
      voice: oneOf(VOICES, w.voice, d.wizard.voice),
      // Migration: a saved wizard from before v3 has no avatarMode; it keeps its drawn (custom) look instead of
      // silently switching to a portrait. Only a fresh profile (no saved wizard) gets the painted default.
      avatarMode: oneOf(AVATAR_MODES, w.avatarMode, isObj(raw.wizard) ? 'custom' : d.wizard.avatarMode),
      portrait: oneOf(PORTRAITS, w.portrait, d.wizard.portrait),
    },
    settings: {
      master: level(s.master, d.settings.master), music: level(s.music, d.settings.music),
      effects: level(s.effects, d.settings.effects), voice: level(s.voice, d.settings.voice),
      muted: s.muted === true,
      reducedMotion: oneOf(['system', 'on', 'off'] as const, s.reducedMotion, 'system'),
      typoAssist: s.typoAssist === true,
    },
    progress: {
      completed: idList(p.completed, CHAPTER_IDS, 4) as ChapterId[],
      trainingDone: p.trainingDone === true,
      wizardSaved: p.wizardSaved === true,
      seenScenes: idList(p.seenScenes, null, 32),
      seenHints: idList(p.seenHints, null, 32),
    },
  };
}

export function loadProfile(storage: StorageLike | null): Profile {
  if (!storage) return defaultProfile();
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return defaultProfile();
    return validateProfile(JSON.parse(text));
  } catch {
    return defaultProfile();
  }
}

/** Returns false when the browser refuses to store (private mode, quota). The app keeps working unsaved. */
export function saveProfile(storage: StorageLike | null, profile: Profile): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(validateProfile(profile)));
    return true;
  } catch {
    return false;
  }
}

export function resetProfile(storage: StorageLike | null): void {
  try { storage?.removeItem(STORAGE_KEY); } catch { /* nothing to do */ }
}

/** The only wizard data a duel may send: a display name and appearance enums (incl. avatarMode/portrait). No pronouns, bio, voice or progress. */
export function duelLook(w: Wizard): { name: string; look: DuelLook } {
  return {
    name: w.name,
    look: { skin: w.skin, hairStyle: w.hairStyle, hairColor: w.hairColor, height: w.height, build: w.build, robe: w.robe, staff: w.staff, gear: w.gear, avatarMode: w.avatarMode, portrait: w.portrait },
  };
}

const LOOK_FIELDS = 'avatarMode,build,gear,hairColor,hairStyle,height,portrait,robe,skin,staff';
export function isLook(v: unknown): v is DuelLook {
  if (!isObj(v)) return false;
  if (Object.keys(v).sort().join(',') !== LOOK_FIELDS) return false;
  return (SKINS as readonly unknown[]).includes(v.skin) && (HAIR_STYLES as readonly unknown[]).includes(v.hairStyle)
    && (HAIR_COLORS as readonly unknown[]).includes(v.hairColor) && (HEIGHTS as readonly unknown[]).includes(v.height)
    && (BUILDS as readonly unknown[]).includes(v.build) && (ROBES as readonly unknown[]).includes(v.robe)
    && (STAFFS as readonly unknown[]).includes(v.staff) && (GEARS as readonly unknown[]).includes(v.gear)
    && (AVATAR_MODES as readonly unknown[]).includes(v.avatarMode) && (PORTRAITS as readonly unknown[]).includes(v.portrait);
}
