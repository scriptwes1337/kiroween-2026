import { chapterById } from '../content/index.ts';
import type { ChapterId } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import { CHAPTER_BALANCE } from '../shared/engine/balance.ts';
import { Button } from '../ui/Button.tsx';
import { BossBody } from '../ui/Portraits.tsx';
import styles from './Briefing.module.css';

export function Briefing({ chapter }: { chapter: ChapterId }) {
  const app = useApp();
  const c = chapterById(chapter);
  const bal = CHAPTER_BALANCE[chapter];
  return (
    <section className={styles.brief} data-screen-name="briefing" data-chapter={chapter}>
      <BossBody className={styles.boss} boss={c.boss} name={c.bossName} />
      <div className={styles.copy}>
        <p className="label">Chapter {c.index + 1} of 4</p>
        <h1 className={styles.h1}>{c.title}</h1>
        <ul className={styles.lines}>
          <li data-objective>{c.objective}</li>
          <li>{c.bossName} types {bal.wpm} words a minute. A typo costs you {bal.typoDamage} Spirit and speeds {c.bossName} up. Type the final seal exactly, then let it land.</li>
          <li>{c.newHere}</li>
        </ul>
        <div className={styles.actions}>
          <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'start-battle' }, a)} data-action="begin-battle">Begin</Button>
          <Button onActivate={a => app.send({ type: 'open', target: 'map' }, a)} data-action="to-map">Chapter map</Button>
        </div>
      </div>
    </section>
  );
}
