import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Title.module.css';

/**
 * v7 main menu: Play game, Practice, Private duel (Gallery and Credits are secondary). Play game resumes the story where
 * it stands: the opening and the intro conversation on first play, then the tutorial, then the map. There is no
 * character creation: the hero is always the Wayfarer.
 */
export function Title() {
  const app = useApp();
  return (
    <section className={styles.title} data-screen-name="title">
      <div className={styles.copy}>
        <h1 className={styles.h1}>The Midnight Shelter</h1>
        <p className={styles.tag}>Their souls are lost. Yours is next.</p>
        <p className={styles.premise}>Type spells. Break three curses. Save Kiro Town.</p>
        <div className={styles.primary}>
          <Button variant="primary" autoFocus className={styles.big} onActivate={a => app.send({ type: 'begin-story' }, a)} data-action="begin">Play game</Button>
        </div>
        <nav className={styles.nav} aria-label="Other modes">
          <Button onActivate={a => app.send({ type: 'open', target: 'practice' }, a)} data-action="practice">Practice</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'duel' }, a)} data-action="duel">Private duel</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'gallery' }, a)} data-action="gallery">Gallery</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'credits' }, a)} data-action="credits">Credits</Button>
        </nav>
        <p className={styles.keys}>Keyboard play: 1 2 3 pick a spell · type it · Backspace fixes · Esc pauses.</p>
      </div>
    </section>
  );
}
