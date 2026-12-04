import { CREDITS } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Credits.module.css';

export function Credits() {
  const app = useApp();
  return (
    <section className={styles.credits} data-screen-name="credits">
      <div className={styles.head}>
        <div><h1 className={styles.h1}>{CREDITS.title}: credits</h1><p className={styles.tag}>{CREDITS.tagline}</p></div>
        <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="credits-back">Title</Button>
      </div>
      <div className={styles.cols}>
        {CREDITS.sections.map(s => (
          <article key={s.id} className={styles.sec} data-credit={s.id}><h2 className={styles.h2}>{s.heading}</h2><p>{s.text}</p></article>
        ))}
      </div>
    </section>
  );
}
