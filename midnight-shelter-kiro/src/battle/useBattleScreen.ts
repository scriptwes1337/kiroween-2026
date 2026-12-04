// Glue between one running battle and the page: keyboard, pause rules, audio events and touch actions.
// Used by the Story/Practice battle screen and the Training Hall so both behave identically.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChapterContent } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import type { Activation } from '../ui/Button.tsx';
import { keyToAction } from '../services/input.ts';
import { actionsFor } from '../services/audio/director.ts';
import type { Battle, Config } from '../shared/engine/types.ts';
import type { BattleActions } from './BattleView.tsx';
import { useBattleSession } from './useBattleSession.ts';

/** Keys a focused button or link keeps for itself (activation and focus movement). */
const CONTROL_KEYS = new Set(['Enter', ' ', 'Tab', 'Escape']);

/**
 * True when the key belongs to a native control (text fields, selects, and a focused button's own activation keys).
 * A letter pressed while a button has focus (after clicking Sound or a card) still goes to the battle.
 */
export const STAGE_GUARD_MS = 400;

export const nativeControl = (t: EventTarget | null, key = ''): boolean => {
  const el = t as HTMLElement | null;
  if (!el?.tagName) return false;
  if (el.hasAttribute('data-typing')) return false;
  if (el.tagName === 'BUTTON' || el.tagName === 'A') return CONTROL_KEYS.has(key);
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
};

interface Options {
  makeConfig: () => Config;
  boss: ChapterContent['boss'];
  /** Return true to consume the key before the battle sees it (Training: Enter continues once a lesson is done). */
  interceptKey?: (e: KeyboardEvent) => boolean;
  /** Pause the engine for reasons outside this hook (quit confirmation). */
  externalPause?: boolean;
  /**
   * Training only (default false): a frozen tutorial brief keeps the audio context running so its recorded cue can play.
   * The local pause, Settings, a film hold and sound off still pause or cancel audio exactly as before.
   */
  audioLiveWhileFrozen?: boolean;
}

