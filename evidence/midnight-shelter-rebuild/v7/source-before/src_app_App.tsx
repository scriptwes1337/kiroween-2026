import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AudioController, browserDeps } from '../services/audio/controller.ts';
import type { AudioStatus } from '../services/audio/controller.ts';
import { loadProfile, saveProfile } from '../services/storage.ts';
import type { Settings, Wizard } from '../services/storage.ts';
import { BattleScreen } from '../screens/BattleScreen.tsx';
import { Briefing } from '../screens/Briefing.tsx';
import { Cinematic } from '../screens/Cinematic.tsx';
import { Credits } from '../screens/Credits.tsx';
import { DuelSlot } from '../screens/DuelSlot.tsx';
import { Gallery } from '../screens/Gallery.tsx';
import { MapScreen } from '../screens/MapScreen.tsx';
import { Practice } from '../screens/Practice.tsx';
import { Result } from '../screens/Result.tsx';
import { Title } from '../screens/Title.tsx';
import { TrainingScreen } from '../screens/TrainingScreen.tsx';
import { WizardScreen } from '../screens/WizardScreen.tsx';
import { FinaleScreen } from '../cinematics/FinaleScreen.tsx';
import { AppBar } from './AppBar.tsx';
import { AppContext } from './context.ts';
import type { Act, AppCtx, BattleSummary, FlowSend } from './context.ts';
import { initialFlow, reduceFlow } from './flow.ts';
import type { FlowEvent, FlowState } from './flow.ts';
import { musicFor } from './sceneMusic.ts';
import { SettingsDialog } from './SettingsDialog.tsx';
import type { Progress } from '../services/storage.ts';
import styles from './App.module.css';
import { CINEMATIC_BACK } from './events.ts';

type Action = { k: 'ev'; ev: FlowEvent } | { k: 'progress'; fn: (p: Progress) => Progress };
function reducer(s: FlowState, a: Action): FlowState {
  if (a.k === 'ev') return reduceFlow(s, a.ev);
  const progress = a.fn(s.progress);
  return progress === s.progress ? s : { ...s, progress };
}

function seedFromUrl(): number | null {
  const v = new URLSearchParams(window.location.search).get('seed');
  const n = v === null ? NaN : Number(v);
  return Number.isInteger(n) && n >= 0 && n < 2 ** 31 ? n : null;
}

