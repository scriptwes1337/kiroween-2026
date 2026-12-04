import { chapterById } from '../content/index.ts';
import { nextChapter } from '../app/flow.ts';
import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Title.module.css';

export function Title() {
  const app = useApp();
  const p = app.progress;
  const next = nextChapter(p);
  const returning = p.wizardSaved && (p.trainingDone || p.completed.length > 0);
  const roman = ['I', 'II', 'III', 'IV'];
  return (
    <section className={styles.title} data-screen-name="title">
      <div className={styles.copy}>
        <h1 className={styles.h1}>The Midnight Shelter</h1>
        <p className={styles.tag}>Their souls are lost. Yours is next.</p>
        <p className={styles.premise}>Type spells. Break three curses. Save Kiro Town.</p>
        <div className={styles.primary}>
          {returning && next ? (
            <Button variant="primary" autoFocus className={styles.big} onActivate={a => app.send({ type: 'continue' }, a)} data-action="continue">
              Continue chapter {roman[chapterById(next).index]}
            </Button>
          ) : (
            <Button variant="primary" autoFocus className={styles.big} onActivate={a => app.send(returning ? { type: 'open', target: 'map' } : { type: 'begin-story' }, a)} data-action="begin">
              {returning ? 'Chapter map' : 'Begin the story'}
            </Button>
          )}
        </div>
        <nav className={styles.nav} aria-label="Other modes">
          {returning ? <Button onActivate={a => app.send({ type: 'open', target: 'map' }, a)} data-action="map">Chapter map</Button> : null}
          <Button onActivate={a => app.send({ type: 'open', target: 'practice' }, a)} data-action="practice">Practice</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'duel' }, a)} data-action="duel">Private duel</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'wizard' }, a)} data-action="wizard">Your wizard</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'gallery' }, a)} data-action="gallery">Gallery</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'credits' }, a)} data-action="credits">Credits</Button>
        </nav>
        <p className={styles.keys}>Keyboard play: 1 2 3 pick a spell · type it · Backspace fixes · Esc pauses.</p>
      </div>
    </section>
  );
}
