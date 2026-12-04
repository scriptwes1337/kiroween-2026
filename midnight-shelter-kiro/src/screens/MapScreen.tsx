import { useState } from 'react';
import { STORY_SCENES } from '../content/index.ts';
import type { ChapterId } from '../content/index.ts';
import { nextChapter } from '../app/flow.ts';
import { useApp } from '../app/context.ts';
import { Button } from '../ui/Button.tsx';
import { RouteBoard } from './map/RouteBoard.tsx';
import { MapPanel } from './map/MapPanel.tsx';
import { useJourney } from './map/useJourney.ts';
import { arrivalText, restText, travelText } from './map/journey.ts';
import styles from './MapScreen.module.css';

/**
 * The journey map. Every state comes from the real progress; the short trip plays only when the completed set grew
 * since the map last showed it (see map/journey.ts). Nothing here records progress.
 */
export function MapScreen() {
  const app = useApp();
  const p = app.progress;
  const next = nextChapter(p);
  const j = useJourney(p.completed, app.summary, app.reduced);
  const [selected, setSelected] = useState<ChapterId>(next ?? 'devil');
  const status = j.trip ? (j.arrived ? arrivalText(j.trip.to, next) : travelText(j.trip)) : restText(j.current, next);
  // Any press finishes the walk at once; the press itself still reaches its button (nothing is prevented).
  return (
    <section className={styles.map} data-screen-name="map" data-reduced={app.reduced ? 'true' : 'false'}
      data-map-current={j.current} data-map-next={next ?? 'none'} data-map-travelling={j.travelling ? 'true' : 'false'}
      onKeyDownCapture={j.travelling ? j.finish : undefined} onPointerDownCapture={j.travelling ? j.finish : undefined}>
      <div className={styles.head}>
        <h1 className={styles.h1}>Kiro Town</h1>
        <p className={styles.sub}>Free Elias, Tomas and Mara to break the three locks on the clock tower, then burn the First Contract. Practice and the Gallery are always open.</p>
      </div>
      <div className={styles.body}>
        <RouteBoard progress={p} next={next} wizard={app.wizard} journey={j} selected={selected} onSelect={setSelected} send={app.send} />
        <MapPanel progress={p} next={next} wizard={app.wizard} current={j.current} selected={selected} />
      </div>
      <div className={styles.foot}>
        <Button onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="map-title">Title</Button>
        <Button onActivate={a => app.send({ type: 'open', target: 'practice' }, a)} data-action="map-practice">Practice</Button>
        <Button onActivate={a => app.send({ type: 'open', target: 'gallery' }, a)} data-action="map-gallery">Gallery ({Object.keys(STORY_SCENES).length} scenes)</Button>
        <p className={styles.status} role="status" aria-live="polite" data-map-status>{status}</p>
      </div>
    </section>
  );
}
