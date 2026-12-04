// Pure text helpers for the HUD (unit-tested in Node).
import type { BotMoveView } from '../shared/engine/battle.ts';
import { BALANCE } from '../shared/engine/balance.ts';
import { seconds } from './format.ts';

/** Standard words (5 characters) per minute from the engine's characters-per-second rate. */
export const wpmFromCps = (cps: number): number => (Number.isFinite(cps) && cps > 0 ? (cps * 60) / BALANCE.characterWord : 0);

/** One readable line for the rival's current move: what it is doing, how far, and the opening it leaves. */
export function moveLine(m: BotMoveView): string {
  if (m.step === 'stagger') return `STAGGERED · ${seconds(m.secondsLeft)}`;
  if (m.step === 'recovery') return `OPENING · ${seconds(m.secondsLeft)}`;
  const volley = m.volley > 1 ? ` ×${m.volley}` : '';
  const typed = Number.isFinite(m.typed) ? Math.floor(m.typed) : 0;
  const chars = Number.isFinite(m.chars) ? Math.round(m.chars) : 0;
  return `WINDUP · ${m.name}${volley} ${typed}/${chars}`;
}

