import { STORY_SCENES, VIDEOS } from '../content/index.ts';
import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import styles from './Gallery.module.css';

/** Every cinematic, always available. Watching here never records progress. */
export function Gallery() {
  const app = useApp();
  const entries = Object.entries(STORY_SCENES);
  return (
    <section className={styles.gallery} data-screen-name="gallery">
      <div className={styles.head}>
        <h1 className={styles.h1}>Gallery</h1>
        <Button autoFocus onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="gallery-back">Title</Button>
      </div>
      <ul className={styles.grid}>
        {entries.map(([id, sc]) => {
          const v = VIDEOS.find(x => x.key === sc.video + '' || x.key === sc.video);
          const poster = v?.poster ?? `video/${sc.video}.webp`;
          return (
            <li key={id} className={styles.card} data-scene={id}>
              <img className={styles.thumb} src={`/${poster}`} alt="" loading="lazy" />
              <p className={styles.name}>{sc.title}</p>
              <p className="label">{sc.chapter}</p>
              <Button onActivate={a => app.send({ type: 'replay-scene', scene: id }, a)} aria-label={`Play ${sc.title}`} data-action={`play-${id}`}>Play</Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