export function useBattleScreen({ makeConfig, boss, interceptKey, externalPause = false, audioLiveWhileFrozen = false }: Options) {
  const app = useApp();
  // Pausing during the Soulfire cut-in holds the local engine (the cut-in cannot be paused by an intent).
  const holdRef = useRef(false);
  const { battle: b, send } = useBattleSession(makeConfig, app.progress.seenHints, app.markHints, holdRef);
  const inputRef = useRef<HTMLInputElement>(null);
  const bRef = useRef(b);
  bRef.current = b;
  const [localPause, setLocalPause] = useState(false);
  const settingsWasOpen = useRef(false);

  // Opening Settings in a battle pauses it. When Settings closes, the pause dialog is what the player sees.
  useEffect(() => {
    if (app.settingsOpen) { settingsWasOpen.current = true; setLocalPause(true); }
  }, [app.settingsOpen]);

  const wantPaused = externalPause || localPause || app.settingsOpen;
  // v7: the enemy-ultimate film is held the same way (the engine counts its native length only while it plays).
  const filmPhase = b.phase === 'cutin' || b.phase === 'ult-hit';
  holdRef.current = wantPaused && filmPhase;
  useEffect(() => {
    if (wantPaused && (b.phase === 'playing')) send({ t: 'pause' });
    else if (!wantPaused && b.phase === 'paused') send({ t: 'resume' });
  }, [wantPaused, b.phase, send]);

  // Audio pauses with the battle: dialogue is cancelled and the context is suspended.
  // A pause during the Soulfire cut-in (engine held) suspends audio too, so engine, clip and sound stop together.
  const heldNow = wantPaused && filmPhase;
  useEffect(() => {
    const frozenOnly = audioLiveWhileFrozen && externalPause && !localPause && !app.settingsOpen;
    if ((b.phase === 'paused' && !frozenOnly) || heldNow) app.audio.pause(); else app.audio.resume();
  }, [b.phase, heldNow, app.audio, audioLiveWhileFrozen, externalPause, localPause, app.settingsOpen]);
  useEffect(() => () => { app.audio.resume(); }, [app.audio]);

  // Leaving the window or tab pauses; so does browser Back.
  useEffect(() => {
    const pause = () => setLocalPause(true);
    const onVis = () => { if (document.hidden) pause(); };
    window.addEventListener('blur', pause);
    window.addEventListener('popstate', pause);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('blur', pause); window.removeEventListener('popstate', pause); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // Sound for each new engine event, once.
  const lastEvent = useRef(0);
  useEffect(() => {
    for (const ev of b.events) {
      if (ev.id <= lastEvent.current) continue;
      lastEvent.current = ev.id;
      if (!app.audioStatus.enabled) continue;
      for (const act of actionsFor(ev, { boss, voice: app.wizard.voice, chapter: bRef.current.config.chapter })) {
        if (act.t === 'cue') app.audio.playCue(act.key);
        else if (act.t === 'bark') app.audio.bark(act.key, act.cooldownMs);
        else if (act.t === 'seal') app.audio.playSeal(act.stem);
        else if (act.t === 'preload') app.audio.preloadVoice(act.stem);
        else app.audio.playVoice(act.key);
      }
    }
  }, [b.events, boss, app.audio, app.audioStatus.enabled, app.wizard.voice]);

  // v7: when a power-up notice or an enemy-ultimate film appeared (wall clock): Enter only closes it after 400 ms, so a
  // key held while typing cannot dismiss it unread. Pointer is immediate.
  const holdAt = useRef({ phase: b.phase as string, at: 0 });
  if (holdAt.current.phase !== b.phase) holdAt.current = { phase: b.phase, at: performance.now() };
  const holdGuarded = (repeat: boolean): boolean => (bRef.current.phase === 'powerup' || bRef.current.phase === 'ult-hit') && (repeat || performance.now() - holdAt.current.at < STAGE_GUARD_MS);
  const guardKey = useCallback((a?: Activation): boolean => a?.origin === 'key' && (a.repeat || performance.now() < app.guardUntil || holdGuarded(a.repeat)), [app.guardUntil]);
  const refocus = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  const actions: BattleActions = useMemo(() => ({
    choose: n => { send({ t: 'choose', n }); refocus(); },
    peek: a => { if (guardKey(a)) return; send({ t: 'peek' }); refocus(); },
    ultimate: a => { if (guardKey(a)) return; send({ t: 'ultimate' }); refocus(); },
    confirm: a => { if (guardKey(a)) return; send({ t: 'confirm' }); refocus(); },
    curseKey: k => { send({ t: 'key', key: k }); refocus(); },
  }), [send, guardKey, refocus]);

  // When the player's stage last changed (wall clock), for the memory peek guard.
  const stageAt = useRef({ stage: b.sides.a.stage as string, at: 0 });
  if (stageAt.current.stage !== b.sides.a.stage) stageAt.current = { stage: b.sides.a.stage, at: performance.now() };

  // Keyboard. Typing goes to the engine; native controls and dialogs keep their own keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      // v7 batch 4 fix: while a power-up or hit film holds the battle, focus sits on its Continue button, and a focused
      // button keeps Esc for itself; Esc must still open the pause (the film pauses with it).
      const held = bRef.current.phase === 'powerup' || bRef.current.phase === 'ult-hit';
      if (held && e.key === 'Escape') { e.preventDefault(); if (!e.repeat) setLocalPause(true); return; }
      if (nativeControl(e.target, e.key)) return;
      if (interceptKey?.(e)) return;
      const cur = bRef.current;
      const a = cur.sides.a;
      const act = keyToAction(e, { side: 'a', stage: a.stage, curseActive: Boolean(a.curse) });
      if (!act) return;
      if (act.kind === 'escape') { e.preventDefault(); if (!e.repeat) setLocalPause(true); return; }
      if ((act.intent.t === 'confirm' || act.intent.t === 'ultimate') && (e.repeat || performance.now() < app.guardUntil)) { e.preventDefault(); return; }
      if (act.intent.t === 'confirm' && holdGuarded(e.repeat)) { e.preventDefault(); return; }
      // While a power-up or film holds the battle, only Enter (Continue) and Esc (pause) act; typing is not sent.
      if ((cur.phase === 'powerup' || cur.phase === 'ult-hit') && act.intent.t !== 'confirm') { e.preventDefault(); return; }
      // Enter on a hidden memory word is a paid peek. An Enter that lands as the word hides (a double press on
      // "ready") must not buy a peek by accident.
      if (act.intent.t === 'confirm' && a.stage === 'memory-hidden' && performance.now() - stageAt.current.at < STAGE_GUARD_MS) { e.preventDefault(); return; }
      // v7: Enter hides a shown memory word early. The Enter that started the reveal (or a peek) must not also hide it.
      if (act.intent.t === 'confirm' && a.stage === 'memory-study' && performance.now() - stageAt.current.at < STAGE_GUARD_MS) { e.preventDefault(); return; }
      if (act.preventDefault) e.preventDefault();
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') refocus();
      const { side: _side, ...rest } = act.intent;
      void _side;
      send(rest);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send, interceptKey, app.guardUntil, refocus]);

  return { b: b as Battle, send, actions, inputRef, localPause, setLocalPause, held: heldNow };
}
