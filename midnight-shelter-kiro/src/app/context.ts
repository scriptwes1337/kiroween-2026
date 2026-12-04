import { createContext, useContext } from 'react';
import type { AudioController, AudioStatus } from '../services/audio/controller.ts';
import type { FlowEvent, Screen } from './flow.ts';
import type { Progress, Settings, Wizard } from '../services/storage.ts';

export type Act = { origin: 'key' | 'pointer' | 'system'; repeat?: boolean };
type Distribute<T> = T extends unknown ? Omit<T, 'at' | 'origin' | 'repeat'> : never;
export type FlowSend = Distribute<FlowEvent>;

export interface BattleSummary {
  chapter: string; mode: 'story' | 'practice'; outcome: 'won' | 'lost'; accuracy: number; mistakes: number; wpm: number;
  spirit: number; foeSpirit: number; foeMax: number; foeName: string; reason: string;
}

export interface AppCtx {
  screen: Screen;
  guardUntil: number;
  progress: Progress;
  wizard: Wizard;
  setWizard: (w: Wizard) => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  send: (ev: FlowSend, act?: Act) => void;
  audio: AudioController;
  audioStatus: AudioStatus;
  /** Starts the audio engine (needs a trusted gesture). Does not change the Sound preference. */
  enableSound: () => void;
  /** The Sound controls: opt out of (or back into) Sound and remember it. Distinct from Mute. */
  toggleSound: () => void;
  reduced: boolean;
  markHints: (ids: string[]) => void;
  resetHints: () => void;
  summary: BattleSummary | null;
  setSummary: (s: BattleSummary | null) => void;
  /** Base seed from `?seed=` (a documented QA aid), or null for a fresh random seed per battle. */
  seedBase: number | null;
  openSettings: () => void;
  closeSettings: () => void;
  settingsOpen: boolean;
}

export const AppContext = createContext<AppCtx | null>(null);
export function useApp(): AppCtx {
  const v = useContext(AppContext);
  if (!v) throw new Error('AppContext missing');
  return v;
}
