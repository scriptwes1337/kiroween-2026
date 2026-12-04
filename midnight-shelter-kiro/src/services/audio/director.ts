// Maps engine events to sound. Pure, so it is unit-tested without audio. Each event id is handled once.
import type { ChapterContent, ChapterId } from '../../content/index.ts';
import { SEAL_VOICES } from '../../cinematics/v7Media.ts';
import type { GameEvent } from '../../shared/engine/types.ts';
import { REACTION_COOLDOWN_MS, reactionKey } from './reactions.ts';
import type { ReactionActor, ReactionKind } from './reactions.ts';

export type AudioAction =
  | { t: 'cue'; key: string }
  | { t: 'bark'; key: string; cooldownMs: number }
  | { t: 'voice'; key: string }
  /** v7: the player's final-seal recitation (stem under /v7/audio/), started at the seal's launch. */
  | { t: 'seal'; stem: string }
  /** v7: load that recitation early (when the seal begins), so launch does not wait for the fetch. */
  | { t: 'preload'; stem: string };

export interface DirectorContext {
  boss: ChapterContent['boss']; voice: 'ember' | 'ash';
  /** Who the rival is. 'wizard' (a duel opponent) uses the player effect family and no reactions of its own. Default 'boss'. */
  foe?: 'boss' | 'wizard';
  /** v7: the battle's chapter (its final seal text picks the recitation). Without it no recitation plays. */
  chapter?: ChapterId;
}

/** Distinct attack (on launch) and being-hit (on arrival only) effects. Missing files fall back to `cast` / `hit` (controller). */
export const SFX_FAMILIES = ['player', 'clown', 'undertaker', 'revenant', 'devil'] as const;
export const sfxKey = (family: typeof SFX_FAMILIES[number], kind: 'attack' | 'hit'): string => `sfx/${family}-${kind}`;
export const SFX_KEYS: readonly string[] = SFX_FAMILIES.flatMap(f => [sfxKey(f, 'attack'), sfxKey(f, 'hit')]);

export const MUSIC_BY_BOSS: Record<ChapterContent['boss'], string> = { clown: 'clown', undertaker: 'undertaker', revenant: 'revenant', devil: 'devil' };

/** v6: the preparation cue (existing file public/audio/cast.m4a). A distinct per-actor preparation sound is a future asset. */
export const PREPARE_CUE = 'cast';

/** The local player's reaction actor (their own profile voice). A duel opponent has none: their voice is private. */
export const playerActor = (voice: DirectorContext['voice']): ReactionActor => (voice === 'ash' ? 'player-ash' : 'player-ember');
/** The final seal (story events carry its card id; duel views carry only the public spell name). */
const isSeal = (ev: GameEvent): boolean => ev.cardId === 'final-seal' || ev.spell === 'Final seal';
const nv = (actor: ReactionActor, kind: ReactionKind): AudioAction => ({ t: 'bark', key: reactionKey(actor, kind), cooldownMs: REACTION_COOLDOWN_MS[kind] });

/**
 * v4 battle sound. Spoken battle lines are gone: battles use the attack/hit effects plus sparse nonverbal reactions
 * (sent as `bark` actions with an `nv:<actor>:<kind>` key; the controller applies priority, cooldown and anti-repeat).
 * Typing itself is silent; only launches, real hits, broken/failed curses, a typo (the boss may laugh), boss phase and
 * stagger, Soulfire and the boss's defeat sound. A duel opponent is effects only and never uses the local voice.
 */
export function actionsFor(ev: GameEvent, ctx: DirectorContext): AudioAction[] {
  const me = playerActor(ctx.voice);
  const boss: ReactionActor | null = (ctx.foe ?? 'boss') === 'wizard' ? null : ctx.boss;
  const foeFamily = boss ?? 'player';
  switch (ev.kind) {
    case 'launch':
      // v7: the local player's final seal speaks its recitation at launch, instead of the ordinary cast bark (it has
      // priority). The opponent's seal in a duel stays effects only (their voice is private).
      if (ev.side === 'a' && isSeal(ev) && ctx.chapter) return [{ t: 'cue', key: sfxKey('player', 'attack') }, { t: 'seal', stem: SEAL_VOICES[ctx.chapter].stem }];
      if (ev.side === 'a') return [{ t: 'cue', key: sfxKey('player', 'attack') }, nv(me, 'cast')];
      return boss ? [{ t: 'cue', key: sfxKey(boss, 'attack') }, nv(boss, 'cast')] : [{ t: 'cue', key: sfxKey('player', 'attack') }];
    case 'impact':
      // Only a real hit sounds like one: countered, blocked and zero-damage arrivals stay silent.
      if ((ev.amount ?? 0) <= 0) return [];
      if (ev.target === 'a') return [{ t: 'cue', key: sfxKey('player', 'hit') }, nv(me, 'hurt')];
      return boss ? [{ t: 'cue', key: sfxKey(boss, 'hit') }, nv(boss, 'hurt')] : [{ t: 'cue', key: sfxKey(foeFamily, 'hit') }];
    // v6: one charged-magic preparation cue when a spell begins (card chosen, seal or memory typing, rival windup).
    // The existing 'cast' file, distinct from every actor's release (attack) effect. No voice, no bark.
    case 'prepare':
      if (ev.side === 'a' && isSeal(ev) && ctx.chapter) return [{ t: 'cue', key: PREPARE_CUE }, { t: 'preload', stem: SEAL_VOICES[ctx.chapter].stem }];
      return [{ t: 'cue', key: PREPARE_CUE }];
    case 'counter': return [{ t: 'cue', key: 'counter' }];
    case 'curse': case 'jinx': return [{ t: 'cue', key: 'curse' }];
    case 'curse-failed': return boss && ev.target === 'a' ? [{ t: 'cue', key: 'hit' }, nv(boss, 'laugh')] : [{ t: 'cue', key: 'hit' }];
    case 'curse-broken': return ev.side === 'a' ? [nv(me, 'laugh')] : [];
    case 'typo': return boss && ev.side === 'a' ? [nv(boss, 'laugh')] : [];
    case 'phase': return boss ? [nv(boss, 'laugh')] : [];
    case 'stagger': return boss && ev.target !== 'a' ? [nv(boss, 'hurt')] : [];
    case 'ultimate':
      // Only the SOULFIRE start event sounds. Your own Soulfire (side a) adds your exertion cry; anyone else's is the cue only.
      if (!ev.text.startsWith('SOULFIRE')) return [];
      return ev.side === 'a' ? [{ t: 'cue', key: 'ultimate' }, nv(me, 'ultimate')] : [{ t: 'cue', key: 'ultimate' }];
    case 'won': return boss && ev.side === 'a' ? [nv(boss, 'death')] : [];
    // v7: an enemy ultimate's windup is telegraphed by sound too (the curse sting and the rival's laugh). Its landing
    // already sounds through its 'impact' event; a counter through 'counter'. A power-up adds nothing to the 'phase' laugh.
    case 'enemy-ultimate': return boss ? [{ t: 'cue', key: 'curse' }, nv(boss, 'laugh')] : [];
    default: return [];
  }
}

/** Voice key for a story line. `{voice}` is replaced by the wizard's chosen voice. */
export function resolveVoice(key: string | undefined, voice: 'ember' | 'ash'): string | null {
  return key ? key.replace('{voice}', voice) : null;
}
