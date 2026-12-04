import type { ReactNode } from 'react';
import { Button } from '../ui/Button.tsx';
import { useApp } from './context.ts';
import styles from './AppBar.module.css';

const CRUMB: Record<string, string> = {
  title: '', wizard: 'Your wizard', cinematic: 'Story', training: 'Training Hall', map: 'Chapter map', briefing: 'Briefing', battle: 'Battle', quit: 'Battle',
  result: 'Result', practice: 'Practice', duel: 'Private duel', gallery: 'Gallery', credits: 'Credits',
};

export function AppBar({ extra }: { extra?: ReactNode }) {
  const app = useApp();
  const on = app.settings.sound;   // the preference (default on); audio itself starts at the first trusted gesture
  return (
    <header className={styles.bar} data-region="topbar">
      <p className={styles.brand}>The Midnight Shelter{CRUMB[app.screen.name] ? <span className={styles.crumb}> · {CRUMB[app.screen.name]}</span> : null}</p>
      <div className={styles.actions}>
        {extra}
        <Button onActivate={app.toggleSound} aria-pressed={on} data-action="sound">{on ? 'Sound: on' : 'Sound: off'}</Button>
        <Button onActivate={app.openSettings} data-action="settings">Settings</Button>
      </div>
    </header>
  );
}