export function App() {
  const initial = useMemo(() => { try { return loadProfile(window.localStorage); } catch { return loadProfile(null); } }, []);
  const [flow, dispatch] = useReducer(reducer, initial.progress, p => initialFlow(p));
  const [wizard, setWizard] = useState<Wizard>(initial.wizard);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [summary, setSummary] = useState<BattleSummary | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const audio = useMemo(() => new AudioController(browserDeps()), []);
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(audio.status());
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const seedBase = useMemo(seedFromUrl, []);

  useEffect(() => audio.subscribe(setAudioStatus), [audio]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setSystemReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const reduced = settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && systemReduced);

  // Persist the profile. Typed text is never part of it.
  useEffect(() => {
    try { saveProfile(window.localStorage, { v: 1, wizard, settings, progress: flow.progress }); } catch { /* storage unavailable */ }
  }, [wizard, settings, flow.progress]);

  useEffect(() => { audio.setLevels(settings); }, [audio, settings, audioStatus.enabled]);
  useEffect(() => {
    const onVis = () => { if (document.hidden) audio.pause(); else audio.resume(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [audio]);

  const screenKey = `${flow.screen.name}:${'chapter' in flow.screen ? flow.screen.chapter : ''}:${flow.screen.name === 'quit' ? flow.screen.back.name : ''}:${flow.screen.name === 'cinematic' ? flow.screen.scene : ''}:${flow.screen.name === 'finale' ? `${flow.screen.kind}:${String(flow.screen.replay)}` : ''}`;
  useEffect(() => {
    if (!audioStatus.enabled) return;
    const m = musicFor(flow.screen);
    audio.setMusic(m.music);
    audio.setAmbience(m.ambience);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio, audioStatus.enabled, screenKey]);
  // Dialogue never outlives its screen. This runs as the cleanup of the screen being LEFT: React runs every passive
  // cleanup in a commit before any new effect, so the cancel lands before the next screen's own audio starts (the
  // defeat panel's death cry and boss laugh). A cancel in the new screen's effect would run after the child's mount
  // effect and kill that chain. Cinematics also cancel on line changes, skip, pause and unmount themselves.
  useEffect(() => () => audio.cancelVoice(), [audio, screenKey]);

  // Browser Back (REQ-FLW-08). The app keeps one extra history entry while it is away from the title, so Back
  // never leaves the origin mid-run and never advances the story:
  // battle and training pause (their own popstate listener opens the pause dialog), the quit dialog stays,
  // a cinematic goes back one line, other screens step back (briefing to the map, a result to the map or
  // practice setup, everything else to the title). On the title the entry is not re-armed, so Back leaves.
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const armed = useRef(false);
  useEffect(() => {
    if (flow.screen.name !== 'title' && !armed.current) { window.history.pushState({ ms: 'app' }, ''); armed.current = true; }
  }, [flow.screen.name]);
  useEffect(() => {
    const onPop = () => {
      armed.current = false;
      const sc = flowRef.current.screen;
      if (sc.name === 'title') return;
      window.history.pushState({ ms: 'app' }, '');
      armed.current = true;
      if (sc.name === 'battle' || sc.name === 'quit' || sc.name === 'training') return;
      if (sc.name === 'cinematic') { window.dispatchEvent(new CustomEvent(CINEMATIC_BACK)); return; }
      // Back during a finale is Skip: it goes on to the result (the win or loss is already recorded).
      if (sc.name === 'finale') { dispatch({ k: 'ev', ev: { type: 'finale-done', origin: 'system', at: performance.now() } }); return; }
      const target = sc.name === 'briefing' ? 'map' : sc.name === 'result' ? (sc.mode === 'story' ? 'map' : 'practice') : 'title';
      dispatch({ k: 'ev', ev: { type: 'open', target, origin: 'system', at: performance.now() } });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const send = useCallback((ev: FlowSend, act?: Act) => {
    dispatch({ k: 'ev', ev: { ...ev, origin: act?.origin ?? 'pointer', repeat: act?.repeat, at: performance.now() } as FlowEvent });
  }, []);
  const markHints = useCallback((ids: string[]) => dispatch({ k: 'progress', fn: p => ({ ...p, seenHints: [...new Set([...p.seenHints, ...ids])].slice(0, 32) }) }), []);
  const resetHints = useCallback(() => dispatch({ k: 'progress', fn: p => ({ ...p, seenHints: [] }) }), []);
  const enableSound = useCallback(() => { audio.enable(); audio.setLevels(settings); }, [audio, settings]);

  const ctx: AppCtx = {
    screen: flow.screen, guardUntil: flow.guardUntil, progress: flow.progress, wizard, setWizard, settings, setSettings, send, audio, audioStatus, enableSound,
    reduced, markHints, resetHints, summary, setSummary, seedBase, openSettings: () => setSettingsOpen(true), closeSettings: () => setSettingsOpen(false), settingsOpen,
  };

  const sc = flow.screen;
  let body;
  switch (sc.name) {
    case 'title': body = <Title />; break;
    case 'wizard': body = <WizardScreen after={sc.after} />; break;
    case 'cinematic': body = <Cinematic key={sc.scene + String(sc.replay)} scene={sc.scene} />; break;
    case 'training': body = <TrainingScreen key={sc.step} step={sc.step} />; break;
    case 'map': body = <MapScreen />; break;
    case 'briefing': body = <Briefing chapter={sc.chapter} />; break;
    case 'battle': body = <BattleScreen key={`${sc.mode}:${sc.chapter}:${sc.wpm}:${battleRun(sc)}`} spec={sc} quitOpen={false} run={battleRun(sc)} />; break;
    case 'quit': body = sc.back.name === 'battle' ? <BattleScreen key={`${sc.back.mode}:${sc.back.chapter}:${sc.back.wpm}:${battleRun(sc.back)}`} spec={sc.back} quitOpen run={battleRun(sc.back)} /> : null; break;
    case 'result': body = <Result spec={sc} />; break;
    case 'practice': body = <Practice />; break;
    case 'duel': body = <DuelSlot />; break;
    case 'gallery': body = <Gallery />; break;
    case 'credits': body = <Credits />; break;
    case 'finale': body = <FinaleScreen key={`${sc.kind}:${sc.chapter}:${String(sc.replay)}`} spec={sc} />; break;
  }
  return (
    <AppContext.Provider value={ctx}>
      <div className={styles.app} data-screen={sc.name} data-motion={reduced ? 'reduce' : 'full'} data-sound={audioStatus.enabled ? 'on' : 'off'}
        data-music={audioStatus.music ?? ''} data-voice={audioStatus.voice ?? ''} data-ducked={audioStatus.ducked ? 'true' : 'false'}>
        <AppBar />
        <main className={styles.main} data-region="screen">{body}</main>
        {settingsOpen ? <SettingsDialog onClose={() => setSettingsOpen(false)} /> : null}
      </div>
    </AppContext.Provider>
  );
}

/** A new battle (retry) is a new run. Flow states are equal for a retry, so a counter in the summary keeps runs apart. */
let runCounter = 0;
const runs = new WeakMap<object, number>();
function battleRun(sc: object): number {
  let n = runs.get(sc);
  if (n === undefined) { n = ++runCounter; runs.set(sc, n); }
  return n;
}
