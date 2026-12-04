import { useState } from 'react';
import { CHAPTERS } from '../content/index.ts';
import type { ChapterId } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import { BALANCE, CHAPTER_BALANCE } from '../shared/engine/balance.ts';
import { Button } from '../ui/Button.tsx';
import { BossFace } from '../ui/Portraits.tsx';
import styles from './Practice.module.css';

export function Practice() {
  const app = useApp();
  const [chapter, setChapter] = useState<ChapterId>('miso');
  const [wpm, setWpm] = useState<number>(CHAPTER_BALANCE.miso.wpm);
  const { min, max } = BALANCE.practiceWpm;
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));
  const pick = (id: ChapterId) => { setChapter(id); setWpm(CHAPTER_BALANCE[id].wpm); };
  return (
    <section className={styles.practice} data-screen-name="practice">
      <h1 className={styles.h1}>Practice</h1>
      <p className={styles.sub}>Any rival, any pace. Real damage and a real defeat, with free peeks. Nothing here changes your story progress.</p>
      <div className={styles.rivals} role="radiogroup" aria-label="Rival">
        {CHAPTERS.map(c => (
          <button key={c.id} type="button" role="radio" aria-checked={chapter === c.id} className={styles.rival} onClick={() => pick(c.id)} data-rival={c.id}>
            <BossFace className={styles.face} boss={c.boss} name={c.bossName} />
            <span>{c.bossName}</span>
            <span className="label">{CHAPTER_BALANCE[c.id].wpm} WPM</span>
          </button>
        ))}
      </div>
      <div className={styles.pace}>
        <label htmlFor="pace" className={styles.paceLabel}>Rival pace: <b data-pace>{wpm}</b> words per minute</label>
        <input id="pace" type="range" min={min} max={max} step={1} value={wpm} onChange={e => setWpm(clamp(Number(e.target.value)))} data-slider="pace" />
        <div className={styles.presets}>
          {[10, 32, 60, 90, 120, 150].map(n => <Button key={n} onActivate={() => setWpm(n)} aria-pressed={wpm === n} data-preset={n}>{n}</Button>)}
        </div>
      </div>
      <div className={styles.actions}>
        <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'start-practice', chapter, wpm }, a)} data-action="start-practice">Start practice</Button>
        <Button onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="practice-back">Title</Button>
      </div>
    </section>
  );
}
